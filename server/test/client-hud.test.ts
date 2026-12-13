import test from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../../src/game/engine';
import { ARENA_W, POCKET_BLUE_MIN_Y, POCKET_RED_MAX_Y, RIVER_BOTTOM } from '../../src/game/constants';
import type { CardId, GameAudio, HudSnapshot, SoundCue, Team } from '../../src/game/types';
import { OnlineSoundRecorder } from '../src/onlineAudio';
import type { MatchState } from '../../src/game/net-protocol';
import { hudFromState, resultFromEnd, resultFromOver, syncEngineFromState } from '../../src/net/remoteMatch';

function wirePlayer(crowns: number, energy = 7): MatchState['blue'] {
  return {
    energy,
    hand: ['archer', 'fighter', 'medic', 'orb'] as CardId[],
    next: 'archer',
    crowns,
    citadelHp: 3142,
    selectedSlot: null,
  };
}

function wireState(phase: string, blueCrowns: number, redCrowns: number): MatchState {
  return {
    t: 'match.state',
    matchId: 1,
    tick: 1,
    timeLeft: 0,
    doubleEnergy: false,
    overtime: false,
    phase,
    blue: wirePlayer(blueCrowns),
    red: wirePlayer(redCrowns),
    units: [],
    towers: [],
    projectiles: [],
    bombs: [],
    events: [],
  };
}

const overWire = {
  winner: 'blue' as const,
  blueCrowns: 2,
  redCrowns: 1,
  byForfeit: false,
  duration: 180,
};

const endWire = {
  t: 'match.end' as const,
  matchId: 1,
  winner: 'blue' as const,
  blueCrowns: 2,
  redCrowns: 1,
  duration: 180,
  ranked: true,
  byForfeit: false,
  trophyDelta: 30,
  coins: 10,
  cards: [],
  profile: { trophies: 30, best_trophies: 30, wins: 1, losses: 0, draws: 0, streak: 1, level: 1 },
};

test('онлайн: экран итогов не пропадает после match.end и обновления профиля', () => {
  const emitted: { snapshot: HudSnapshot | null } = { snapshot: null };
  const engine = new GameEngine((snap) => {
    emitted.snapshot = snap;
  }, undefined, { audio: null });
  engine.mode = 'online';
  engine.phase = 'playing';
  engine.result = null;

  // Live snapshot: no result yet.
  syncEngineFromState(engine, wireState('playing', 2, 1), 'blue');
  const base = engine.getSnapshot();
  const playingHud = hudFromState(wireState('playing', 2, 1), 'blue', base, null);
  assert.equal(playingHud.phase, 'playing');
  assert.equal(playingHud.result, null);

  // The server's final snapshot carries phase=gameover but no result payload;
  // the HUD still shows a fallback game-over screen while match.over is in flight.
  syncEngineFromState(engine, wireState('gameover', 2, 1), 'blue');
  const fallbackHud = hudFromState(wireState('gameover', 2, 1), 'blue', base, playingHud);
  assert.equal(fallbackHud.phase, 'gameover');
  assert.ok(fallbackHud.result, 'пока идёт match.over, должен быть fallback-результат');

  // match.over: the engine owns the result, so every later emitHud keeps it.
  const overResult = resultFromOver(overWire, 'blue');
  engine.phase = 'gameover';
  engine.result = overResult;
  engine.emitHud(true);
  assert.equal(emitted.snapshot?.phase, 'gameover');
  assert.equal(emitted.snapshot?.result, overResult);

  // match.end replaces the placeholder with the rewarded result.
  const endResult = resultFromEnd(endWire, 'blue');
  engine.result = endResult;
  engine.emitHud(true);
  assert.equal(emitted.snapshot?.result, endResult);

  // The regression: applyServerProfile() calls emitHud() after match.end.
  // It used to replace the game-over screen with a snapshot whose result is null.
  engine.emitHud(true);
  assert.equal(emitted.snapshot?.phase, 'gameover', 'обновление профиля не должно убирать экран итогов');
  assert.equal(emitted.snapshot?.result, endResult, 'обновление профиля не должно стирать результат');

  // A delayed "playing" snapshot must not resurrect the finished battle.
  syncEngineFromState(engine, wireState('playing', 2, 1), 'blue');
  assert.equal(engine.phase, 'gameover');
  const lateHud = hudFromState(wireState('playing', 2, 1), 'blue', base, {
    ...fallbackHud,
    result: endResult,
  });
  assert.equal(lateHud.phase, 'gameover');
  assert.equal(lateHud.result, endResult);

  // A fresh online battle clears the previous result.
  engine.phase = 'playing';
  engine.result = null;
  engine.emitHud(true);
  assert.equal(emitted.snapshot?.phase, 'playing');
  assert.equal(emitted.snapshot?.result, null);
});
test('2v2: HUD берёт своё место, союзника и двух соперников', () => {
  const state: MatchState = {
    ...wireState('playing', 1, 1),
    blue: wirePlayer(1, 5),
    red: wirePlayer(1, 6),
    blue2: wirePlayer(1, 7),
    red2: wirePlayer(1, 8),
  };
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.mode = 'online';

  syncEngineFromState(engine, state, 'blue', 1);
  assert.equal(engine.players.blue.energy, 7, 'own state is blue seat 1');
  assert.equal(engine.players.red.energy, 6, 'primary enemy is red seat 0');

  const base = engine.getSnapshot();
  const blueHud = hudFromState(state, 'blue', base, null, null, 1);
  assert.equal(blueHud.mode, '2v2');
  assert.equal(blueHud.blue.energy, 7, 'local tray = blue2');
  assert.equal(blueHud.ally?.energy, 5, 'ally tray = blue1');
  assert.equal(blueHud.red.energy, 6, 'top enemy = red1');
  assert.equal(blueHud.enemyAlly?.energy, 8, 'second enemy = red2');

  const redHud = hudFromState(state, 'red', base, null, null, 0);
  assert.equal(redHud.blue.energy, 6, 'local red seat 0 is rendered as blue');
  assert.equal(redHud.ally?.energy, 8, 'ally = red2');
  assert.equal(redHud.red.energy, 5, 'top enemy = blue1');
  assert.equal(redHud.enemyAlly?.energy, 7, 'second enemy = blue2');
});

test('онлайн: сервер записывает мировые звуки и не рассылает UI-звуки', () => {
  const recorder = new OnlineSoundRecorder();
  recorder.playSelect();
  recorder.playMatchStart();
  recorder.playDeploy('blue', 'troop');
  recorder.playMelee();
  recorder.playTowerShot(true);
  recorder.playTowerDestroy(false);
  recorder.playVictory();
  assert.deepEqual(recorder.drain(), [
    { id: 'deploy', team: 'blue', role: 'troop' },
    { id: 'melee' },
    { id: 'towerShot', heavy: true },
    { id: 'towerDestroy', citadel: false },
  ]);
  assert.deepEqual(recorder.drain(), []);
});

test('онлайн: звуковые события из снапшота проигрываются и для зеркальной стороны', () => {
  const played: SoundCue[] = [];
  const audio = {
    isMuted: () => true,
    playCue: (cue: SoundCue) => played.push(cue),
  } as unknown as GameAudio;
  const engine = new GameEngine(() => {}, undefined, { audio });
  engine.mode = 'online';
  engine.phase = 'playing';

  const state: MatchState = {
    ...wireState('playing', 0, 0),
    events: [{ k: 's', cue: { id: 'melee' } }, { k: 's', cue: { id: 'towerShot', heavy: true } }],
  };
  // `red` mirrors the whole world; sound cues must pass through unchanged.
  syncEngineFromState(engine, state, 'red');
  assert.deepEqual(played, [
    { id: 'melee' },
    { id: 'towerShot', heavy: true },
  ]);
});
test('территория: две снесённые боковые башни объединяют зоны высадки', () => {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.mode = 'online';
  engine.phase = 'playing';
  const centerX = ARENA_W / 2;
  const bluePocketY = POCKET_BLUE_MIN_Y + 20;
  const redPocketY = POCKET_RED_MAX_Y - 20;

  const destroySideTowers = (team: Team, slots: Array<'left' | 'right'>): void => {
    for (const tower of engine.towers) {
      if (tower.team === team && tower.slot !== 'citadel' && slots.includes(tower.slot)) {
        tower.destroyed = true;
      }
    }
  };

  // No side tower destroyed: the forward centre strip is not deployable.
  assert.equal(engine.isInsideTerritory('blue', 'fighter', centerX, bluePocketY), false);
  assert.equal(engine.isInsideTerritory('red', 'fighter', centerX, redPocketY), false);

  // One side tower: only its half opens, the centre stays blocked.
  destroySideTowers('red', ['left']);
  assert.equal(engine.isPocketUnlocked('blue', 'left'), true);
  assert.equal(engine.isInsideTerritory('blue', 'fighter', ARENA_W / 2 - 60, bluePocketY), true);
  assert.equal(engine.isInsideTerritory('blue', 'fighter', centerX, bluePocketY), false);
  assert.ok(
    engine.clampDropPoint('blue', 'fighter', centerX, bluePocketY).y >= RIVER_BOTTOM + 16,
    'при одной башне центр должен откатываться в базовую зону'
  );

  // Both side towers: the pockets merge into one continuous deployable area.
  destroySideTowers('red', ['right']);
  assert.equal(engine.isInsideTerritory('blue', 'fighter', centerX, bluePocketY), true);
  const clampedBlue = engine.clampDropPoint('blue', 'fighter', centerX, bluePocketY);
  assert.ok(Math.abs(clampedBlue.x - centerX) < 1);
  assert.ok(Math.abs(clampedBlue.y - bluePocketY) < 1, 'центр не должен откатываться в базу');

  // Red uses the same merged rule for the destroyed blue towers.
  destroySideTowers('blue', ['left', 'right']);
  assert.equal(engine.isInsideTerritory('red', 'fighter', centerX, redPocketY), true);
  const clampedRed = engine.clampDropPoint('red', 'fighter', centerX, redPocketY);
  assert.ok(Math.abs(clampedRed.y - redPocketY) < 1);
});

test('деплой: юнит — валидная цель, получает урон и может погибнуть, но не двигается и не атакует', () => {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.mode = 'online';
  engine.phase = 'playing';
  engine.units = [];

  const spawn = (
    engine as unknown as {
      spawnSingleUnit: (team: Team, cardId: CardId, x: number, y: number, deploy?: number) => void;
    }
  ).spawnSingleUnit.bind(engine);
  spawn('blue', 'fighter', 270, 300, 30);
  spawn('red', 'fighter', 270, 278, 0);

  const blue = engine.units.find((unit) => unit.team === 'blue')!;
  const red = engine.units.find((unit) => unit.team === 'red')!;
  assert.ok(blue.deployTimer > 0);
  assert.equal(blue.hp, blue.maxHp);

  // Enemies acquire and shoot a deploying unit immediately.
  assert.equal((engine as any).canUnitTarget(red, blue), true);
  const redTower = engine.towers.find((tower) => tower.team === 'red' && tower.slot !== 'citadel')!;
  assert.equal((engine as any).canTowerTarget(redTower, blue), true);

  const startX = blue.x;
  const startY = blue.y;
  const startHp = blue.hp;
  for (let i = 0; i < 45; i += 1) engine.step(1 / 30);

  assert.ok(blue.deployTimer > 0, 'деплой ещё идёт');
  assert.ok(blue.hp < startHp, 'юнит получает урон во время деплоя');
  assert.equal(blue.x, startX, 'юнит не двигается во время деплоя');
  assert.equal(blue.y, startY);
  assert.equal(blue.lockedTargetKey, null, 'юнит не выбирает цель');
  assert.equal(blue.attackAnim, 0, 'юнит не атакует');

  // Death during deploy is allowed; cleanup removes the unit.
  (engine as any).applyDamage(
    'red',
    { key: `u:${blue.id}`, kind: 'unit', unit: blue, x: blue.x, y: blue.y, radius: blue.radius },
    99999,
    true
  );
  engine.step(1 / 30);
  assert.equal(blue.hp, 0);
  assert.equal(engine.units.some((unit) => unit.id === blue.id), false);
});

function phaseEngine(): GameEngine {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.mode = 'online';
  engine.phase = 'playing';
  engine.units = [];
  return engine;
}

test('фазы: последняя минута основного времени — двойной эликсир', () => {
  const engine = phaseEngine();
  engine.timeLeft = 60.01;
  engine.step(1 / 60);
  assert.equal(engine.overtime, false);
  assert.equal(engine.doubleEnergy, true);
  assert.equal(engine.tripleEnergy, false);
});

test('фазы: при равном счёте в 0:00 начинается овертайм на 2 минуты', () => {
  const engine = phaseEngine();
  engine.timeLeft = 0.05;
  engine.step(0.1);
  assert.equal(engine.overtime, true);
  assert.ok(engine.timeLeft > 119 && engine.timeLeft <= 120);
  assert.equal(engine.doubleEnergy, true);
  assert.equal(engine.tripleEnergy, false);
});

test('фазы: последняя минута овертайма — тройной эликсир', () => {
  const engine = phaseEngine();
  engine.timeLeft = 0.05;
  engine.step(0.1); // overtime starts at 120
  engine.timeLeft = 60.01;
  engine.step(1 / 60);
  assert.equal(engine.overtime, true);
  assert.equal(engine.tripleEnergy, true);
});

test('фазы: в 0:00 больше снесённых башен — победа по коронам', () => {
  const engine = phaseEngine();
  engine.timeLeft = 0.05;
  const redTower = engine.towers.find((tower) => tower.team === 'red' && tower.slot === 'right')!;
  redTower.hp = 0;
  engine.step(0.1);
  assert.equal(engine.result?.winner, 'blue');
  assert.equal(engine.phase, 'gameover');
});

test('фазы: в овертайме первая снесённая башня приносит победу', () => {
  const engine = phaseEngine();
  engine.overtime = true;
  engine.timeLeft = 100;
  const redTower = engine.towers.find((tower) => tower.team === 'red' && tower.slot === 'right')!;
  redTower.hp = 0;
  engine.step(1 / 30);
  for (let i = 0; i < 40; i += 1) engine.step(1 / 30);
  assert.equal(engine.pendingResult?.winner, 'blue');
});

test('фазы: одновременный снос башен в одну секунду продолжает овертайм', () => {
  const engine = phaseEngine();
  engine.overtime = true;
  engine.timeLeft = 100;
  const redTower = engine.towers.find((tower) => tower.team === 'red' && tower.slot === 'right')!;
  const blueTower = engine.towers.find((tower) => tower.team === 'blue' && tower.slot === 'right')!;
  redTower.hp = 0;
  blueTower.hp = 0;
  engine.step(1 / 30);
  for (let i = 0; i < 40; i += 1) engine.step(1 / 30);
  assert.equal(engine.phase, 'playing');
  assert.equal(engine.overtime, true);
  assert.equal(engine.pendingResult, null);
});

test('фазы: равный HP слабейших башен в конце овертайма — ничья', () => {
  const engine = phaseEngine();
  engine.overtime = true;
  engine.timeLeft = 0.05;
  engine.step(0.1);
  assert.equal(engine.phase, 'gameover');
  assert.equal(engine.result?.winner, 'draw');
});

test('фазы: тай-брейк сносит слабейшую башню и присуждает победу', () => {
  const engine = phaseEngine();
  engine.overtime = true;
  engine.timeLeft = 0.05;
  const redCitadel = engine.towers.find((tower) => tower.team === 'red' && tower.slot === 'citadel')!;
  redCitadel.hp = 100;
  engine.step(0.1); // overtime expires -> tiebreaker
  assert.equal(engine.tiebreak, true);
  assert.equal(engine.units.length, 0);
  for (let i = 0; i < 90; i += 1) engine.step(1 / 30);
  assert.equal(engine.phase, 'gameover');
  assert.equal(engine.result?.winner, 'blue');
});
