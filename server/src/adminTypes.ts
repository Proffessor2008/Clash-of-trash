/** Types and safe metadata for the built-in admin panel. */

export interface AdminPlayer {
  id: number;
  email: string;
  nick: string;
  tag: string;
  avatar: string;
  banner: string;
  createdAt: number;
  emailVerified: boolean;
  banned: boolean;
  banReason: string;
  coins: number;
  trophies: number;
  bestTrophies: number;
  level: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface AdminPlayerPatch {
  coins?: number;
  trophies?: number;
  emailVerified?: boolean;
  banned?: boolean;
  banReason?: string;
}

export interface AdminPlayerSearchResult {
  players: AdminPlayer[];
  total: number;
}

export interface AdminDatabaseStats {
  totalPlayers: number;
  newPlayers24h: number;
}

export interface AdminRuntimeStats {
  activeBattles: number;
  onlineUsers: number;
  onlineSockets: number;
  activeDrafts: number;
}

/**
 * Table/column allowlist for the DB browser. Identifiers are static and safe
 * to interpolate; every user-controlled value is always passed as a bind
 * parameter. Sensitive columns (password hashes, verification code hashes)
 * are intentionally absent.
 */
export const ADMIN_TABLES = {
  users: {
    columns: [
      'id', 'email', 'nick', 'tag', 'avatar', 'banner', 'created_at',
      'email_verified', 'banned_at', 'ban_reason', 'token_version',
    ],
    orderBy: 'id DESC',
  },
  profiles: {
    columns: [
      'user_id', 'coins', 'trophies', 'best_trophies', 'wins', 'losses',
      'draws', 'streak', 'level', 'claimed_milestones',
    ],
    orderBy: 'user_id DESC',
  },
  decks: {
    columns: ['user_id', 'slot', 'name', 'cards', 'is_main'],
    orderBy: 'user_id DESC, slot ASC',
  },
  matches: {
    columns: [
      'id', 'mode', 'ranked', 'blue_id', 'red_id', 'blue_bot_level',
      'red_bot_level', 'winner', 'blue_crowns', 'red_crowns', 'duration',
      'arena_id', 'started_at', 'ended_at',
    ],
    orderBy: 'id DESC',
  },
  invites: {
    columns: [
      'id', 'from_id', 'to_id', 'status', 'match_id', 'friendly_mode',
      'expires_at', 'created_at',
    ],
    orderBy: 'id DESC',
  },
  friendships: {
    columns: ['id', 'requester_id', 'addressee_id', 'status', 'created_at', 'updated_at'],
    orderBy: 'id DESC',
  },
  chests: {
    columns: ['id', 'user_id', 'slot', 'tier', 'source', 'rewards', 'created_at', 'opened_at'],
    orderBy: 'id DESC',
  },
  chest_daily: {
    columns: ['user_id', 'day', 'ranked_wins', 'drops', 'bonus_claimed_at'],
    orderBy: 'day DESC, user_id DESC',
  },
  chest_shop_purchases: {
    columns: ['user_id', 'day', 'tier', 'purchased_at'],
    orderBy: 'purchased_at DESC',
  },
  shop_claims: {
    columns: ['user_id', 'day', 'cards', 'claimed_at'],
    orderBy: 'claimed_at DESC',
  },
  shop_lot_purchases: {
    columns: ['user_id', 'day', 'slot'],
    orderBy: 'day DESC, user_id DESC',
  },
  card_progress: {
    columns: ['user_id', 'card_id', 'level', 'copies'],
    orderBy: 'user_id DESC, card_id ASC',
  },
  card_telemetry: {
    columns: [
      'card_id', 'day', 'mode', 'matches', 'wins', 'losses', 'draws',
      'plays', 'elixir', 'crowns', 'opponent_crowns', 'updated_at',
    ],
    orderBy: 'updated_at DESC',
  },
  balance_samples: {
    columns: ['day', 'mode', 'matches', 'side_decks', 'updated_at'],
    orderBy: 'updated_at DESC',
  },
} as const;

export type AdminTableName = keyof typeof ADMIN_TABLES;
