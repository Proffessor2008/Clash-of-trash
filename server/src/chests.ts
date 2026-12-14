import type { CardReward } from '../../src/game/types';
import {
  CHEST_SHOP_PRICES,
  pickChestTier,
  rollChestRewards,
  type ChestSource,
  type ChestTier,
} from '../../src/game/chests';
import type { ServerConfig } from './config';
import { moscowDay, nextMoscowMidnight } from './daily';
import type { ChestRecord, ProfileRecord } from './db';
import { HttpError } from './http';
import type { DataStore as Repo } from './store';
import { userLocks } from './locks';

export interface PublicChest {
  id: number;
  slot: number;
  tier: ChestTier;
  source: ChestSource;
  createdAt: number;
}

export interface ChestBuyResult {
  chest: PublicChest;
  coins: number;
  profile: ProfileRecord;
  freeChestSlots: number;
  resetAt: number;
}

export interface ChestOpenResult {
  chest: PublicChest | null;
  tier: ChestTier;
  source: ChestSource;
  rewards: {
    coins: number;
    cards: CardReward[];
  };
  profile: ProfileRecord;
  cardProgress: Record<string, { level: number; copies: number }>;
  resetAt: number;
}

export function publicChest(chest: ChestRecord): PublicChest {
  return {
    id: chest.id,
    slot: chest.slot,
    tier: chest.tier,
    source: chest.source,
    createdAt: chest.createdAt,
  };
}

/**
 * Called after a ranked 1v1 win. Counts only the first four wins of the day,
 * gives each one a 50% chance, and never pushes a fifth chest into the four slots.
 */
async function maybeDropChestUnlocked(
  repo: Repo,
  config: ServerConfig,
  userId: number
): Promise<ChestRecord | null> {
  const now = config.now();
  const day = moscowDay(now);
  const existing = await repo.listChests(userId);
  if (existing.length >= 4) return null;

  const wins = await repo.recordChestWin(userId, day);
  if (wins > 4) return null;
  if (config.rng() >= 0.5) return null;

  const tier = pickChestTier(config.rng);
  const bundle = rollChestRewards(tier, config.rng);
  const used = new Set(existing.map((chest) => chest.slot));
  const slot = [0, 1, 2, 3].find((candidate) => !used.has(candidate));
  if (slot === undefined) return null;

  const id = await repo.createChest(userId, {
    slot,
    tier,
    source: 'win',
    rewards: bundle,
    now,
  });
  await repo.markChestDrop(userId, day);
  return repo.getChest(userId, id);
}

/** Opens a chest that belongs to the player. Rewards were rolled at drop time. */
async function openChestUnlocked(
  repo: Repo,
  userId: number,
  chestId: number,
  now: number
): Promise<ChestOpenResult> {
  const result = await repo.openChestAtomic(userId, chestId, now);
  if (!result.ok) {
    if (result.reason === 'not_found') throw new HttpError(404, 'chest_not_found', 'Сундук не найден');
    throw new HttpError(409, 'chest_already_opened', 'Сундук уже открыт');
  }
  return {
    chest: publicChest(result.chest),
    tier: result.chest.tier,
    source: result.chest.source,
    rewards: { coins: result.chest.rewards.coins, cards: result.cards },
    profile: result.profile,
    cardProgress: await repo.getCardProgress(userId),
    resetAt: nextMoscowMidnight(now),
  };
}

/** Buys one tier in the shop and puts it into a free slot. */
async function buyShopChestUnlocked(
  repo: Repo,
  config: ServerConfig,
  userId: number,
  tier: ChestTier
): Promise<ChestBuyResult> {
  const now = config.now();
  const day = moscowDay(now);
  const price = CHEST_SHOP_PRICES[tier];
  const bundle = rollChestRewards(tier, config.rng);
  const result = await repo.buyChestAtomic(userId, { tier, price, day, rewards: bundle, now });
  if (!result.ok) {
    if (result.reason === 'already_bought') {
      throw new HttpError(409, 'chest_already_bought_today', 'Этот сундук уже куплен сегодня');
    }
    if (result.reason === 'slots_full') {
      throw new HttpError(409, 'chest_slots_full', 'Все слоты сундуков заняты');
    }
    throw new HttpError(400, 'not_enough_coins', 'Недостаточно монет');
  }
  return {
    chest: publicChest(result.chest),
    coins: result.coins,
    profile: result.profile,
    freeChestSlots: result.freeSlots,
    resetAt: nextMoscowMidnight(now),
  };
}

/** The shop's one free common chest per Moscow day. */
async function claimDailyChestUnlocked(
  repo: Repo,
  config: ServerConfig,
  userId: number
): Promise<ChestOpenResult> {
  const now = config.now();
  const day = moscowDay(now);
  const bundle = rollChestRewards('common', config.rng);
  const result = await repo.claimDailyChestAtomic(userId, day, bundle, now);
  if (!result.ok) throw new HttpError(409, 'daily_chest_claimed', 'Бонусный сундук уже открыт сегодня');
  return {
    chest: null,
    tier: 'common',
    source: 'daily',
    rewards: { coins: bundle.coins, cards: result.cards },
    profile: result.profile,
    cardProgress: await repo.getCardProgress(userId),
    resetAt: nextMoscowMidnight(now),
  };
}

// Public entry points serialize all economy mutations for one user. The
// unlocked functions above remain private so no caller can bypass the lock.
export async function maybeDropChest(
  repo: Repo,
  config: ServerConfig,
  userId: number
): Promise<ChestRecord | null> {
  return userLocks.run(String(userId), () => maybeDropChestUnlocked(repo, config, userId));
}

export async function openChest(
  repo: Repo,
  userId: number,
  chestId: number,
  now: number
): Promise<ChestOpenResult> {
  return userLocks.run(String(userId), () => openChestUnlocked(repo, userId, chestId, now));
}

export async function buyShopChest(
  repo: Repo,
  config: ServerConfig,
  userId: number,
  tier: ChestTier
): Promise<ChestBuyResult> {
  return userLocks.run(String(userId), () => buyShopChestUnlocked(repo, config, userId, tier));
}

export async function claimDailyChest(
  repo: Repo,
  config: ServerConfig,
  userId: number
): Promise<ChestOpenResult> {
  return userLocks.run(String(userId), () => claimDailyChestUnlocked(repo, config, userId));
}
