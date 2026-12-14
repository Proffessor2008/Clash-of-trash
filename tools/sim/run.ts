import { GameEngine } from '../../src/game/engine';
import { decideAiMove } from '../../src/game/ai';
import { CARDS, DECK_PRESETS } from '../../src/game/constants';
import type { CardId, Difficulty, PlayerStats, Team } from '../../src/game/types';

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
  blueTowerHp: number;
  redTowerHp: number;
  blueTowersAlive: number;
  redTowersAlive: number;
  seconds: number;
  seen: Set<CardId>;
  errors: string[];
  blueStats: PlayerStats;
  redStats: PlayerStats;
}

const NEW_CARDS: CardId[] = [
  'bulwark',
  'medic',
  'stalker',
  'mortar',
  'leviathan',
  'imp',
  'shards',
  'wasps',
  'flak',
  'raider',
  'duelist',
  'pyromancer',
  'colossus',
  'necromancer',
  'drake',
  'inferno',
  'rocket',
  'desant',
  'icebreaker',
  'fang',
  'crater',
  'glitch',
];

/**
 * Both sides are driven by the exact same policy and cadence, so the only variable
 * left is the deck composition. The engine's own bot AI is disabled by using local2p.
 */
export function runMatch(
  blueDeck: CardId[],
  redDeck: CardId[],
  difficulty: Difficulty = 'tactician',
  maxSeconds = 250,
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

  const towerHp = (team: Team): number =>
    engine.towers.filter((t) => t.team === team).reduce((sum, t) => sum + Math.max(0, t.hp), 0);
  const towersAlive = (team: Team): number =>
    engine.towers.filter((t) => t.team === team && t.hp > 0).length;

  return {
    winner: engine.result?.winner ?? 'timeout',
    blueCrowns: engine.result?.blueCrowns ?? 0,
    redCrowns: engine.result?.redCrowns ?? 0,
    blueTowerHp: towerHp('blue'),
    redTowerHp: towerHp('red'),
    blueTowersAlive: towersAlive('blue'),
    redTowersAlive: towersAlive('red'),
    seconds: Math.round(engine.elapsed),
    seen,
    errors: Array.from(new Set(errors)),
    blueStats: { ...engine.players.blue.stats },
    redStats: { ...engine.players.red.stats },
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
  interface Row {
    a: string;
    b: string;
    games: number;
    aWins: number;
    bWins: number;
    draws: number;
    aCrowns: number;
    bCrowns: number;
    aHp: number;
    bHp: number;
    avgSec: number;
  }
  const rows: Row[] = [];

  // Every other game swaps sides, so the matrix measures decks, not the blue half.
  for (let i = 0; i < decks.length; i++) {
    for (let j = 0; j < decks.length; j++) {
      let aWins = 0;
      let bWins = 0;
      let draws = 0;
      let aCrowns = 0;
      let bCrowns = 0;
      let aHp = 0;
      let bHp = 0;
      let totalSec = 0;
      for (let k = 0; k < runs; k++) {
        const swapped = k % 2 === 1;
        const r = swapped
          ? runMatch(decks[j].cards, decks[i].cards, 'tactician')
          : runMatch(decks[i].cards, decks[j].cards, 'tactician');
        totalSec += r.seconds;
        for (const c of r.seen) seen.add(c);
        for (const e of r.errors) allErrors.add(e);
        const blueDeck = swapped ? decks[j] : decks[i];
        const redDeck = swapped ? decks[i] : decks[j];
        const winnerName =
          r.winner === 'blue' ? blueDeck.name : r.winner === 'red' ? redDeck.name : null;
        if (winnerName === decks[i].name) aWins++;
        else if (winnerName === decks[j].name) bWins++;
        else draws++;
        if (swapped) {
          aCrowns += r.redCrowns;
          bCrowns += r.blueCrowns;
          aHp += r.redTowerHp;
          bHp += r.blueTowerHp;
        } else {
          aCrowns += r.blueCrowns;
          bCrowns += r.redCrowns;
          aHp += r.blueTowerHp;
          bHp += r.redTowerHp;
        }
      }
      rows.push({
        a: decks[i].name,
        b: decks[j].name,
        games: runs,
        aWins,
        bWins,
        draws,
        aCrowns,
        bCrowns,
        aHp,
        bHp,
        avgSec: Math.round(totalSec / Math.max(1, runs)),
      });
    }
  }

  interface Stat {
    games: number;
    wins: number;
    losses: number;
    draws: number;
    crowns: number;
    conceded: number;
    hp: number;
    concededHp: number;
  }
  const stats = new Map<string, Stat>();
  const stat = (name: string): Stat => {
    const existing = stats.get(name);
    if (existing) return existing;
    const created: Stat = { games: 0, wins: 0, losses: 0, draws: 0, crowns: 0, conceded: 0, hp: 0, concededHp: 0 };
    stats.set(name, created);
    return created;
  };
  for (const r of rows) {
    if (r.a === r.b) continue; // mirror games say nothing about deck strength
    const a = stat(r.a);
    a.games += r.games;
    a.wins += r.aWins;
    a.losses += r.bWins;
    a.draws += r.draws;
    a.crowns += r.aCrowns;
    a.conceded += r.bCrowns;
    a.hp += r.aHp;
    a.concededHp += r.bHp;
    const b = stat(r.b);
    b.games += r.games;
    b.wins += r.bWins;
    b.losses += r.aWins;
    b.draws += r.draws;
    b.crowns += r.bCrowns;
    b.conceded += r.aCrowns;
    b.hp += r.bHp;
    b.concededHp += r.aHp;
  }

  console.log('deck\tpoints\twinrate\tcrown%\ttowers±\thp±\tgames\twins\tlosses\tdraws');
  for (const [name, s] of stats) {
    const decided = s.wins + s.losses;
    const wr = decided > 0 ? ((s.wins / decided) * 100).toFixed(1) : 'n/a';
    const points = s.games > 0 ? (((s.wins + s.draws * 0.5) / s.games) * 100).toFixed(1) : 'n/a';
    const crownShare =
      s.crowns + s.conceded > 0 ? ((s.crowns / (s.crowns + s.conceded)) * 100).toFixed(1) : 'n/a';
    const towerDiff = s.games > 0 ? (s.crowns - s.conceded) / s.games : 0;
    const hpMargin = s.games > 0 ? (s.hp - s.concededHp) / s.games : 0;
    console.log(
      name + '\t' + points + '%\t' + wr + '%\t' + crownShare + '%\t' +
      (towerDiff >= 0 ? '+' : '') + towerDiff.toFixed(2) + '\t' +
      (hpMargin >= 0 ? '+' : '') + Math.round(hpMargin) + '\t' +
      s.games + '\t' + s.wins + '\t' + s.losses + '\t' + s.draws
    );
  }

  console.log('\nhead-to-head (row deck A points vs column, mirrors excluded):');
  const names = decks.map((d) => d.name);
  console.log(['A\\B', ...names].join('\t'));
  for (let i = 0; i < decks.length; i++) {
    const cells = [names[i]];
    for (let j = 0; j < decks.length; j++) {
      if (i === j) {
        cells.push('—');
        continue;
      }
      const r = rows.find((x) => x.a === names[i] && x.b === names[j])!;
      const points = ((r.aWins + r.draws * 0.5) / Math.max(1, r.games)) * 100;
      cells.push(Math.round(points) + '%');
    }
    console.log(cells.join('\t'));
  }

  const avgSec = Math.round(rows.reduce((acc, r) => acc + r.avgSec, 0) / rows.length);
  console.log('\navg match length:', avgSec + 's');
  console.log('new cards seen:', Array.from(seen).join(', ') || 'none');
  console.log('errors:', allErrors.size ? Array.from(allErrors).slice(0, 12).join(' | ') : 'none');
  console.log('cards in rotation:', Object.keys(CARDS).length);
}

if (require.main === module) main();
