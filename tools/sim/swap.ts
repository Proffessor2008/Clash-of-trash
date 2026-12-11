import { GameEngine } from '../../src/game/engine';
import { decideAiMove } from '../../src/game/ai';
import type { CardId, Team } from '../../src/game/types';

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
  clear: () => store.clear(),
  key: (i: number) => Array.from(store.keys())[i] ?? null,
  get length() { return store.size; },
} as Storage;

/** Fixed reference deck. Every variant differs from it by exactly one card (reactor). */
const BASE: CardId[] = ['fighter', 'cryomage', 'sniper', 'interceptor', 'pylon', 'reactor', 'frost', 'orb'];
const SWAP_SLOT: CardId = 'reactor';

interface Outcome {
  winner: Team | 'draw' | 'timeout';
  plays: Record<string, number>;
}

function runMatch(blueDeck: CardId[], redDeck: CardId[]): Outcome {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.decks.blue = [...blueDeck];
  engine.decks.red = [...redDeck];

  const plays: Record<string, number> = {};
  const engineAny = engine as unknown as {
    spawnCardEffect: (team: Team, cardId: CardId, x: number, y: number) => void;
  };
  const original = engineAny.spawnCardEffect.bind(engine);
  engineAny.spawnCardEffect = (team: Team, cardId: CardId, x: number, y: number) => {
    if (team === 'blue') plays[cardId] = (plays[cardId] ?? 0) + 1;
    return original(team, cardId, x, y);
  };

  engine.startMatch('local2p', 'tactician');

  const dt = 1 / 60;
  let aiTimer = 0.9;
  let steps = 0;

  while (engine.phase !== 'gameover' && steps < 240 * 60) {
    aiTimer -= dt;
    if (engine.phase === 'playing' && aiTimer <= 0) {
      for (const team of ['blue', 'red'] as Team[]) {
        const enemyTeam: Team = team === 'blue' ? 'red' : 'blue';
        const move = decideAiMove(
          team,
          engine.players[team],
          engine.players[enemyTeam].energy,
          engine.units,
          engine.towers,
          'tactician',
          engine.doubleEnergy,
          (t, c, x, y) => engine.isValidDrop(t, c, x, y)
        );
        if (move) engine.tryPlayCard(team, move.slot, move.x, move.y, false);
      }
      aiTimer = 0.5;
    }
    engine.step(dt);
    steps++;
  }

  return { winner: engine.result?.winner ?? 'timeout', plays };
}

/** Variant sits on blue half the games and on red the other half, removing side bias. */
function measure(variant: CardId[] | null, runs: number, card?: CardId): { winrate: number; plays: number } {
  let wins = 0;
  let losses = 0;
  let plays = 0;
  for (let i = 0; i < runs; i++) {
    const isBlue = i % 2 === 0;
    const result = runMatch(
      isBlue ? variant ?? BASE : BASE,
      isBlue ? BASE : variant ?? BASE
    );
    const won = isBlue ? result.winner === 'blue' : result.winner === 'red';
    const lost = isBlue ? result.winner === 'red' : result.winner === 'blue';
    if (won) wins++;
    else if (lost) losses++;
    if (variant && card) plays += result.plays[card] ?? 0;
  }
  return { winrate: (wins / Math.max(1, wins + losses)) * 100, plays: plays / runs };
}

const RUNS = Number(process.argv[2] ?? 12);
const CANDIDATES: CardId[] = [
  'bulwark',
  'medic',
  'stalker',
  'mortar',
  'leviathan',
  'imp',
  'golem',
  'archer',
];

const control = measure(null, RUNS);
console.log('control (BASE vs BASE): ' + control.winrate.toFixed(0) + '% blue winrate\n');

const rows: Array<{ card: CardId; winrate: number; plays: number; delta: number }> = [];
for (const card of CANDIDATES) {
  if (BASE.includes(card)) continue;
  const variant = BASE.map((id) => (id === SWAP_SLOT ? card : id));
  const m = measure(variant, RUNS, card);
  const delta = m.winrate - control.winrate;
  rows.push({ card, winrate: m.winrate, plays: m.plays, delta });
  console.log(
    card.padEnd(12) +
      ' winrate ' + m.winrate.toFixed(0).padStart(3) + '%' +
      '  delta ' + (delta >= 0 ? '+' : '') + delta.toFixed(0).padStart(3) + 'pp' +
      '  plays/game ' + m.plays.toFixed(1)
  );
}

console.log('\n=== sorted by delta vs control ===');
for (const r of [...rows].sort((a, b) => b.delta - a.delta)) {
  console.log(
    (r.delta >= 0 ? '+' : '') + r.delta.toFixed(0).padStart(3) + 'pp  ' +
    r.card.padEnd(12) + ' ' + r.winrate.toFixed(0) + '%'
  );
}
