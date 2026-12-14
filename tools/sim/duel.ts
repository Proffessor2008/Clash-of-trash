import { GameEngine } from '../../src/game/engine';
import { CARDS } from '../../src/game/constants';
import type { CardId } from '../../src/game/types';

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
  clear: () => store.clear(),
  key: (i: number) => Array.from(store.keys())[i] ?? null,
  get length() { return store.size; },
} as Storage;

function spawn(engine: GameEngine, team: 'blue' | 'red', cardId: CardId, x: number, y: number): void {
  const count = CARDS[cardId].count ?? 1;
  const offsets = [
    [0, 0],
    [-17, -11],
    [17, -11],
    [-17, 12],
    [17, 12],
  ];
  for (let i = 0; i < count; i++) {
    const [dx, dy] = offsets[i] ?? [0, 0];
    (engine as unknown as {
      spawnSingleUnit: (t: string, c: CardId, x: number, y: number, d: number) => void;
    }).spawnSingleUnit(team, cardId, x + dx, y + dy, 0);
  }
}

/** Isolated 1-card duel on an empty arena (no towers, no energy, no AI). */
export function duel(a: CardId, b: CardId, seconds = 26): 'a' | 'b' | 'draw' {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.startMatch('local2p', 'normal');
  engine.towers = [];
  spawn(engine, 'blue', a, 270, 560);
  spawn(engine, 'red', b, 270, 668);

  const dt = 1 / 60;
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    engine.players.blue.energy = 0;
    engine.players.red.energy = 0;
    engine.step(dt);
    const blueAlive = engine.units.some((u) => u.team === 'blue' && u.hp > 0);
    const redAlive = engine.units.some((u) => u.team === 'red' && u.hp > 0);
    if (!blueAlive && !redAlive) return 'draw';
    if (!blueAlive) return 'b';
    if (!redAlive) return 'a';
  }
  return 'draw';
}

interface Case {
  a: CardId;
  b: CardId;
  expect: 'a' | 'b' | 'draw';
  note: string;
}

// Expectations below are the *design contract* after the first measured pass:
// where a pure duel disagrees with team-level counterplay, the note says so explicitly.
const cases: Case[] = [
  { a: 'fighter', b: 'archer', expect: 'a', note: 'melee closes on the archer' },
  { a: 'archer', b: 'interceptor', expect: 'b', note: 'interceptor is a 4-cost bruiser; archer wins only with a tower/escort' },
  { a: 'bulwark', b: 'swarm', expect: 'a', note: 'armor 18 shrugs off 4x54 drone chip' },
  { a: 'bulwark', b: 'sniper', expect: 'a', note: 'pure duel: bulwark out-HPs the rail; sniper needs a screen' },
  { a: 'bulwark', b: 'valkyrie', expect: 'b', note: 'armor 18 barely dents 124-damage whirlwind hits' },
  { a: 'bulwark', b: 'leviathan', expect: 'b', note: '5-cost bruiser beats the 4-cost wall' },
  { a: 'stalker', b: 'archer', expect: 'a', note: 'assassin deletes the backline' },
  { a: 'stalker', b: 'valkyrie', expect: 'b', note: 'whirlwind catches the assassin' },
  { a: 'stalker', b: 'pylon', expect: 'b', note: 'turret sees the assassin inside 104' },
  { a: 'mortar', b: 'swarm', expect: 'b', note: 'dead zone: swarm hugs the gun' },
  { a: 'mortar', b: 'archer', expect: 'b', note: 'artillery must be screened; a rusher wins the duel' },
  { a: 'mortar', b: 'sniper', expect: 'a', note: 'the shell out-ranges and out-trades the railgun' },
  { a: 'leviathan', b: 'fighter', expect: 'a', note: 'bruiser out-trades a swordsman' },
  { a: 'leviathan', b: 'interceptor', expect: 'b', note: 'air is the beast weakness' },
  { a: 'imp', b: 'archer', expect: 'draw', note: 'two bombers trade into the archer: both sides die' },
  { a: 'imp', b: 'pylon', expect: 'b', note: 'turret shoots the bomber before contact' },
  { a: 'medic', b: 'fighter', expect: 'b', note: 'support alone loses' },
  { a: 'cryomage', b: 'stalker', expect: 'b', note: 'assassin kills the caster' },
  // New-wave contracts: air is the clean answer to the ground tank killer.
  { a: 'duelist', b: 'wasps', expect: 'b', note: 'air swarm outranges the zweihander' },
  { a: 'duelist', b: 'interceptor', expect: 'b', note: 'air bruiser is untouchable' },
  { a: 'duelist', b: 'bulwark', expect: 'a', note: 'four 300-damage hits crack the wall' },
  { a: 'duelist', b: 'sniper', expect: 'a', note: 'sniper needs a screen: two shots are not enough' },
  { a: 'wasps', b: 'bulwark', expect: 'a', note: 'armor does not help against the air layer' },
  { a: 'wasps', b: 'archer', expect: 'b', note: 'archer one-shots each wasp' },
  { a: 'raider', b: 'pylon', expect: 'a', note: 'building-only pressure out-trades the turret' },
  { a: 'raider', b: 'swarm', expect: 'b', note: 'swarm free-hits a building-only raider' },
  { a: 'colossus', b: 'sniper', expect: 'b', note: 'sniper out-ranges and free-hits the siege walker' },
  { a: 'colossus', b: 'pylon', expect: 'a', note: '230 range beats the 152 turret' },
  { a: 'shards', b: 'imp', expect: 'b', note: 'one blast wipes the trio' },
  { a: 'shards', b: 'archer', expect: 'b', note: 'archer one-shots each shard' },
  { a: 'pyromancer', b: 'duelist', expect: 'b', note: 'two 300-damage swings end the caster' },
  { a: 'pyromancer', b: 'interceptor', expect: 'b', note: 'air bruiser survives the splash and closes' },
  { a: 'drake', b: 'shards', expect: 'a', note: 'flying splash kills the ground trio' },
  { a: 'drake', b: 'fighter', expect: 'a', note: 'ground melee cannot answer the flyer' },
  { a: 'drake', b: 'wasps', expect: 'a', note: 'range 110 lets the drake land two splashes before the swarm closes' },
  { a: 'drake', b: 'interceptor', expect: 'b', note: 'air bruiser out-DPSes the drake' },
  { a: 'drake', b: 'pyromancer', expect: 'b', note: 'heavier splash and HP win the air trade' },
  { a: 'drake', b: 'pylon', expect: 'b', note: 'turret outranges and shoots air' },
  { a: 'stormtroopers', b: 'fighter', expect: 'a', note: 'five independent axes out-trade one swordsman' },
  { a: 'stormtroopers', b: 'pyromancer', expect: 'a', note: 'five axes out-trade the lone pyromancer; splash needs a screen or tower' },
];

let pass = 0;
for (const c of cases) {
  const result = duel(c.a, c.b);
  const ok = result === c.expect;
  if (ok) pass++;
  console.log(
    (ok ? 'PASS' : 'FAIL') +
      '  ' + c.a.padEnd(11) + ' vs ' + c.b.padEnd(11) +
      ' -> ' + result + ' (expect ' + c.expect + ')  ' + c.note
  );
}
console.log('\n' + pass + '/' + cases.length + ' matchup contracts hold');
