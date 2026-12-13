import type { CardId, Difficulty, Team, WinCondition } from './types';
import { BASE_ENERGY_RATE, MAX_ENERGY, START_ENERGY, MATCH_DURATION, DOUBLE_ENERGY_TIME } from './constants';

/** Rules that can be changed per training session (and reused by future modes). */
export interface MatchRules {
  durationSec: number;
  timeLimit: boolean;
  winCondition: WinCondition;
  energyRatePerSec: number;
  startEnergy: number;
  maxEnergy: number;
  /** Seconds before the end when x2 energy starts; null disables it, 0 means immediately. */
  doubleEnergyAtSec: number | null;
  infiniteEnergy: boolean;
  gameSpeed: number;
}

export const DEFAULT_MATCH_RULES: MatchRules = {
  durationSec: MATCH_DURATION,
  timeLimit: true,
  winCondition: 'citadel',
  energyRatePerSec: BASE_ENERGY_RATE,
  startEnergy: START_ENERGY,
  maxEnergy: MAX_ENERGY,
  doubleEnergyAtSec: DOUBLE_ENERGY_TIME,
  infiniteEnergy: false,
  gameSpeed: 1,
};

export interface TrainingOptions {
  rules: MatchRules;
  /** 'profile' uses the account card levels; a number forces a uniform level. */
  playerCardLevel: number | 'profile';
  aiCardLevel: number;
  playerTowerLevel: number;
  aiTowerLevel: number;
  playerDeck: CardId[];
  aiDeck: CardId[];
  difficulty: Difficulty;
  aiEnabled: boolean;
  aiFrozen: boolean;
}

export const DEFAULT_TRAINING_OPTIONS: TrainingOptions = {
  rules: {
    ...DEFAULT_MATCH_RULES,
    durationSec: 180,
  },
  playerCardLevel: 'profile',
  aiCardLevel: 5,
  playerTowerLevel: 5,
  aiTowerLevel: 5,
  playerDeck: [],
  aiDeck: [],
  difficulty: 'normal',
  aiEnabled: true,
  aiFrozen: false,
};

export const TRAINING_TIME_PRESETS = [60, 120, 180, 300, 600] as const;
export const TRAINING_ENERGY_MULTIPLIERS = [0.5, 1, 2, 3, 5] as const;
export const TRAINING_MAX_ENERGY_PRESETS = [10, 20, 99] as const;

export function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

/** Validates a deserialized/localStorage training config. */
export function sanitizeTrainingOptions(input: unknown, fallback: TrainingOptions): TrainingOptions {
  if (!input || typeof input !== 'object') return fallback;
  const raw = input as Partial<TrainingOptions>;
  const rawRules = (raw.rules ?? {}) as Partial<MatchRules>;
  const timeLimit = rawRules.timeLimit !== false;
  const durationSec = clampNumber(Number(rawRules.durationSec), 30, 3600, fallback.rules.durationSec);
  const winCondition: WinCondition =
    rawRules.winCondition === 'crowns' || rawRules.winCondition === 'none' ? rawRules.winCondition : 'citadel';
  const energyRatePerSec = clampNumber(
    Number(rawRules.energyRatePerSec),
    0.1,
    2,
    fallback.rules.energyRatePerSec
  );
  const startEnergy = clampNumber(Number(rawRules.startEnergy), 0, 10, fallback.rules.startEnergy);
  const maxEnergy = [10, 20, 99].includes(Number(rawRules.maxEnergy))
    ? Number(rawRules.maxEnergy)
    : fallback.rules.maxEnergy;
  const doubleRaw = rawRules.doubleEnergyAtSec;
  const doubleEnergyAtSec =
    doubleRaw === null || doubleRaw === undefined
      ? null
      : clampNumber(Number(doubleRaw), 0, 3600, fallback.rules.doubleEnergyAtSec ?? 60);
  const gameSpeed = clampNumber(Number(rawRules.gameSpeed), 0.5, 5, 1);
  const playerDeck = Array.isArray(raw.playerDeck) ? (raw.playerDeck as CardId[]) : fallback.playerDeck;
  const aiDeck = Array.isArray(raw.aiDeck) ? (raw.aiDeck as CardId[]) : fallback.aiDeck;
  return {
    rules: {
      durationSec,
      timeLimit,
      winCondition,
      energyRatePerSec,
      startEnergy,
      maxEnergy,
      doubleEnergyAtSec,
      infiniteEnergy: rawRules.infiniteEnergy === true,
      gameSpeed,
    },
    playerCardLevel:
      raw.playerCardLevel === 'profile'
        ? 'profile'
        : clampNumber(Number(raw.playerCardLevel), 1, 10, 5),
    aiCardLevel: clampNumber(Number(raw.aiCardLevel), 1, 10, fallback.aiCardLevel),
    playerTowerLevel: clampNumber(Number(raw.playerTowerLevel), 1, 10, fallback.playerTowerLevel),
    aiTowerLevel: clampNumber(Number(raw.aiTowerLevel), 1, 10, fallback.aiTowerLevel),
    playerDeck,
    aiDeck,
    difficulty: raw.difficulty === 'tactician' ? 'tactician' : 'normal',
    aiEnabled: raw.aiEnabled !== false,
    aiFrozen: raw.aiFrozen === true,
  };
}

export type TeamSeat = { team: Team; seat: 0 | 1 };
