import test from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../../src/game/engine';
import { DEFAULT_BLUE_DECK } from '../../src/game/constants';
import { DEFAULT_MATCH_RULES, type TrainingOptions } from '../../src/game/matchRules';

function options(overrides: Partial<TrainingOptions> = {}): TrainingOptions {
  return {
    rules: { ...DEFAULT_MATCH_RULES },
    playerCardLevel: 7,
    aiCardLevel: 3,
    playerTowerLevel: 6,
    aiTowerLevel: 4,
    playerDeck: DEFAULT_BLUE_DECK,
    aiDeck: DEFAULT_BLUE_DECK,
    difficulty: 'normal',
    aiEnabled: false,
    aiFrozen: true,
    ...overrides,
  };
}

function destroyRedCitadel(engine: GameEngine): void {
  const citadel = engine.towers.find((tower) => tower.team === 'red' && tower.slot === 'citadel');
  assert.ok(citadel);
  citadel.hp = 0;
}

function tick(engine: GameEngine, seconds: number): void {
  const frames = Math.ceil(seconds / 0.05);
  for (let i = 0; i < frames; i += 1) engine.step(0.05);
}

test('тренировка: бесконечное время, энергия 99 и гибель Цитадели', () => {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.startTraining(
    options({
      rules: {
        ...DEFAULT_MATCH_RULES,
        timeLimit: false,
        winCondition: 'citadel',
        infiniteEnergy: true,
        startEnergy: 10,
        maxEnergy: 99,
        doubleEnergyAtSec: null,
      },
    })
  );

  assert.equal(engine.mode, 'training');
  assert.equal(engine.getSnapshot().timeLimit, false);
  assert.equal(engine.timeLeft, Number.POSITIVE_INFINITY);
  assert.equal(engine.players.blue.maxEnergy, 99);
  assert.equal(engine.getSnapshot().blue.maxEnergy, 99);
  assert.equal(engine.teamCardLevels.blue.archer, 7);
  assert.equal(engine.teamCardLevels.red.archer, 3);
  assert.equal(engine.teamTowerLevels.blue, 6);
  assert.equal(engine.teamTowerLevels.red, 4);

  tick(engine, 0.1);
  assert.ok(engine.players.blue.energy >= 90, 'infinite energy keeps the gauge full');

  destroyRedCitadel(engine);
  tick(engine, 0.1);
  assert.equal(engine.phase, 'finishing');
  tick(engine, 1.4);
  assert.equal(engine.phase, 'gameover');
  assert.ok(engine.result);
  assert.equal(engine.result.winner, 'blue');
  assert.equal(engine.result.reward, null, 'training never awards profile progress');
});

test('тренировка: песочница без победы не завершается от сноса Цитадели', () => {
  const engine = new GameEngine(() => {}, undefined, { audio: null });
  engine.startTraining(
    options({
      rules: {
        ...DEFAULT_MATCH_RULES,
        timeLimit: false,
        winCondition: 'none',
        infiniteEnergy: true,
        maxEnergy: 99,
      },
    })
  );

  destroyRedCitadel(engine);
  tick(engine, 0.5);
  assert.equal(engine.phase, 'playing', 'sandbox continues after the citadel falls');
  assert.equal(engine.getSnapshot().blue.crowns, 3);
});
