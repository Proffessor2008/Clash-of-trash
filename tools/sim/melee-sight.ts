import { GameEngine } from '../../src/game/engine';
import { CARDS, BRIDGE_RIGHT_X, MELEE_SIGHT_RANGE, RIVER_TOP } from '../../src/game/constants';

/**
 * Melee sight regression:
 * a melee unit on the tile just beyond the right bridge must lock a
 * building-target enemy placed slightly left of the centre line.
 *
 * The target is at x=250 (20 px left of centre); edge distance from
 * x=440 is 190 - radii ~ 150.5, so 190 sight holds it. A defensive
 * building almost 2 cells off the centre seam (x=335 from x=100) is
 * outside 190 and must not pull the unit away from the citadel.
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

const y = RIVER_TOP - 16;
const meleeTargetingGround = ['fighter', 'swarm', 'valkyrie', 'bulwark', 'stalker', 'leviathan', 'shards', 'wasps', 'duelist', 'stormtroopers'] as const;
let failures = 0;
for (const cardId of meleeTargetingGround) {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.startMatch('local2p', 'normal');
  const spawn = (engine as unknown as {
    spawnSingleUnit: (team: string, cardId: string, x: number, y: number, deploy?: number) => void;
  }).spawnSingleUnit.bind(engine);
  spawn('blue', cardId, BRIDGE_RIGHT_X, y, 0);
  spawn('red', 'golem', 250, y, 0);
  const unit = engine.units.find((u) => u.team === 'blue' && u.cardId === cardId)!;
  const golem = engine.units.find((u) => u.team === 'red' && u.cardId === 'golem')!;
  engine.step(1 / 60);
  const locked = unit.lockedTargetKey === 'u:' + golem.id;
  if (!locked) failures++;
  console.log(
    (locked ? 'PASS' : 'FAIL') + ' ' + cardId.padEnd(13) +
    ' range=' + MELEE_SIGHT_RANGE + ' lock=' + unit.lockedTargetKey + ' (golem ' + golem.id + ')'
  );
}
// A defensive building almost 2 cells off the seam must stay outside sight.
const farEngine = new GameEngine(() => {}, undefined, { audio: null });
farEngine.startMatch('local2p', 'normal');
const spawnFar = (farEngine as unknown as {
  spawnSingleUnit: (team: string, cardId: string, x: number, y: number, deploy?: number) => void;
}).spawnSingleUnit.bind(farEngine);
const redLeft = farEngine.towers.find((t) => t.team === 'red' && t.slot === 'left')!;
redLeft.destroyed = true;
redLeft.hp = 0;
const farCitadel = farEngine.towers.find((t) => t.team === 'red' && t.slot === 'citadel')!;
spawnFar('blue', 'fighter', 100, y, 0);
spawnFar('red', 'pylon', 335, y, 0);
const farFighter = farEngine.units.find((u) => u.team === 'blue' && u.cardId === 'fighter')!;
const pylon = farEngine.units.find((u) => u.team === 'red' && u.cardId === 'pylon')!;
farEngine.step(1 / 60);
const farOk = farFighter.lockedTargetKey !== 'u:' + pylon.id && farFighter.lockedTargetKey === 't:' + farCitadel.id;
console.log(
  (farOk ? 'PASS' : 'FAIL') + ' far pylon x=335: target=' + farFighter.lockedTargetKey +
  ' (citadel ' + farCitadel.id + ', pylon ' + pylon.id + ')'
);
if (!farOk) failures++;
const allLock = failures === 0 && MELEE_SIGHT_RANGE === 190;
if (!allLock) process.exitCode = 1;
else console.log('All ground-targeting melee units lock the centre-left unit; far off-lane buildings are ignored.');
// Building-target melee units use the same effective sight, but they never target enemy units by design.
void CARDS;
