import { GameEngine } from '../../src/game/engine';
import { CARDS } from '../../src/game/constants';
import type { CardId, Team } from '../../src/game/types';

/** Shared headless sandbox used by duel.ts and duel-matrix.ts. */

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => {
    store.set(k, v);
  },
  removeItem: (k: string) => {
    store.delete(k);
  },
  clear: () => store.clear(),
  key: (i: number) => Array.from(store.keys())[i] ?? null,
  get length() {
    return store.size;
  },
} as Storage;

const SWARM_OFFSETS: ReadonlyArray<{ dx: number; dy: number }> = [
  { dx: 0, dy: 0 },
  { dx: -17, dy: -11 },
  { dx: 17, dy: -11 },
  { dx: -17, dy: 12 },
  { dx: 17, dy: 12 },
];

/** Empty arena with no towers and no energy income. */
export function createDuelArena(): GameEngine {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.startMatch('local2p', 'normal');
  engine.towers = [];
  return engine;
}

/** Spawns one card, respecting multi-unit cards (swarm, imp). */
export function spawnCard(
  engine: GameEngine,
  team: Team,
  cardId: CardId,
  x: number,
  y: number
): void {
  const count = CARDS[cardId].count ?? 1;
  const engineAny = engine as unknown as {
    spawnSingleUnit: (t: Team, c: CardId, x: number, y: number, d: number) => void;
  };
  for (let i = 0; i < count; i++) {
    const offset = SWARM_OFFSETS[i] ?? { dx: 0, dy: 0 };
    engineAny.spawnSingleUnit(team, cardId, x + offset.dx, y + offset.dy, 0);
  }
}

function anyAlive(engine: GameEngine, team: Team): boolean {
  return engine.units.some((u) => u.team === team && u.hp > 0);
}

function runUntilResolved(engine: GameEngine, seconds: number): 'a' | 'b' | 'draw' | 'timeout' {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    engine.players.blue.energy = 0;
    engine.players.red.energy = 0;
    engine.step(1 / 60);
    const blueAlive = anyAlive(engine, 'blue');
    const redAlive = anyAlive(engine, 'red');
    if (!blueAlive && !redAlive) return 'draw';
    if (!blueAlive) return 'b';
    if (!redAlive) return 'a';
  }
  return 'timeout';
}

/** Isolated 1-card duel on an empty arena (no towers, no energy, no AI). */
export function duelCards(a: CardId, b: CardId, seconds = 30): 'a' | 'b' | 'draw' | 'timeout' {
  const engine = createDuelArena();
  spawnCard(engine, 'blue', a, 270, 560);
  spawnCard(engine, 'red', b, 270, 668);
  return runUntilResolved(engine, seconds);
}

/** 2v2 duel: two cards per side on an empty arena. */
export function duelPairs(
  a1: CardId,
  a2: CardId,
  b1: CardId,
  b2: CardId,
  seconds = 32
): 'a' | 'b' | 'draw' | 'timeout' {
  const engine = createDuelArena();
  spawnCard(engine, 'blue', a1, 246, 548);
  spawnCard(engine, 'blue', a2, 294, 548);
  spawnCard(engine, 'red', b1, 246, 680);
  spawnCard(engine, 'red', b2, 294, 680);
  return runUntilResolved(engine, seconds);
}
