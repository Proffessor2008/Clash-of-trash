import { CARDS, CARD_ORDER } from '../../src/game/constants';
import type { CardId } from '../../src/game/types';
import { duelCards, duelPairs } from './sandbox';

/**
 * Матрица дуэлей.
 *   1v1 — все боевые карты (войска + постройки) друг против друга, обе стороны.
 *   2v2 — исчерпывающие пары из пула архетипов, каждая пара против каждой.
 *
 * Запуск:
 *   node .sim-build/tools/sim/duel-matrix.js         # 1v1
 *   node .sim-build/tools/sim/duel-matrix.js 2v2     # 2v2
 */

const SHORT: Record<string, string> = {
  fighter: 'FIG',
  archer: 'ARC',
  bulwark: 'BUL',
  swarm: 'SWA',
  medic: 'MED',
  valkyrie: 'VAL',
  stalker: 'STA',
  cryomage: 'CRY',
  mortar: 'MOR',
  interceptor: 'INT',
  sniper: 'SNI',
  golem: 'GOL',
  leviathan: 'LEV',
  dreadnought: 'DRE',
  pylon: 'PYL',
  crossbow: 'CRO',
  drill: 'DRI',
  reactor: 'REA',
  imp: 'IMP',
};

const DUEL_CARDS: CardId[] = CARD_ORDER.filter((id) => {
  const def = CARDS[id];
  return def.role !== 'spell' && (def.hp ?? 0) > 0;
});

type Outcome = 'W' | 'L' | 'D' | 'S';

/** Runs both spawn orientations so the result does not depend on the blue half. */
function duelBoth(a: CardId, b: CardId): Outcome {
  const first = duelCards(a, b);
  const second = duelCards(b, a);
  let wins = 0;
  let losses = 0;
  let draws = 0;
  for (const [result, perspective] of [
    [first, 'a'],
    [second, 'b'],
  ] as const) {
    if (result === 'timeout') draws++;
    else if (result === 'draw') draws++;
    else if (result === perspective) wins++;
    else losses++;
  }
  if (wins === losses) return wins === 0 ? 'D' : 'S';
  return wins > losses ? 'W' : 'L';
}

function pointsOf(outcome: Outcome): number {
  if (outcome === 'W') return 1;
  if (outcome === 'L') return 0;
  return 0.5;
}

function fmtPct(value: number): string {
  return (value * 100).toFixed(1).padStart(5) + '%';
}

function run1v1(): Map<CardId, { points: number; wins: number; losses: number; draws: number }> {
  console.log('1v1 MATRIX — ' + DUEL_CARDS.length + ' combat cards, both orientations');
  console.log('Cells: W/L from the row card perspective; S = split orientations; D = draw/timeout.\n');

  const results = new Map<string, Outcome>();
  const stats = new Map<CardId, { points: number; wins: number; losses: number; draws: number }>();
  for (const id of DUEL_CARDS) stats.set(id, { points: 0, wins: 0, losses: 0, draws: 0 });

  for (let i = 0; i < DUEL_CARDS.length; i++) {
    for (let j = i + 1; j < DUEL_CARDS.length; j++) {
      const a = DUEL_CARDS[i];
      const b = DUEL_CARDS[j];
      const outcome = duelBoth(a, b);
      results.set(a + '>' + b, outcome);
      const ia = stats.get(a)!;
      const ib = stats.get(b)!;
      const points = pointsOf(outcome);
      ia.points += points;
      ib.points += 1 - points;
      if (outcome === 'W') {
        ia.wins++;
        ib.losses++;
      } else if (outcome === 'L') {
        ia.losses++;
        ib.wins++;
      } else {
        ia.draws++;
        ib.draws++;
      }
    }
  }

  console.log('      ' + DUEL_CARDS.map((id) => (SHORT[id] ?? id.slice(0, 3)).padEnd(4)).join('') );
  for (const a of DUEL_CARDS) {
    const cells = DUEL_CARDS.map((b) => {
      if (a === b) return ' ·  ';
      const direct = results.get(a + '>' + b);
      const reverse = results.get(b + '>' + a);
      const outcome = direct ?? reverse;
      if (!outcome) return ' ?  ';
      const flipped = direct ? outcome : ({ W: 'L', L: 'W', D: 'D', S: 'S' } as const)[outcome];
      return flipped.padEnd(4);
    });
    console.log((SHORT[a] ?? a).padEnd(6) + cells.join(''));
  }

  const played = DUEL_CARDS.length - 1;
  const rows = [...stats.entries()]
    .map(([id, s]) => ({ id, ...s, rate: s.points / played }))
    .sort((a, b) => b.points - a.points);

  console.log('\ncard        cost   points   winrate   W-L-D');
  for (const row of rows) {
    console.log(
      row.id.padEnd(11) +
        String(CARDS[row.id].cost).padStart(3) +
        '   ' +
        fmtPct(row.rate) +
        '   ' +
        fmtPct(row.wins / Math.max(1, row.wins + row.losses)) +
        '   ' +
        String(row.wins) +
        '-' +
        String(row.losses) +
        '-' +
        String(row.draws)
    );
  }

  console.log('\nCost upsets (a card beats an opponent at least 2 elixir more expensive):');
  let upsets = 0;
  for (const a of DUEL_CARDS) {
    for (const b of DUEL_CARDS) {
      if (a >= b) continue;
      if (CARDS[b].cost - CARDS[a].cost < 2) continue;
      const outcome = results.get(a + '>' + b);
      if (outcome === 'W') {
        upsets++;
        console.log('  ' + a + '(' + CARDS[a].cost + ') beats ' + b + '(' + CARDS[b].cost + ')');
      }
    }
  }
  if (upsets === 0) console.log('  none');

  const dominant = rows.filter((r) => r.rate >= 0.8);
  if (dominant.length) {
    console.log('\nWARNING: cards above 80% in the pure duel matrix: ' + dominant.map((r) => r.id).join(', '));
  }
  return stats;
}

function run2v2(): void {
  const pool: CardId[] = [
    'fighter',
    'archer',
    'bulwark',
    'swarm',
    'valkyrie',
    'stalker',
    'sniper',
    'interceptor',
  ];
  const pairs: Array<[CardId, CardId]> = [];
  for (let i = 0; i < pool.length; i++) {
    for (let j = i; j < pool.length; j++) {
      pairs.push([pool[i], pool[j]]);
    }
  }

  console.log('2v2 MATRIX — ' + pairs.length + ' pairs, every pair against every pair, both orientations');
  console.log('Pool: ' + pool.join(', ') + '\n');

  const stats = new Map<string, { points: number; wins: number; losses: number; draws: number }>();
  const key = (p: [CardId, CardId]): string => p[0] + '+' + p[1];
  for (const pair of pairs) stats.set(key(pair), { points: 0, wins: 0, losses: 0, draws: 0 });

  for (let i = 0; i < pairs.length; i++) {
    for (let j = i + 1; j < pairs.length; j++) {
      const a = pairs[i];
      const b = pairs[j];
      const first = duelPairs(a[0], a[1], b[0], b[1]);
      const second = duelPairs(b[0], b[1], a[0], a[1]);
      let wins = 0;
      let losses = 0;
      let draws = 0;
      // first: a is the left pair, so 'a' is a win and 'b' is a loss.
      if (first === 'a') wins++;
      else if (first === 'b') losses++;
      else draws++;
      // second: b is the left pair, so 'b' is a win for pair a and 'a' is a loss.
      if (second === 'b') wins++;
      else if (second === 'a') losses++;
      else draws++;
      const sa = stats.get(key(a))!;
      const sb = stats.get(key(b))!;
      const points = wins === losses ? 0.5 : wins > losses ? 1 : 0;
      sa.points += points;
      sb.points += 1 - points;
      if (wins > losses) {
        sa.wins++;
        sb.losses++;
      } else if (losses > wins) {
        sa.losses++;
        sb.wins++;
      } else {
        sa.draws++;
        sb.draws++;
      }
    }
  }

  const opponents = pairs.length - 1;
  const rows = [...stats.entries()]
    .map(([id, s]) => ({ id, ...s, rate: s.points / opponents }))
    .sort((a, b) => b.points - a.points);

  console.log('pair                    points   W-L-D');
  for (const row of rows) {
    console.log(
      row.id.padEnd(22) + fmtPct(row.rate) + '   ' + row.wins + '-' + row.losses + '-' + row.draws
    );
  }

  console.log('\nTop 3 pairs: ' + rows.slice(0, 3).map((r) => r.id + ' ' + fmtPct(r.rate)).join(' | '));
  console.log(
    'Bottom 3 pairs: ' +
      rows
        .slice(-3)
        .map((r) => r.id + ' ' + fmtPct(r.rate))
        .join(' | ')
  );
  console.log(
    '\nNote: each pair plays ' +
      opponents +
      ' matches; ±7–10 pp is noise at this sample size. Use 40+ matches per pair for verdicts.'
  );
}

function main(): void {
  if (process.argv[2] === '2v2') {
    run2v2();
    return;
  }
  run1v1();
}

main();
