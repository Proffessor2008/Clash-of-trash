import { CARD_ORDER, CARDS, isCardId } from '../../src/game/constants';
import type { CardId, PlayerStats, Team } from '../../src/game/types';

/**
 * Card-level balance telemetry.
 *
 * A row is written for every card in every deck of a server-authoritative match.
 * The audit layer reads aggregates from card_telemetry + balance_samples:
 *   use rate   = card side-decks / all side-decks
 *   win rate   = wins / (wins + losses)       (draws are kept separate)
 *   crown share = crowns / (crowns + opponent crowns)
 *
 * Only ranked/friendly battles are recorded. Bot-result POSTs are client-reported
 * and would poison a balance audit, so they are intentionally excluded.
 */

export type TelemetryMode = 'ranked' | 'friendly' | 'bot';
export type TelemetryQueryMode = TelemetryMode | 'all';

export interface CardTelemetryRow {
  cardId: CardId;
  day: string;
  mode: TelemetryMode;
  /** One per player-deck that contained the card (mirrors count twice). */
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  plays: number;
  elixir: number;
  crowns: number;
  opponentCrowns: number;
}

export interface CardTelemetryTotals {
  cardId: CardId;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  plays: number;
  elixir: number;
  crowns: number;
  opponentCrowns: number;
}

export interface CardTelemetryEntry extends CardTelemetryTotals {
  name: string;
  cost: number;
  role: string;
  /** Percent 0..100; null when there are no decided games. */
  winRate: number | null;
  /** Percent 0..100 of all side-decks in the same period; null without samples. */
  useRate: number | null;
  /** Percent 0..100; null when no crowns were scored. */
  crownShare: number | null;
  avgPlays: number;
  avgElixir: number;
}

export interface CardTelemetrySample {
  matches: number;
  sideDecks: number;
}

export interface CardTelemetryReport {
  mode: TelemetryQueryMode;
  days: number;
  since: string;
  sample: CardTelemetrySample;
  cards: CardTelemetryEntry[];
}

export interface CardTelemetrySide {
  team: Team;
  deck: CardId[];
  outcome: 'win' | 'loss' | 'draw';
  stats: PlayerStats;
  crowns: number;
  opponentCrowns: number;
}

/** UTC day bucket. The audit is a rolling UTC window, independent of player timezone. */
export function utcDay(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function telemetrySince(now: number, days: number): string {
  const span = Math.max(0, Math.min(90, Math.floor(days)) - 1);
  return utcDay(now - span * 86_400_000);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Builds one row per card per side-deck, ready for the upsert. */
export function buildCardTelemetryRows(
  sides: CardTelemetrySide[],
  day: string,
  mode: TelemetryMode
): CardTelemetryRow[] {
  const rows: CardTelemetryRow[] = [];
  for (const side of sides) {
    const seen = new Set<CardId>();
    for (const cardId of side.deck) {
      if (seen.has(cardId) || !isCardId(cardId)) continue;
      seen.add(cardId);
      const cardStats = side.stats.byCard?.[cardId];
      rows.push({
        cardId,
        day,
        mode,
        matches: 1,
        wins: side.outcome === 'win' ? 1 : 0,
        losses: side.outcome === 'loss' ? 1 : 0,
        draws: side.outcome === 'draw' ? 1 : 0,
        plays: cardStats?.plays ?? 0,
        elixir: cardStats?.elixir ?? 0,
        crowns: side.crowns,
        opponentCrowns: side.opponentCrowns,
      });
    }
  }
  return rows;
}

/** Turns SQL aggregates into the audit report, including cards with zero samples. */
export function buildCardTelemetryReport(
  totals: CardTelemetryTotals[],
  sample: CardTelemetrySample,
  mode: TelemetryQueryMode,
  days: number,
  since: string
): CardTelemetryReport {
  const byId = new Map(totals.map((row) => [row.cardId, row]));
  const cards: CardTelemetryEntry[] = CARD_ORDER.map((cardId) => {
    const row = byId.get(cardId) ?? {
      cardId,
      matches: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      plays: 0,
      elixir: 0,
      crowns: 0,
      opponentCrowns: 0,
    };
    const decided = row.wins + row.losses;
    const crownTotal = row.crowns + row.opponentCrowns;
    return {
      ...row,
      name: CARDS[cardId].name,
      cost: CARDS[cardId].cost,
      role: CARDS[cardId].role,
      winRate: decided > 0 ? round1((row.wins / decided) * 100) : null,
      useRate: sample.sideDecks > 0 ? round1((row.matches / sample.sideDecks) * 100) : null,
      crownShare: crownTotal > 0 ? round1((row.crowns / crownTotal) * 100) : null,
      avgPlays: row.matches > 0 ? round2(row.plays / row.matches) : 0,
      avgElixir: row.matches > 0 ? round2(row.elixir / row.matches) : 0,
    };
  });
  return { mode, days, since, sample, cards };
}
