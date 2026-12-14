import { GameEngine } from '../../src/game/engine';
import { CARDS, BRIDGE_RIGHT_X, MELEE_SIGHT_RANGE, RIVER_TOP } from '../../src/game/constants';

/**
 * Melee sight regression:
 * a melee unit on the tile just beyond the right bridge must lock a
 * building-target enemy placed slightly left of the centre line.
 *
 * The target is at x=210 (60 px left of centre); edge distance from
 * x=440 is 230 - fighter.radius - golem.radius ~ 190.5. The old 190 cap
 * dropped this lock; the new 220 melee sight holds it.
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
  spawn('red', 'golem', 210, y, 0);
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
const allLock = failures === 0 && MELEE_SIGHT_RANGE === 220;
if (!allLock) process.exitCode = 1;
else console.log('All ground-targeting melee units lock the centre-left building-target unit.');
// Building-target melee units use the same effective sight, but they never target enemy units by design.
void CARDS;
