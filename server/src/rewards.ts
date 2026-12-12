import { CARD_ORDER } from '../../src/game/constants';
import { settleRankedMatch } from '../../src/game/progression';
import type { CardId, Difficulty, MatchReward, ProfileState, Team } from '../../src/game/types';
import type { DataStore } from './store';

/** Builds the same profile shape the engine and progression helpers expect. */
export async function loadProfileState(repo: DataStore, userId: number): Promise<ProfileState> {
  const profile = await repo.getProfile(userId);
  const progress = await repo.getCardProgress(userId);
  const cards = {} as ProfileState['cards'];
  for (const id of CARD_ORDER) {
    cards[id as CardId] = progress[id] ?? { level: 1, copies: 0 };
  }
  return {
    coins: profile.coins,
    trophies: profile.trophies,
    bestTrophies: profile.best_trophies,
    wins: profile.wins,
    losses: profile.losses,
    draws: profile.draws,
    streak: profile.streak,
    cards,
    claimedMilestones: await repo.getClaimedMilestones(userId),
  };
}

/** Writes the mutated profile back: trophies, win record and card duplicates/levels. */
export async function persistProfileState(repo: DataStore, userId: number, profile: ProfileState): Promise<void> {
  await repo.saveProfileState(userId, {
    coins: profile.coins,
    trophies: profile.trophies,
    bestTrophies: profile.bestTrophies,
    wins: profile.wins,
    losses: profile.losses,
    draws: profile.draws,
    streak: profile.streak,
  });
  await repo.saveCardProgress(userId, profile.cards);
  await repo.saveClaimedMilestones(userId, profile.claimedMilestones);
}

export interface BotResultInput {
  winner: Team | 'draw';
  difficulty: Difficulty;
  blueCrowns: number;
  activeDeck: CardId[];
}

/**
 * Ranks a bot match with the exact same rules the offline game uses,
 * then persists the result. The client plays the match locally; the server owns the reward.
 */
export async function settleBotMatch(
  repo: DataStore,
  userId: number,
  input: BotResultInput
): Promise<{ reward: MatchReward; profile: ProfileState }> {
  const profile = await loadProfileState(repo, userId);
  const reward = settleRankedMatch(profile, input.winner, input.difficulty, input.blueCrowns, input.activeDeck);
  await persistProfileState(repo, userId, profile);
  return { reward, profile };
}
