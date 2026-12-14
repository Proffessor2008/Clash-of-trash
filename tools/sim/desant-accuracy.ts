import { GameEngine } from '../../src/game/engine';
import { CARDS, RIVER_TOP, RIVER_BOTTOM } from '../../src/game/constants';

/**
 * Desant regression:
 * - lands after the configured deployTime, not earlier/later;
 * - spawns exactly 3 ground Swarm drones at the cast point;
 * - river is not a valid drop;
 * - no direct damage (tower HP is unchanged by the pod itself).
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
const riverY = (RIVER_TOP + RIVER_BOTTOM) / 2;

// 1. Timing and count.
const timing = newEngine();
const redTowerBefore = timing.towers.find((t) => t.team === 'red' && t.slot === 'left')!.hp;
(timing as unknown as { spawnCardEffect: (team: string, card: string, x: number, y: number) => void })
  .spawnCardEffect('blue', 'desant', target.x, target.y);
const projectile = timing.projectiles.find((p) => p.kind === 'desant')!;
const pointOk = projectile.targetX === target.x && projectile.targetY === target.y;
const delay = CARDS.desant.deployTime ?? 0.8;
step(timing, delay - 0.1);
const dronesEarly = timing.units.filter((u) => u.team === 'blue' && u.cardId === 'swarm').length;
step(timing, 0.2);
const dronesAfter = timing.units.filter((u) => u.team === 'blue' && u.cardId === 'swarm').length;
const timingOk = dronesEarly === 0 && dronesAfter === 3;
console.log(
  (timingOk ? 'PASS' : 'FAIL') + ' timing (' + delay + 's): drones at ' + (delay - 0.1) +
  's=' + dronesEarly + ', after=' + dronesAfter
);

// 2. Settlement around the cast point.
const drones = timing.units.filter((u) => u.team === 'blue' && u.cardId === 'swarm');
const nearTarget = drones.every((u) => Math.hypot(u.x - target.x, u.y - target.y) <= 60);
console.log((nearTarget ? 'PASS' : 'FAIL') + ' placement: all 3 drones within 60 px');

// 3. River is not a legal drop.
const noRiver = !timing.isInsideTerritory('blue', 'desant', 270, riverY);
const landOk = timing.isInsideTerritory('blue', 'desant', 270, 300);
console.log((noRiver && landOk ? 'PASS' : 'FAIL') + ' target: river denied=' + noRiver + ', land allowed=' + landOk);

// 4. The pod itself deals no direct tower damage; drones have not reached it yet at 0.9s.
const redTowerAfter = timing.towers.find((t) => t.team === 'red' && t.slot === 'left')!.hp;
const noDirect = Math.abs(redTowerAfter - redTowerBefore) < 0.001;
console.log((noDirect ? 'PASS' : 'FAIL') + ' direct damage: ' + Math.round(redTowerBefore - redTowerAfter) + ' (expect 0)');

if (!pointOk || !timingOk || !nearTarget || !noRiver || !landOk || !noDirect) process.exitCode = 1;
else console.log('Desant timing, spawn count, target and no-direct-damage hold.');
