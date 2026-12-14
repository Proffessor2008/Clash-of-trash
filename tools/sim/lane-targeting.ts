import { GameEngine } from '../../src/game/engine';

/**
 * Lane targeting regression:
 * when the preferred side tower is dead, a unit placed on that side must
 * target the citadel — not the surviving opposite side tower.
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

function check(cardId: string): boolean {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.startMatch('local2p', 'normal');
  const spawn = (engine as unknown as {
    spawnSingleUnit: (team: string, cardId: string, x: number, y: number, deploy?: number) => void;
  }).spawnSingleUnit.bind(engine);
  // Red left side tower is gone; red right tower and citadel remain.
  const redLeft = engine.towers.find((t) => t.team === 'red' && t.slot === 'left')!;
  redLeft.destroyed = true;
  redLeft.hp = 0;
  const citadel = engine.towers.find((t) => t.team === 'red' && t.slot === 'citadel')!;
  spawn('blue', cardId, 100, 700, 0);
  const unit = engine.units.find((u) => u.team === 'blue' && u.cardId === cardId)!;
  engine.step(1 / 60);
  const target = unit.lockedTargetKey;
  const ok = target === 't:' + citadel.id;
  console.log(
    (ok ? 'PASS' : 'FAIL') + ' ' + cardId.padEnd(13) + ' target=' + target + ' (citadel ' + citadel.id + ')'
  );
  return ok;
}

const cards = ['golem', 'raider', 'ram', 'icebreaker', 'fighter', 'archer', 'valkyrie', 'swarm', 'stormtroopers'];
let ok = true;
for (const card of cards) ok = check(card) && ok;
if (!ok) process.exitCode = 1;
else console.log('Dead-side units follow the lane to the citadel, not the surviving side tower.');
