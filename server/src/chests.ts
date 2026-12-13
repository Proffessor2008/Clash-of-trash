import type { CardReward } from '../../src/game/types';
import {
  applyChestRewards,
  CHEST_SHOP_PRICES,
  pickChestTier,
  rollChestRewards,
  type ChestRewardBundle,
  type ChestSource,
  type ChestTier,
} from '../../src/game/chests';
import type { ServerConfig } from './config';
import { moscowDay, nextMoscowMidnight } from './daily';
import type { ChestRecord, ProfileRecord } from './db';
import { HttpError } from './http';
import { loadProfileState, persistProfileState } from './rewards';
import type { DataStore as Repo } from './store';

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

/** Applies a bundle to the account and returns the cards with fresh upgrade badges. */
async function grantBundle(repo: Repo, userId: number, bundle: ChestRewardBundle): Promise<CardReward[]> {
  const profile = await loadProfileState(repo, userId);
  const cards = applyChestRewards(profile, bundle);
  await persistProfileState(repo, userId, profile);
  return cards;
}

/**
 * Called after a ranked 1v1 win. Counts only the first four wins of the day,
 * gives each one a 50% chance, and never pushes a fifth chest into the four slots.
 */
export async function maybeDropChest(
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
export async function openChest(
  repo: Repo,
  userId: number,
  chestId: number,
  now: number
): Promise<ChestOpenResult> {
  const chest = await repo.getChest(userId, chestId);
  if (!chest) throw new HttpError(404, 'chest_not_found', 'Сундук не найден');
  if (chest.openedAt !== null) throw new HttpError(409, 'chest_already_opened', 'Сундук уже открыт');

  // Claim the row first: two tabs cannot open the same chest twice.
  const claimed = await repo.markChestOpened(userId, chestId, now);
  if (!claimed) throw new HttpError(409, 'chest_already_opened', 'Сундук уже открыт');

  const cards = await grantBundle(repo, userId, chest.rewards);
  return {
    chest: publicChest({ ...chest, openedAt: now }),
    tier: chest.tier,
    source: chest.source,
    rewards: { coins: chest.rewards.coins, cards },
    profile: await repo.getProfile(userId),
    cardProgress: await repo.getCardProgress(userId),
    resetAt: nextMoscowMidnight(now),
  };
}

/** Buys one tier in the shop and puts it into a free slot. */
export async function buyShopChest(
  repo: Repo,
  config: ServerConfig,
  userId: number,
  tier: ChestTier
): Promise<ChestBuyResult> {
  const now = config.now();
  const day = moscowDay(now);
  const purchases = await repo.getChestShopPurchases(userId, day);
  if (purchases.includes(tier)) {
    throw new HttpError(409, 'chest_already_bought_today', 'Этот сундук уже куплен сегодня');
  }

  const existing = await repo.listChests(userId);
  if (existing.length >= 4) {
    throw new HttpError(409, 'chest_slots_full', 'Все слоты сундуков заняты');
  }

  const price = CHEST_SHOP_PRICES[tier];
  const profile = await loadProfileState(repo, userId);
  if (profile.coins < price) {
    throw new HttpError(400, 'not_enough_coins', 'Недостаточно монет');
  }

  const bundle = rollChestRewards(tier, config.rng);
  const used = new Set(existing.map((chest) => chest.slot));
  const slot = [0, 1, 2, 3].find((candidate) => !used.has(candidate));
  if (slot === undefined) {
    throw new HttpError(409, 'chest_slots_full', 'Все слоты сундуков заняты');
  }

  // Take the coins first; if the insert fails, refund and surface the error.
  profile.coins -= price;
  await persistProfileState(repo, userId, profile);
  let created: ChestRecord | null = null;
  try {
    const id = await repo.createChest(userId, { slot, tier, source: 'shop', rewards: bundle, now });
    created = await repo.getChest(userId, id);
  } catch (error) {
    profile.coins += price;
    await persistProfileState(repo, userId, profile);
    throw error;
  }
  if (!created) {
    profile.coins += price;
    await persistProfileState(repo, userId, profile);
    throw new HttpError(500, 'chest_create_failed', 'Не удалось создать сундук');
  }

  await repo.saveChestShopPurchase(userId, day, tier, now);
  return {
    chest: publicChest(created),
    coins: profile.coins,
    profile: await repo.getProfile(userId),
    freeChestSlots: Math.max(0, 4 - existing.length - 1),
    resetAt: nextMoscowMidnight(now),
  };
}

/** The shop's one free common chest per Moscow day. */
export async function claimDailyChest(
  repo: Repo,
  config: ServerConfig,
  userId: number
): Promise<ChestOpenResult> {
  const now = config.now();
  const day = moscowDay(now);
  const claimed = await repo.claimChestBonus(userId, day, now);
  if (!claimed) throw new HttpError(409, 'daily_chest_claimed', 'Бонусный сундук уже открыт сегодня');

  const bundle = rollChestRewards('common', config.rng);
  const cards = await grantBundle(repo, userId, bundle);
  return {
    chest: null,
    tier: 'common',
    source: 'daily',
    rewards: { coins: bundle.coins, cards },
    profile: await repo.getProfile(userId),
    cardProgress: await repo.getCardProgress(userId),
    resetAt: nextMoscowMidnight(now),
  };
}
