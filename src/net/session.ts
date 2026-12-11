import type { SessionWire } from './api';

const STORAGE_KEY = 'reactor_arena_session_v1';

export interface StoredSession {
  token: string;
  userId: number;
  nick: string;
  tag: string;
}

export function loadStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.token !== 'string' ||
      typeof parsed.userId !== 'number' ||
      typeof parsed.nick !== 'string' ||
      typeof parsed.tag !== 'string'
    ) {
      return null;
    }
    return { token: parsed.token, userId: parsed.userId, nick: parsed.nick, tag: parsed.tag };
  } catch {
    return null;
  }
}

export function storeSession(session: SessionWire): StoredSession {
  const stored: StoredSession = {
    token: session.token,
    userId: session.user.id,
    nick: session.user.nick,
    tag: session.user.tag,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // storage can be unavailable in private mode
  }
  return stored;
}

export function clearStoredSession(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
