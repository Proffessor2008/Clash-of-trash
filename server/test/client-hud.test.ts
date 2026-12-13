import test from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../../src/game/engine';
import type { CardId, GameAudio, HudSnapshot, SoundCue } from '../../src/game/types';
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
