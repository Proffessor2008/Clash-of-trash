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

export class Matchmaker {
  private readonly queue = new Map<number, QueueEntry>();

  constructor(
    private readonly repo: Repo,
    private readonly config: ServerConfig,
    private readonly onStart: (match: MatchStart) => void | Promise<void>
  ) {}

  public join(userId: number, trophies: number): void {
    if (this.queue.has(userId)) return;
    this.queue.set(userId, { userId, trophies, joinedAt: this.config.now() });
  }

  public leave(userId: number): void {
    this.queue.delete(userId);
  }

  public has(userId: number): boolean {
    return this.queue.has(userId);
  }

  public waiting(): QueueEntry[] {
    return [...this.queue.values()];
  }

  /** Immediately starts a bot match for a lone player (no other humans online). */
  public startBotNow(userId: number): void {
    const entry = this.queue.get(userId);
    if (!entry) return;
    void this.startBot(entry, this.config.now()).catch((error) => {
      console.error('[matchmaker] immediate bot start failed', error);
      this.requeue(entry, this.config.now());
    });
  }

  public async tick(): Promise<void> {
    const now = this.config.now();
    const entries = [...this.queue.values()].sort((a, b) => a.joinedAt - b.joinedAt);

    // 1. Pair live players with a widening trophy window.
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const a = entries[i];
        const b = entries[j];
        if (!this.queue.has(a.userId) || !this.queue.has(b.userId)) continue;
        const waited = Math.max(now - a.joinedAt, now - b.joinedAt);
        const window = 150 + Math.min(250, Math.floor(waited / 1000) * 40);
        if (Math.abs(a.trophies - b.trophies) > window) continue;
        try {
          await this.startRanked(a, b, now);
        } catch (error) {
          console.error('[matchmaker] ranked start failed', error);
          this.requeue(a, now);
          this.requeue(b, now);
        }
        break;
      }
    }

    // 2. Bot fallback for everyone who waited out the window.
    for (const entry of entries) {
      if (!this.queue.has(entry.userId)) continue;
      if (now - entry.joinedAt < this.config.matchWindowMs) continue;
      try {
        await this.startBot(entry, now);
      } catch (error) {
        // Never drop the player from the queue if match creation failed
        console.error('[matchmaker] bot start failed', error);
        this.requeue(entry, now);
      }
    }
  }

  private async startRanked(a: QueueEntry, b: QueueEntry, now: number): Promise<void> {
    this.queue.delete(a.userId);
    this.queue.delete(b.userId);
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
  }

  private async startBot(entry: QueueEntry, now: number): Promise<void> {
    this.queue.delete(entry.userId);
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
  }

  private requeue(entry: QueueEntry, now: number): void {
    if (this.queue.has(entry.userId)) return;
    // Make the entry eligible again in ~2 seconds instead of another full window
    const joinedAt = now - this.config.matchWindowMs + 2000;
    this.queue.set(entry.userId, { ...entry, joinedAt });
  }

  private rollDifficulty(): 'normal' | 'tactician' {
    return this.config.rng() < 0.62 ? 'normal' : 'tactician';
  }

}
