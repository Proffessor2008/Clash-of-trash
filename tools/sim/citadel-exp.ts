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

const decks = DECK_PRESETS.map((p) => p.cards);
const pick = (i: number) => decks[i % decks.length];

function run(blue: CardId[], red: CardId[], citadelScale: number) {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.decks.blue = [...blue];
  engine.decks.red = [...red];
  engine.startMatch('local2p', 'tactician');
  if (citadelScale !== 1) {
    for (const tower of engine.towers) {
      if (tower.slot !== 'citadel') continue;
      tower.maxHp = Math.round(tower.maxHp * citadelScale);
      tower.hp = tower.maxHp;
      tower.displayHp = tower.maxHp;
    }
  }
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
  const citadelHp = Math.min(
    ...engine.towers.filter((t) => t.slot === 'citadel').map((t) => t.hp)
  );
  return { citadel: /Цитадель/.test(result?.reason ?? ''), crowns: (result?.blueCrowns ?? 0) + (result?.redCrowns ?? 0), citadelHp, seconds: Math.round(engine.elapsed) };
}

function trial(label: string, scale: number, runs: number): void {
  let finishers = 0;
  let crowns = 0;
  let minHp = 0;
  for (let i = 0; i < runs; i++) {
    const row = run(pick(i), pick(i + 2), scale);
    if (row.citadel) finishers++;
    crowns += row.crowns;
    minHp += row.citadelHp;
  }
  console.log(
    label.padEnd(26) + ' citadel ' + String(finishers).padStart(2) + '/' + runs +
      '  crowns ' + (crowns / runs).toFixed(2) + '  avg lowest citadel hp ' + Math.round(minHp / runs)
  );
}

trial('baseline 3000', 1, 20);
trial('citadel 2400 (-20%)', 0.8, 20);
trial('citadel 2100 (-30%)', 0.7, 20);
trial('citadel 1800 (-40%)', 0.6, 20);
