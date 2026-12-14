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

test('Мегавыбор: пул 24 карты, змейка и по 8 карт в колодах', () => {
  const { draft, states, decks } = makeDraft('megadraft');
  const initial = states.get(10)!;
  assert.equal(initial.pool?.length, 24);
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

test('Обычный драфт: очередь после соперника, пара карт и по 8 карт в колодах', () => {
  const { draft, states, decks } = makeDraft('draft');
  const initial = states.get(10)!;
  assert.equal(initial.totalRounds, 8);
  assert.ok(initial.offer);
  assert.equal(states.get(20)!.offer, null, 'второй игрок ждёт своей очереди');

  for (let turn = 0; turn < 8; turn += 1) {
    const blueState = states.get(10)!;
    const side = blueState.turn;
    const actor = side === 'blue' ? 10 : 20;
    const state = states.get(actor)!;
    assert.ok(state.offer, 'в свой ход игрок видит пару');
    assert.equal(draft.pick(actor, state.offer![0]), true);
  }

  assert.equal(states.get(10)!.yourPicks.length, 4);
  assert.equal(states.get(20)!.yourPicks.length, 4);
  assert.equal(decks()?.blue.length, 8);
  assert.equal(decks()?.red.length, 8);
  assert.equal(new Set(decks()!.blue).size, 8);
  assert.equal(new Set(decks()!.red).size, 8);
});
