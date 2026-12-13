import * as fs from 'node:fs';
import { runMatch } from './run';
import { CARDS, CARD_ORDER, DECK_PRESETS } from '../../src/game/constants';
import type { CardId, PlayerStats } from '../../src/game/types';

/**
 * Card-level audit on random legal decks.
 *
 * The live telemetry table is still tiny, so this tool generates a large,
 * reproducible sample: every match uses two random 8-card decks and records
 * per-card side-deck win rate, crown share, plays and elixir.
 *
 *   node .sim-build/tools/sim/card-audit.js [seed] [matches]
 */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const seed = Number(process.argv[2] ?? 20261213);
const totalMatches = Number(process.argv[3] ?? 600);
const minSample = Number(process.argv[4] ?? 200);
Math.random = mulberry32(seed);

interface Stat {
  cardId: CardId;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  plays: number;
  elixir: number;
  crowns: number;
  opponentCrowns: number;
  towerHpFor: number;
  towerHpAgainst: number;
}

const stats = new Map<CardId, Stat>();
for (const id of CARD_ORDER) {
  stats.set(id, {
    cardId: id,
    matches: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    plays: 0,
    elixir: 0,
    crowns: 0,
    opponentCrowns: 0,
    towerHpFor: 0,
    towerHpAgainst: 0,
  });
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function randomDeck(): CardId[] {
  for (let attempt = 0; attempt < 200; attempt++) {
    const deck = shuffle(CARD_ORDER).slice(0, 8);
    const defs = deck.map((id) => CARDS[id]);
    const troops = defs.filter((def) => def.role === 'troop' && (def.hp ?? 0) > 0).length;
    const spells = defs.filter((def) => def.role === 'spell').length;
    const buildings = defs.filter((def) => def.role === 'building').length;
    const avgCost = defs.reduce((sum, def) => sum + def.cost, 0) / deck.length;
    const antiAir = defs.some((def) => def.targets === 'both' || def.role === 'spell');
    const winCondition = defs.some((def) => def.targets === 'buildings');
    if (troops < 5 || spells > 2 || buildings > 2 || avgCost < 3.0 || avgCost > 4.2) continue;
    if (!antiAir) continue;
    if (!winCondition && Math.random() < 0.5) continue;
    return deck;
  }
  return shuffle(CARD_ORDER).slice(0, 8);
}

function addSide(
  deck: CardId[],
  statsSide: PlayerStats,
  outcome: 'win' | 'loss' | 'draw',
  crowns: number,
  opponentCrowns: number,
  towerHp: number,
  opponentTowerHp: number
): void {
  for (const cardId of new Set(deck)) {
    const row = stats.get(cardId)!;
    row.matches += 1;
    if (outcome === 'win') row.wins += 1;
    else if (outcome === 'loss') row.losses += 1;
    else row.draws += 1;
    row.crowns += crowns;
    row.opponentCrowns += opponentCrowns;
    row.towerHpFor += towerHp;
    row.towerHpAgainst += opponentTowerHp;
    const byCard = statsSide.byCard?.[cardId];
    row.plays += byCard?.plays ?? 0;
    row.elixir += byCard?.elixir ?? 0;
  }
}

let decided = 0;
let draws = 0;
let seconds = 0;
let errors = 0;
const errorsSeen = new Set<string>();

for (let i = 0; i < totalMatches; i++) {
  const blue = randomDeck();
  const red = randomDeck();
  const result = runMatch(blue, red, 'tactician');
  seconds += result.seconds;
  for (const error of result.errors) errorsSeen.add(error);
  errors += result.errors.length;
  if (result.winner === 'draw' || result.winner === 'timeout') {
    draws++;
    addSide(blue, result.blueStats, 'draw', result.blueCrowns, result.redCrowns, result.blueTowerHp, result.redTowerHp);
    addSide(red, result.redStats, 'draw', result.redCrowns, result.blueCrowns, result.redTowerHp, result.blueTowerHp);
  } else {
    decided++;
    const blueWon = result.winner === 'blue';
    addSide(blue, result.blueStats, blueWon ? 'win' : 'loss', result.blueCrowns, result.redCrowns, result.blueTowerHp, result.redTowerHp);
    addSide(red, result.redStats, blueWon ? 'loss' : 'win', result.redCrowns, result.blueCrowns, result.redTowerHp, result.blueTowerHp);
  }
  if ((i + 1) % 50 === 0) {
    process.stdout.write('\r' + (i + 1) + '/' + totalMatches + ' matches');
  }
}
process.stdout.write('\n');

const sideDecks = totalMatches * 2;
const rows = [...stats.values()]
  .map((row) => {
    const games = row.wins + row.losses;
    const wp = games > 0 ? row.wins / games : 0;
    const ci = games > 0 ? 1.96 * Math.sqrt((wp * (1 - wp)) / games) * 100 : 0;
    const crownTotal = row.crowns + row.opponentCrowns;
    const avgCrownFor = row.matches > 0 ? row.crowns / row.matches : 0;
    const avgCrownAgainst = row.matches > 0 ? row.opponentCrowns / row.matches : 0;
    const avgCrownDiff = avgCrownFor - avgCrownAgainst;
    const avgHpMargin = row.matches > 0 ? (row.towerHpFor - row.towerHpAgainst) / row.matches : 0;
    return {
      ...row,
      cost: CARDS[row.cardId].cost,
      name: CARDS[row.cardId].name,
      winRate: games > 0 ? wp * 100 : null,
      ci: ci,
      useRate: sideDecks > 0 ? (row.matches / sideDecks) * 100 : 0,
      crownShare: crownTotal > 0 ? (row.crowns / crownTotal) * 100 : null,
      avgCrownFor,
      avgCrownAgainst,
      avgCrownDiff,
      avgHpMargin,
      quality: avgCrownDiff + avgHpMargin / 3000,
      avgPlays: row.matches > 0 ? row.plays / row.matches : 0,
      avgElixir: row.matches > 0 ? row.elixir / row.matches : 0,
    };
  })
  .sort((a, b) => (b.winRate ?? 0) - (a.winRate ?? 0));

console.log(
  'CARD AUDIT — seed ' + seed + ', ' + totalMatches + ' matches, ' + decided + ' decided, ' + draws + ' draws, avg ' +
    Math.round(seconds / Math.max(1, totalMatches)) + 's'
);
console.log('errors:', errorsSeen.size ? Array.from(errorsSeen).slice(0, 6).join(' | ') : 'none');
console.log('');
console.log('card        cost    n     win%   95%CI   use%   crown%  crowns    hp±   q     plays/elixir');
const outliers: string[] = [];
const qualityOutliers: string[] = [];
for (const row of rows) {
  const flag = row.winRate !== null && row.matches >= minSample && (row.winRate < 45 || row.winRate > 55);
  const qualityFlag = row.matches >= minSample && Math.abs(row.quality) > 0.6;
  if (flag) outliers.push(row.cardId + ' ' + row.winRate!.toFixed(1) + '%');
  if (qualityFlag) qualityOutliers.push(row.cardId + ' q=' + row.quality.toFixed(2));
  console.log(
    row.cardId.padEnd(11) +
      String(row.cost).padStart(3) +
      String(row.matches).padStart(6) +
      (row.winRate === null ? '      —' : '  ' + row.winRate.toFixed(1).padStart(5)) +
      '  ±' + row.ci.toFixed(1).padStart(4) +
      '  ' + row.useRate.toFixed(1).padStart(5) +
      '  ' + (row.crownShare === null ? '   —' : row.crownShare.toFixed(1).padStart(5)) +
      '  ' + row.avgCrownFor.toFixed(1) + '-' + row.avgCrownAgainst.toFixed(1) +
      '  ' + (row.avgHpMargin >= 0 ? '+' : '') + Math.round(row.avgHpMargin).toString().padStart(4) +
      '  ' + (row.quality >= 0 ? '+' : '') + row.quality.toFixed(2).padStart(5) +
      '  ' + row.avgPlays.toFixed(2) + '/' + row.avgElixir.toFixed(1) +
      (flag || qualityFlag ? '  <-- OUT' : '')
  );
}
console.log('');
console.log('outliers (|winrate-50| > 5 with n >= ' + minSample + '): ' + (outliers.join(', ') || 'none'));
console.log('quality outliers (|crownDiff + hpMargin/3000| > 0.6): ' + (qualityOutliers.join(', ') || 'none'));
fs.writeFileSync(
  '.tmp/card-audit.csv',
  'card_id,name,cost,matches,wins,losses,draws,win_rate,ci95,use_rate,crown_share,avg_crowns_for,avg_crowns_against,avg_crown_diff,avg_hp_margin,quality,plays,elixir\n' +
    rows
      .map((r) =>
        [
          r.cardId,
          r.name,
          r.cost,
          r.matches,
          r.wins,
          r.losses,
          r.draws,
          r.winRate === null ? '' : r.winRate.toFixed(2),
          r.ci.toFixed(2),
          r.useRate.toFixed(2),
          r.crownShare === null ? '' : r.crownShare.toFixed(2),
          r.avgCrownFor.toFixed(3),
          r.avgCrownAgainst.toFixed(3),
          r.avgCrownDiff.toFixed(3),
          r.avgHpMargin.toFixed(1),
          r.quality.toFixed(3),
          r.plays,
          r.elixir,
        ].join(',')
      )
      .join('\n')
);
