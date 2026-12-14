import { CARDS, CARD_ORDER } from '../../src/game/constants';
import type { CardId, Team } from '../../src/game/types';
import type {
  DraftCardGroup,
  DraftMode,
  DraftPoolCardWire,
  DraftStateWire,
} from '../../src/game/net-protocol';

interface DraftParticipant {
  userId: number;
  side: Team;
}

export interface FriendlyDraftOptions {
  draftId: number;
  mode: DraftMode;
  participants: DraftParticipant[];
  now: () => number;
  rng: () => number;
  turnMs?: number;
  onState: (userId: number, state: DraftStateWire) => void;
  onComplete: (decks: Record<Team, CardId[]>) => void | Promise<void>;
  onCancel: (reason: string) => void;
  onError?: (userId: number, message: string) => void;
}

const TURN_MS = 30_000;

const PAIR_GROUPS: DraftCardGroup[] = [
  'tank',
  'spell',
  'building',
  'air',
  'support',
  'tank',
  'spell',
  'air',
];

/** Coarse role buckets used by both draft variants. */
export function draftGroup(cardId: CardId): DraftCardGroup {
  const def = CARDS[cardId];
  if (def.role === 'spell') return 'spell';
  if (def.role === 'building') return 'building';
  if (def.moveLayer === 'air' || def.targets === 'both') return 'air';
  if ((def.hp ?? 0) >= 800 || def.cost >= 5) return 'tank';
  return 'support';
}

function shuffled<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rng() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

function groupLists(rng: () => number): Record<DraftCardGroup, CardId[]> {
  const groups: Record<DraftCardGroup, CardId[]> = {
    tank: [],
    spell: [],
    building: [],
    air: [],
    support: [],
  };
  for (const id of CARD_ORDER) groups[draftGroup(id)].push(id);
  for (const key of Object.keys(groups) as DraftCardGroup[]) groups[key] = shuffled(groups[key], rng);
  return groups;
}

/** 30 random cards from the whole collection, with no category split. */
export function buildMegaDraftPool(rng: () => number): DraftPoolCardWire[] {
  return shuffled(CARD_ORDER, rng)
    .slice(0, 30)
    .map((id) => ({ id, group: draftGroup(id), owner: null }));
}

export function buildDraftPairs(rng: () => number): Array<[CardId, CardId]> {
  const groups = groupLists(rng);
  const used = new Set<CardId>();
  const pairs: Array<[CardId, CardId]> = [];

  const takeTwo = (group: DraftCardGroup): [CardId, CardId] | null => {
    const available = groups[group].filter((id) => !used.has(id));
    if (available.length < 2) return null;
    const first = available[0];
    const second = available[1];
    used.add(first);
    used.add(second);
    return [first, second];
  };

  for (const group of PAIR_GROUPS) {
    let pair = takeTwo(group);
    if (!pair) {
      for (const fallback of ['tank', 'spell', 'building', 'air', 'support'] as DraftCardGroup[]) {
        pair = takeTwo(fallback);
        if (pair) break;
      }
    }
    if (pair) pairs.push(pair);
  }

  // Extreme safety net: fill from anything left.
  if (pairs.length < 8) {
    const remaining = shuffled(CARD_ORDER.filter((id) => !used.has(id)), rng);
    while (pairs.length < 8 && remaining.length >= 2) {
      const first = remaining.pop()!;
      const second = remaining.pop()!;
      used.add(first);
      used.add(second);
      pairs.push([first, second]);
    }
  }

  return pairs;
}

/** Snake order for Mega Draft: 1 — 2 — 2 — 2 — 2 — 2 — 2 — 2 — 1. */
export function megaDraftOrder(blue: Team, red: Team): Team[] {
  const order: Team[] = [blue];
  let side: Team = blue;
  for (let block = 0; block < 7; block += 1) {
    side = side === blue ? red : blue;
    order.push(side, side);
  }
  side = side === blue ? red : blue;
  order.push(side);
  return order.slice(0, 16);
}

export class FriendlyDraft {
  public readonly draftId: number;
  public readonly mode: DraftMode;
  public readonly participants: DraftParticipant[];
  public complete = false;

  private readonly options: FriendlyDraftOptions;
  private readonly now: () => number;
  private readonly rng: () => number;
  private readonly turnMs: number;
  private readonly order: Team[];
  private readonly pool: DraftPoolCardWire[] = [];
  private readonly normalPairs: Record<Team, Array<[CardId, CardId]>> = { blue: [], red: [] };
  private readonly normalOfferIndex: Record<Team, number> = { blue: 0, red: 0 };
  private readonly picks: Record<Team, CardId[]> = { blue: [], red: [] };
  private readonly received: Record<Team, CardId[]> = { blue: [], red: [] };
  private turnIndex = 0;
  private turnSide: Team;
  private turnEndsAt: number;
  private normalDeadline: number;

  constructor(options: FriendlyDraftOptions) {
    this.options = options;
    this.draftId = options.draftId;
    this.mode = options.mode;
    this.participants = options.participants;
    this.now = options.now;
    this.rng = options.rng;
    this.turnMs = options.turnMs ?? TURN_MS;
    this.order =
      options.mode === 'megadraft'
        ? megaDraftOrder(options.participants[0].side, options.participants[1].side)
        : Array.from({ length: 8 }, (_, index) =>
            index % 2 === 0 ? options.participants[0].side : options.participants[1].side
          );
    this.turnSide = this.order[0];
    this.turnEndsAt = this.now() + this.turnMs;
    this.normalDeadline = this.now() + this.turnMs;

    if (options.mode === 'megadraft') {
      this.pool.push(...buildMegaDraftPool(this.rng));
    } else {
      const pairs = buildDraftPairs(this.rng);
      this.normalPairs.blue = pairs.slice(0, 4);
      this.normalPairs.red = pairs.slice(4, 8);
    }
  }

  public start(): void {
    this.broadcast();
  }

  public has(userId: number): boolean {
    return this.participants.some((participant) => participant.userId === userId);
  }

  public tick(): void {
    if (this.complete) return;
    if (this.mode === 'draft') {
      if (this.now() >= this.normalDeadline) this.autoPickNormal();
      return;
    }
    if (this.now() >= this.turnEndsAt) this.autoPickMega();
  }

  public pick(userId: number, cardId: CardId): boolean {
    if (this.complete) return false;
    const participant = this.participants.find((entry) => entry.userId === userId);
    if (!participant) return false;

    if (this.mode === 'megadraft') {
      if (participant.side !== this.turnSide) return false;
      const entry = this.pool.find((card) => card.id === cardId && card.owner === null);
      if (!entry) return false;
      entry.owner = participant.side;
      this.picks[participant.side].push(cardId);

      this.turnIndex += 1;
      if (this.turnIndex >= this.order.length) {
        this.finish();
        return true;
      }
      this.turnSide = this.order[this.turnIndex];
      this.turnEndsAt = this.now() + this.turnMs;
      this.broadcast();
      return true;
    }

    const pair = this.normalPairs[participant.side][this.normalOfferIndex[participant.side]];
    if (!pair || !pair.includes(cardId)) return false;
    const other = pair[0] === cardId ? pair[1] : pair[0];
    const opponent = this.participants.find((entry) => entry.side !== participant.side)!;
    this.picks[participant.side].push(cardId);
    this.received[opponent.side].push(other);
    this.normalOfferIndex[participant.side] += 1;

    if (this.picks.blue.length >= 4 && this.picks.red.length >= 4) {
      this.finish();
      return true;
    }
    this.broadcast();
    return true;
  }

  public cancel(reason: string): void {
    if (this.complete) return;
    this.complete = true;
    this.options.onCancel(reason);
  }

  private autoPickMega(): void {
    const available = this.pool.filter((card) => card.owner === null);
    if (available.length === 0) return;
    const userId = this.participants.find((entry) => entry.side === this.turnSide)!.userId;
    this.pick(userId, available[0].id);
  }

  private autoPickNormal(): void {
    for (const side of ['blue', 'red'] as Team[]) {
      while (!this.complete && this.picks[side].length < 4) {
        const pair = this.normalPairs[side][this.normalOfferIndex[side]];
        if (!pair) break;
        const cardId = pair[Math.floor(this.rng() * 2)] ?? pair[0];
        const userId = this.participants.find((entry) => entry.side === side)!.userId;
        if (!this.pick(userId, cardId)) break;
      }
    }
  }

  private finish(): void {
    if (this.complete) return;
    this.complete = true;
    const decks: Record<Team, CardId[]> = {
      blue: this.mode === 'megadraft' ? [...this.picks.blue] : [...this.picks.blue, ...this.received.blue],
      red: this.mode === 'megadraft' ? [...this.picks.red] : [...this.picks.red, ...this.received.red],
    };
    // Shuffle the final order so the same picks do not always sit at the front of the hand queue.
    decks.blue = shuffled(decks.blue, this.rng);
    decks.red = shuffled(decks.red, this.rng);
    this.broadcast();
    void Promise.resolve(this.options.onComplete(decks)).catch((error) => {
      console.error('[friendly-draft] complete handler failed', error);
    });
  }

  private stateFor(side: Team): DraftStateWire {
    const other = side === 'blue' ? 'red' : 'blue';
    const normal = this.mode === 'draft';
    const offer = normal && !this.complete && this.picks[side].length < 4
      ? this.normalPairs[side][this.normalOfferIndex[side]] ?? null
      : null;
    return {
      t: 'draft.state',
      draftId: this.draftId,
      mode: this.mode,
      phase: this.complete ? 'complete' : 'drafting',
      yourSide: side,
      pool:
        this.mode === 'megadraft'
          ? this.pool.map((card) => ({ ...card }))
          : undefined,
      offer,
      yourPicks: [...this.picks[side]],
      opponentPicks: this.mode === 'megadraft' ? [...this.picks[other]] : undefined,
      hiddenReceived: this.received[side].length,
      turn: normal ? side : this.turnSide,
      yourTurn: !this.complete && (normal ? this.picks[side].length < 4 : side === this.turnSide),
      round: normal ? Math.min(4, this.picks[side].length + 1) : Math.min(this.order.length, this.turnIndex + 1),
      totalRounds: normal ? 4 : this.order.length,
      turnEndsAt: normal ? this.normalDeadline : this.turnEndsAt,
    };
  }

  private broadcast(): void {
    for (const participant of this.participants) {
      this.options.onState(participant.userId, this.stateFor(participant.side));
    }
  }
}
