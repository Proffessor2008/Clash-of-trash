import type { CardId } from '../game/types';
import type { ChestSource, ChestTier } from '../game/chests';

export interface UserWire {
  id: number;
  nick: string;
  tag: string;
  avatar: string;
  banner: string;
  trophies: number;
  level: number;
  wins?: number;
  losses?: number;
  draws?: number;
}

export interface ProfileWire {
  user_id: number;
  coins: number;
  trophies: number;
  best_trophies: number;
  wins: number;
  losses: number;
  draws: number;
  streak: number;
  level: number;
}

export interface DeckWire {
  slot: number;
  name: string;
  cards: CardId[];
  isMain: boolean;
}

export interface SessionWire {
  token: string;
  user: UserWire;
  profile: ProfileWire;
  decks: DeckWire[];
  cards: Record<string, { level: number; copies: number }>;
}

export interface FriendWire {
  friendshipId: number;
  userId: number;
  nick: string;
  tag: string;
  avatar: string;
  trophies: number;
  status: 'friend' | 'incoming' | 'outgoing';
  online: boolean;
  presence: 'online' | 'in_battle' | 'offline';
}

export interface FriendsWire {
  friends: FriendWire[];
  incoming: FriendWire[];
  outgoing: FriendWire[];
}

export interface PublicProfileWire {
  user: UserWire;
  mainDeck: DeckWire | null;
  presence: 'online' | 'in_battle' | 'offline';
  friendship: { id: number; status: string } | null;
}

export interface CardRewardWire {
  cardId: CardId;
  amount: number;
  canUpgradeNow: boolean;
}

export interface ChestWire {
  id: number;
  slot: number;
  tier: ChestTier;
  source: ChestSource;
  createdAt: number;
}

export interface ChestRewardsWire {
  coins: number;
  cards: CardRewardWire[];
}

export interface ChestOpenWire {
  chest: ChestWire | null;
  tier: ChestTier;
  source: ChestSource;
  rewards: ChestRewardsWire;
  profile: ProfileWire;
  cardProgress: Record<string, { level: number; copies: number }>;
  resetAt: number;
}

export interface ChestsWire {
  slots: Array<ChestWire | null>;
  dailyBonus: { available: boolean; resetAt: number };
  winsToday: number;
  maxWins: number;
  freeSlots: number;
  resetAt: number;
}

export interface ChestShopOfferWire {
  tier: ChestTier;
  price: number;
  bought: boolean;
}

export interface ChestBuyWire {
  chest: ChestWire;
  coins: number;
  profile: ProfileWire;
  freeChestSlots: number;
  resetAt: number;
}

export interface BotResultWire {
  matchId: number;
  trophyDelta: number;
  coins: number;
  streakBonus: number;
  arenaChanged: 'up' | 'down' | 'none';
  cards: CardRewardWire[];
  chest?: ChestWire | null;
  profile: ProfileWire;
  cardProgress: Record<string, { level: number; copies: number }>;
}

export interface LeaderboardEntryWire {
  rank: number;
  userId: number;
  nick: string;
  tag: string;
  avatar: string;
  trophies: number;
  wins: number;
  losses: number;
  level: number;
}

export interface LeaderboardWire {
  entries: LeaderboardEntryWire[];
  me: LeaderboardEntryWire | null;
}

export interface HistoryEntryWire {
  id: number;
  mode: string;
  ranked: boolean;
  opponentId: number | null;
  opponent: UserWire | null;
  mySide: 'blue' | 'red';
  winner: string | null;
  blueCrowns: number;
  redCrowns: number;
  duration: number;
  arenaId: string | null;
  startedAt: number;
  endedAt: number | null;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export class ArenaApi {
  private token: string | null;

  constructor(
    private readonly baseUrl: string = '',
    token: string | null = null
  ) {
    this.token = token;
  }

  public setToken(token: string | null): void {
    this.token = token;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (this.token) headers.authorization = `Bearer ${this.token}`;

    const response = await fetch(this.baseUrl + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const text = await response.text();
    const payload = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    if (!response.ok) {
      const error = (payload?.error ?? {}) as { code?: string; message?: string };
      throw new ApiError(response.status, error.code ?? 'http_error', error.message ?? 'Ошибка сети');
    }
    return payload as T;
  }

  public register(input: { email: string; nick: string; password: string }): Promise<SessionWire> {
    return this.request('POST', '/api/auth/register', input);
  }

  public login(input: { email: string; password: string }): Promise<SessionWire> {
    return this.request('POST', '/api/auth/login', input);
  }

  public me(): Promise<SessionWire> {
    return this.request('GET', '/api/me');
  }

  public patchMe(input: { nick?: string; avatar?: string; banner?: string }): Promise<SessionWire> {
    return this.request('PATCH', '/api/me', input);
  }

  public saveDeck(slot: number, name: string, cards: CardId[]): Promise<{ deck: DeckWire }> {
    return this.request('PUT', `/api/decks/${slot}`, { name, cards });
  }

  public setMainDeck(slot: number): Promise<{ mainDeck: DeckWire; decks: DeckWire[] }> {
    return this.request('POST', `/api/decks/${slot}/main`, {});
  }

  public saveCards(
    cards: Record<string, { level: number; copies: number }>,
    coins?: number
  ): Promise<{ ok: boolean }> {
    return this.request('PUT', '/api/cards', { cards, coins });
  }

  public friends(): Promise<FriendsWire> {
    return this.request('GET', '/api/friends');
  }

  public friendCode(): Promise<{ code: string }> {
    return this.request('GET', '/api/friends/code');
  }

  public claimFriend(code: string): Promise<{ status: 'added' | 'already'; friend: UserWire }> {
    return this.request('POST', '/api/friends/claim', { code });
  }

  public shop(): Promise<{
    day: string;
    cards: CardId[];
    claimed: boolean;
    resetAt: number;
    coins: number;
    dailyChest: { available: boolean; resetAt: number };
    freeChestSlots: number;
    chestOffers: ChestShopOfferWire[];
    lots: Array<{ slot: number; cardId: CardId; price: number; bought: boolean }>;
  }> {
    return this.request('GET', '/api/shop');
  }

  public claimShop(): Promise<{
    cards: CardId[];
    profile: ProfileWire;
    cardProgress: Record<string, { level: number; copies: number }>;
    resetAt: number;
  }> {
    return this.request('POST', '/api/shop/claim', {});
  }

  public buyShopLot(slot: number): Promise<{
    ok: boolean;
    cardId: CardId;
    coins: number;
    profile: ProfileWire;
    cardProgress: Record<string, { level: number; copies: number }>;
  }> {
    return this.request('POST', '/api/shop/buy', { slot });
  }

  public chests(): Promise<ChestsWire> {
    return this.request('GET', '/api/chests');
  }

  public openChest(chestId: number): Promise<ChestOpenWire> {
    return this.request('POST', `/api/chests/${chestId}/open`, {});
  }

  public claimDailyChest(): Promise<ChestOpenWire> {
    return this.request('POST', '/api/chests/daily/claim', {});
  }

  public buyShopChest(tier: ChestTier): Promise<ChestBuyWire> {
    return this.request('POST', '/api/chests/shop/buy', { tier });
  }

  public requestFriend(userId: number): Promise<{ friendshipId: number; autoAccepted: boolean }> {
    return this.request('POST', '/api/friends/request', { userId });
  }

  public acceptFriend(friendshipId: number): Promise<{ ok: boolean }> {
    return this.request('POST', `/api/friends/${friendshipId}/accept`, {});
  }

  public declineFriend(friendshipId: number): Promise<{ ok: boolean }> {
    return this.request('POST', `/api/friends/${friendshipId}/decline`, {});
  }

  public removeFriend(friendshipId: number): Promise<{ ok: boolean }> {
    return this.request('DELETE', `/api/friends/${friendshipId}`);
  }

  public user(userId: number): Promise<PublicProfileWire> {
    return this.request('GET', `/api/users/${userId}`);
  }

  public history(): Promise<{ matches: HistoryEntryWire[] }> {
    return this.request('GET', '/api/history');
  }

  public leaderboard(limit = 50): Promise<LeaderboardWire> {
    return this.request('GET', `/api/leaderboard?limit=${limit}`);
  }

  public reportBotResult(input: {
    winner: 'blue' | 'red' | 'draw';
    difficulty: 'normal' | 'tactician';
    blueCrowns: number;
    redCrowns: number;
    duration: number;
  }): Promise<BotResultWire> {
    return this.request('POST', '/api/match/bot-result', input);
  }
}
