import type {
  BuyChestAtomicInput,
  BuyChestAtomicResult,
  ChestDailyRecord,
  ChestRecord,
  ClaimDailyChestAtomicResult,
  CreateChestInput,
  DeckRecord,
  FriendEntry,
  InviteRecord,
  LeaderboardRecord,
  MatchRecord,
  OpenChestAtomicResult,
  ProfileRecord,
  PublicUserRecord,
  Repo,
  UserRecord,
  UserWithSecret,
} from './db';
import type { CardId, ProfileState } from '../../src/game/types';
import type { ChestRewardBundle, ChestTier } from '../../src/game/chests';
import type { FriendlyMode } from '../../src/game/friendlyModes';
import type { ServerConfig } from './config';
import type {
  AdminDatabaseStats,
  AdminPlayer,
  AdminPlayerPatch,
  AdminPlayerSearchResult,
  AdminTableName,
} from './adminTypes';
import type {
  CardTelemetryReport,
  CardTelemetryRow,
  TelemetryMode,
  TelemetryQueryMode,
} from './telemetry';

/** Everything the API needs from persistence. Both SQLite and PostgreSQL implement it. */
export interface DataStore {
  createUser(email: string, passHash: string, nick: string, now: number): Promise<UserRecord>;
  findUserByEmail(email: string): Promise<UserWithSecret | null>;
  saveVerificationCode(userId: number, codeHash: string, expiresAt: number, sentAt: number): Promise<void>;
  markEmailVerified(userId: number): Promise<void>;
  incrementVerificationAttempts(userId: number): Promise<number>;
  findUserById(id: number): Promise<UserRecord | null>;
  getPublicUsers(ids: number[]): Promise<PublicUserRecord[]>;
  updateCosmetics(userId: number, avatar: string | null, banner: string | null): Promise<void>;
  updateNick(userId: number, nick: string): Promise<void>;
  getTokenVersion(userId: number): Promise<number>;
  bumpTokenVersion(userId: number): Promise<number>;

  getAdminPlayer(id: number): Promise<AdminPlayer | null>;
  searchAdminPlayers(query: string, limit: number, offset: number): Promise<AdminPlayerSearchResult>;
  getAdminDatabaseStats(now: number): Promise<AdminDatabaseStats>;
  updateAdminPlayer(id: number, patch: AdminPlayerPatch, now: number): Promise<AdminPlayer | null>;
  listAdminTableRows(table: AdminTableName, limit: number, offset: number): Promise<Array<Record<string, unknown>>>;

  getProfile(userId: number): Promise<ProfileRecord>;
  recordRankedResult(userId: number, outcome: 'win' | 'loss' | 'draw', trophyDelta: number): Promise<ProfileRecord>;
  getCardProgress(userId: number): Promise<Record<string, { level: number; copies: number }>>;
  getClaimedMilestones(userId: number): Promise<number[]>;
  saveClaimedMilestones(userId: number, milestones: number[]): Promise<void>;
  saveProfileState(
    userId: number,
    state: {
      coins: number;
      trophies: number;
      bestTrophies: number;
      wins: number;
      losses: number;
      draws: number;
      streak: number;
    }
  ): Promise<void>;
  saveCardProgress(userId: number, cards: Record<string, { level: number; copies: number }>): Promise<void>;
  /** Atomic read-modify-write of profile, cards and milestones under a row lock. */
  mutateProfile<T>(userId: number, mutator: (state: ProfileState) => T): Promise<T>;

  listDecks(userId: number): Promise<DeckRecord[]>;
  saveDeck(userId: number, slot: number, name: string, cards: CardId[]): Promise<DeckRecord>;
  setMainDeck(userId: number, slot: number): Promise<DeckRecord | null>;
  getMainDeck(userId: number): Promise<DeckRecord | null>;

  getLeaderboard(limit: number): Promise<LeaderboardRecord[]>;
  getLeaderboardEntry(userId: number): Promise<LeaderboardRecord | null>;

  findUserByTag(tag: string): Promise<UserRecord | null>;
  addFriendByCode(userId: number, targetId: number, now: number): Promise<'added' | 'already' | 'self'>;
  getShopClaim(userId: number, day: string): Promise<CardId[] | null>;
  saveShopClaim(userId: number, day: string, cards: CardId[], now: number): Promise<void>;
  getShopLotPurchases(userId: number, day: string): Promise<number[]>;
  saveShopLotPurchase(userId: number, day: string, slot: number): Promise<void>;

  listChests(userId: number): Promise<ChestRecord[]>;
  getChest(userId: number, id: number): Promise<ChestRecord | null>;
  createChest(userId: number, input: CreateChestInput): Promise<number>;
  markChestOpened(userId: number, id: number, now: number): Promise<boolean>;
  openChestAtomic(userId: number, chestId: number, now: number): Promise<OpenChestAtomicResult>;
  buyChestAtomic(userId: number, input: BuyChestAtomicInput): Promise<BuyChestAtomicResult>;
  claimDailyChestAtomic(
    userId: number,
    day: string,
    bundle: ChestRewardBundle,
    now: number
  ): Promise<ClaimDailyChestAtomicResult>;
  getChestDaily(userId: number, day: string): Promise<ChestDailyRecord>;
  recordChestWin(userId: number, day: string): Promise<number>;
  markChestDrop(userId: number, day: string): Promise<void>;
  claimChestBonus(userId: number, day: string, now: number): Promise<boolean>;
  getChestShopPurchases(userId: number, day: string): Promise<ChestTier[]>;
  saveChestShopPurchase(userId: number, day: string, tier: ChestTier, now: number): Promise<void>;

  listFriends(userId: number): Promise<FriendEntry[]>;
  findFriendship(a: number, b: number): Promise<{ id: number; status: string; requesterId: number } | null>;
  requestFriendship(from: number, to: number, now: number): Promise<{ id: number; autoAccepted: boolean }>;
  respondFriendship(id: number, userId: number, accept: boolean, now: number): Promise<boolean>;
  deleteFriendship(id: number, userId: number): Promise<boolean>;
  areFriends(a: number, b: number): Promise<boolean>;

  createMatch(input: {
    mode: MatchRecord['mode'];
    ranked: boolean;
    blueId: number | null;
    redId: number | null;
    blueBotLevel?: number | null;
    redBotLevel?: number | null;
    arenaId?: string | null;
    now: number;
  }): Promise<number>;
  finishMatch(
    id: number,
    input: { winner: string; blueCrowns: number; redCrowns: number; duration: number; now: number }
  ): Promise<void>;
  recordCardTelemetry(
    rows: CardTelemetryRow[],
    sample: { day: string; mode: TelemetryMode; matches: number; sideDecks: number },
    now: number
  ): Promise<void>;
  getCardTelemetryReport(input: {
    mode: TelemetryQueryMode;
    days: number;
    now: number;
  }): Promise<CardTelemetryReport>;
  listHistory(userId: number, limit?: number): Promise<Array<Record<string, unknown>>>;

  createInvite(
    fromId: number,
    toId: number,
    ttlMs: number,
    now: number,
    friendlyMode?: FriendlyMode
  ): Promise<InviteRecord>;
  getInvite(id: number): Promise<InviteRecord | null>;
  respondInvite(id: number, userId: number, accept: boolean, now: number): Promise<InviteRecord | null>;
  expireInvites(now: number): Promise<number>;
  pendingInvitesFor(userId: number, now: number): Promise<InviteRecord[]>;

  /** Cheap connectivity probe used by /api/health. */
  ping(): Promise<void>;

  close(): Promise<void>;
}

/**
 * Picks the persistence backend:
 *  - DATABASE_URL=postgres://... -> PostgreSQL (managed hosting, ephemeral disks);
 *  - otherwise -> SQLite file (local development, single VPS with a volume).
 */
export async function createStore(
  config: ServerConfig
): Promise<{ store: DataStore; close: () => Promise<void> }> {
  if (config.databaseUrl) {
    const { PostgresStore } = await import('./postgres');
    const store = new PostgresStore(config.databaseUrl);
    // Managed poolers can briefly reject DDL when their client limit is saturated.
    const attempts = 5;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        await store.init(config.directUrl);
        console.log('[arena] persistence: PostgreSQL');
        return { store, close: () => store.close() };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (attempt === attempts) {
          await store.close().catch(() => undefined);
          throw new Error(
            `Не удалось подготовить схему PostgreSQL: ${message}. ` +
              'Проверьте DATABASE_URL/DIRECT_URL, доступность хоста (IPv4/IPv6) и лимит соединений пулера.'
          );
        }
        console.warn(`[arena] схема не создана (попытка ${attempt}/${attempts}): ${message}`);
        await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
      }
    }
    throw new Error('Не удалось подготовить схему PostgreSQL: неизвестная ошибка.');
  }
  const { Repo } = await import('./db');
  const store = new SqliteStore(new Repo(config.dbPath));
  console.log('[arena] persistence: SQLite', config.dbPath);
  return { store, close: () => store.close() };
}

/** Thin async wrapper over the synchronous node:sqlite repository. */
export class SqliteStore implements DataStore {
  constructor(private readonly repo: Repo) {}

  public async createUser(...args: Parameters<Repo['createUser']>): Promise<UserRecord> {
    return this.repo.createUser(...args);
  }
  public async findUserByEmail(email: string): Promise<UserWithSecret | null> {
    return this.repo.findUserByEmail(email);
  }
  public async saveVerificationCode(userId: number, codeHash: string, expiresAt: number, sentAt: number): Promise<void> {
    this.repo.saveVerificationCode(userId, codeHash, expiresAt, sentAt);
  }
  public async markEmailVerified(userId: number): Promise<void> {
    this.repo.markEmailVerified(userId);
  }
  public async incrementVerificationAttempts(userId: number): Promise<number> {
    return this.repo.incrementVerificationAttempts(userId);
  }
  public async findUserById(id: number): Promise<UserRecord | null> {
    return this.repo.findUserById(id);
  }
  public async getPublicUsers(ids: number[]): Promise<PublicUserRecord[]> {
    return this.repo.getPublicUsers(ids);
  }
  public async updateCosmetics(userId: number, avatar: string | null, banner: string | null): Promise<void> {
    return this.repo.updateCosmetics(userId, avatar, banner);
  }
  public async updateNick(userId: number, nick: string): Promise<void> {
    return this.repo.updateNick(userId, nick);
  }
  public async getTokenVersion(userId: number): Promise<number> {
    return this.repo.getTokenVersion(userId);
  }
  public async bumpTokenVersion(userId: number): Promise<number> {
    return this.repo.bumpTokenVersion(userId);
  }
  public async getAdminPlayer(id: number): Promise<AdminPlayer | null> {
    return this.repo.getAdminPlayer(id);
  }
  public async searchAdminPlayers(query: string, limit: number, offset: number): Promise<AdminPlayerSearchResult> {
    return this.repo.searchAdminPlayers(query, limit, offset);
  }
  public async getAdminDatabaseStats(now: number): Promise<AdminDatabaseStats> {
    return this.repo.getAdminDatabaseStats(now);
  }
  public async updateAdminPlayer(id: number, patch: AdminPlayerPatch, now: number): Promise<AdminPlayer | null> {
    return this.repo.updateAdminPlayer(id, patch, now);
  }
  public async listAdminTableRows(
    table: AdminTableName,
    limit: number,
    offset: number
  ): Promise<Array<Record<string, unknown>>> {
    return this.repo.listAdminTableRows(table, limit, offset);
  }
  public async getProfile(userId: number): Promise<ProfileRecord> {
    return this.repo.getProfile(userId);
  }
  public async recordRankedResult(
    userId: number,
    outcome: 'win' | 'loss' | 'draw',
    trophyDelta: number
  ): Promise<ProfileRecord> {
    return this.repo.recordRankedResult(userId, outcome, trophyDelta);
  }
  public async getCardProgress(userId: number): Promise<Record<string, { level: number; copies: number }>> {
    return this.repo.getCardProgress(userId);
  }
  public async getClaimedMilestones(userId: number): Promise<number[]> {
    return this.repo.getClaimedMilestones(userId);
  }
  public async saveClaimedMilestones(userId: number, milestones: number[]): Promise<void> {
    return this.repo.saveClaimedMilestones(userId, milestones);
  }
  public async saveProfileState(
    userId: number,
    state: {
      coins: number;
      trophies: number;
      bestTrophies: number;
      wins: number;
      losses: number;
      draws: number;
      streak: number;
    }
  ): Promise<void> {
    return this.repo.saveProfileState(userId, state);
  }
  public async saveCardProgress(
    userId: number,
    cards: Record<string, { level: number; copies: number }>
  ): Promise<void> {
    return this.repo.saveCardProgress(userId, cards);
  }
  public async mutateProfile<T>(userId: number, mutator: (state: ProfileState) => T): Promise<T> {
    return this.repo.mutateProfile(userId, mutator);
  }
  public async listDecks(userId: number): Promise<DeckRecord[]> {
    return this.repo.listDecks(userId);
  }
  public async saveDeck(userId: number, slot: number, name: string, cards: CardId[]): Promise<DeckRecord> {
    return this.repo.saveDeck(userId, slot, name, cards);
  }
  public async setMainDeck(userId: number, slot: number): Promise<DeckRecord | null> {
    return this.repo.setMainDeck(userId, slot);
  }
  public async getMainDeck(userId: number): Promise<DeckRecord | null> {
    return this.repo.getMainDeck(userId);
  }
  public async getLeaderboard(limit: number): Promise<LeaderboardRecord[]> {
    return this.repo.getLeaderboard(limit);
  }
  public async getLeaderboardEntry(userId: number): Promise<LeaderboardRecord | null> {
    return this.repo.getLeaderboardEntry(userId);
  }
  public async findUserByTag(tag: string): Promise<UserRecord | null> {
    return this.repo.findUserByTag(tag);
  }
  public async addFriendByCode(
    userId: number,
    targetId: number,
    now: number
  ): Promise<'added' | 'already' | 'self'> {
    return this.repo.addFriendByCode(userId, targetId, now);
  }
  public async getShopClaim(userId: number, day: string): Promise<CardId[] | null> {
    return this.repo.getShopClaim(userId, day);
  }
  public async getShopLotPurchases(userId: number, day: string): Promise<number[]> {
    return this.repo.getShopLotPurchases(userId, day);
  }
  public async saveShopLotPurchase(userId: number, day: string, slot: number): Promise<void> {
    this.repo.saveShopLotPurchase(userId, day, slot);
  }
  public async saveShopClaim(userId: number, day: string, cards: CardId[], now: number): Promise<void> {
    this.repo.saveShopClaim(userId, day, cards, now);
  }
  public async listChests(userId: number): Promise<ChestRecord[]> {
    return this.repo.listChests(userId);
  }
  public async getChest(userId: number, id: number): Promise<ChestRecord | null> {
    return this.repo.getChest(userId, id);
  }
  public async createChest(userId: number, input: CreateChestInput): Promise<number> {
    return this.repo.createChest(userId, input);
  }
  public async markChestOpened(userId: number, id: number, now: number): Promise<boolean> {
    return this.repo.markChestOpened(userId, id, now);
  }
  public async openChestAtomic(userId: number, chestId: number, now: number): Promise<OpenChestAtomicResult> {
    return this.repo.openChestAtomic(userId, chestId, now);
  }
  public async buyChestAtomic(userId: number, input: BuyChestAtomicInput): Promise<BuyChestAtomicResult> {
    return this.repo.buyChestAtomic(userId, input);
  }
  public async claimDailyChestAtomic(
    userId: number,
    day: string,
    bundle: ChestRewardBundle,
    now: number
  ): Promise<ClaimDailyChestAtomicResult> {
    return this.repo.claimDailyChestAtomic(userId, day, bundle, now);
  }
  public async getChestDaily(userId: number, day: string): Promise<ChestDailyRecord> {
    return this.repo.getChestDaily(userId, day);
  }
  public async recordChestWin(userId: number, day: string): Promise<number> {
    return this.repo.recordChestWin(userId, day);
  }
  public async markChestDrop(userId: number, day: string): Promise<void> {
    this.repo.markChestDrop(userId, day);
  }
  public async claimChestBonus(userId: number, day: string, now: number): Promise<boolean> {
    return this.repo.claimChestBonus(userId, day, now);
  }
  public async getChestShopPurchases(userId: number, day: string): Promise<ChestTier[]> {
    return this.repo.getChestShopPurchases(userId, day);
  }
  public async saveChestShopPurchase(userId: number, day: string, tier: ChestTier, now: number): Promise<void> {
    this.repo.saveChestShopPurchase(userId, day, tier, now);
  }
  public async listFriends(userId: number): Promise<FriendEntry[]> {
    return this.repo.listFriends(userId);
  }
  public async findFriendship(
    a: number,
    b: number
  ): Promise<{ id: number; status: string; requesterId: number } | null> {
    return this.repo.findFriendship(a, b);
  }
  public async requestFriendship(from: number, to: number, now: number): Promise<{ id: number; autoAccepted: boolean }> {
    return this.repo.requestFriendship(from, to, now);
  }
  public async respondFriendship(id: number, userId: number, accept: boolean, now: number): Promise<boolean> {
    return this.repo.respondFriendship(id, userId, accept, now);
  }
  public async deleteFriendship(id: number, userId: number): Promise<boolean> {
    return this.repo.deleteFriendship(id, userId);
  }
  public async areFriends(a: number, b: number): Promise<boolean> {
    return this.repo.areFriends(a, b);
  }
  public async createMatch(input: Parameters<Repo['createMatch']>[0]): Promise<number> {
    return this.repo.createMatch(input);
  }
  public async finishMatch(id: number, input: Parameters<Repo['finishMatch']>[1]): Promise<void> {
    this.repo.finishMatch(id, input);
  }
  public async recordCardTelemetry(
    rows: CardTelemetryRow[],
    sample: { day: string; mode: TelemetryMode; matches: number; sideDecks: number },
    now: number
  ): Promise<void> {
    this.repo.recordCardTelemetry(rows, sample, now);
  }
  public async getCardTelemetryReport(input: {
    mode: TelemetryQueryMode;
    days: number;
    now: number;
  }): Promise<CardTelemetryReport> {
    return this.repo.getCardTelemetryReport(input);
  }
  public async listHistory(userId: number, limit?: number): Promise<Array<Record<string, unknown>>> {
    return this.repo.listHistory(userId, limit);
  }
  public async createInvite(
    fromId: number,
    toId: number,
    ttlMs: number,
    now: number,
    friendlyMode?: FriendlyMode
  ): Promise<InviteRecord> {
    return this.repo.createInvite(fromId, toId, ttlMs, now, friendlyMode);
  }
  public async getInvite(id: number): Promise<InviteRecord | null> {
    return this.repo.getInvite(id);
  }
  public async respondInvite(id: number, userId: number, accept: boolean, now: number): Promise<InviteRecord | null> {
    return this.repo.respondInvite(id, userId, accept, now);
  }
  public async expireInvites(now: number): Promise<number> {
    return this.repo.expireInvites(now);
  }
  public async pendingInvitesFor(userId: number, now: number): Promise<InviteRecord[]> {
    return this.repo.pendingInvitesFor(userId, now);
  }
  public async ping(): Promise<void> {
    this.repo.ping();
  }

  public async close(): Promise<void> {
    this.repo.close();
  }
}
