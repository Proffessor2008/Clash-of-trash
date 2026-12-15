import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CARDS, CARD_ORDER, DECK_SIZE, getAverageCost, getCardArenaIndex } from '../game/constants';
import {
  MAX_CARD_LEVEL,
  canUpgradeCard,
  getUpgradeCoinCost,
  getRequiredCopies,
  getScaledCardStats,
  getTowerLevelForTrophies,
} from '../game/progression';
import { MATCHUPS } from '../game/matchups';
import type { CardId, ProfileState, Team } from '../game/types';
import { UnitRig, type RigState } from './UnitRig';
import { EmoteDeckEditor } from './EmoteDeckEditor';

interface DeckModalProps {
  decks: Record<Team, CardId[]>;
  profile: ProfileState;
  inMatch?: boolean;
  embedded?: boolean;
  presets?: Array<{ slot: number; name: string; cards: CardId[] }>;
  activeSlot?: number;
  onSelectPreset?: (slot: number) => void;
  onCreatePreset?: (slot: number) => void;
  onSaveDeck: (team: Team, deck: CardId[]) => void;
  onUpgradeCard: (cardId: CardId) => boolean;
  onClose: () => void;
}

type Slots = Array<CardId | null>;

const preventScroll = (event: TouchEvent): void => {
  event.preventDefault();
};

const TARGET_LABEL: Record<string, string> = {
  ground: 'Земля',
  both: 'Земля + Воздух',
  buildings: 'Только здания',
};

const ATTACK_LABEL: Record<string, string> = {
  melee: 'Ближний бой',
  ranged: 'Дальний бой',
  splash: 'Сплэш',
  beam: 'Луч',
  artillery: 'Артиллерия',
  heal: 'Поддержка',
  none: 'Без атаки',
};

const RIG_STATE_HINT: Record<RigState, string> = {
  idle: 'Idle · левитация и пульсация ядра',
  move: 'Move · наклон вперёд и шлейфы',
  attack: 'Attack · замах, выстрел и отдача',
};

const RIVER_LABEL: Record<string, string> = {
  bridge: 'Через мост',
  ford: 'Вброд',
  air: 'Полёт',
};

type CollectionSortKey = 'cost' | 'level' | 'rarity' | 'arena';
type CollectionSortDir = 'asc' | 'desc';

const COLLECTION_SORT_CYCLE: readonly CollectionSortKey[] = ['cost', 'level', 'rarity', 'arena'];

const COLLECTION_SORT_META: Record<CollectionSortKey, { label: string; defaultDir: CollectionSortDir }> = {
  cost: { label: 'По эликсиру', defaultDir: 'asc' },
  level: { label: 'По уровню', defaultDir: 'desc' },
  rarity: { label: 'По редкости', defaultDir: 'asc' },
  arena: { label: 'По арене', defaultDir: 'asc' },
};

/**
 * Rarity order used by the collection sorter.
 * Legendary/champion slots are reserved for future card sets; current cards use core/rare/epic.
 */
const RARITY_SORT_RANK: Record<string, number> = {
  core: 0,
  rare: 1,
  epic: 2,
  legendary: 3,
  champion: 4,
};

const CARD_ORDER_INDEX = new Map<CardId, number>(CARD_ORDER.map((id, index) => [id, index]));

function toSlots(deck: CardId[]): Slots {
  const slots: Slots = Array.from({ length: DECK_SIZE }, () => null);
  deck.slice(0, DECK_SIZE).forEach((id, index) => {
    slots[index] = id;
  });
  return slots;
}

export const DeckModal: React.FC<DeckModalProps> = ({
  decks,
  profile,
  inMatch = false,
  embedded = false,
  presets,
  activeSlot = 0,
  onSelectPreset,
  onCreatePreset,
  onSaveDeck,
  onUpgradeCard,
  onClose,
}) => {
  const [team, setTeam] = useState<Team>('blue');
  const [draft, setDraft] = useState<Slots>(() => toSlots(decks.blue));
  const [detail, setDetail] = useState<CardId | null>(null);
  const [rigState, setRigState] = useState<RigState>('idle');
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [dragId, setDragId] = useState<CardId | null>(null);
  const [dropSlot, setDropSlot] = useState<number | null>(null);
  const [justUpgraded, setJustUpgraded] = useState<Partial<Record<CardId, number>>>({});
  const timersRef = useRef<Partial<Record<CardId, number>>>({});
  const [ghost, setGhost] = useState<{ id: CardId; x: number; y: number } | null>(null);
  const [deckView, setDeckView] = useState<'cards' | 'emotes'>('cards');
  const [collectionSort, setCollectionSort] = useState<CollectionSortKey>('arena');
  const [collectionDir, setCollectionDir] = useState<CollectionSortDir>('asc');
  const suppressClickRef = useRef(false);
  const touchRef = useRef<{
    id: CardId;
    startX: number;
    startY: number;
    x: number;
    y: number;
    active: boolean;
    timer: number | null;
  } | null>(null);

  const isBlue = team === 'blue';
  const picked = useMemo(() => draft.filter((id): id is CardId => Boolean(id)), [draft]);

  const collectionCards = useMemo(() => {
    const direction = collectionDir === 'asc' ? 1 : -1;
    const levelOf = (id: CardId) => (isBlue ? profile.cards[id]?.level ?? 1 : 1);
    return [...CARD_ORDER].sort((a, b) => {
      let cmp = 0;
      if (collectionSort === 'cost') {
        cmp = CARDS[a].cost - CARDS[b].cost;
      } else if (collectionSort === 'level') {
        cmp = levelOf(a) - levelOf(b);
      } else if (collectionSort === 'rarity') {
        cmp = (RARITY_SORT_RANK[CARDS[a].rarity] ?? 0) - (RARITY_SORT_RANK[CARDS[b].rarity] ?? 0);
      } else {
        cmp = getCardArenaIndex(a) - getCardArenaIndex(b);
      }
      if (cmp !== 0) return cmp * direction;
      // Keep the original arena/unlock order inside equal-value groups in both directions.
      return (CARD_ORDER_INDEX.get(a) ?? 0) - (CARD_ORDER_INDEX.get(b) ?? 0);
    });
  }, [collectionSort, collectionDir, isBlue, profile]);

  const cycleCollectionSort = () => {
    const next = COLLECTION_SORT_CYCLE[(COLLECTION_SORT_CYCLE.indexOf(collectionSort) + 1) % COLLECTION_SORT_CYCLE.length];
    setCollectionSort(next);
    setCollectionDir(COLLECTION_SORT_META[next].defaultDir);
  };

  const toggleCollectionDir = () => {
    setCollectionDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
  };

  useEffect(() => {
    setRigState('idle');
  }, [detail]);
  const ready = picked.length === DECK_SIZE;
  const towerLevel = isBlue ? getTowerLevelForTrophies(profile.trophies) : 1;

  const commit = (slots: Slots, immediate = false) => {
    setDraft(slots);
    const deck = slots.filter((id): id is CardId => Boolean(id));
    if (immediate && deck.length === DECK_SIZE) onSaveDeck(team, deck);
  };

  const assign = (cardId: CardId, slotIndex: number) => {
    const next: Slots = [...draft];
    const existing = next.indexOf(cardId);
    if (existing >= 0 && existing !== slotIndex) {
      // Move the card: the displaced card takes the old position.
      next[existing] = next[slotIndex];
    }
    next[slotIndex] = cardId;
    commit(next, true);
    setSelectedSlot(slotIndex);
  };

  const removeAt = (slotIndex: number) => {
    const next: Slots = [...draft];
    next[slotIndex] = null;
    commit(next);
    if (selectedSlot === slotIndex) setSelectedSlot(null);
  };

  const useCard = (cardId: CardId) => {
    const target = selectedSlot ?? draft.findIndex((id) => id === null);
    if (target >= 0) {
      assign(cardId, target);
    } else {
      assign(cardId, DECK_SIZE - 1);
    }
    setDetail(null);
  };

  const randomizeDeck = () => {
    const pool = [...CARD_ORDER];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const next: Slots = Array.from({ length: DECK_SIZE }, () => null);
    pool.slice(0, DECK_SIZE).forEach((id, index) => {
      next[index] = id;
    });
    commit(next, true);
    setSelectedSlot(null);
  };

  const switchTeam = (nextTeam: Team) => {
    if (ready) onSaveDeck(team, picked);
    setTeam(nextTeam);
    setDraft(toSlots(decks[nextTeam]));
    setSelectedSlot(null);
  };

  const deckSignature = decks.blue.join(',');
  useEffect(() => {
    setDraft(toSlots(decks.blue));
    setSelectedSlot(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckSignature]);

  const cancelTouchDrag = () => {
    const session = touchRef.current;
    if (session?.timer) window.clearTimeout(session.timer);
    touchRef.current = null;
    setGhost(null);
    setDropSlot(null);
    document.removeEventListener('touchmove', preventScroll as EventListener, { passive: false } as EventListenerOptions);
  };

  const beginTouchDrag = (e: React.PointerEvent<HTMLDivElement>, id: CardId) => {
    if (e.pointerType !== 'touch') return;
    const session = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      active: false,
      timer: null as number | null,
    };
    session.timer = window.setTimeout(() => {
      session.active = true;
      setGhost({ id, x: session.x, y: session.y });
      document.addEventListener('touchmove', preventScroll, { passive: false });
    }, 220);
    touchRef.current = session;
  };

  const moveTouchDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const session = touchRef.current;
    if (!session) return;
    session.x = e.clientX;
    session.y = e.clientY;
    if (!session.active) {
      if (Math.hypot(e.clientX - session.startX, e.clientY - session.startY) > 12) {
        if (session.timer) window.clearTimeout(session.timer);
        touchRef.current = null;
      }
      return;
    }
    setGhost({ id: session.id, x: e.clientX, y: e.clientY });
    const element = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const slot = element?.closest('[data-slot-index]') as HTMLElement | null;
    setDropSlot(slot ? Number(slot.dataset.slotIndex) : null);
  };

  const endTouchDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const session = touchRef.current;
    if (!session) return;
    const active = session.active;
    const element = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const slot = element?.closest('[data-slot-index]') as HTMLElement | null;
    cancelTouchDrag();
    if (active) {
      suppressClickRef.current = true;
      if (slot) assign(session.id, Number(slot.dataset.slotIndex));
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);
    }
  };

  useEffect(() => () => {
    const session = touchRef.current;
    if (session?.timer) window.clearTimeout(session.timer);
    document.removeEventListener('touchmove', preventScroll as EventListener, { passive: false } as EventListenerOptions);
  }, []);

  const handleUpgrade = (e: React.MouseEvent, id: CardId) => {
    e.stopPropagation();
    if (!onUpgradeCard(id)) return;
    const prevTimer = timersRef.current[id];
    if (prevTimer) window.clearTimeout(prevTimer);
    setJustUpgraded((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
    timersRef.current[id] = window.setTimeout(() => {
      setJustUpgraded((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
    }, 620);
  };

  const close = () => {
    if (ready) onSaveDeck(team, picked);
    onClose();
  };

  const detailCard = detail ? CARDS[detail] : null;
  const detailProg = detail ? profile.cards[detail] : null;
  const detailLevel = detail && isBlue && detailProg ? detailProg.level : 1;
  const detailStats = detail ? getScaledCardStats(detail, detailLevel) : null;
  // Buildings have no movement and spells are not units: only the states that exist.
  const rigStates: RigState[] =
    detailCard?.role === 'troop' ? ['idle', 'move', 'attack'] : ['idle', 'attack'];
  const activeState: RigState = rigStates.includes(rigState) ? rigState : 'idle';
  const rigLabel = (value: RigState): string =>
    value === 'idle'
      ? 'Idle'
      : detailCard?.role === 'spell'
        ? 'Каст'
        : value === 'move'
          ? 'Move'
          : 'Атака';
  const rigHint =
    detailCard?.role === 'spell'
      ? activeState === 'attack'
        ? 'Каст · срабатывание заклинания по площади'
        : 'Idle · ожидание каста'
      : detailCard?.role === 'building'
        ? activeState === 'attack'
          ? 'Атака · уникальный выстрел постройки'
          : 'Idle · панели, индикаторы и энергия'
        : RIG_STATE_HINT[activeState];
  const nextStats =
    detail && isBlue && canUpgradeCard(profile, detail)
      ? getScaledCardStats(detail, detailLevel + 1)
      : null;
  const statDelta = (current?: number, next?: number, digits = 0): string | undefined => {
    if (current === undefined || next === undefined || next <= current) return undefined;
    const diff = next - current;
    return `+${digits > 0 ? diff.toFixed(digits) : Math.round(diff)}`;
  };

  const shell = (
    <div
      className={
        embedded
          ? 'flex h-full min-h-0 w-full flex-col rounded-2xl border border-cyan-400/25 bg-[#081124]/97 shadow-[0_24px_80px_rgba(0,0,0,0.8)] overflow-hidden'
          : 'w-full max-w-5xl max-h-[94dvh] flex flex-col rounded-2xl border border-cyan-400/35 bg-[#081124]/97 shadow-[0_24px_80px_rgba(0,0,0,0.84)] overflow-hidden'
      }
    >
      {/* Header — compact on phones, full on tablet/desktop */}
      <div className="flex shrink-0 items-center justify-between gap-1.5 px-2.5 sm:px-5 py-1.5 sm:py-3 border-b border-slate-800 bg-slate-950/55">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h2 className="text-[13px] sm:text-lg font-black tracking-wide text-slate-100 uppercase">
              <span className="sm:hidden">{deckView === 'emotes' ? 'Эмоции' : 'Колода'}</span>
              <span className="hidden sm:inline">
                {deckView === 'emotes' ? 'Эмоции и реплики' : 'Колода и улучшения'}
              </span>
            </h2>
            {deckView === 'cards' && (
              <>
                <span
                  className={`px-1.5 sm:px-2 py-0.5 rounded-md text-[10px] sm:text-xs font-black tabular-nums border ${
                    ready
                      ? isBlue
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60'
                        : 'bg-rose-500/20 text-rose-200 border-rose-400/60'
                      : 'bg-amber-500/20 text-amber-200 border-amber-400/60'
                  }`}
                >
                  {picked.length} / {DECK_SIZE}
                </span>
                <span className="text-[10px] sm:text-xs font-bold text-slate-300 tabular-nums">
                  ср. <span className="text-amber-300">{getAverageCost(picked)}⚡</span>
                </span>
                {isBlue && (
                  <span className="px-1.5 py-0.5 rounded-md bg-amber-400/15 border border-amber-300/40 text-amber-200 text-[9px] sm:text-[10.5px] font-extrabold tabular-nums">
                    Башни Ур. {towerLevel}
                  </span>
                )}
              </>
            )}
            {deckView === 'emotes' && (
              <span className="px-1.5 sm:px-2 py-0.5 rounded-md text-[9px] sm:text-[10px] font-black uppercase tracking-wider border border-fuchsia-400/50 bg-fuchsia-500/15 text-fuchsia-100">
                боевые эмодзи
              </span>
            )}
          </div>
          <p className="hidden sm:block text-[11px] text-slate-400 mt-0.5">
            {deckView === 'emotes'
              ? '8 боевых эмодзи, 4 быстрые фразы и перестановка слотов'
              : !isBlue
                ? 'Режим 2 игроков: дружеская дуэль с равными характеристиками (Ур. 1)'
                : inMatch
                  ? 'Изменения вступят в силу в следующем матче'
                  : ''}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {deckView === 'cards' && (
            <button
              type="button"
              onClick={randomizeDeck}
              className="shrink-0 flex h-8 items-center justify-center rounded-lg border border-fuchsia-400/45 bg-fuchsia-500/15 hover:bg-fuchsia-500/25 text-fuchsia-200 px-1.5 sm:px-3 py-1.5 sm:rounded-xl text-[11px] font-black uppercase tracking-wide cursor-pointer transition-colors"
              title="Случайная колода"
              aria-label="Случайная колода"
            >
              <span>🎲</span>
              <span className="hidden sm:inline sm:ml-1">Случайно</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="md:hidden flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 text-lg leading-none cursor-pointer"
            aria-label="Закрыть редактор колоды"
            title="Готово"
          >
            ×
          </button>
        </div>
      </div>

      {/* Sub-tabs: card deck vs battle emotes */}
      <div className="flex shrink-0 items-center justify-between gap-2 px-2.5 sm:px-5 py-1 border-b border-slate-800/80 bg-[#070f20]">
        <div
          className="flex items-center gap-0.5 rounded-lg sm:rounded-xl border border-slate-800 bg-slate-950 p-0.5"
          role="tablist"
          aria-label="Раздел редактора колоды"
        >
          <button
            type="button"
            role="tab"
            aria-selected={deckView === 'cards'}
            data-deck-view="cards"
            onClick={() => setDeckView('cards')}
            className={`px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-md sm:rounded-lg text-[10px] sm:text-xs font-extrabold transition-colors cursor-pointer ${
              deckView === 'cards'
                ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/60'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Колода
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={deckView === 'emotes'}
            data-deck-view="emotes"
            onClick={() => setDeckView('emotes')}
            className={`px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-md sm:rounded-lg text-[10px] sm:text-xs font-extrabold transition-colors cursor-pointer ${
              deckView === 'emotes'
                ? 'bg-fuchsia-500/25 text-fuchsia-100 border border-fuchsia-400/60'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Эмоции
          </button>
        </div>
        <span className="truncate text-[8px] sm:text-[9px] font-bold uppercase tracking-wider text-slate-500">
          {deckView === 'emotes' ? '8 слотов + 4 фразы' : 'Карты и улучшения'}
        </span>
      </div>

      {deckView === 'emotes' ? (
        <EmoteDeckEditor />
      ) : (
        <>
      {/* Team switcher + deck presets share one compact scrollable row */}
      <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto px-2.5 sm:px-5 py-1 sm:py-2 border-b border-slate-800/80 bg-[#070f20]">
        <div className="flex shrink-0 items-center gap-0.5 p-0.5 rounded-lg sm:rounded-xl bg-slate-950 border border-slate-800">
          <button
            type="button"
            onClick={() => switchTeam('blue')}
            className={`px-2 sm:px-3 py-0.5 sm:py-1 rounded-md sm:rounded-lg text-[10px] sm:text-xs font-extrabold transition-colors cursor-pointer ${
              isBlue
                ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/60'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Синие<span className="hidden sm:inline"> (И1)</span>
          </button>
          <button
            type="button"
            onClick={() => switchTeam('red')}
            className={`px-2 sm:px-3 py-0.5 sm:py-1 rounded-md sm:rounded-lg text-[10px] sm:text-xs font-extrabold transition-colors cursor-pointer ${
              !isBlue
                ? 'bg-rose-500/25 text-rose-200 border border-rose-400/60'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Красные<span className="hidden sm:inline"> (И2)</span>
          </button>
        </div>

        {presets && (
          <div className="flex shrink-0 items-center gap-1">
            {[0, 1, 2].map((slot) => {
              const preset = presets.find((entry) => entry.slot === slot);
              const active = activeSlot === slot;
              return preset ? (
                <button
                  key={slot}
                  type="button"
                  onClick={() => onSelectPreset?.(slot)}
                  className={`shrink-0 px-2 sm:px-3 py-0.5 sm:py-1 rounded-md sm:rounded-lg text-[10px] sm:text-[11px] font-bold border transition-colors cursor-pointer ${
                    active
                      ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-100'
                      : 'border-slate-700/80 bg-slate-900/80 hover:bg-slate-800 text-slate-300'
                  }`}
                >
                  {preset.name || `Колода ${slot + 1}`}
                </button>
              ) : (
                <button
                  key={slot}
                  type="button"
                  onClick={() => onCreatePreset?.(slot)}
                  className="shrink-0 px-2 sm:px-3 py-0.5 sm:py-1 rounded-md sm:rounded-lg text-[10px] sm:text-[11px] font-bold border border-dashed border-slate-600 text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  + Колода {slot + 1}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* The eight deck slots */}
      <div className="relative z-20 shrink-0 px-2.5 sm:px-5 pt-1.5 sm:pt-3 pb-1.5 sm:pb-2 border-b border-slate-800/70 bg-[#081124]/98">
        <div className="short-hide hidden sm:flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
            Боевая колода · 8 слотов
          </span>
          <span className="text-[10px] font-semibold text-slate-500">
            {selectedSlot !== null ? `Слот ${selectedSlot + 1} выбран` : 'Кликните слот, чтобы выбрать'}
          </span>
        </div>
        <div className="mx-auto grid w-full max-w-5xl grid-cols-4 gap-1.5 sm:gap-2.5 md:grid-cols-8">
          {draft.map((id, index) => {
            const card = id ? CARDS[id] : null;
            return (
              <div
                key={index}
                role="button"
                tabIndex={0}
                data-slot-index={index}
                onClick={() => setSelectedSlot(selectedSlot === index ? null : index)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedSlot(selectedSlot === index ? null : index);
                  }
                }}
                onDragOver={(e) => {
                  if (!dragId) return;
                  e.preventDefault();
                  setDropSlot(index);
                }}
                onDragLeave={() => setDropSlot((prev) => (prev === index ? null : prev))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropSlot(null);
                  if (dragId) assign(dragId, index);
                  setDragId(null);
                }}
                className={`relative h-20 sm:h-28 rounded-xl border-2 flex flex-col items-center justify-center transition-all cursor-pointer select-none ${
                  dropSlot === index
                    ? 'border-fuchsia-400 bg-fuchsia-500/20 scale-[1.03]'
                    : selectedSlot === index
                      ? 'border-amber-300 bg-amber-400/10'
                      : card
                        ? isBlue
                          ? 'border-cyan-500/50 bg-cyan-950/25'
                          : 'border-rose-500/50 bg-rose-950/25'
                        : 'border-dashed border-slate-600/70 bg-slate-950/50 hover:border-slate-400'
                }`}
              >
                {card ? (
                  <>
                    <UnitRig cardId={card.id} mode="thumb" className="w-14 h-10 sm:w-16 sm:h-12" />
                    <span className="text-[9.5px] sm:text-[10.5px] font-extrabold text-slate-100 leading-tight text-center px-0.5 truncate w-full">
                      {card.name}
                    </span>
                    <span className="absolute -top-1 -left-1 w-4 h-4 rounded bg-slate-900 border border-slate-600 text-[8px] font-black text-amber-200 flex items-center justify-center">
                      {card.cost}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeAt(index);
                      }}
                      className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-slate-900 border border-rose-400/70 text-rose-300 text-[9px] font-black flex items-center justify-center hover:bg-rose-950"
                      aria-label="Убрать карту"
                    >
                      ×
                    </button>
                  </>
                ) : (
                  <span className="text-2xl font-thin text-slate-500">+</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Collection — compact Clash-style grid with sortable sticky toolbar */}
      <div className="panel-scroll flex-1 min-h-0 overflow-y-auto">
        <div className="sticky top-0 z-20 border-b border-slate-800/70 bg-[#081124]/95 px-2 py-1.5 backdrop-blur-md sm:px-4">
          <div className="mx-auto flex max-w-6xl items-center gap-1.5">
          <button
            type="button"
            onClick={cycleCollectionSort}
            data-sort-key={collectionSort}
            className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-950/75 px-2 py-1.5 text-left transition-colors hover:border-cyan-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 cursor-pointer sm:max-w-[300px]"
            title="Нажмите, чтобы сменить критерий: По эликсиру → По уровню → По редкости → По арене"
            aria-label={`Сортировка: ${COLLECTION_SORT_META[collectionSort].label}. Нажмите, чтобы сменить критерий.`}
          >
            <span className="shrink-0 text-[8.5px] font-black uppercase tracking-[0.16em] text-slate-500">
              Сортировка
            </span>
            <span className="min-w-0 flex-1 truncate text-[10px] font-black text-cyan-200">
              {COLLECTION_SORT_META[collectionSort].label}
            </span>
            <span className="shrink-0 text-[11px] leading-none text-slate-500" aria-hidden="true">
              ⇅
            </span>
          </button>
          <button
            type="button"
            onClick={toggleCollectionDir}
            data-sort-dir={collectionDir}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-950/75 text-sm font-black text-cyan-200 transition-colors hover:border-cyan-400/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 cursor-pointer"
            title={
              collectionDir === 'asc'
                ? 'Сейчас по возрастанию · инвертировать'
                : 'Сейчас по убыванию · инвертировать'
            }
            aria-label={
              collectionDir === 'asc'
                ? 'Инвертировать сортировку: сейчас по возрастанию'
                : 'Инвертировать сортировку: сейчас по убыванию'
            }
          >
            <span aria-hidden="true">{collectionDir === 'asc' ? '↑' : '↓'}</span>
          </button>
          </div>
        </div>
        <div className="mx-auto grid max-w-6xl grid-cols-3 gap-2 p-2 sm:grid-cols-4 sm:gap-2.5 sm:p-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
          {collectionCards.map((id) => {
            const c = CARDS[id];
            const inDeck = draft.includes(id);
            const prog = profile.cards[id];
            const displayLevel = isBlue ? prog.level : 1;
            const req = isBlue ? getRequiredCopies(id, prog.level) : null;
            const isMax = isBlue && prog.level >= MAX_CARD_LEVEL;
            const upgradeReady = isBlue && canUpgradeCard(profile, id);
            // Progress bar is about cards only: green when enough copies are collected (or maxed),
            // blue while copies are still being gathered — regardless of coin balance.
            const cardsReady = isBlue && (isMax || (req !== null && prog.copies >= req));
            const fillPct = isMax ? 100 : req ? Math.min(100, (prog.copies / req) * 100) : 0;
            const flashNonce = justUpgraded[id];

            return (
              <div
                key={flashNonce ? `${id}-u-${flashNonce}` : id}
                role="button"
                tabIndex={0}
                data-card-id={id}
                data-cost={c.cost}
                data-rarity={c.rarity}
                data-level={displayLevel}
                draggable
                onDragStart={(e) => {
                  setDragId(id);
                  e.dataTransfer.effectAllowed = 'copy';
                  e.dataTransfer.setData('text/plain', id);
                }}
                onDragEnd={() => setDragId(null)}
                onPointerDown={(e) => beginTouchDrag(e, id)}
                onPointerMove={moveTouchDrag}
                onPointerUp={endTouchDrag}
                onPointerCancel={cancelTouchDrag}
                onClick={() => {
                  if (suppressClickRef.current) {
                    suppressClickRef.current = false;
                    return;
                  }
                  setDetail(id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setDetail(id);
                  }
                }}
                className={`rig-thumb relative aspect-[3/4] overflow-hidden rounded-xl border-2 flex flex-col cursor-pointer select-none touch-manipulation transition-colors ${
                  upgradeReady
                    ? 'border-emerald-400/85 bg-emerald-950/25'
                    : inDeck
                      ? isBlue
                        ? 'border-cyan-400/80 bg-cyan-950/30'
                        : 'border-rose-400/80 bg-rose-950/30'
                      : 'border-slate-700/70 bg-slate-900/70 hover:border-slate-500'
                } ${flashNonce ? 'animate-level-up' : ''}`}
              >
                <div
                  className="absolute inset-0"
                  style={{ backgroundImage: `radial-gradient(circle at 50% 36%, ${c.accent}33, #020617 78%)` }}
                />
                <UnitRig
                  cardId={id}
                  mode="thumb"
                  className="relative mx-auto mt-1 w-[86%] h-[54%] drop-shadow-[0_0_10px_rgba(2,6,18,0.55)]"
                />
                <span className="absolute top-1 left-1 w-5 h-5 rounded-md bg-slate-950/95 border border-slate-600 text-[10px] font-black text-amber-200 flex items-center justify-center">
                  {c.cost}
                </span>
                {inDeck && (
                  <span className="absolute top-1 right-1 px-1 rounded bg-cyan-400 text-slate-950 text-[7px] font-black uppercase">
                    В колоде
                  </span>
                )}

                <div className="mt-auto relative px-1 pb-1.5">
                  <div className="truncate pr-5 text-center text-[9px] font-extrabold text-slate-100">{c.name}</div>
                  <div className="mt-0.5 flex items-center justify-center gap-1 pr-5">
                    <span className="inline-flex items-center rounded border border-amber-300/35 bg-slate-950/85 px-1 py-[1px] text-[7.5px] font-black leading-none text-amber-200 tabular-nums">
                      {isMax ? 'МАКС' : `Ур. ${displayLevel}`}
                    </span>
                    {isBlue && !isMax && req !== null && (
                      <span className="text-[7px] font-bold tabular-nums text-slate-400">
                        {Math.min(prog.copies, req)}/{req}
                      </span>
                    )}
                  </div>
                  <div
                    className="mr-5 mt-1 h-1.5 overflow-hidden rounded-full border border-slate-700 bg-slate-950"
                    role="progressbar"
                    aria-label={
                      isMax
                        ? 'Максимальный уровень'
                        : `Прогресс до улучшения: ${Math.min(prog.copies, req ?? 0)} из ${req ?? 0}`
                    }
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(fillPct)}
                  >
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ${
                        cardsReady
                          ? 'bg-gradient-to-r from-emerald-400 to-green-400 shadow-[0_0_8px_rgba(52,211,153,0.55)]'
                          : 'bg-gradient-to-r from-sky-500 to-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.45)]'
                      }`}
                      style={{ width: `${fillPct}%` }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    useCard(id);
                  }}
                  className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-cyan-400 text-slate-950 text-sm font-black leading-none flex items-center justify-center hover:brightness-110 active:scale-95 cursor-pointer"
                  aria-label="Добавить в колоду"
                >
                  +
                </button>
              </div>
            );
          })}
        </div>
      </div>
        </>
      )}

      {deckView === 'cards' && ghost && (
        <div
          className="fixed z-[80] pointer-events-none -translate-x-1/2 -translate-y-1/2"
          style={{ left: ghost.x, top: ghost.y }}
        >
          <div className="w-16 h-16 rounded-xl border-2 border-cyan-300 bg-slate-950/95 flex items-center justify-center shadow-[0_12px_40px_rgba(34,211,238,0.4)]">
            <UnitRig cardId={ghost.id} team={team} mode="thumb" className="rig-thumb w-12 h-12" />
          </div>
        </div>
      )}

      <div className="flex shrink-0 items-center justify-between gap-3 px-2.5 sm:px-5 py-1.5 sm:py-2.5 border-t border-slate-800 bg-slate-950/70">
        <span className="text-xs text-slate-300">
          {deckView === 'emotes'
            ? 'Эмоции сохранены'
            : ready
              ? 'Колода сохранена'
              : `Заполните ещё ${DECK_SIZE - picked.length} слот(а)`}
        </span>
        <button
          type="button"
          onClick={close}
          className="px-4 py-1.5 rounded-xl text-xs font-black uppercase tracking-wide bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 hover:brightness-110 cursor-pointer"
        >
          Готово
        </button>
      </div>
    </div>
  );

  return (
    <>
      {embedded ? (
        shell
      ) : (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 backdrop-blur-md p-2.5 sm:p-5"
          onClick={close}
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-5xl flex justify-center">
            {shell}
          </div>
        </div>
      )}

      {/* Card detail with "Использовать" */}
      {detail && detailCard && detailStats && detailProg && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-3"
          onClick={() => setDetail(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-cyan-400/35 bg-[#081124] p-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div
                className="w-20 h-20 rounded-xl border border-white/15 bg-slate-950 flex items-center justify-center shrink-0"
                style={{ backgroundImage: `radial-gradient(circle at 50% 48%, ${detailCard.accent}33, #020617 75%)` }}
              >
                <UnitRig cardId={detail} team={team} mode="thumb" className="rig-thumb w-16 h-16" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-black text-white leading-tight">{detailCard.name}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-300">
                  <span className="px-1.5 py-0.5 rounded bg-amber-400/15 border border-amber-300/40 text-amber-200">
                    {detailCard.cost}⚡
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600">
                    {isMaxLevel(detailProg.level) ? 'МАКС' : `Ур. ${detailProg.level}`}
                  </span>
                  <span className="w-full text-[10px] leading-snug text-slate-400">{MATCHUPS[detail].role}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="w-7 h-7 rounded-lg border border-slate-700 bg-slate-900 text-slate-300"
                aria-label="Закрыть"
              >
                ×
              </button>
            </div>

            <div
              className="mt-3 rounded-xl border border-cyan-400/25 bg-slate-950/60 p-2"
              style={{ backgroundImage: `radial-gradient(circle at 50% 42%, ${detailCard.accent}22, #04070f 78%)` }}
            >
              <UnitRig cardId={detail} state={activeState} mode="stage" team={team} className="mx-auto block h-40 w-40" />
              <div className={`mt-1 grid gap-1.5 ${rigStates.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                {rigStates.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setRigState(value)}
                    className={`rounded-lg border px-1 py-1 text-[9.5px] font-black uppercase tracking-wide cursor-pointer transition-colors ${
                      activeState === value
                        ? 'border-cyan-300 bg-cyan-400/15 text-cyan-100'
                        : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {rigLabel(value)}
                  </button>
                ))}
              </div>
              <div className="mt-1 text-center text-[9.5px] font-semibold text-slate-500">
                {rigHint}
              </div>
            </div>

            <p className="text-[11.5px] leading-snug text-slate-300 mt-2">{detailCard.description}</p>

            <div className="mt-3 grid grid-cols-2 gap-1.5 text-[10.5px] font-bold">
              {detailStats.hp !== undefined && (
                <Stat
                  label="Здоровье"
                  value={`${detailStats.hp}${detailCard.count && detailCard.count > 1 ? ` ×${detailCard.count}` : ''}`}
                  delta={statDelta(detailStats.hp, nextStats?.hp)}
                />
              )}
              {detailStats.damage !== undefined && (
                <Stat label="Урон" value={String(detailStats.damage)} delta={statDelta(detailStats.damage, nextStats?.damage)} />
              )}
              {detailStats.damage !== undefined && detailCard.attackInterval ? (
                <Stat
                  label="Урон/сек"
                  value={String(Math.round(detailStats.damage / detailCard.attackInterval))}
                  delta={statDelta(
                    detailStats.damage / detailCard.attackInterval,
                    nextStats?.damage !== undefined ? nextStats.damage / detailCard.attackInterval : undefined
                  )}
                />
              ) : null}
              {detailCard.range !== undefined && <Stat label="Дистанция" value={String(detailCard.range)} />}
              {detailCard.sightRange !== undefined && <Stat label="Обзор" value={String(detailCard.sightRange)} />}
              {detailCard.attackType && <Stat label="Тип атаки" value={ATTACK_LABEL[detailCard.attackType] ?? detailCard.attackType} />}
              {detailCard.targets && <Stat label="Цели" value={TARGET_LABEL[detailCard.targets] ?? detailCard.targets} />}
              {detailCard.riverCrossing && detailCard.role === 'troop' && (
                <Stat label="Река" value={RIVER_LABEL[detailCard.riverCrossing] ?? detailCard.riverCrossing} />
              )}
              {detailCard.armor !== undefined && <Stat label="Броня" value={String(detailCard.armor)} />}
              {detailCard.healAmount !== undefined && <Stat label="Лечение" value={String(detailCard.healAmount)} />}
              {detailCard.stealth && <Stat label="Невидимость" value="Есть" />}
              {detailCard.deathBlast !== undefined && <Stat label="Взрыв смерти" value={String(detailCard.deathBlast)} />}
              {detailStats.freezeDuration !== undefined && (
                <Stat
                  label="Стазис"
                  value={`${detailStats.freezeDuration.toFixed(1)}с`}
                  delta={`${statDelta(detailStats.freezeDuration, nextStats?.freezeDuration, 1) ?? ''}${statDelta(detailStats.freezeDuration, nextStats?.freezeDuration, 1) ? 'с' : ''}` || undefined}
                />
              )}
              {detailCard.spellRadius !== undefined && <Stat label="Радиус" value={String(detailCard.spellRadius)} />}
              {detailStats.stunDuration !== undefined && (
                <Stat
                  label="Оглушение"
                  value={`${detailStats.stunDuration.toFixed(3)}с`}
                  delta={`${statDelta(detailStats.stunDuration, nextStats?.stunDuration, 3) ?? ''}${
                    statDelta(detailStats.stunDuration, nextStats?.stunDuration, 3) ? 'с' : ''
                  }` || undefined}
                />
              )}
            </div>

            {isBlue && (
              <div className="mt-3">
                <div className="relative h-5 rounded-full bg-slate-950 border border-slate-700 overflow-hidden flex items-center justify-center">
                  <div
                    className={`absolute inset-y-0 left-0 ${
                      isMaxLevel(detailProg.level)
                        ? 'bg-gradient-to-r from-amber-500 to-yellow-300'
                        : canUpgradeCard(profile, detail)
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-300'
                          : 'bg-gradient-to-r from-sky-600 to-cyan-400'
                    }`}
                    style={{
                      width: `${
                        isMaxLevel(detailProg.level)
                          ? 100
                          : Math.min(100, (detailProg.copies / (getRequiredCopies(detail, detailProg.level) || 1)) * 100)
                      }%`,
                    }}
                  />
                  <span className="relative z-10 text-[10px] font-black text-white drop-shadow">
                    {isMaxLevel(detailProg.level)
                      ? `Максимальный уровень (${MAX_CARD_LEVEL})`
                      : `${detailProg.copies} / ${getRequiredCopies(detail, detailProg.level)} карт`}
                  </span>
                </div>
                {!isMaxLevel(detailProg.level) && (
                  <div className="mt-1.5 flex items-center justify-between text-[10px] font-bold">
                    <span className="text-slate-400">Стоимость улучшения</span>
                    <span
                      className={
                        profile.coins >= getUpgradeCoinCost(detail, detailProg.level)
                          ? 'text-amber-200'
                          : 'text-rose-300'
                      }
                    >
                      🪙 {getUpgradeCoinCost(detail, detailProg.level)} · монет {profile.coins}
                    </span>
                  </div>
                )}
                {canUpgradeCard(profile, detail) && (
                  <button
                    type="button"
                    onClick={(e) => handleUpgrade(e, detail)}
                    className="mt-2 w-full py-1.5 rounded-lg bg-emerald-400 hover:brightness-110 text-slate-950 text-xs font-black uppercase cursor-pointer"
                  >
                    Улучшить до Ур. {detailProg.level + 1}
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => useCard(detail)}
              className="mt-3 w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 hover:brightness-110 text-slate-950 text-sm font-black uppercase tracking-wide cursor-pointer"
            >
              Использовать{selectedSlot !== null ? ` в слот ${selectedSlot + 1}` : ''}
            </button>
            {draft.includes(detail) && (
              <p className="mt-1.5 text-center text-[10.5px] text-slate-500">
                Карта уже в колоде — она переедет в выбранный слот
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
};

const Stat: React.FC<{ label: string; value: string; delta?: string }> = ({ label, value, delta }) => (
  <div className="rounded-lg border border-slate-700/70 bg-slate-950/70 px-2 py-1 flex items-center justify-between gap-2">
    <span className="text-slate-400 font-semibold">{label}</span>
    <span className="flex items-baseline gap-1">
      <span className="text-slate-100 tabular-nums">{value}</span>
      {delta && <span className="text-emerald-400 text-[10px] font-black tabular-nums">{delta}</span>}
    </span>
  </div>
);

function isMaxLevel(level: number): boolean {
  return level >= MAX_CARD_LEVEL;
}
