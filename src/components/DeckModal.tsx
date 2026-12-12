import React, { useMemo, useRef, useState } from 'react';
import { CARDS, CARD_ORDER, DECK_SIZE, RARITY_STYLE, getAverageCost } from '../game/constants';
import {
  MAX_CARD_LEVEL,
  canUpgradeCard,
  getRequiredCopies,
  getScaledCardStats,
  getTowerLevelForTrophies,
} from '../game/progression';
import { MATCHUPS } from '../game/matchups';
import type { CardId, ProfileState, Team } from '../game/types';
import { CardArt } from './CardArt';

interface DeckModalProps {
  decks: Record<Team, CardId[]>;
  profile: ProfileState;
  inMatch?: boolean;
  embedded?: boolean;
  onSaveDeck: (team: Team, deck: CardId[]) => void;
  onUpgradeCard: (cardId: CardId) => boolean;
  onClose: () => void;
}

type Slots = Array<CardId | null>;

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

const RIVER_LABEL: Record<string, string> = {
  bridge: 'Через мост',
  ford: 'Вброд',
  air: 'Полёт',
};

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
  onSaveDeck,
  onUpgradeCard,
  onClose,
}) => {
  const [team, setTeam] = useState<Team>('blue');
  const [draft, setDraft] = useState<Slots>(() => toSlots(decks.blue));
  const [detail, setDetail] = useState<CardId | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [dragId, setDragId] = useState<CardId | null>(null);
  const [dropSlot, setDropSlot] = useState<number | null>(null);
  const [justUpgraded, setJustUpgraded] = useState<Partial<Record<CardId, number>>>({});
  const timersRef = useRef<Partial<Record<CardId, number>>>({});

  const isBlue = team === 'blue';
  const picked = useMemo(() => draft.filter((id): id is CardId => Boolean(id)), [draft]);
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

  const switchTeam = (nextTeam: Team) => {
    if (ready) onSaveDeck(team, picked);
    setTeam(nextTeam);
    setDraft(toSlots(decks[nextTeam]));
    setSelectedSlot(null);
  };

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
  const detailStats = detail ? getScaledCardStats(detail, isBlue ? detailProg!.level : 1) : null;

  const shell = (
    <div
      className={
        embedded
          ? 'w-full flex flex-col rounded-2xl border border-cyan-400/25 bg-[#081124]/95 overflow-hidden max-h-[calc(100dvh-8.5rem)]'
          : 'w-full max-w-5xl max-h-[94dvh] flex flex-col rounded-2xl border border-cyan-400/35 bg-[#081124]/97 shadow-[0_24px_80px_rgba(0,0,0,0.84)] overflow-hidden'
      }
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-slate-800 bg-slate-950/55">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-black tracking-wide text-slate-100 uppercase">
              Колода и улучшения
            </h2>
            <span
              className={`px-2 py-0.5 rounded-md text-xs font-black tabular-nums border ${
                ready
                  ? isBlue
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60'
                    : 'bg-rose-500/20 text-rose-200 border-rose-400/60'
                  : 'bg-amber-500/20 text-amber-200 border-amber-400/60'
              }`}
            >
              {picked.length} / {DECK_SIZE}
            </span>
            <span className="text-xs font-bold text-slate-300 tabular-nums">
              ср. <span className="text-amber-300">{getAverageCost(picked)}⚡</span>
            </span>
            {isBlue && (
              <span className="px-1.5 py-0.5 rounded-md bg-amber-400/15 border border-amber-300/40 text-amber-200 text-[10.5px] font-extrabold tabular-nums">
                Башни Ур. {towerLevel}
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {!isBlue
              ? 'Режим 2 игроков: дружеская дуэль с равными характеристиками (Ур. 1)'
              : inMatch
                ? 'Изменения вступят в силу в следующем матче'
                : 'Перетащите карту в слот или нажмите на неё и выберите «Использовать»'}
          </p>
        </div>

        <button
          type="button"
          onClick={close}
          className="w-8 h-8 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-lg leading-none flex items-center justify-center cursor-pointer"
          aria-label="Закрыть"
        >
          ×
        </button>
      </div>

      {/* Team switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2 border-b border-slate-800/80 bg-[#070f20]">
        <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-950 border border-slate-800">
          <button
            type="button"
            onClick={() => switchTeam('blue')}
            className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
              isBlue
                ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/60'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Синие (И1)
          </button>
          <button
            type="button"
            onClick={() => switchTeam('red')}
            className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
              !isBlue
                ? 'bg-rose-500/25 text-rose-200 border border-rose-400/60'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Красные (И2)
          </button>
        </div>

      </div>

      {/* The eight deck slots */}
      <div className="sticky top-0 z-20 px-4 sm:px-5 pt-3 pb-2 border-b border-slate-800/70 bg-[#081124]/98 backdrop-blur-md">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
            Боевая колода · 8 слотов
          </span>
          <span className="text-[10px] font-semibold text-slate-500">
            {selectedSlot !== null ? `Слот ${selectedSlot + 1} выбран` : 'Кликните слот, чтобы выбрать'}
          </span>
        </div>
        <div className="mx-auto grid w-full max-w-2xl grid-cols-4 gap-2 sm:gap-2.5">
          {draft.map((id, index) => {
            const card = id ? CARDS[id] : null;
            return (
              <div
                key={index}
                role="button"
                tabIndex={0}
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
                className={`relative h-24 sm:h-28 rounded-xl border-2 flex flex-col items-center justify-center transition-all cursor-pointer select-none ${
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
                    <CardArt cardId={card.id} team={team} className="w-14 h-12" />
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

      {/* Collection */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 touch-auto">
        {CARD_ORDER.map((id) => {
          const c = CARDS[id];
          const inDeck = draft.includes(id);
          const rarity = RARITY_STYLE[c.rarity];
          const prog = profile.cards[id];
          const displayLevel = isBlue ? prog.level : 1;
          const req = isBlue ? getRequiredCopies(id, prog.level) : null;
          const isMax = isBlue && prog.level >= MAX_CARD_LEVEL;
          const upgradeReady = isBlue && canUpgradeCard(profile, id);
          const fillPct = isMax ? 100 : req ? Math.min(100, (prog.copies / req) * 100) : 0;
          const curStats = getScaledCardStats(id, displayLevel);
          const flashNonce = justUpgraded[id];

          return (
            <div
              key={flashNonce ? `${id}-u-${flashNonce}` : id}
              role="button"
              tabIndex={0}
              draggable
              onDragStart={(e) => {
                setDragId(id);
                e.dataTransfer.effectAllowed = 'copy';
                e.dataTransfer.setData('text/plain', id);
              }}
              onDragEnd={() => setDragId(null)}
              onClick={() => setDetail(id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setDetail(id);
                }
              }}
              className={`relative text-left flex flex-col gap-2 rounded-xl border p-2.5 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-cyan-400/60 ${
                upgradeReady
                  ? 'border-emerald-400/80 bg-emerald-950/20'
                  : inDeck
                    ? isBlue
                      ? 'border-cyan-400/80 bg-cyan-950/26'
                      : 'border-rose-400/80 bg-rose-950/26'
                    : 'border-slate-700/75 bg-slate-900/75 hover:border-slate-500'
              } ${flashNonce ? 'animate-level-up' : ''}`}
            >
              <div className="flex gap-3 items-center">
                <div
                  className="relative shrink-0 w-16 h-16 rounded-xl border border-white/15 bg-slate-950 flex items-center justify-center"
                  style={{
                    backgroundImage: `radial-gradient(circle at 50% 48%, ${c.accent}33, #020617 75%)`,
                  }}
                >
                  <CardArt cardId={id} team={team} className="w-11 h-11" />
                  <span
                    className={`absolute -top-1.5 -left-1.5 w-5.5 h-5.5 rounded-md text-slate-950 text-xs font-black flex items-center justify-center shadow ${
                      c.rarity === 'epic'
                        ? 'bg-gradient-to-br from-fuchsia-300 to-purple-500'
                        : isBlue
                          ? 'bg-gradient-to-br from-cyan-200 to-sky-400'
                          : 'bg-gradient-to-br from-rose-200 to-rose-500'
                    }`}
                  >
                    {c.cost}
                  </span>
                  <span className="absolute -bottom-1.5 inset-x-1 text-center rounded border border-slate-600/80 bg-slate-950 text-[9px] font-black leading-[14px] tabular-nums text-slate-300">
                    {isMax ? 'МАКС' : `Ур.${displayLevel}`}
                  </span>
                </div>

                <div className="min-w-0 flex-1 pr-4">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="text-sm font-extrabold text-slate-100 leading-tight">{c.name}</h3>
                    <span className={`px-1.5 py-[1px] rounded border text-[9px] font-bold ${rarity.badge}`}>
                      {rarity.label}
                    </span>
                  </div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300/90 mt-0.5">
                    {c.subtitle}
                  </div>
                  <p className="text-[10.5px] leading-snug text-slate-400 mt-0.5 line-clamp-2">{c.description}</p>
                  <div className="mt-1 flex flex-wrap gap-1 text-[9.5px] font-bold tabular-nums">
                    {curStats.hp !== undefined && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                        HP {curStats.hp}
                        {c.count && c.count > 1 ? ` ×${c.count}` : ''}
                      </span>
                    )}
                    {curStats.damage ? (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25">
                        Урон {curStats.damage}
                      </span>
                    ) : null}
                    {c.range !== undefined && c.range > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-700/45 text-slate-200 border border-slate-600/45">
                        Дист. {c.range}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {isBlue && (
                <div className="flex items-center gap-2 pt-1.5 border-t border-white/6">
                  <div className="relative flex-1 h-4 rounded-full bg-slate-950 border border-slate-700/85 overflow-hidden flex items-center justify-center">
                    <div
                      className={`absolute inset-y-0 left-0 ${
                        isMax
                          ? 'bg-gradient-to-r from-amber-500 to-yellow-300'
                          : upgradeReady
                            ? 'bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-300'
                            : 'bg-gradient-to-r from-sky-600 to-cyan-400'
                      }`}
                      style={{ width: `${fillPct}%` }}
                    />
                    <span className="relative z-10 text-[9.5px] font-black tabular-nums text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                      {isMax ? `Макс. уровень (${MAX_CARD_LEVEL})` : `${prog.copies} / ${req} карт`}
                    </span>
                  </div>
                  {upgradeReady && (
                    <button
                      type="button"
                      onClick={(e) => handleUpgrade(e, id)}
                      className="animate-upgrade-glow shrink-0 px-2 py-1 rounded-lg bg-gradient-to-r from-emerald-400 to-teal-300 hover:brightness-110 text-slate-950 text-[10px] font-black uppercase cursor-pointer"
                    >
                      Улучшить ↑
                    </button>
                  )}
                </div>
              )}

              {inDeck && (
                <span
                  className={`absolute bottom-2 right-2 px-1.5 py-[1px] rounded text-[8.5px] font-black uppercase ${
                    isBlue ? 'bg-cyan-400 text-slate-950' : 'bg-rose-400 text-slate-950'
                  }`}
                >
                  В колоде
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-2.5 border-t border-slate-800 bg-slate-950/70">
        <span className="text-xs text-slate-300">
          {ready ? 'Колода сохранена' : `Заполните ещё ${DECK_SIZE - picked.length} слот(а)`}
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

      {/* Floating slot bar while dragging a card from the collection */}
      {dragId && (
        <div className="fixed inset-x-0 top-0 z-[70] flex justify-center px-2 pt-2 pointer-events-none">
          <div className="pointer-events-auto w-full max-w-3xl rounded-2xl border border-fuchsia-400/60 bg-[#081124]/98 p-2 shadow-[0_18px_60px_rgba(0,0,0,0.75)]">
            <div className="flex items-center justify-between px-1 pb-1.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-fuchsia-200">
                Перетащите «{CARDS[dragId].name}» в слот
              </span>
              <span className="text-[10px] text-slate-400">или нажмите на слот</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {draft.map((id, index) => (
                <div
                  key={index}
                  onDragOver={(e) => {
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
                  onClick={() => {
                    assign(dragId, index);
                    setDragId(null);
                  }}
                  className={`relative h-16 rounded-lg border-2 flex items-center justify-center cursor-pointer select-none ${
                    dropSlot === index
                      ? 'border-fuchsia-400 bg-fuchsia-500/25'
                      : selectedSlot === index
                        ? 'border-amber-300 bg-amber-400/10'
                        : id
                          ? 'border-cyan-500/50 bg-cyan-950/30'
                          : 'border-dashed border-slate-600 bg-slate-950/60'
                  }`}
                >
                  {id ? (
                    <CardArt cardId={id} team={team} className="w-[86%] h-[66%]" />
                  ) : (
                    <span className="text-lg font-thin text-slate-500">+</span>
                  )}
                  <span className="absolute bottom-0.5 right-1 text-[8px] font-black text-slate-400">{index + 1}</span>
                </div>
              ))}
            </div>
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
                <CardArt cardId={detail} team={team} className="w-16 h-16" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-black text-white leading-tight">{detailCard.name}</h3>
                <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300/90">
                  {detailCard.subtitle}
                </div>
                <div className="mt-1 flex items-center gap-2 text-[11px] font-bold text-slate-300">
                  <span className="px-1.5 py-0.5 rounded bg-amber-400/15 border border-amber-300/40 text-amber-200">
                    {detailCard.cost}⚡
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600">
                    {isMaxLevel(detailProg.level) ? 'МАКС' : `Ур. ${detailProg.level}`}
                  </span>
                  <span className="text-slate-400">{MATCHUPS[detail].role}</span>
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

            <p className="text-[11.5px] leading-snug text-slate-300 mt-2">{detailCard.description}</p>

            <div className="mt-3 grid grid-cols-2 gap-1.5 text-[10.5px] font-bold">
              {detailStats.hp !== undefined && <Stat label="Здоровье" value={`${detailStats.hp}${detailCard.count && detailCard.count > 1 ? ` ×${detailCard.count}` : ''}`} />}
              {detailStats.damage !== undefined && <Stat label="Урон" value={String(detailStats.damage)} />}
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
              {detailStats.freezeDuration !== undefined && <Stat label="Стазис" value={`${detailStats.freezeDuration.toFixed(1)}с`} />}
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

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-lg border border-slate-700/70 bg-slate-950/70 px-2 py-1 flex items-center justify-between gap-2">
    <span className="text-slate-400 font-semibold">{label}</span>
    <span className="text-slate-100 tabular-nums">{value}</span>
  </div>
);

function isMaxLevel(level: number): boolean {
  return level >= MAX_CARD_LEVEL;
}
