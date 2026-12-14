import { createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: string,
  keylen: number
) => Promise<Buffer>;

const SCRYPT_KEYLEN = 64;
const TOKEN_VERSION = 1;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, SCRYPT_KEYLEN)).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = await scryptAsync(password, salt, SCRYPT_KEYLEN);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

interface TokenPayload {
  uid: number;
  exp: number;
  v: number;
  /** Per-user token version; incremented on logout to revoke every prior token. */
  tv?: number;
}

export interface TokenClaims {
  userId: number;
  tokenVersion: number;
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function sign(data: string, secret: string): string {
  return createHmac('sha256', secret).update(data).digest('base64url');
}

export function issueToken(
  userId: number,
  secret: string,
  ttlMs: number,
  now: number,
  tokenVersion = 1
): string {
  const payload: TokenPayload = { uid: userId, exp: now + ttlMs, v: TOKEN_VERSION, tv: tokenVersion };
  const body = b64url(JSON.stringify(payload));
  return `${body}.${sign(body, secret)}`;
}

export function verifyToken(token: string, secret: string, now: number): TokenClaims | null {
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  const expected = sign(body, secret);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<TokenPayload>;
    if (payload.v !== TOKEN_VERSION || typeof payload.uid !== 'number' || typeof payload.exp !== 'number') {
      return null;
    }
    if (payload.exp <= now) return null;
    return {
      userId: payload.uid,
      tokenVersion: typeof payload.tv === 'number' && Number.isInteger(payload.tv) ? payload.tv : 1,
    };
  } catch {
    return null;
  }
}

export function generateTag(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let tag = '';
  for (let i = 0; i < 6; i++) {
    tag += alphabet[randomInt(alphabet.length)];
  }
  return tag;
}

/**
 * Secret, stable friend code derived from the user ID. Unlike the public tag
 * (shown on profiles/leaderboards), this cannot be guessed or harvested.
 * Format: <base36 user id>.<10 hex chars of HMAC>.
 */
function friendCodeMac(userId: number, secret: string): string {
  return createHmac('sha256', secret)
    .update(`friend-code:v1:${userId}`)
    .digest('hex')
    .slice(0, 10)
    .toUpperCase();
}

export function friendCodeFor(userId: number, secret: string): string {
  return `${userId.toString(36).toUpperCase()}.${friendCodeMac(userId, secret)}`;
}

export function userIdFromFriendCode(code: string, secret: string): number | null {
  const [idPart, mac, extra] = code.trim().toUpperCase().split('.');
  if (!idPart || !mac || extra !== undefined) return null;
  const userId = parseInt(idPart, 36);
  if (!Number.isSafeInteger(userId) || userId <= 0) return null;
  const expected = friendCodeMac(userId, secret);
  if (mac.length !== expected.length) return null;
  return timingSafeEqual(Buffer.from(mac, 'utf8'), Buffer.from(expected, 'utf8')) ? userId : null;
}
