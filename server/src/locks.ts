/**
 * Serializes async operations per key inside this process. The game server is
 * intentionally single-instance (battles and queues live in memory), so this
 * removes read-modify-write interleavings for one user's economy operations.
 */
export class KeyedMutex {
  private readonly tails = new Map<string, Promise<void>>();

  public async run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = previous.then(() => gate, () => gate);
    this.tails.set(key, tail);
    await previous.catch(() => undefined);
    try {
      return await task();
    } finally {
      release();
      if (this.tails.get(key) === tail) this.tails.delete(key);
    }
  }
}

/** One shared lock table for profile/chest/shop/reward mutations. */
export const userLocks = new KeyedMutex();
