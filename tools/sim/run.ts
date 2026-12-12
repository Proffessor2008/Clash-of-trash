import { GameEngine } from '../../src/game/engine';
import { decideAiMove } from '../../src/game/ai';
import { CARDS, DECK_PRESETS } from '../../src/game/constants';
import type { CardId, Difficulty, Team } from '../../src/game/types';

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

interface MatchOutcome {
  winner: Team | 'draw' | 'timeout';
  blueCrowns: number;
  redCrowns: number;
  seconds: number;
  seen: Set<CardId>;
  errors: string[];
}

const NEW_CARDS: CardId[] = ['bulwark', 'medic', 'stalker', 'mortar', 'leviathan', 'imp'];

/**
 * Both sides are driven by the exact same policy and cadence, so the only variable
 * left is the deck composition. The engine's own bot AI is disabled by using local2p.
 */
export function runMatch(
  blueDeck: CardId[],
  redDeck: CardId[],
  difficulty: Difficulty = 'tactician',
  maxSeconds = 240,
  redDifficulty: Difficulty = difficulty
): MatchOutcome {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.decks.blue = [...blueDeck];
  engine.decks.red = [...redDeck];
  engine.startMatch('local2p', difficulty);

  const dt = 1 / 60;
  let steps = 0;
  let aiTimer = 0.9;
  const errors: string[] = [];
  const seen = new Set<CardId>();
  const limit = Math.round(maxSeconds * 60);

  const play = (team: Team): void => {
    const enemy: Team = team === 'blue' ? 'red' : 'blue';
    const move = decideAiMove(
      team,
      engine.players[team],
      engine.players[enemy].energy,
      engine.units,
      engine.towers,
      team === 'blue' ? difficulty : redDifficulty,
      engine.doubleEnergy,
      (t, c, x, y) => engine.isValidDrop(t, c, x, y)
    );
    if (move) engine.tryPlayCard(team, move.slot, move.x, move.y, false);
  };

  while (engine.phase !== 'gameover' && steps < limit) {
    aiTimer -= dt;
    if (engine.phase === 'playing' && aiTimer <= 0) {
      try {
        play('blue');
        play('red');
      } catch (err) {
        errors.push('ai: ' + (err as Error).message);
      }
      aiTimer = 0.5;
    }

    engine.step(dt);
    steps++;

    if (steps % 30 === 0) {
      for (const u of engine.units) {
        if (!Number.isFinite(u.x) || !Number.isFinite(u.y) || !Number.isFinite(u.hp)) {
          errors.push('NaN unit ' + u.cardId);
        }
        if (u.hp > u.maxHp + 0.5) errors.push('overheal ' + u.cardId);
        if (u.x < 0 || u.x > 540 || u.y < 0 || u.y > 820) errors.push('off-arena ' + u.cardId);
        if (NEW_CARDS.includes(u.cardId)) seen.add(u.cardId);
      }
      for (const p of engine.projectiles) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) errors.push('NaN projectile ' + p.kind);
      }
    }
  }

  return {
    winner: engine.result?.winner ?? 'timeout',
    blueCrowns: engine.result?.blueCrowns ?? 0,
    redCrowns: engine.result?.redCrowns ?? 0,
    seconds: Math.round(engine.elapsed),
    seen,
    errors: Array.from(new Set(errors)),
  };
}

function aiDuel(): void {
  const runs = Number(process.argv[3] ?? 40);
  const deck = DECK_PRESETS.find((preset) => preset.id === 'frost-rail')!.cards;
  let tacticianWins = 0;
  let normalWins = 0;
  let draws = 0;
  let totalSeconds = 0;
  for (let i = 0; i < runs; i++) {
    const blueIsTactician = i % 2 === 0;
    const result = runMatch(
      deck,
      deck,
      blueIsTactician ? 'tactician' : 'normal',
      240,
      blueIsTactician ? 'normal' : 'tactician'
    );
    totalSeconds += result.seconds;
    if (result.winner === 'draw' || result.winner === 'timeout') draws++;
    else if (result.winner === 'blue') blueIsTactician ? tacticianWins++ : normalWins++;
    else blueIsTactician ? normalWins++ : tacticianWins++;
  }
  const decided = tacticianWins + normalWins;
  console.log('tactician vs normal (same deck, sides swapped):');
  console.log('tactician', tacticianWins, '| normal', normalWins, '| draws', draws);
  console.log('tactician winrate:', decided ? ((tacticianWins / decided) * 100).toFixed(1) + '%' : 'n/a');
  console.log('avg match length:', Math.round(totalSeconds / runs) + 's');
}

function main(): void {
  if (process.argv[2] === 'ai') {
    aiDuel();
    return;
  }
  const runs = Number(process.argv[2] ?? 6);
  const decks = DECK_PRESETS.map((p) => ({ name: p.name, cards: p.cards }));
  const seen = new Set<CardId>();
  const allErrors = new Set<string>();
  const rows: Array<{ a: string; b: string; aWins: number; bWins: number; draws: number; avgSec: number }> = [];

  for (let i = 0; i < decks.length; i++) {
    for (let j = 0; j < decks.length; j++) {
      let aWins = 0;
      let bWins = 0;
      let draws = 0;
      let totalSec = 0;
      for (let k = 0; k < runs; k++) {
        const r = runMatch(decks[i].cards, decks[j].cards, 'tactician');
        totalSec += r.seconds;
        for (const c of r.seen) seen.add(c);
        for (const e of r.errors) allErrors.add(e);
        if (r.winner === 'blue') aWins++;
        else if (r.winner === 'red') bWins++;
        else draws++;
      }
      rows.push({ a: decks[i].name, b: decks[j].name, aWins, bWins, draws, avgSec: Math.round(totalSec / runs) });
    }
  }

  const stats = new Map<string, { wins: number; losses: number; draws: number }>();
  for (const r of rows) {
    if (r.a === r.b) continue; // mirror games say nothing about deck strength
    const a = stats.get(r.a) ?? { wins: 0, losses: 0, draws: 0 };
    a.wins += r.aWins;
    a.losses += r.bWins;
    a.draws += r.draws;
    stats.set(r.a, a);
    const b = stats.get(r.b) ?? { wins: 0, losses: 0, draws: 0 };
    b.losses += r.aWins;
    b.wins += r.bWins;
    b.draws += r.draws;
    stats.set(r.b, b);
  }

  console.log('deck\twinrate\twins\tlosses\tdraws');
  for (const [name, s] of stats) {
    const decided = s.wins + s.losses;
    const wr = decided > 0 ? ((s.wins / decided) * 100).toFixed(1) : 'n/a';
    console.log(name + '\t' + wr + '%\t' + s.wins + '\t' + s.losses + '\t' + s.draws);
  }

  console.log('\nhead-to-head (row deck A winrate vs column, mirrors excluded):');
  const names = decks.map((d) => d.name);
  console.log(['A\\B', ...names].join('\t'));
  for (let i = 0; i < decks.length; i++) {
    const cells = [names[i]];
    for (let j = 0; j < decks.length; j++) {
      const r = rows.find((x) => x.a === names[i] && x.b === names[j])!;
      const decided = r.aWins + r.bWins;
      cells.push(decided ? Math.round((r.aWins / decided) * 100) + '%' : '-');
    }
    console.log(cells.join('\t'));
  }

  const avgSec = Math.round(rows.reduce((acc, r) => acc + r.avgSec, 0) / rows.length);
  console.log('\navg match length:', avgSec + 's');
  console.log('new cards seen:', Array.from(seen).join(', ') || 'none');
  console.log('errors:', allErrors.size ? Array.from(allErrors).slice(0, 12).join(' | ') : 'none');
  console.log('cards in rotation:', Object.keys(CARDS).length);
}

main();
