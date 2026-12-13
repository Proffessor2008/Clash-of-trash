import type { ServerConfig } from './config';
import type { DataStore as Repo } from './store';

export interface DuoEntry {
  userId: number;
  trophies: number;
  joinedAt: number;
}

export interface DuoSeat {
  userId: number | null;
  team: 'blue' | 'red';
  seat: 0 | 1;
  bot: boolean;
}

export interface DuoMatchStart {
  matchId: number;
  mode: '2v2';
  ranked: false;
  players: DuoSeat[];
}

export interface DuoStatus {
  phase: 'pairing' | 'filling';
  found: number;
  needed: number;
  secondsLeft: number;
  message: string;
}

const SEARCH_MEMORY_MS = 120_000;
const RETRY_BACKOFF_MS = 2_000;

/**
 * Dedicated 2v2 matchmaker.
 *
 * Phase 1 (pairing): wait up to the normal match window for a second player.
 * Phase 2 (filling): once two humans are paired as opponents, open a fresh
 * 10-second window for two more humans. The window is never extended; bots fill
 * every remaining seat when it expires.
 */
export class DuoMatchmaker {
  private readonly queue = new Map<number, DuoEntry>();
  private lobby: { entries: DuoEntry[]; fillingStartedAt: number } | null = null;
  private readonly reserved = new Set<number>();
  private readonly searchStartedAt = new Map<number, number>();

  constructor(
    private readonly repo: Repo,
    private readonly config: ServerConfig,
    private readonly onStart: (match: DuoMatchStart) => void | Promise<void>
  ) {}

  public join(userId: number, trophies: number, options: { keepDeadline?: boolean } = {}): void {
    if (this.reserved.has(userId) || this.inLobby(userId)) return;
    const existing = this.queue.get(userId);
    if (existing) {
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
    this.queue.delete(userId);
    if (!this.lobby) return;
    const before = this.lobby.entries.length;
    this.lobby.entries = this.lobby.entries.filter((entry) => entry.userId !== userId);
    if (this.lobby.entries.length === before) return;
    if (this.lobby.entries.length < 2) {
      // A broken pair returns its remaining human to a fresh queue window.
      const remaining = this.lobby.entries[0];
      this.lobby = null;
      if (remaining) {
        const now = this.config.now();
        remaining.joinedAt = now;
        this.searchStartedAt.set(remaining.userId, now);
        this.queue.set(remaining.userId, remaining);
      }
    }
  }

  public has(userId: number): boolean {
    return this.queue.has(userId) || this.inLobby(userId);
  }

  public isReserved(userId: number): boolean {
    return this.reserved.has(userId);
  }

  public waiting(): DuoEntry[] {
    return [...this.queue.values()].sort((a, b) => a.joinedAt - b.joinedAt);
  }

  public lobbyEntries(): DuoEntry[] {
    return this.lobby ? [...this.lobby.entries] : [];
  }

  public statusFor(userId: number): DuoStatus | null {
    const now = this.config.now();
    if (this.lobby) {
      const entry = this.lobby.entries.find((item) => item.userId === userId);
      if (entry) {
        const found = this.lobby.entries.length;
        const secondsLeft = Math.max(
          0,
          Math.ceil((this.config.matchWindowMs - (now - this.lobby.fillingStartedAt)) / 1000)
        );
        return {
          phase: 'filling',
          found,
          needed: 4,
          secondsLeft,
          message: `Найдено ${found}/4 игроков`,
        };
      }
    }
    const entry = this.queue.get(userId);
    if (!entry) return null;
    return {
      phase: 'pairing',
      found: 1,
      needed: 4,
      secondsLeft: Math.max(
        0,
        Math.ceil((this.config.matchWindowMs - (now - entry.joinedAt)) / 1000)
      ),
      message: 'Поиск 2×2 · 1/4',
    };
  }

  public async tick(): Promise<void> {
    const now = this.config.now();
    this.pruneMemory(now);

    // Fill an existing lobby from the sorted queue, then start when full or expired.
    if (this.lobby) {
      for (const entry of this.waiting()) {
        if (this.lobby.entries.length >= 4) break;
        this.queue.delete(entry.userId);
        this.lobby.entries.push(entry);
      }
      if (this.lobby.entries.length >= 4) {
        await this.startLobby(now);
        return;
      }
      if (now - this.lobby.fillingStartedAt >= this.config.matchWindowMs) {
        await this.startLobby(now);
      }
      return;
    }

    const waiting = this.waiting();
    if (waiting.length >= 2) {
      // First two humans always become opponents; the fill window starts now.
      const first = waiting[0];
      const second = waiting[1];
      this.queue.delete(first.userId);
      this.queue.delete(second.userId);
      this.lobby = { entries: [first, second], fillingStartedAt: now };
      // Absorb already-waiting humans immediately (they may have queued together).
      for (const entry of this.waiting()) {
        if (this.lobby.entries.length >= 4) break;
        this.queue.delete(entry.userId);
        this.lobby.entries.push(entry);
      }
      if (this.lobby.entries.length >= 4) {
        await this.startLobby(now);
      }
      return;
    }

    if (waiting.length === 1 && now - waiting[0].joinedAt >= this.config.matchWindowMs) {
      await this.startSingle(now);
    }
  }

  private async startSingle(now: number): Promise<void> {
    const entry = this.waiting()[0];
    if (!entry) return;
    this.queue.delete(entry.userId);
    this.reserved.add(entry.userId);
    try {
      const seats = this.assignSeats([entry]);
      const blueId = seats.find((seat) => seat.team === 'blue' && seat.userId !== null)?.userId ?? entry.userId;
      const redId = seats.find((seat) => seat.team === 'red' && seat.userId !== null)?.userId ?? null;
      const matchId = await this.repo.createMatch({
        mode: '2v2',
        ranked: false,
        blueId,
        redId,
        now,
      });
      await this.onStart({ matchId, mode: '2v2', ranked: false, players: seats });
      this.searchStartedAt.delete(entry.userId);
    } catch (error) {
      console.error('[duo-matchmaker] start failed', error);
      this.requeue(entry, now);
    } finally {
      this.reserved.delete(entry.userId);
    }
  }

  private async startLobby(now: number): Promise<void> {
    if (!this.lobby) return;
    const entries = this.lobby.entries.splice(0);
    this.lobby = null;
    if (entries.length === 0) return;
    for (const entry of entries) this.reserved.add(entry.userId);
    try {
      const seats = this.assignSeats(entries);
      const blueId = seats.find((seat) => seat.team === 'blue' && seat.userId !== null)?.userId ?? null;
      const redId = seats.find((seat) => seat.team === 'red' && seat.userId !== null)?.userId ?? null;
      const matchId = await this.repo.createMatch({
        mode: '2v2',
        ranked: false,
        blueId,
        redId,
        now,
      });
      await this.onStart({ matchId, mode: '2v2', ranked: false, players: seats });
      for (const entry of entries) this.searchStartedAt.delete(entry.userId);
    } catch (error) {
      console.error('[duo-matchmaker] lobby start failed', error);
      for (const entry of entries) this.requeue(entry, now);
    } finally {
      for (const entry of entries) this.reserved.delete(entry.userId);
    }
  }

  private assignSeats(entries: DuoEntry[]): DuoSeat[] {
    const seats: DuoSeat[] = [
      { userId: null, team: 'blue', seat: 0, bot: false },
      { userId: null, team: 'red', seat: 0, bot: false },
      { userId: null, team: 'blue', seat: 1, bot: false },
      { userId: null, team: 'red', seat: 1, bot: false },
    ];
    for (let i = 0; i < entries.length && i < 4; i += 1) {
      const entry = entries[i];
      let target: DuoSeat;
      if (i === 0) target = seats[0];
      else if (i === 1) target = seats[1];
      else {
        const blueCount = seats.filter((seat) => seat.team === 'blue' && seat.userId !== null).length;
        const redCount = seats.filter((seat) => seat.team === 'red' && seat.userId !== null).length;
        if (blueCount <= redCount) target = seats[2];
        else target = seats[3];
      }
      target.userId = entry.userId;
    }
    return seats.map((seat) => (seat.userId === null ? { ...seat, bot: true } : seat));
  }

  private requeue(entry: DuoEntry, now: number): void {
    if (this.queue.has(entry.userId)) return;
    const joinedAt = now - this.config.matchWindowMs + RETRY_BACKOFF_MS;
    this.queue.set(entry.userId, { ...entry, joinedAt });
    this.searchStartedAt.set(entry.userId, joinedAt);
  }

  private inLobby(userId: number): boolean {
    return Boolean(this.lobby?.entries.some((entry) => entry.userId === userId));
  }

  private pruneMemory(now: number): void {
    for (const [userId, startedAt] of this.searchStartedAt) {
      if (now - startedAt > SEARCH_MEMORY_MS) this.searchStartedAt.delete(userId);
    }
  }
}
