import { GameEngine } from '../../src/game/engine';
import { decideAiMove } from '../../src/game/ai';
import { DECK_PRESETS } from '../../src/game/constants';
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

interface Row {
  reason: string;
  winner: string;
  seconds: number;
  crowns: string;
  towerDamage: [number, number];
  cards: [number, number];
  towersLeft: number;
}

function runMatch(blue: CardId[], red: CardId[]): Row {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.decks.blue = [...blue];
  engine.decks.red = [...red];
  engine.startMatch('local2p', 'tactician');

  const dt = 1 / 60;
  let aiTimer = 0.9;
  let steps = 0;
  while (engine.phase !== 'gameover' && steps < 240 * 60) {
    aiTimer -= dt;
    if (engine.phase === 'playing' && aiTimer <= 0) {
      for (const team of ['blue', 'red'] as Team[]) {
        const enemy: Team = team === 'blue' ? 'red' : 'blue';
        const move = decideAiMove(team, engine.players[team], engine.players[enemy].energy, engine.units, engine.towers, 'tactician', engine.doubleEnergy, (t, c, x, y) => engine.isValidDrop(t, c, x, y));
        if (move) engine.tryPlayCard(team, move.slot, move.x, move.y, false);
      }
      aiTimer = 0.5;
    }
    engine.step(dt);
    steps++;
  }
  const result = engine.result;
  return {
    reason: result?.reason ?? 'timeout',
    winner: String(result?.winner ?? 'none'),
    seconds: Math.round(engine.elapsed),
    crowns: `${result?.blueCrowns ?? 0}:${result?.redCrowns ?? 0}`,
    towerDamage: [result?.blueStats.towerDamage ?? 0, result?.redStats.towerDamage ?? 0],
    cards: [result?.blueStats.cardsPlayed ?? 0, result?.redStats.cardsPlayed ?? 0],
    towersLeft: engine.towers.filter((t) => !t.destroyed).length,
  };
}

const runs = Number(process.argv[2] ?? 20);
const deckA = DECK_PRESETS.find((p) => p.id === 'frost-rail')!;
const deckB = DECK_PRESETS.find((p) => p.id === 'sky-siege')!;

const rows: Row[] = [];
for (let i = 0; i < runs; i++) {
  rows.push(i % 2 === 0 ? runMatch(deckA.cards, deckB.cards) : runMatch(deckB.cards, deckA.cards));
}

const timeout = rows.filter((r) => /Тай-брейк|время|timeout/i.test(r.reason)).length;
const citadel = rows.filter((r) => /Цитадель/i.test(r.reason)).length;
const avg = (values: number[]): number => Math.round(values.reduce((a, b) => a + b, 0) / values.length);

console.log('matches:', rows.length);
console.log('citadel finishers:', citadel, '| timeout finishers:', timeout, '| other:', rows.length - citadel - timeout);
console.log('avg duration:', avg(rows.map((r) => r.seconds)) + 's');
console.log('avg tower damage per side:', avg(rows.map((r) => r.towerDamage[0])), '/', avg(rows.map((r) => r.towerDamage[1])));
console.log('avg cards played per side:', avg(rows.map((r) => r.cards[0])), '/', avg(rows.map((r) => r.cards[1])));
console.log('avg towers left of 6:', avg(rows.map((r) => r.towersLeft)).toFixed(0));
console.log('reasons sample:', Array.from(new Set(rows.map((r) => r.reason))).slice(0, 4).join(' | '));
