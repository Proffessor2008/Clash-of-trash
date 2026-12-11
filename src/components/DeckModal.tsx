import React, { useRef, useState } from 'react';
import {
  CARDS,
  CARD_ORDER,
  DECK_PRESETS,
  DECK_SIZE,
  RARITY_STYLE,
  getAverageCost,
} from '../game/constants';
import {
  MAX_CARD_LEVEL,
  canUpgradeCard,
  countUpgradableCards,
  getDeckTowerLevel,
  getRequiredCopies,
  getScaledCardStats,
} from '../game/progression';
import { MATCHUPS } from '../game/matchups';
import type { CardId, ProfileState, Team } from '../game/types';
import { CardArt } from './CardArt';

interface DeckModalProps {
  decks: Record<Team, CardId[]>;
  profile: ProfileState;
  inMatch?: boolean;
  onSaveDeck: (team: Team, deck: CardId[]) => void;
  onUpgradeCard: (cardId: CardId) => boolean;
  onClose: () => void;
}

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

export const DeckModal: React.FC<DeckModalProps> = ({
  decks,
  profile,
  inMatch = false,
  onSaveDeck,
  onUpgradeCard,
  onClose,
}) => {
  const [team, setTeam] = useState<Team>('blue');
  const [draft, setDraft] = useState<CardId[]>(() => [...decks.blue]);
  const [justUpgraded, setJustUpgraded] = useState<Partial<Record<CardId, number>>>({});
  const timersRef = useRef<Partial<Record<CardId, number>>>({});

  const switchTeam = (nextTeam: Team) => {
    if (draft.length === DECK_SIZE) {
      onSaveDeck(team, draft);
    }
    setTeam(nextTeam);
    setDraft([...decks[nextTeam]]);
  };

  const toggleCard = (id: CardId) => {
    setDraft((prev) => {
      if (prev.includes(id)) {
        return prev.filter((c) => c !== id);
      }
      if (prev.length >= DECK_SIZE) {
        return prev;
      }
      const next = [...prev, id];
      if (next.length === DECK_SIZE) {
        onSaveDeck(team, next);
      }
      return next;
    });
  };

  const handleUpgrade = (e: React.MouseEvent, id: CardId) => {
    e.stopPropagation();
    const ok = onUpgradeCard(id);
    if (!ok) return;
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

  const applyDeck = (cards: CardId[]) => {
    const next = [...cards];
    setDraft(next);
    if (next.length === DECK_SIZE) {
      onSaveDeck(team, next);
    }
  };

  const randomizeDeck = () => {
    const pool = [...CARD_ORDER];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    applyDeck(pool.slice(0, DECK_SIZE));
  };

  const isBlue = team === 'blue';
  const remaining = DECK_SIZE - draft.length;
  const ready = remaining === 0;
  const upgradableCount = countUpgradableCards(profile);
  const deckTowerLvl = getDeckTowerLevel(draft.length > 0 ? draft : decks.blue, profile);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 backdrop-blur-md p-2.5 sm:p-5"
      onClick={() => {
        if (ready) onSaveDeck(team, draft);
        onClose();
      }}
    >
      <div
        className="w-full max-w-3xl max-h-[91dvh] flex flex-col rounded-2xl border border-cyan-400/35 bg-[#081124]/97 shadow-[0_24px_80px_rgba(0,0,0,0.84)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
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
                {draft.length} / {DECK_SIZE}
              </span>
              <span className="text-xs font-bold text-slate-300 tabular-nums">
                ср. <span className="text-amber-300">{getAverageCost(draft)}⚡</span>
              </span>
              {isBlue && (
                <span className="px-1.5 py-0.5 rounded-md bg-amber-400/15 border border-amber-300/40 text-amber-200 text-[10.5px] font-extrabold tabular-nums">
                  Башни Ур. {deckTowerLvl}
                </span>
              )}
              {isBlue && upgradableCount > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-400 text-slate-950 text-[10px] font-black uppercase tabular-nums">
                  ↑ {upgradableCount}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {!isBlue
                ? 'Режим 2 игроков: дружеская дуэль с равными характеристиками (Ур. 1)'
                : inMatch
                  ? 'Изменения колоды и уровней вступят в силу в следующем матче'
                  : 'Копите карточки после боёв с ИИ, чтобы усиливать карты (+9% к здоровью и урону за уровень)'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (ready) onSaveDeck(team, draft);
              onClose();
            }}
            className="w-8 h-8 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-lg leading-none flex items-center justify-center cursor-pointer"
            aria-label="Закрыть"
          >
            ×
          </button>
        </div>

        {/* Team switcher + Quick preset bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-b border-slate-800/80 bg-[#070f20]">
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

          <div className="flex flex-wrap items-center gap-1.5">
            {DECK_PRESETS.map((preset) => {
              const active =
                draft.length === preset.cards.length &&
                preset.cards.every((c) => draft.includes(c));
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyDeck(preset.cards)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                    active
                      ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                      : 'border-slate-700/80 bg-slate-900/80 hover:bg-slate-800 text-slate-300'
                  }`}
                >
                  {preset.name}
                </button>
              );
            })}
            <button
              type="button"
              onClick={randomizeDeck}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-fuchsia-500/45 bg-fuchsia-500/15 hover:bg-fuchsia-500/25 text-fuchsia-200 cursor-pointer transition-colors"
            >
              Случайно
            </button>
          </div>
        </div>

        {/* Full collection grid */}
        <div className="overflow-y-auto p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 touch-auto">
          {CARD_ORDER.map((id) => {
            const c = CARDS[id];
            const picked = draft.includes(id);
            const fullLocked = !picked && draft.length >= DECK_SIZE;
            const rarity = RARITY_STYLE[c.rarity];
            const prog = profile.cards[id];
            const displayLevel = isBlue ? prog.level : 1;
            const req = isBlue ? getRequiredCopies(id, prog.level) : null;
            const isMax = isBlue && prog.level >= MAX_CARD_LEVEL;
            const upgradeReady = isBlue && canUpgradeCard(profile, id);
            const fillPct = isMax ? 100 : req ? Math.min(100, (prog.copies / req) * 100) : 0;

            const curStats = getScaledCardStats(id, displayLevel);
            const nextStats = upgradeReady ? getScaledCardStats(id, displayLevel + 1) : null;
            const flashNonce = justUpgraded[id];

            const cardBorder = upgradeReady
              ? 'border-emerald-400/85 bg-emerald-950/24 shadow-[0_0_20px_rgba(52,211,153,0.18)]'
              : picked
                ? isBlue
                  ? 'border-cyan-400/80 bg-cyan-950/26 shadow-[0_0_16px_rgba(34,211,238,0.14)]'
                  : 'border-rose-400/80 bg-rose-950/26 shadow-[0_0_16px_rgba(244,63,94,0.14)]'
                : fullLocked
                  ? 'border-slate-800 bg-slate-900/45 opacity-68 hover:opacity-88'
                  : 'border-slate-700/75 bg-slate-900/75 hover:border-slate-500';

            return (
              <div
                key={flashNonce ? `${id}-u-${flashNonce}` : id}
                role="button"
                tabIndex={0}
                onClick={() => toggleCard(id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleCard(id);
                  }
                }}
                className={`relative text-left flex flex-col gap-2 rounded-xl border p-2.5 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-cyan-400/60 ${cardBorder} ${
                  flashNonce ? 'animate-level-up' : ''
                }`}
              >
                <div className="flex gap-3 items-center">
                  {/* Procedural icon box with cost & level badges */}
                  <div
                    className="relative shrink-0 w-15 h-15 rounded-xl border border-white/15 bg-slate-950 flex items-center justify-center"
                    style={{
                      backgroundImage: `radial-gradient(circle at 50% 48%, ${c.accent}33, #020617 75%)`,
                    }}
                  >
                    <CardArt cardId={id} team={team} className="w-12 h-12" />
                    <span
                      className={`absolute -top-1.5 -left-1.5 w-6 h-6 rounded-md text-slate-950 text-xs font-black flex items-center justify-center shadow ${
                        c.rarity === 'epic'
                          ? 'bg-gradient-to-br from-fuchsia-300 to-purple-500'
                          : isBlue
                            ? 'bg-gradient-to-br from-cyan-200 to-sky-400'
                            : 'bg-gradient-to-br from-rose-200 to-rose-500'
                      }`}
                    >
                      {c.cost}
                    </span>
                    <span
                      className={`absolute -bottom-1.5 inset-x-1 text-center rounded border text-[9px] font-black leading-[14px] tabular-nums shadow ${
                        isMax
                          ? 'bg-amber-400 border-amber-100 text-slate-950'
                          : displayLevel >= 5
                            ? 'bg-purple-950 border-fuchsia-400 text-fuchsia-200'
                            : displayLevel > 1
                              ? 'bg-slate-900 border-amber-300/80 text-amber-200'
                              : 'bg-slate-950 border-slate-600/80 text-slate-300'
                      }`}
                    >
                      {isMax ? 'МАКС' : `Ур.${displayLevel}`}
                    </span>
                  </div>

                  {/* Metadata & live scaled stats */}
                  <div className="min-w-0 flex-1 pr-5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-sm font-extrabold text-slate-100 leading-tight">{c.name}</h3>
                      <span className={`px-1.5 py-[1px] rounded border text-[9px] font-bold ${rarity.badge}`}>
                        {rarity.label}
                      </span>
                    </div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300/90 mt-0.5">
                      {c.subtitle}
                    </div>
                    <p className="text-[10.5px] leading-snug text-slate-400 mt-0.5">{c.description}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[9.5px] font-semibold leading-tight">
                      <span className="text-slate-500">{MATCHUPS[id].role}</span>
                      {MATCHUPS[id].strong.length > 0 && (
                        <span className="text-emerald-300/90">
                          Силён: {MATCHUPS[id].strong.map((cid) => CARDS[cid].name).join(', ')}
                        </span>
                      )}
                      <span className="text-rose-300/90">
                        Уязвим: {MATCHUPS[id].weak.map((cid) => CARDS[cid].name).join(', ')}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1.5 text-[9.5px] font-bold tabular-nums">
                      {curStats.hp !== undefined && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                          HP {curStats.hp}
                          {c.count && c.count > 1 ? ` ×${c.count}` : ''}
                          {nextStats?.hp !== undefined && nextStats.hp > curStats.hp && (
                            <span className="text-emerald-100 ml-0.5">+{nextStats.hp - curStats.hp}</span>
                          )}
                        </span>
                      )}
                      {curStats.damage ? (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25">
                          Урон {curStats.damage}
                          {nextStats?.damage !== undefined && nextStats.damage > curStats.damage && (
                            <span className="text-emerald-200 ml-0.5">+{nextStats.damage - curStats.damage}</span>
                          )}
                          {c.whirlwindRadius ? ' · 360°' : c.splashRadius ? ' · АОЕ' : ''}
                        </span>
                      ) : null}
                      {curStats.freezeDuration !== undefined && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-100 border border-sky-300/40">
                          Стазис {curStats.freezeDuration.toFixed(1)}с
                          {nextStats?.freezeDuration !== undefined && (
                            <span className="text-emerald-200 ml-0.5">
                              +{(nextStats.freezeDuration - curStats.freezeDuration).toFixed(1)}
                            </span>
                          )}
                        </span>
                      )}
                      {c.id === 'haste' && curStats.duration !== undefined && (
                        <span className="px-1.5 py-0.5 rounded bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-400/35">
                          {curStats.duration.toFixed(1)}с
                          {nextStats?.duration !== undefined && (
                            <span className="text-emerald-200 ml-0.5">
                              +{(nextStats.duration - curStats.duration).toFixed(1)}
                            </span>
                          )}
                        </span>
                      )}
                      {c.spawnInterval && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/35">
                          2 дрона / {c.spawnInterval}с
                        </span>
                      )}
                      {c.targets && c.id !== 'reactor' && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-700/45 text-slate-200 border border-slate-600/45">
                          {TARGET_LABEL[c.targets]}
                        </span>
                      )}
                      {c.role === 'spell' && (
                        <span className="px-1.5 py-0.5 rounded bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/25">
                          R {c.spellRadius}
                        </span>
                      )}
                      {c.attackType && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-200 border border-indigo-400/30">
                          {ATTACK_LABEL[c.attackType]}
                        </span>
                      )}
                      {c.range !== undefined && c.range > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-700/45 text-slate-200 border border-slate-600/45">
                          Дист. {c.range}
                        </span>
                      )}
                      {c.sightRange !== undefined && c.sightRange > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-700/45 text-slate-300 border border-slate-600/45">
                          Обзор {c.sightRange}
                        </span>
                      )}
                      {c.riverCrossing && c.role === 'troop' && (
                        <span
                          className={`px-1.5 py-0.5 rounded border ${
                            c.riverCrossing === 'ford'
                              ? 'bg-teal-500/20 text-teal-200 border-teal-400/40'
                              : c.riverCrossing === 'air'
                                ? 'bg-sky-500/15 text-sky-200 border-sky-400/30'
                                : 'bg-slate-700/35 text-slate-300 border-slate-600/40'
                          }`}
                        >
                          {RIVER_LABEL[c.riverCrossing]}
                        </span>
                      )}
                      {c.armor !== undefined && (
                        <span className="px-1.5 py-0.5 rounded bg-zinc-400/20 text-zinc-100 border border-zinc-300/35">
                          Броня {c.armor}
                        </span>
                      )}
                      {c.healAmount !== undefined && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-200 border border-emerald-400/30">
                          Лечение {c.healAmount}
                        </span>
                      )}
                      {c.deathBlast !== undefined && (
                        <span className="px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-200 border border-orange-400/35">
                          Взрыв {c.deathBlast}
                        </span>
                      )}
                      {c.stealth && (
                        <span className="px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-200 border border-violet-400/35">
                          Невидимость
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Duplicate cards progress bar + inline Upgrade CTA (Blue progression profile) */}
                {isBlue && (
                  <div className="flex items-center gap-2 pt-1.5 border-t border-white/6">
                    <div className="relative flex-1 h-4.5 rounded-full bg-slate-950 border border-slate-700/85 overflow-hidden flex items-center justify-center">
                      <div
                        className={`absolute inset-y-0 left-0 transition-[width] duration-250 ${
                          isMax
                            ? 'bg-gradient-to-r from-amber-500 to-yellow-300'
                            : upgradeReady
                              ? 'bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-300'
                              : 'bg-gradient-to-r from-sky-600 to-cyan-400'
                        }`}
                        style={{ width: `${fillPct}%` }}
                      />
                      <span className="relative z-10 text-[10px] font-black tabular-nums text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                        {isMax ? `Макс. уровень (${MAX_CARD_LEVEL})` : `${prog.copies} / ${req} карт`}
                      </span>
                    </div>

                    {upgradeReady && (
                      <button
                        type="button"
                        onClick={(e) => handleUpgrade(e, id)}
                        className="animate-upgrade-glow shrink-0 px-2.5 py-1 rounded-lg bg-gradient-to-r from-emerald-400 to-teal-300 hover:brightness-110 active:scale-95 text-slate-950 text-[10.5px] font-black uppercase tracking-wide cursor-pointer transition-all"
                      >
                        Улучшить ↑
                      </button>
                    )}
                  </div>
                )}

                {/* In-deck checkbox pip */}
                <span
                  title={picked ? 'Убрать из колоды' : 'Добавить в колоду'}
                  className={`absolute top-2.5 right-2.5 w-5 h-5 rounded-full border flex items-center justify-center text-[11px] font-black transition-colors ${
                    picked
                      ? isBlue
                        ? 'bg-cyan-400 border-cyan-200 text-slate-950'
                        : 'bg-rose-400 border-rose-200 text-slate-950'
                      : 'border-slate-600 bg-slate-950/80 text-transparent'
                  }`}
                >
                  ✓
                </span>
              </div>
            );
          })}
        </div>

        {/* Footer confirm bar */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-2.5 border-t border-slate-800 bg-slate-950/70">
          <span className="text-xs text-slate-300">
            {ready
              ? 'Колода сохранена автоматически'
              : `Уберите карту или выберите ещё ${remaining}`}
          </span>
          <button
            type="button"
            onClick={() => {
              if (ready) onSaveDeck(team, draft);
              onClose();
            }}
            disabled={!ready}
            className={`px-4 py-1.5 rounded-xl text-xs font-black uppercase tracking-wide transition-all ${
              ready
                ? 'bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 hover:brightness-110 cursor-pointer'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            {ready ? 'Готово' : `Ещё ${remaining}`}
          </button>
        </div>
      </div>
    </div>
  );
};
