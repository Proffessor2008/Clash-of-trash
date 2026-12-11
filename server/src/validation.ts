import { isValidDeck } from '../../src/game/constants';
import type { CardId } from '../../src/game/types';

const NICK_RE = /^[A-Za-zА-Яа-яЁё0-9_-]{3,16}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const email = input.trim().toLowerCase();
  if (email.length < 5 || email.length > 120 || !EMAIL_RE.test(email)) return null;
  return email;
}

export function normalizeNick(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const nick = input.trim();
  return NICK_RE.test(nick) ? nick : null;
}

export function normalizePassword(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  if (input.length < 6 || input.length > 200) return null;
  return input;
}

export function normalizeDeck(input: unknown): CardId[] | null {
  if (!Array.isArray(input)) return null;
  if (input.some((card) => typeof card !== 'string')) return null;
  const cards = input as string[];
  return isValidDeck(cards) ? cards : null;
}

export function normalizeDeckName(input: unknown): string {
  if (typeof input !== 'string') return 'Колода';
  const name = input.trim().slice(0, 32);
  return name.length > 0 ? name : 'Колода';
}

export function normalizeCosmetics(input: unknown, maxLength = 64): string | null {
  if (input === undefined) return null;
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLength);
}
