import type { DataStore } from './store';

/**
 * Process-local cache of users.token_version. The DB is the source of truth
 * (logout increments the version there); the cache avoids one lookup per API
 * request while remaining correct after restarts because it is populated
 * lazily from the datastore.
 */
const versions = new Map<number, number>();

export async function getTokenVersion(repo: DataStore, userId: number): Promise<number> {
  const cached = versions.get(userId);
  if (cached !== undefined) return cached;
  const version = await repo.getTokenVersion(userId);
  versions.set(userId, version);
  return version;
}

export function rememberTokenVersion(userId: number, version: number): void {
  versions.set(userId, version);
}

export function forgetTokenVersion(userId: number): void {
  versions.delete(userId);
}
