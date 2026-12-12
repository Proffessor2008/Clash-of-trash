import { CARD_ORDER } from '../../src/game/constants';
import type { CardId } from '../../src/game/types';

import { CARDS } from '../../src/game/constants';

/** Moscow is UTC+3 all year round — no DST. */
const MSK_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Calendar day in Moscow, e.g. "2026-12-12". */
export function moscowDay(now: number): string {
  return new Date(now + MSK_OFFSET_MS).toISOString().slice(0, 10);
}

/** Timestamp of the next 00:00 MSK. */
export function nextMoscowMidnight(now: number): number {
  const shifted = now + MSK_OFFSET_MS;
  const startOfDay = Math.floor(shifted / 86_400_000) * 86_400_000;
  return startOfDay + 86_400_000 - MSK_OFFSET_MS;
}

/** Four extra paid lots, deterministic per user and day. */
export function paidDailyOffer(userId: number, day: string): CardId[] {
  let hash = 2166136261;
  for (const char of `paid:${userId}:${day}`) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  const pool = [...CARD_ORDER] as CardId[];
  const picks: CardId[] = [];
  for (let i = 0; i < 4; i++) {
    hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
    const index = Math.abs(hash) % pool.length;
    picks.push(pool.splice(index, 1)[0]);
  }
  return picks;
}

export function lotPrice(cardId: CardId): number {
  const rarity = CARDS[cardId].rarity;
  return rarity === 'epic' ? 700 : rarity === 'rare' ? 380 : 200;
}

/** Deterministic two-card daily offer: every device sees the same cards. */
export function dailyOffer(userId: number, day: string): CardId[] {
  let hash = 2166136261;
  for (const char of `${userId}:${day}`) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  const pool = [...CARD_ORDER] as CardId[];
  const picks: CardId[] = [];
  for (let i = 0; i < 2; i++) {
    hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
    const index = Math.abs(hash) % pool.length;
    picks.push(pool.splice(index, 1)[0]);
  }
  return picks;
}
