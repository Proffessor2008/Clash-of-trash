import test from 'node:test';
import assert from 'node:assert/strict';
import { FriendlyDraft } from '../src/friendlyDraft';
import type { DraftStateWire } from '../../src/game/net-protocol';
import type { CardId, Team } from '../../src/game/types';

function makeDraft(mode: 'draft' | 'megadraft') {
  const states = new Map<number, DraftStateWire>();
  let decks: Record<Team, CardId[]> | null = null;
  const draft = new FriendlyDraft({
    draftId: 1,
    mode,
    participants: [
      { userId: 10, side: 'blue' },
      { userId: 20, side: 'red' },
    ],
    now: () => 0,
    rng: () => 0.1,
    turnMs: 60_000,
    onState: (userId, state) => states.set(userId, state),
    onComplete: (result) => {
      decks = result;
    },
    onCancel: () => undefined,
  });
  draft.start();
  return { draft, states, decks: () => decks };
}

test('Мегавыбор: пул 30 случайных карт, змейка и по 8 карт в колодах', () => {
  const { draft, states, decks } = makeDraft('megadraft');
  const initial = states.get(10)!;
  assert.equal(initial.pool?.length, 30);
  assert.equal(initial.totalRounds, 16);

  const order: Team[] = [];
  for (let turn = 0; turn < 16; turn += 1) {
    const blueState = states.get(10)!;
    const side = blueState.turn;
    order.push(side);
    const actor = side === 'blue' ? 10 : 20;
    const state = states.get(actor)!;
    const card = state.pool?.find((entry) => entry.owner === null);
    assert.ok(card);
    assert.equal(draft.pick(actor, card.id), true);
  }

  assert.deepEqual(order, [
    'blue',
    'red', 'red',
    'blue', 'blue',
    'red', 'red',
    'blue', 'blue',
    'red', 'red',
    'blue', 'blue',
    'red', 'red',
    'blue',
  ]);
  assert.equal(decks()?.blue.length, 8);
  assert.equal(decks()?.red.length, 8);
  assert.equal(new Set(decks()!.blue).size, 8);
  assert.equal(new Set(decks()!.red).size, 8);
});

test('Обычный драфт: оба игрока выбирают параллельно, по 8 карт в колодах', () => {
  const { draft, states, decks } = makeDraft('draft');
  const initial = states.get(10)!;
  assert.equal(initial.totalRounds, 4);
  assert.ok(initial.offer);
  assert.ok(states.get(20)!.offer, 'второй игрок тоже должен видеть свою пару');

  for (let round = 0; round < 4; round += 1) {
    const blueState = states.get(10)!;
    const redState = states.get(20)!;
    assert.ok(blueState.offer);
    assert.ok(redState.offer);
    assert.equal(draft.pick(10, blueState.offer![0]), true);
    assert.equal(draft.pick(20, redState.offer![0]), true);
  }

  assert.equal(states.get(10)!.yourPicks.length, 4);
  assert.equal(states.get(20)!.yourPicks.length, 4);
  assert.equal(decks()?.blue.length, 8);
  assert.equal(decks()?.red.length, 8);
  assert.equal(new Set(decks()!.blue).size, 8);
  assert.equal(new Set(decks()!.red).size, 8);
});
