import { CARDS, CARD_ORDER } from './constants';
import { canUpgradeCard } from './progression';
import type { CardId, CardRarity, CardReward, ProfileState } from './types';

export type ChestTier = 'common' | 'rare' | 'epic';
export type ChestSource = 'win' | 'daily' | 'shop';

/** Coin prices for the three chest offers in the shop. */
export const CHEST_SHOP_PRICES: Record<ChestTier, number> = {
  common: 300,
  rare: 750,
  epic: 1500,
};

/** One purchase of each tier per Moscow day. */
export const CHEST_SHOP_DAILY_LIMIT = 1;

export interface ChestTierDef {
  id: ChestTier;
  /** Player-facing name in the cyber-fantasy style of the game. */
  name: string;
  subtitle: string;
  accent: string;
  accentSoft: string;
  glow: string;
  /** Relative chance for a ranked-win drop to roll this tier. */
  dropWeight: number;
  /** [amount, weight] pairs. */
  coinTable: ReadonlyArray<readonly [number, number]>;
  cardCountTable: ReadonlyArray<readonly [number, number]>;
  copiesTable: ReadonlyArray<readonly [number, number]>;
  rarityWeights: Record<CardRarity, number>;
  /** At least one epic card in the bundle. */
  guaranteedEpic: boolean;
}

export const CHEST_TIERS: Record<ChestTier, ChestTierDef> = {
  common: {
    id: 'common',
    name: 'Контейнер',
    subtitle: 'Обычный сундук',
    accent: '#38bdf8',
    accentSoft: '#bae6fd',
    glow: 'rgba(56, 189, 248, 0.55)',
    dropWeight: 60,
    coinTable: [
      [25, 55],
      [45, 30],
      [75, 15],
    ],
    cardCountTable: [
      [1, 70],
      [2, 30],
    ],
    copiesTable: [
      [2, 60],
      [3, 30],
      [4, 10],
    ],
    rarityWeights: { core: 75, rare: 23, epic: 2 },
    guaranteedEpic: false,
  },
  rare: {
    id: 'rare',
    name: 'Кибер-сундук',
    subtitle: 'Редкий сундук',
    accent: '#e879f9',
    accentSoft: '#f5d0fe',
    glow: 'rgba(232, 121, 249, 0.55)',
    dropWeight: 30,
    coinTable: [
      [60, 50],
      [100, 35],
      [150, 15],
    ],
    cardCountTable: [
      [2, 60],
      [3, 40],
    ],
    copiesTable: [
      [4, 55],
      [6, 30],
      [8, 15],
    ],
    rarityWeights: { core: 45, rare: 45, epic: 10 },
    guaranteedEpic: false,
  },
  epic: {
    id: 'epic',
    name: 'Реакторный сундук',
    subtitle: 'Эпический сундук',
    accent: '#fbbf24',
    accentSoft: '#fef3c7',
    glow: 'rgba(251, 191, 36, 0.6)',
    dropWeight: 10,
    coinTable: [
      [150, 45],
      [240, 35],
      [380, 20],
    ],
    cardCountTable: [
      [3, 55],
      [4, 45],
    ],
    copiesTable: [
      [6, 50],
      [9, 30],
      [12, 20],
    ],
    rarityWeights: { core: 15, rare: 50, epic: 35 },
    guaranteedEpic: true,
  },
};

export const CHEST_TIER_LIST: ChestTier[] = ['common', 'rare', 'epic'];

export interface ChestRewardBundle {
  coins: number;
  cards: Array<{ cardId: CardId; amount: number }>;
}

export interface ChestRewards {
  coins: number;
  cards: CardReward[];
}

type Weighted<T> = readonly [T, number];

function pickWeighted<T>(table: ReadonlyArray<Weighted<T>>, rng: () => number): T {
  const total = table.reduce((sum, entry) => sum + Math.max(0, entry[1]), 0);
  if (total <= 0) return table[0][0];
  let roll = rng() * total;
  for (const [value, weight] of table) {
    roll -= Math.max(0, weight);
    if (roll <= 0) return value;
  }
  return table[table.length - 1][0];
}

function pickCard(rarity: CardRarity, picked: Set<CardId>, rng: () => number): CardId {
  const matching = CARD_ORDER.filter((id) => CARDS[id].rarity === rarity && !picked.has(id));
  const pool = matching.length > 0 ? matching : CARD_ORDER.filter((id) => !picked.has(id));
  if (pool.length === 0) return CARD_ORDER[0];
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
}

function rollRarity(def: ChestTierDef, rng: () => number): CardRarity {
  return pickWeighted(
    [
      ['core', def.rarityWeights.core],
      ['rare', def.rarityWeights.rare],
      ['epic', def.rarityWeights.epic],
    ] as const,
    rng
  );
}

/** Rolls a chest's contents. Pure: the caller applies the bundle to a profile. */
export function rollChestRewards(tier: ChestTier, rng: () => number = Math.random): ChestRewardBundle {
  const def = CHEST_TIERS[tier];
  const coins = pickWeighted(def.coinTable, rng);
  const count = pickWeighted(def.cardCountTable, rng);
  const picked = new Set<CardId>();
  const cards: ChestRewardBundle['cards'] = [];

  for (let index = 0; index < count; index += 1) {
    const isLast = index === count - 1;
    const hasEpic = cards.some((entry) => CARDS[entry.cardId].rarity === 'epic');
    const rarity = def.guaranteedEpic && isLast && !hasEpic ? 'epic' : rollRarity(def, rng);
    const cardId = pickCard(rarity, picked, rng);
    picked.add(cardId);
    cards.push({ cardId, amount: pickWeighted(def.copiesTable, rng) });
  }

  return { coins, cards };
}

/** Picks the tier of a chest dropped for a ranked win. */
export function pickChestTier(rng: () => number = Math.random): ChestTier {
  return pickWeighted(
    CHEST_TIER_LIST.map((tier) => [tier, CHEST_TIERS[tier].dropWeight] as const),
    rng
  );
}

/** Adds coins and card copies, returning the same shape the game-over screen uses. */
export function applyChestRewards(profile: ProfileState, bundle: ChestRewardBundle): CardReward[] {
  profile.coins += bundle.coins;
  const rewards: CardReward[] = [];
  for (const entry of bundle.cards) {
    const progress = profile.cards[entry.cardId];
    if (!progress) continue;
    progress.copies += entry.amount;
    rewards.push({
      cardId: entry.cardId,
      amount: entry.amount,
      canUpgradeNow: canUpgradeCard(profile, entry.cardId),
    });
  }
  return rewards;
}
