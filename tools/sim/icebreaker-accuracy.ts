import { GameEngine } from '../../src/game/engine';
import { CARDS, SLOW_ATTACK_MULT, SLOW_SPEED_MULT } from '../../src/game/constants';

/**
 * Icebreaker regression:
 * - 2 elixir, targets buildings only;
 * - death explosion 40 in radius 90;
 * - slow 2s, 65% speed and attack;
 * - air is slowed too, units outside radius are not.
 */

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
  clear: () => store.clear(),
  key: (i: number) => Array.from(store.keys())[i] ?? null,
  get length() { return store.size; },
} as Storage;

const engine = new GameEngine(() => {}, undefined, { audio: null });
engine.startMatch('local2p', 'normal');

const spawn = (engine as unknown as {
  spawnSingleUnit: (team: string, cardId: string, x: number, y: number, deploy?: number) => void;
}).spawnSingleUnit.bind(engine);

const center = { x: 270, y: 300 };
spawn('blue', 'icebreaker', center.x, center.y, 0);
spawn('red', 'archer', center.x, center.y - 50, 0); // inside 90 + archer radius
spawn('red', 'archer', center.x, center.y - 160, 0); // outside
spawn('red', 'wasps', center.x + 60, center.y, 0); // air, inside

const breaker = engine.units.find((u) => u.team === 'blue' && u.cardId === 'icebreaker')!;
const near = engine.units.find((u) => u.team === 'red' && u.cardId === 'archer' && Math.abs(u.y - (center.y - 50)) < 2)!;
const far = engine.units.find((u) => u.team === 'red' && u.cardId === 'archer' && Math.abs(u.y - (center.y - 160)) < 2)!;
const air = engine.units.find((u) => u.team === 'red' && u.cardId === 'wasps')!;
const nearHp = near.hp;
const farHp = far.hp;
const airHp = air.hp;

const staticOk =
  CARDS.icebreaker.cost === 2 &&
  CARDS.icebreaker.targets === 'buildings' &&
  CARDS.icebreaker.deathBlast === 40 &&
  CARDS.icebreaker.deathSlowDuration === 2 &&
  CARDS.icebreaker.deathSlowPower === 0.35 &&
  SLOW_SPEED_MULT === 0.65 &&
  SLOW_ATTACK_MULT === 0.65;
console.log((staticOk ? 'PASS' : 'FAIL') + ' static: 2 elixir, buildings-only, 40 blast, 2s slow, slow power 0.35 (65% slow)');

breaker.hp = 0;
engine.step(1 / 60);

const nearDamage = Math.round(nearHp - near.hp);
const farDamage = Math.round(farHp - far.hp);
const airDamage = Math.round(airHp - air.hp);
const slowOk = near.slowTimer > 1.9 && air.slowTimer > 1.9 && far.slowTimer === 0 && near.slowFactor === 0.35 && air.slowFactor === 0.35;
console.log(
  (nearDamage === 40 && airDamage === 40 && farDamage === 0 && slowOk ? 'PASS' : 'FAIL') +
  ' blast: near=' + nearDamage + ', air=' + airDamage + ', far=' + farDamage +
  '; slow near=' + near.slowTimer.toFixed(2) + ', air=' + air.slowTimer.toFixed(2) + ', far=' + far.slowTimer.toFixed(2)
);

// Tower: the death nova also slows the tower, but never slows a unit-building.
const towerEngine = new GameEngine(() => {}, undefined, { audio: null });
towerEngine.startMatch('local2p', 'normal');
const tower = towerEngine.towers.find((t) => t.team === 'red' && t.slot === 'left')!;
const spawnTower = (towerEngine as unknown as {
  spawnSingleUnit: (team: string, cardId: string, x: number, y: number, deploy?: number) => void;
}).spawnSingleUnit.bind(towerEngine);
spawnTower('blue', 'icebreaker', tower.x + 40, tower.y + 40, 0);
const towerBreaker = towerEngine.units.find((u) => u.team === 'blue' && u.cardId === 'icebreaker')!;
towerBreaker.hp = 0;
towerEngine.step(1 / 60);
const towerSlowOk = tower.slowTimer > 1.9 && tower.slowFactor === 0.35;
console.log((towerSlowOk ? 'PASS' : 'FAIL') + ' tower slow: timer=' + tower.slowTimer.toFixed(2) + ', factor=' + tower.slowFactor);

if (!staticOk || nearDamage !== 40 || airDamage !== 40 || farDamage !== 0 || !slowOk || !towerSlowOk) process.exitCode = 1;
else console.log('Icebreaker targets, death blast, radius and slow hold.');
