import { GameEngine } from '../../src/game/engine';

/**
 * Rocket regression:
 * - flies for exactly 1.8s, not earlier/later;
 * - detonates at the cast point;
 * - radius 65 hits inside and spares just outside;
 * - tower damage is 30% (234).
 *
 *   node .sim-build/tools/sim/rocket-accuracy.js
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

function newEngine(): GameEngine {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.startMatch('local2p', 'normal');
  return engine;
}

function step(engine: GameEngine, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    engine.players.blue.energy = 0;
    engine.players.red.energy = 0;
    engine.step(1 / 60);
  }
}

const target = { x: 270, y: 300 };
const inside = { x: 270, y: 250 }; // 50 from centre: inside 65 radius + reactor radius 21
const outside = { x: 270, y: 210 }; // 90 from centre: outside 65 + 21

// 1. Timing: rocket is in flight at 1.7s, gone at 1.9s.
const timing = newEngine();
(timing as unknown as { spawnCardEffect: (team: string, card: string, x: number, y: number) => void })
  .spawnCardEffect('blue', 'rocket', target.x, target.y);
step(timing, 1.7);
const inFlight = timing.projectiles.some((p) => p.kind === 'rocket');
step(timing, 0.2);
const afterLanding = !timing.projectiles.some((p) => p.kind === 'rocket');
const timingOk = inFlight && afterLanding;
console.log((timingOk ? 'PASS' : 'FAIL') + ' flight: in flight at 1.7s=' + inFlight + ', gone at 1.9s=' + afterLanding);

// 2. Damage/radius: target and inside take the hit; outside does not.
const damage = newEngine();
const spawn = (damage as unknown as {
  spawnSingleUnit: (team: string, cardId: string, x: number, y: number, deploy?: number) => void;
}).spawnSingleUnit.bind(damage);
spawn('red', 'reactor', target.x, target.y, 0);
spawn('red', 'reactor', inside.x, inside.y, 0);
spawn('red', 'reactor', outside.x, outside.y, 0);
(damage as unknown as {
  spawnCardEffect: (team: string, card: string, x: number, y: number) => void;
}).spawnCardEffect('blue', 'rocket', target.x, target.y);
step(damage, 2.05);
const reactors = damage.units.filter((u) => u.team === 'red' && u.cardId === 'reactor');
const by = (p: { x: number; y: number }) => reactors.find((u) => Math.abs(u.x - p.x) < 2 && Math.abs(u.y - p.y) < 2)!;
const targetUnit = by(target);
const insideUnit = by(inside);
// Reactor at y=167 is nudged to the nearest free red-side spot; find it by HP.
const outsideUnit = reactors.find((u) => u.hp > 700)!;
const radiusOk = targetUnit.hp < 200 && insideUnit.hp < 200 && outsideUnit.hp > 700;
const outsideDist = Math.round(Math.hypot(outsideUnit.x - target.x, outsideUnit.y - target.y));
console.log(
  (radiusOk ? 'PASS' : 'FAIL') + ' radius 65: centre ' + Math.round(targetUnit.hp) +
  ', inside50 ' + Math.round(insideUnit.hp) + ', outside' + outsideDist + ' ' + Math.round(outsideUnit.hp)
);

// 3. Cast point: the projectile's target is exactly the cast point.
const point = newEngine();
(point as unknown as { spawnCardEffect: (team: string, card: string, x: number, y: number) => void })
  .spawnCardEffect('blue', 'rocket', target.x, target.y);
const projectile = point.projectiles.find((p) => p.kind === 'rocket')!;
const pointOk = projectile.targetX === target.x && projectile.targetY === target.y;
console.log((pointOk ? 'PASS' : 'FAIL') + ' target point: ' + projectile.targetX + ',' + projectile.targetY);

// 4. Tower damage: 30% of 780 = 234.
const towerTest = newEngine();
const redTower = towerTest.towers.find((t) => t.team === 'red' && t.slot === 'left')!;
const before = redTower.hp;
(towerTest as unknown as { spawnCardEffect: (team: string, card: string, x: number, y: number) => void })
  .spawnCardEffect('blue', 'rocket', redTower.x, redTower.y);
step(towerTest, 2.05);
const towerDamage = before - redTower.hp;
const towerOk = Math.round(towerDamage) === 234;
console.log((towerOk ? 'PASS' : 'FAIL') + ' tower damage: ' + Math.round(towerDamage) + ' (expect 234)');

if (!timingOk || !radiusOk || !pointOk || !towerOk) process.exitCode = 1;
else console.log('Rocket flight, radius and tower multiplier hold.');
