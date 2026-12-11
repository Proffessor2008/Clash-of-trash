import { GameEngine } from '../../src/game/engine';
import { decideAiMove } from '../../src/game/ai';
import { DECK_PRESETS } from '../../src/game/constants';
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

const deckA = DECK_PRESETS.find((p) => p.id === 'frost-rail')!;
const deckB = DECK_PRESETS.find((p) => p.id === 'sky-siege')!;

function run(blue: CardId[], red: CardId[], towerScale: number, towerDamageScale: number) {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.decks.blue = [...blue];
  engine.decks.red = [...red];
  engine.startMatch('local2p', 'tactician');
  for (const tower of engine.towers) {
    tower.maxHp = Math.round(tower.maxHp * towerScale);
    tower.hp = tower.maxHp;
    tower.displayHp = tower.maxHp;
    tower.damage = Math.round(tower.damage * towerDamageScale);
  }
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
  const result = engine.result;
  return {
    citadel: /Цитадель/.test(result?.reason ?? ''),
    tags: (result?.blueCrowns ?? 0) + (result?.redCrowns ?? 0),
    seconds: Math.round(engine.elapsed),
  };
}

function trial(label: string, towerScale: number, damageScale: number, runs: number): void {
  let citadel = 0;
  let tags = 0;
  let seconds = 0;
  for (let i = 0; i < runs; i++) {
    const row = i % 2 === 0 ? run(deckA.cards, deckB.cards, towerScale, damageScale) : run(deckB.cards, deckA.cards, towerScale, damageScale);
    if (row.citadel) citadel++;
    tags += row.tags;
    seconds += row.seconds;
  }
  console.log(
    label.padEnd(28) +
      ' citadel ' + String(citadel).padStart(2) + '/' + runs +
      '  avg crowns ' + (tags / runs).toFixed(2) +
      '  avg ' + Math.round(seconds / runs) + 's'
  );
}

trial('baseline', 1, 1, 16);
trial('towers -15% hp', 0.85, 1, 16);
trial('towers -30% hp', 0.7, 1, 16);
trial('towers -15% hp, -20% dmg', 0.85, 0.8, 16);
trial('towers -30% hp, -20% dmg', 0.7, 0.8, 16);
