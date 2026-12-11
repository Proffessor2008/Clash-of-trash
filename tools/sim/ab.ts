import { GameEngine } from '../../src/game/engine';
import { decideAiMove } from '../../src/game/ai';
import { CARDS, DECK_PRESETS } from '../../src/game/constants';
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

const strong = DECK_PRESETS.find((p) => p.id === 'frost-rail')!.cards;
const others = ['classic', 'sky-siege', 'river-rush', 'cyber-mix'].map(
  (id) => DECK_PRESETS.find((p) => p.id === id)!.cards
);

function run(blue: CardId[], red: CardId[]): 'blue' | 'red' | 'draw' {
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
  return (engine.result?.winner ?? 'draw') as 'blue' | 'red' | 'draw';
}

function trial(label: string, runsPerPair: number): void {
  let wins = 0;
  let losses = 0;
  for (const other of others) {
    for (let i = 0; i < runsPerPair; i++) {
      const strongBlue = i % 2 === 0;
      const winner = strongBlue ? run(strong, other) : run(other, strong);
      const strongWon = strongBlue ? winner === 'blue' : winner === 'red';
      const strongLost = strongBlue ? winner === 'red' : winner === 'blue';
      if (strongWon) wins++;
      else if (strongLost) losses++;
    }
  }
  const rate = (wins / Math.max(1, wins + losses)) * 100;
  console.log(label.padEnd(34) + ' winrate ' + rate.toFixed(0) + '%  (' + wins + 'W/' + losses + 'L)');
}

const pylonHp = CARDS.pylon.hp!;
const frostFreeze = CARDS.frost.freezeDuration!;
const frostTower = CARDS.frost.towerFreezeDuration!;
const cryoSlow = CARDS.cryomage.slowDuration!;

trial('baseline', 4);

CARDS.pylon.hp = Math.round(pylonHp * 0.85);
trial('pylon hp -15%', 4);
CARDS.pylon.hp = pylonHp;

CARDS.frost.freezeDuration = 2.7;
CARDS.frost.towerFreezeDuration = 1.8;
trial('frost freeze 3.2 -> 2.7', 4);
CARDS.frost.freezeDuration = frostFreeze;
CARDS.frost.towerFreezeDuration = frostTower;

CARDS.cryomage.slowDuration = 2.2;
trial('cryo slow 2.6 -> 2.2', 4);
CARDS.cryomage.slowDuration = cryoSlow;

trial('baseline (repeat)', 4);
