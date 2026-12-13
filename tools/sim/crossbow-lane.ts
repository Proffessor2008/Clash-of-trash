import { GameEngine } from '../../src/game/engine';
import { BRIDGE_LEFT_X, BRIDGE_RIGHT_X, CARDS, CITADEL_RANGE, TOWER_CONFIG, TOWER_POSITIONS, RIVER_TOP, RIVER_BOTTOM } from '../../src/game/constants';

/**
 * Geometry regression for the siege crossbow:
 * - standing at the river edge on a lane, it reaches that lane's tower;
 * - standing in the centre, it reaches neither lane tower;
 * - it can never chain two towers in one lifetime.
 *
 *   node .sim-build/tools/sim/crossbow-lane.js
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

function runCase(
  label: string,
  placeX: number,
  placeY: number,
  expected: 'left' | 'right' | 'none'
): boolean {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.startMatch('local2p', 'normal');
  (engine as unknown as {
    spawnSingleUnit: (team: string, cardId: string, x: number, y: number, deploy?: number) => void;
  }).spawnSingleUnit('blue', 'crossbow', placeX, placeY, 0);

  for (let i = 0; i < 40 * 60; i++) {
    engine.players.blue.energy = 0;
    engine.players.red.energy = 0;
    engine.step(1 / 60);
  }

  const red = engine.towers.filter((t) => t.team === 'red');
  const left = red.find((t) => t.slot === 'left')!;
  const right = red.find((t) => t.slot === 'right')!;
  const citadel = red.find((t) => t.slot === 'citadel')!;
  const laneOk =
    expected === 'none'
      ? left.hp === left.maxHp && right.hp === right.maxHp
      : expected === 'left'
        ? left.hp < left.maxHp && right.hp === right.maxHp
        : right.hp < right.maxHp && left.hp === left.maxHp;
  const ok = laneOk && citadel.hp === citadel.maxHp;
  console.log(
    (ok ? 'PASS' : 'FAIL') +
      ' ' + label +
      ' | left ' + Math.round(left.hp) + '/' + left.maxHp +
      ' right ' + Math.round(right.hp) + '/' + right.maxHp +
      ' citadel ' + Math.round(citadel.hp) + '/' + citadel.maxHp
  );
  return ok;
}

// The river bank is at y=444 for blue. The crossbow can sit at y=452.
const laneY = RIVER_BOTTOM + 8;
const leftX = TOWER_POSITIONS.blue.left.x;
const rightX = TOWER_POSITIONS.blue.right.x;
const centerX = 270;

const laneLeft = runCase('lane left edge', leftX, laneY, 'left');
const laneRight = runCase('lane right edge', rightX, laneY, 'right');
const center = runCase('centre between lanes', centerX, laneY, 'none');
const crossfire = crossfireTest();

function towerTargets(placeY: number): { hp: number; maxHp: number } {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.startMatch('local2p', 'normal');
  const spawn = (engine as unknown as {
    spawnSingleUnit: (team: string, cardId: string, x: number, y: number, deploy?: number) => void;
  }).spawnSingleUnit.bind(engine);
  // Stationary building: it cannot walk off the bridge during the test.
  spawn('blue', 'pylon', leftX, placeY, 0);
  for (let i = 0; i < 2 * 60; i++) {
    engine.players.blue.energy = 0;
    engine.players.red.energy = 0;
    engine.step(1 / 60);
  }
  const unit = engine.units.find((u) => u.team === 'blue' && u.cardId === 'pylon');
  return { hp: unit?.hp ?? 0, maxHp: unit?.maxHp ?? 0 };
}

// A unit hugging the far side of the left tower must not be acquired by the right tower.
function crossfireTest(): boolean {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.startMatch('local2p', 'normal');
  const spawn = (engine as unknown as {
    spawnSingleUnit: (team: string, cardId: string, x: number, y: number, deploy?: number) => void;
  }).spawnSingleUnit.bind(engine);
  const pylonX = leftX + TOWER_CONFIG.lane.radius + 10;
  spawn('blue', 'pylon', pylonX, TOWER_POSITIONS.red.left.y, 0);
  for (let i = 0; i < 0.5 * 60; i++) {
    engine.players.blue.energy = 0;
    engine.players.red.energy = 0;
    engine.step(1 / 60);
  }
  const right = engine.towers.find((t) => t.team === 'red' && t.slot === 'right')!;
  const ok = right.lockedTargetKey === null;
  console.log((ok ? 'PASS' : 'FAIL') + ' opposite tower target: ' + String(right.lockedTargetKey));
  return ok;
}

const bank = towerTargets(RIVER_TOP - 1); // own side of the bank
const bridge = towerTargets(RIVER_TOP + 1); // 1 px onto the bridge
// Pylon decays ~29 HP/s; the bank unit also takes tower shots, the bridge unit must not.
const bankOk = bank.hp < bank.maxHp - 100;
const bridgeOk = bridge.hp > bank.hp + 100;
console.log(
  (bankOk ? 'PASS' : 'FAIL') + ' bank unit is shot: ' + Math.round(bank.hp) + '/' + Math.round(bank.maxHp) +
  ' | ' + (bridgeOk ? 'PASS' : 'FAIL') + ' bridge unit is neutral: ' + Math.round(bridge.hp) + '/' + Math.round(bridge.maxHp)
);

// Geometry guards: lane towers reach exactly their bank, citadel reaches exactly its bank.
const laneReach = RIVER_TOP - TOWER_POSITIONS.red.left.y;
// Citadel is a last-line tower: 166.6 px reaches 2 cells forward from the side tower's front edge.
const citadelReach = CITADEL_RANGE;
const maxUnitRadius = Math.max(...Object.values(CARDS).map((c) => c.radius ?? 0));
const separation = BRIDGE_RIGHT_X - BRIDGE_LEFT_X;
const crossfireEdge = separation - 2 * TOWER_CONFIG.lane.radius - 2 * maxUnitRadius;
const spacingOk = crossfireEdge > TOWER_CONFIG.lane.range;
const geometryOk =
  TOWER_CONFIG.lane.range === laneReach &&
  TOWER_CONFIG.citadel.range === citadelReach &&
  spacingOk &&
  RIVER_TOP === 376 &&
  RIVER_BOTTOM === 444;
console.log(
  (spacingOk ? 'PASS' : 'FAIL') +
    ' side tower separation ' + separation + ' > crossfire edge ' + crossfireEdge +
    ' (range ' + TOWER_CONFIG.lane.range + ', max unit radius ' + maxUnitRadius + ')'
);
console.log(
  (geometryOk ? 'PASS' : 'FAIL') +
    ' tower ranges: lane ' + TOWER_CONFIG.lane.range + ' (' + laneReach + '), citadel ' +
    TOWER_CONFIG.citadel.range + ' (' + citadelReach + ')'
);

if (!laneLeft || !laneRight || !center || !geometryOk || !bankOk || !bridgeOk || !crossfire) process.exitCode = 1;
else console.log('Crossbow geometry, tower bank ranges and bridge neutrality hold.');
