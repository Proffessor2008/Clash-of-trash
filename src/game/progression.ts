import { ARENAS, getArenaForTrophies, getMasterTier } from './arenas';
import { CARDS, CARD_ORDER, TOWER_CONFIG } from './constants';
import type {
  CardId,
  CardProgress,
  CardRarity,
  CardReward,
  Difficulty,
  MatchReward,
  ProfileState,
  Team,
  TowerSlot,
} from './types';

const PROFILE_STORAGE_KEY = 'reactor_arena_profile_v1';

export const MAX_CARD_LEVEL = 10;

// Strictly escalating card copy cost for transitions 1->2, 2->3, ..., 9->10
export const UPGRADE_COSTS: Record<CardRarity, readonly number[]> = {
  core: [2, 4, 8, 15, 25, 40, 65, 100, 150],
  rare: [2, 4, 7, 12, 20, 32, 50, 75, 115],
  epic: [1, 2, 4, 8, 14, 22, 35, 55, 85],
};

function createDefaultCards(): Record<CardId, CardProgress> {
  const map = {} as Record<CardId, CardProgress>;
  for (const id of CARD_ORDER) {
    map[id] = { level: 1, copies: 0 };
  }
  return map;
}

export function createDefaultProfile(): ProfileState {
  return {
    coins: 0,
    trophies: 0,
    bestTrophies: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    streak: 0,
    cards: createDefaultCards(),
    claimedMilestones: [],
  };
}

export function cloneProfile(profile: ProfileState): ProfileState {
  const cards = {} as Record<CardId, CardProgress>;
  for (const id of CARD_ORDER) {
    cards[id] = { ...profile.cards[id] };
  }
  return {
    ...profile,
    cards,
    claimedMilestones: [...profile.claimedMilestones],
  };
}

export function loadProfile(): ProfileState {
  const base = createDefaultProfile();
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<ProfileState>;
    const trophies =
      typeof parsed.trophies === 'number' && Number.isFinite(parsed.trophies)
        ? Math.max(0, Math.floor(parsed.trophies))
        : 0;
    const bestTrophies =
      typeof parsed.bestTrophies === 'number' && Number.isFinite(parsed.bestTrophies)
        ? Math.max(trophies, Math.floor(parsed.bestTrophies))
        : trophies;

    const cards = createDefaultCards();
    if (parsed.cards && typeof parsed.cards === 'object') {
      for (const id of CARD_ORDER) {
        const entry = (parsed.cards as Record<string, Partial<CardProgress>>)[id];
        if (!entry) continue;
        const level =
          typeof entry.level === 'number' && Number.isFinite(entry.level)
            ? Math.max(1, Math.min(MAX_CARD_LEVEL, Math.floor(entry.level)))
            : 1;
        const copies =
          typeof entry.copies === 'number' && Number.isFinite(entry.copies)
            ? Math.max(0, Math.floor(entry.copies))
            : 0;
        cards[id] = { level, copies };
      }
    }

    const claimedMilestones = Array.isArray(parsed.claimedMilestones)
      ? Array.from(
          new Set(
            parsed.claimedMilestones.filter(
              (n): n is number =>
                typeof n === 'number' && Number.isInteger(n) && n >= 1 && n < ARENAS.length
            )
          )
        )
      : [];

    return {
      coins:
        typeof parsed.coins === 'number' && Number.isFinite(parsed.coins)
          ? Math.max(0, Math.floor(parsed.coins))
          : 0,
      trophies,
      bestTrophies,
      wins: typeof parsed.wins === 'number' ? Math.max(0, Math.floor(parsed.wins)) : 0,
      losses: typeof parsed.losses === 'number' ? Math.max(0, Math.floor(parsed.losses)) : 0,
      draws: typeof parsed.draws === 'number' ? Math.max(0, Math.floor(parsed.draws)) : 0,
      streak: typeof parsed.streak === 'number' ? Math.max(0, Math.floor(parsed.streak)) : 0,
      cards,
      claimedMilestones,
    };
  } catch {
    return base;
  }
}

export function saveProfile(profile: ProfileState): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota/privacy restrictions
  }
}

export function getRequiredCopies(cardId: CardId, level: number): number | null {
  if (level >= MAX_CARD_LEVEL) return null;
  const table = UPGRADE_COSTS[CARDS[cardId].rarity];
  return table[Math.max(0, Math.min(table.length - 1, level - 1))];
}

export function getUpgradeCoinCost(cardId: CardId, level: number): number {
  const rarity = CARDS[cardId].rarity;
  const base = rarity === 'epic' ? 180 : rarity === 'rare' ? 120 : 80;
  return Math.round((base * Math.max(1, level)) / 10) * 10;
}

/** Arena multiplier for coins earned per battle. */
export function getCoinMultiplier(trophies: number): number {
  return 1 + getArenaForTrophies(trophies).index * 0.42;
}

export function canUpgradeCard(profile: ProfileState, cardId: CardId): boolean {
  const prog = profile.cards[cardId];
  const req = getRequiredCopies(cardId, prog.level);
  return req !== null && prog.copies >= req && profile.coins >= getUpgradeCoinCost(cardId, prog.level);
}

export function countUpgradableCards(profile: ProfileState): number {
  let total = 0;
  for (const id of CARD_ORDER) {
    if (canUpgradeCard(profile, id)) total++;
  }
  return total;
}

export function getClaimableMilestones(profile: ProfileState): number[] {
  const list: number[] = [];
  for (const arena of ARENAS) {
    if (
      arena.index >= 1 &&
      profile.bestTrophies >= arena.minTrophies &&
      !profile.claimedMilestones.includes(arena.index)
    ) {
      list.push(arena.index);
    }
  }
  return list;
}

/**
 * Card progression follows the Clash Royale contract: every level adds exactly +10% HP and
 * +10% damage. Keeping the multiplier identical for both stats preserves every breakpoint at
 * equal levels, which is what the balance audit verifies in tools/sim/balance-audit.ts.
 */
export function getStatMultiplier(level: number): number {
  return Math.pow(1.1, Math.max(0, level - 1));
}

export interface ScaledCardStats {
  hp?: number;
  damage?: number;
  duration?: number;
  freezeDuration?: number;
  towerFreezeDuration?: number;
  stunDuration?: number;
}

export function getScaledCardStats(cardId: CardId, level: number): ScaledCardStats {
  const def = CARDS[cardId];
  const lvl = Math.max(1, Math.min(MAX_CARD_LEVEL, level));
  const mult = getStatMultiplier(lvl);
  const delta = lvl - 1;
  return {
    hp: def.hp !== undefined ? Math.round(def.hp * mult) : undefined,
    damage: def.damage !== undefined ? Math.round(def.damage * mult) : undefined,
    duration:
      def.id === 'haste' && def.duration !== undefined
        ? Number((def.duration + delta * 0.2).toFixed(1))
        : def.duration,
    freezeDuration:
      def.freezeDuration !== undefined
        ? Number((def.freezeDuration + delta * 0.12).toFixed(2))
        : undefined,
    towerFreezeDuration:
      def.towerFreezeDuration !== undefined
        ? Number((def.towerFreezeDuration + delta * 0.08).toFixed(2))
        : undefined,
    // Glitch stun grows by +0.015 s per card level (0.7 s at level 1, 0.835 s at level 10).
    stunDuration:
      def.stunDuration !== undefined
        ? Number((def.stunDuration + delta * 0.015).toFixed(3))
        : undefined,
  };
}

export function getScaledTowerStats(slot: TowerSlot, level: number): { maxHp: number; damage: number } {
  const cfg = slot === 'citadel' ? TOWER_CONFIG.citadel : TOWER_CONFIG.lane;
  const mult = Math.pow(1.07, Math.max(0, level - 1));
  return {
    maxHp: Math.round(cfg.maxHp * mult),
    damage: Math.round(cfg.damage * mult),
  };
}

export function getUniformCardLevels(level: number): Record<CardId, number> {
  const lvl = Math.max(1, Math.min(MAX_CARD_LEVEL, level));
  const map = {} as Record<CardId, number>;
  for (const id of CARD_ORDER) map[id] = lvl;
  return map;
}

export function getProfileCardLevels(profile: ProfileState): Record<CardId, number> {
  const map = {} as Record<CardId, number>;
  for (const id of CARD_ORDER) map[id] = profile.cards[id].level;
  return map;
}

/** Tower level grows by one for every arena (and master tier). */
export function getTowerLevelForTrophies(trophies: number): number {
  const arena = getArenaForTrophies(trophies);
  const master = getMasterTier(trophies);
  return Math.max(1, Math.min(MAX_CARD_LEVEL, arena.index + 1 + master));
}

export function getDeckTowerLevel(deck: CardId[], profile: ProfileState): number {
  if (deck.length === 0) return 1;
  const sum = deck.reduce((acc, id) => acc + (profile.cards[id]?.level ?? 1), 0);
  return Math.max(1, Math.min(MAX_CARD_LEVEL, Math.round(sum / deck.length)));
}

export function getBotLevelForTrophies(trophies: number): number {
  const arena = getArenaForTrophies(trophies);
  const master = getMasterTier(trophies);
  return Math.max(1, Math.min(MAX_CARD_LEVEL, arena.botLevel + master));
}

export function applyCardUpgrade(profile: ProfileState, cardId: CardId): boolean {
  const prog = profile.cards[cardId];
  const req = getRequiredCopies(cardId, prog.level);
  if (req === null || prog.copies < req) return false;
  const cost = getUpgradeCoinCost(cardId, prog.level);
  if (profile.coins < cost) return false;
  profile.coins -= cost;
  prog.copies -= req;
  prog.level += 1;
  saveProfile(profile);
  return true;
}

function pickWeightedCard(
  excluded: Set<CardId>,
  activeDeck: Set<CardId>,
  allowedRarities?: CardRarity[]
): CardId {
  const candidates = CARD_ORDER.filter(
    (id) => !excluded.has(id) && (!allowedRarities || allowedRarities.includes(CARDS[id].rarity))
  );
  if (candidates.length === 0) {
    return CARD_ORDER[Math.floor(Math.random() * CARD_ORDER.length)];
  }
  const weights = candidates.map((id) => {
    const r = CARDS[id].rarity;
    const base = r === 'core' ? 1.55 : r === 'rare' ? 1.1 : 0.65;
    return activeDeck.has(id) ? base * 1.65 : base;
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  let roll = Math.random() * sum;
  for (let i = 0; i < candidates.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

function rollCardDrops(
  profile: ProfileState,
  activeDeck: CardId[],
  slotCount: number,
  basePower: number,
  guaranteedEpic: boolean
): CardReward[] {
  const deckSet = new Set(activeDeck);
  const picked = new Set<CardId>();
  const rewards: CardReward[] = [];

  for (let i = 0; i < slotCount; i++) {
    const forceEpic = guaranteedEpic && i === slotCount - 1;
    const id = pickWeightedCard(picked, deckSet, forceEpic ? ['epic'] : undefined);
    picked.add(id);
    const r = CARDS[id].rarity;
    const rarityScale = r === 'core' ? 1.0 : r === 'rare' ? 0.78 : 0.48;
    const raw = basePower * rarityScale * (0.85 + Math.random() * 0.38);
    const amount = Math.max(1, Math.round(raw));

    profile.cards[id].copies += amount;
    rewards.push({
      cardId: id,
      amount,
      canUpgradeNow: canUpgradeCard(profile, id),
    });
  }

  return rewards;
}

export function settleRankedMatch(
  profile: ProfileState,
  winner: Team | 'draw',
  difficulty: Difficulty,
  blueCrowns: number,
  activeDeck: CardId[]
): MatchReward {
  const prevTrophies = profile.trophies;
  const prevArena = getArenaForTrophies(prevTrophies);
  const prevBest = profile.bestTrophies;

  let trophyDelta = 0;
  let streakBonus = 0;

  if (winner === 'blue') {
    profile.wins += 1;
    profile.streak += 1;
    const baseWin = difficulty === 'tactician' ? 36 : 28;
    streakBonus = profile.streak >= 2 ? Math.min(8, (profile.streak - 1) * 4) : 0;
    trophyDelta = baseWin + streakBonus;
  } else if (winner === 'red') {
    profile.losses += 1;
    profile.streak = 0;
    const earlyShield = prevTrophies < 150;
    trophyDelta =
      difficulty === 'tactician'
        ? earlyShield
          ? -10
          : -16
        : earlyShield
          ? -12
          : -18;
    if (prevTrophies + trophyDelta < 0) {
      trophyDelta = -prevTrophies;
    }
  } else {
    profile.draws += 1;
    trophyDelta = 0;
  }

  const newTrophies = Math.max(0, prevTrophies + trophyDelta);
  profile.trophies = newTrophies;
  if (newTrophies > profile.bestTrophies) {
    profile.bestTrophies = newTrophies;
  }

  const newArena = getArenaForTrophies(newTrophies);
  const arenaChanged: MatchReward['arenaChanged'] =
    newArena.index > prevArena.index
      ? 'up'
      : newArena.index < prevArena.index
        ? 'down'
        : 'none';

  let unlockedMilestone: number | null = null;
  if (
    newArena.index >= 1 &&
    prevBest < newArena.minTrophies &&
    !profile.claimedMilestones.includes(newArena.index)
  ) {
    unlockedMilestone = newArena.index;
  }

  const arenaFactor = 1 + prevArena.index * 0.42;
  const diffBonus = difficulty === 'tactician' ? 1.18 : 1.0;
  const crownBonus = blueCrowns * 0.42;

  const coinsBase = winner === 'blue' ? 55 : winner === 'draw' ? 30 : 15;
  const coins = Math.round(coinsBase * arenaFactor * diffBonus);
  profile.coins += coins;

  const cards =
    winner === 'blue'
      ? rollCardDrops(
          profile,
          activeDeck,
          3,
          (2.4 + crownBonus) * arenaFactor * diffBonus,
          blueCrowns >= 3 || prevArena.index >= 3
        )
      : winner === 'draw'
        ? rollCardDrops(profile, activeDeck, 2, (1.8 + crownBonus) * arenaFactor, false)
        : rollCardDrops(profile, activeDeck, 2, (1.25 + crownBonus) * arenaFactor, false);

  saveProfile(profile);

  return {
    trophyDelta,
    coins,
    streakBonus,
    previousTrophies: prevTrophies,
    newTrophies,
    previousArenaIndex: prevArena.index,
    newArenaIndex: newArena.index,
    arenaChanged,
    unlockedMilestone,
    cards,
    ranked: true,
  };
}

export function getMilestonePreviewLabel(arenaIndex: number): string {
  const approx = Math.round((4 + arenaIndex * 3.2) * 3);
  return `~${approx} карт · Эпик`;
}

export function claimArenaMilestone(
  profile: ProfileState,
  arenaIndex: number,
  activeDeck: CardId[]
): CardReward[] | null {
  const arena = ARENAS[arenaIndex];
  if (!arena || arenaIndex < 1) return null;
  if (profile.bestTrophies < arena.minTrophies) return null;
  if (profile.claimedMilestones.includes(arenaIndex)) return null;

  profile.claimedMilestones.push(arenaIndex);
  const rewards = rollCardDrops(profile, activeDeck, 4, 3.6 + arenaIndex * 2.1, true);
  saveProfile(profile);
  return rewards;
}
