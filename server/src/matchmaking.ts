import type { ServerConfig } from './config';
import type { DataStore as Repo } from './store';

export interface QueueEntry {
  userId: number;
  trophies: number;
  joinedAt: number;
}

export interface MatchStart {
  matchId: number;
  mode: 'ranked' | 'bot';
  ranked: boolean;
  players: Array<{ userId: number; side: 'blue' | 'red' }>;
  difficulty?: 'normal' | 'tactician';
}

/** How long the original search deadline is remembered after its queue entry is gone. */
const SEARCH_MEMORY_MS = 120_000;
/** Delay before retrying a failed match creation (instead of hammering the store). */
const RETRY_BACKOFF_MS = 2_000;

/**
 * In-memory 1v1 matchmaker.
 *
 * Invariants that keep PvP reliable:
 *  - a queued player is never matched with a bot while another human is queued;
 *  - a player whose match is being created is "reserved", so an overlapping
 *    tick or a queue.poll can never create a second match for them;
 *  - participants are claimed synchronously, before any await, so two
 *    concurrent ticks cannot pair the same player twice.
 */
export class Matchmaker {
  private readonly queue = new Map<number, QueueEntry>();
  /** Players whose match is being created right now (already removed from the queue). */
  private readonly reserved = new Set<number>();
  /** Last known search start per player, so a reconnect keeps the same deadline. */
  private readonly searchStartedAt = new Map<number, number>();

  constructor(
    private readonly repo: Repo,
    private readonly config: ServerConfig,
    private readonly onStart: (match: MatchStart) => void | Promise<void>
  ) {}

  /**
   * Adds (or keeps) a player in the queue.
   * `keepDeadline` is used by queue.poll: a reconnect must not restart the
   * 10-second window, otherwise a waiting opponent is missed over and over.
   */
  public join(userId: number, trophies: number, options: { keepDeadline?: boolean } = {}): void {
    if (this.reserved.has(userId)) return;
    const existing = this.queue.get(userId);
    if (existing) {
      // Already searching: keep the original deadline (and refresh trophies).
      existing.trophies = trophies;
      return;
    }
    const now = this.config.now();
    const remembered = options.keepDeadline ? this.searchStartedAt.get(userId) : undefined;
    const fresh =
      remembered !== undefined && now - remembered >= 0 && now - remembered <= SEARCH_MEMORY_MS
        ? remembered
        : now;
    this.searchStartedAt.set(userId, fresh);
    this.queue.set(userId, { userId, trophies, joinedAt: fresh });
  }

  public leave(userId: number): void {
    // Keep the remembered deadline on purpose: a reconnect uses queue.poll with
    // keepDeadline so it does not restart the whole 10-second search.
    this.queue.delete(userId);
  }

  public has(userId: number): boolean {
    return this.queue.has(userId);
  }

  /** True while this player's match is being created. */
  public isReserved(userId: number): boolean {
    return this.reserved.has(userId);
  }

  public waiting(): QueueEntry[] {
    return [...this.queue.values()];
  }

  public async tick(): Promise<void> {
    const now = this.config.now();
    this.pruneSearchMemory(now);

    // 1. Fair pairing: players whose trophies are inside the widening window.
    await this.pairWithinWindow(now);

    // 2. Deadline pairing: once a search reaches the bot-fallback deadline, the
    //    remaining humans are matched with each other even outside the trophy
    //    window. A live opponent always beats a bot while someone else waits.
    await this.pairAcrossWindow(now);

    // 3. Bot fallback only for players who are genuinely alone in the queue.
    for (const entry of this.sortedEntries()) {
      if (!this.isQueued(entry.userId)) continue;
      if (now - entry.joinedAt < this.config.matchWindowMs) continue;
      if (this.hasOtherHuman(entry.userId)) continue;
      try {
        await this.startBot(entry, now);
      } catch (error) {
        // Never drop the player from the queue if match creation failed
        console.error('[matchmaker] bot start failed', error);
        this.requeue(entry, now);
      }
    }
  }

  private async pairWithinWindow(now: number): Promise<void> {
    const entries = this.sortedEntries();
    for (const entry of entries) {
      if (!this.isQueued(entry.userId)) continue;
      const partner = this.pickPartner(entry, now, false, entries);
      if (partner) await this.startPairSafely(entry, partner, now);
    }
  }

  private async pairAcrossWindow(now: number): Promise<void> {
    const entries = this.sortedEntries();
    for (const entry of entries) {
      if (!this.isQueued(entry.userId)) continue;
      const partner = this.pickPartner(entry, now, true, entries);
      if (partner) await this.startPairSafely(entry, partner, now);
    }
  }

  /**
   * Picks the closest-trophy opponent. Inside the window the trophy gap must
   * fit the widening window; across the window the only requirement is that a
   * bot fallback is imminent for at least one of the two players.
   */
  private pickPartner(
    a: QueueEntry,
    now: number,
    crossWindow: boolean,
    entries: QueueEntry[]
  ): QueueEntry | null {
    let best: QueueEntry | null = null;
    let bestGap = Number.POSITIVE_INFINITY;
    for (const b of entries) {
      if (b.userId === a.userId || !this.isQueued(b.userId)) continue;
      const gap = Math.abs(a.trophies - b.trophies);
      const waited = Math.max(now - a.joinedAt, now - b.joinedAt);
      if (crossWindow) {
        if (waited < this.config.matchWindowMs) continue;
      } else if (gap > this.trophyWindow(waited)) {
        continue;
      }
      if (gap < bestGap) {
        best = b;
        bestGap = gap;
      }
    }
    return best;
  }

  private async startPairSafely(a: QueueEntry, b: QueueEntry, now: number): Promise<void> {
    try {
      await this.startRanked(a, b, now);
    } catch (error) {
      console.error('[matchmaker] ranked start failed', error);
      this.requeue(a, now);
      this.requeue(b, now);
    }
  }

  private async startRanked(a: QueueEntry, b: QueueEntry, now: number): Promise<boolean> {
    if (!this.claimPair(a, b)) return false;
    try {
      const matchId = await this.repo.createMatch({
        mode: 'ranked',
        ranked: true,
        blueId: a.userId,
        redId: b.userId,
        now,
      });
      await this.onStart({
        matchId,
        mode: 'ranked',
        ranked: true,
        players: [
          { userId: a.userId, side: 'blue' },
          { userId: b.userId, side: 'red' },
        ],
      });
      this.searchStartedAt.delete(a.userId);
      this.searchStartedAt.delete(b.userId);
      return true;
    } finally {
      this.reserved.delete(a.userId);
      this.reserved.delete(b.userId);
    }
  }

  private async startBot(entry: QueueEntry, now: number): Promise<boolean> {
    if (!this.isQueued(entry.userId) || this.reserved.has(entry.userId)) return false;
    if (this.hasOtherHuman(entry.userId)) return false;
    this.queue.delete(entry.userId);
    this.reserved.add(entry.userId);
    try {
      const matchId = await this.repo.createMatch({
        mode: 'bot',
        ranked: true,
        blueId: entry.userId,
        redId: null,
        now,
      });
      await this.onStart({
        matchId,
        mode: 'bot',
        ranked: true,
        players: [{ userId: entry.userId, side: 'blue' }],
        difficulty: this.rollDifficulty(),
      });
      this.searchStartedAt.delete(entry.userId);
      return true;
    } finally {
      this.reserved.delete(entry.userId);
    }
  }

  /** Claims both entries in one synchronous step so overlapping ticks cannot split them. */
  private claimPair(a: QueueEntry, b: QueueEntry): boolean {
    if (a.userId === b.userId) return false;
    if (!this.isQueued(a.userId) || !this.isQueued(b.userId)) return false;
    if (this.reserved.has(a.userId) || this.reserved.has(b.userId)) return false;
    this.queue.delete(a.userId);
    this.queue.delete(b.userId);
    this.reserved.add(a.userId);
    this.reserved.add(b.userId);
    return true;
  }

  private isQueued(userId: number): boolean {
    return this.queue.has(userId);
  }

  private hasOtherHuman(userId: number): boolean {
    return this.queue.size > (this.queue.has(userId) ? 1 : 0);
  }

  private sortedEntries(): QueueEntry[] {
    return [...this.queue.values()].sort((a, b) => a.joinedAt - b.joinedAt);
  }

  private pruneSearchMemory(now: number): void {
    for (const [userId, startedAt] of this.searchStartedAt) {
      if (now - startedAt > SEARCH_MEMORY_MS) this.searchStartedAt.delete(userId);
    }
  }

  private trophyWindow(waitedMs: number): number {
    return 150 + Math.min(250, Math.floor(Math.max(0, waitedMs) / 1000) * 40);
  }

  private requeue(entry: QueueEntry, now: number): void {
    if (this.queue.has(entry.userId) || this.reserved.has(entry.userId)) return;
    // Retry roughly two seconds later instead of hammering a failing store.
    const joinedAt = now - this.config.matchWindowMs + RETRY_BACKOFF_MS;
    this.queue.set(entry.userId, { ...entry, joinedAt });
    this.searchStartedAt.set(entry.userId, joinedAt);
  }

  private rollDifficulty(): 'normal' | 'tactician' {
    return this.config.rng() < 0.62 ? 'normal' : 'tactician';
  }
}
