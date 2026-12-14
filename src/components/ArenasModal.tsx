import React, { useRef, useState } from 'react';
import { ARENAS, TROPHIES_PER_ARENA, getArenaForTrophies, getArenaProgress, getMasterTier } from '../game/arenas';
import { CARDS } from '../game/constants';
import { getMilestonePreviewLabel } from '../game/progression';
import type { ArenaTheme, CardReward, ProfileState } from '../game/types';
import { UnitRig } from './UnitRig';

interface ArenasModalProps {
  profile: ProfileState;
  onClaimMilestone: (arenaIndex: number) => CardReward[] | null | Promise<CardReward[] | null>;
  onOpenDeck?: () => void;
  onClose: () => void;
}

/** Tiny symbol in the corner of each arena preview so themes read at a glance. */
const ARENA_DECOR_MARK: Record<ArenaTheme['decor'], string> = {
  bastion: '⬢',
  frost: '❄',
  forge: '▲',
  biolab: '✿',
  ziggurat: '☀',
  astral: '✦',
  dunes: '◈',
  neon: '▦',
  clockwork: '⚙',
  abyss: '≈',
  storm: 'ϟ',
  aurora: '◠',
};

const ARENA_EDGE_RADIUS: Record<ArenaTheme['edgeStyle'], string> = {
  armored: '6px',
  crystal: '14px',
  magma: '5px',
  bio: '16px',
  temple: '3px',
  astral: '12px',
  sandstone: '7px',
  circuit: '9px',
  riveted: '6px',
  coral: '15px',
  storm: '4px',
  aurora: '13px',
};

const ARENA_EDGE_BORDER: Record<ArenaTheme['edgeStyle'], string> = {
  armored: '3px solid',
  crystal: '2px dashed',
  magma: '3px double',
  bio: '3px dotted',
  temple: '3px double',
  astral: '2px dashed',
  sandstone: '3px solid',
  circuit: '2px solid',
  riveted: '3px ridge',
  coral: '3px dotted',
  storm: '2px dashed',
  aurora: '2px solid',
};

const ArenaMiniSwatch: React.FC<{ arena: ArenaTheme; unlocked: boolean }> = ({ arena, unlocked }) => {
  const radius = ARENA_EDGE_RADIUS[arena.edgeStyle];
  return (
    <div
      className={`relative shrink-0 w-20 h-24 rounded-xl overflow-hidden border shadow-inner ${
        unlocked ? 'border-white/25' : 'border-slate-700/80 saturate-[0.38] brightness-75'
      }`}
      style={{
        background: `linear-gradient(180deg, ${arena.floorStops[0]} 0%, ${arena.floorStops[2]} 46%, ${arena.floorStops[5]} 100%)`,
        borderRadius: radius,
        borderColor: unlocked ? `${arena.accent}88` : undefined,
      }}
      aria-hidden="true"
    >
      {/* Edge frame + theme glyph make the twelve arena looks easy to tell apart */}
      <span
        className="pointer-events-none absolute inset-0"
        style={{
          borderRadius: radius,
          border: `${ARENA_EDGE_BORDER[arena.edgeStyle]} ${arena.accent}bb`,
          boxShadow: `inset 0 0 16px ${arena.accent}44`,
        }}
      />
      <span
        className="absolute left-1 top-0.5 text-[12px] font-black leading-none"
        style={{ color: arena.accent, textShadow: `0 0 8px ${arena.accent}` }}
      >
        {ARENA_DECOR_MARK[arena.decor]}
      </span>
      {/* Subtle vertical lanes */}
      <div
        className="absolute top-2 bottom-2 left-[15px] w-3 rounded-sm"
        style={{ background: `rgba(${arena.roadTintRgb}, ${arena.roadMidAlpha + 0.08})` }}
      />
      <div
        className="absolute top-2 bottom-2 right-[15px] w-3 rounded-sm"
        style={{ background: `rgba(${arena.roadTintRgb}, ${arena.roadMidAlpha + 0.08})` }}
      />
      {/* Central chasm strip */}
      <div
        className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-4 border-y"
        style={{
          background: `linear-gradient(180deg, ${arena.riftStops[0]}, ${arena.riftStops[2]}, ${arena.riftStops[4]})`,
          borderColor: arena.riftCurb,
          boxShadow: `0 0 12px ${arena.riftVein}`,
        }}
      />
      {/* Miniature twin bridges */}
      <div
        className="absolute top-1/2 -translate-y-1/2 left-[13px] w-4 h-5 rounded-[2px] border"
        style={{ background: arena.bridgeMid, borderColor: arena.bridgeRailLight }}
      />
      <div
        className="absolute top-1/2 -translate-y-1/2 right-[13px] w-4 h-5 rounded-[2px] border"
        style={{ background: arena.bridgeMid, borderColor: arena.bridgeRailLight }}
      />
      {/* Miniature red & blue Citadels */}
      <span className="absolute top-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rotate-45 rounded-[2px] bg-rose-400 border border-white/80 shadow" />
      <span className="absolute bottom-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rotate-45 rounded-[2px] bg-cyan-300 border border-white/80 shadow" />
      {/* Roman numeral crest */}
      <span
        className="absolute bottom-1 right-1 px-1 rounded bg-slate-950/78 text-[9px] font-black tracking-wide leading-[13px]"
        style={{ color: arena.accent }}
      >
        {arena.roman}
      </span>
    </div>
  );
};

export const ArenasModal: React.FC<ArenasModalProps> = ({
  profile,
  onClaimMilestone,
  onOpenDeck,
  onClose,
}) => {
  const [openedReward, setOpenedReward] = useState<{ arenaName: string; cards: CardReward[] } | null>(null);
  const [claiming, setClaiming] = useState<number | null>(null);
  const pendingClaim = useRef(false);

  const currentArena = getArenaForTrophies(profile.trophies);
  const progress = getArenaProgress(profile.trophies);
  const masterTier = getMasterTier(profile.trophies);

  const handleClaim = (arena: ArenaTheme) => {
    if (pendingClaim.current) return;
    pendingClaim.current = true;
    setClaiming(arena.index);
    void Promise.resolve(onClaimMilestone(arena.index))
      .then((cards) => {
        if (cards) {
          setOpenedReward({ arenaName: `Арена ${arena.roman}: ${arena.name}`, cards });
        }
      })
      .catch(() => undefined)
      .finally(() => {
        pendingClaim.current = false;
        setClaiming(null);
      });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 backdrop-blur-md p-2.5 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl border border-amber-300/35 bg-[#081124]/97 shadow-[0_24px_80px_rgba(0,0,0,0.84)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with ladder trophy total */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-800 bg-slate-950/60">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black uppercase tracking-wide text-white">
                Путь арен
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-400/18 border border-amber-300/55 text-amber-200 text-xs font-black tabular-nums">
                <span>🏆</span>
                <span>{profile.trophies}</span>
              </span>
              {masterTier > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-fuchsia-500/22 border border-fuchsia-400/55 text-fuchsia-200 text-[10px] font-black uppercase">
                  Мастер {masterTier}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Оформление арены меняется каждые <span className="text-amber-200 font-bold">{TROPHIES_PER_ARENA} кубков</span> ·
              Рекорд: <span className="text-slate-200 font-bold tabular-nums">{profile.bestTrophies}🏆</span> ·
              Побед: <span className="text-emerald-300 font-bold tabular-nums">{profile.wins}</span> /
              Пор.: <span className="text-rose-300 font-bold tabular-nums">{profile.losses}</span>
              {profile.streak >= 2 && (
                <>
                  {' '}· Серия: <span className="text-amber-300 font-black tabular-nums">🔥{profile.streak}</span>
                </>
              )}
            </p>
            {/* Progress meter to next 150-trophy tier */}
            <div className="mt-2 flex items-center gap-2">
              <div className="flex-1 h-2 rounded-full bg-slate-900 border border-slate-700/80 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 via-amber-300 to-yellow-100 transition-[width] duration-300"
                  style={{ width: `${progress.pct}%` }}
                />
              </div>
              <span className="text-[10px] font-extrabold text-amber-200 tabular-nums shrink-0">
                {progress.label} 🏆
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-lg leading-none flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Закрыть"
          >
            ×
          </button>
        </div>

        {/* Newly opened milestone capsule reward panel */}
        {openedReward && (
          <div className="mx-3 sm:mx-4 mt-3 rounded-2xl border border-amber-300/60 bg-gradient-to-b from-amber-500/18 via-slate-900/95 to-slate-950 p-3.5 text-center shadow-[0_0_32px_rgba(251,191,36,0.22)]">
            <div className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-300">
              Капсула арены открыта!
            </div>
            <div className="text-sm font-black text-white mt-0.5">{openedReward.arenaName}</div>
            <div className="mt-2.5 grid grid-cols-4 gap-2">
              {openedReward.cards.map((cr, idx) => (
                <div
                  key={cr.cardId}
                  style={{ animationDelay: `${idx * 70}ms` }}
                  className="animate-reward-pop relative flex flex-col items-center rounded-xl border border-white/15 bg-slate-950/90 p-1.5"
                >
                  <UnitRig mode="thumb" cardId={cr.cardId} team="blue" className="w-10 h-10" />
                  <span className="text-[10px] font-bold text-slate-200 truncate w-full text-center mt-0.5">
                    {CARDS[cr.cardId].name}
                  </span>
                  <span className="text-[11px] font-black text-emerald-300 tabular-nums">
                    +{cr.amount}
                  </span>
                  {cr.canUpgradeNow && (
                    <span className="absolute -top-1.5 -right-1.5 px-1 rounded bg-emerald-400 text-slate-950 text-[8.5px] font-black shadow">
                      ↑
                    </span>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-2.5 flex items-center justify-center gap-2">
              {onOpenDeck && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenedReward(null);
                    onClose();
                    onOpenDeck();
                  }}
                  className="px-3 py-1 rounded-lg bg-emerald-400 hover:brightness-110 text-slate-950 text-[11px] font-black uppercase cursor-pointer"
                >
                  Улучшить карты
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpenedReward(null)}
                className="px-3 py-1 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-[11px] font-bold cursor-pointer"
              >
                Отлично
              </button>
            </div>
          </div>
        )}

        {/* Arena cards roadmap */}
        <div className="panel-scroll overflow-y-auto p-3 sm:p-4 flex flex-col gap-2.5 touch-auto">
          {ARENAS.map((arena) => {
            const isCurrent = arena.index === currentArena.index;
            const reached = profile.bestTrophies >= arena.minTrophies;
            const activeUnlocked = profile.trophies >= arena.minTrophies;
            const hasMilestone = arena.index >= 1;
            const claimed = profile.claimedMilestones.includes(arena.index);
            const canClaim = hasMilestone && reached && !claimed;
            const rangeText =
              arena.index < ARENAS.length - 1
                ? `${arena.minTrophies} – ${arena.minTrophies + TROPHIES_PER_ARENA - 1} 🏆`
                : `${arena.minTrophies}+ 🏆`;

            return (
              <div
                key={arena.id}
                className={`relative flex flex-wrap items-center gap-3 rounded-2xl border p-2.5 sm:p-3 transition-all ${
                  isCurrent
                    ? 'border-amber-300/80 bg-slate-900/92 shadow-[0_0_24px_rgba(251,191,36,0.16)]'
                    : canClaim
                      ? 'border-emerald-400/70 bg-emerald-950/22'
                      : activeUnlocked
                        ? 'border-slate-700/80 bg-slate-900/70'
                        : 'border-slate-800/85 bg-slate-950/65 opacity-80'
                }`}
              >
                <ArenaMiniSwatch arena={arena} unlocked={reached} />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`px-1.5 py-[1px] rounded border text-[9.5px] font-black uppercase ${arena.badgeClass}`}>
                      Арена {arena.roman}
                    </span>
                    <span className="text-[11px] font-extrabold text-amber-200/95 tabular-nums">
                      {rangeText}
                    </span>
                    {isCurrent && (
                      <span className="px-1.5 py-[1px] rounded bg-amber-300 text-slate-950 text-[9px] font-black uppercase tracking-wide">
                        Текущая
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm sm:text-base font-black text-white leading-tight mt-1">
                    {arena.name}
                  </h3>
                  <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                    {arena.subtitle}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                    <span className="px-1.5 py-0.5 rounded bg-slate-800/90 border border-slate-700/80 text-slate-200 tabular-nums">
                      Уровень ИИ: {arena.botLevel}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-200 tabular-nums">
                      Награды ×{(1 + arena.index * 0.42).toFixed(1)}
                    </span>
                    {!reached && (
                      <span className="text-slate-400 tabular-nums">
                        Ещё {arena.minTrophies - profile.trophies} 🏆
                      </span>
                    )}
                  </div>
                </div>

                {/* Milestone promotion capsule slot */}
                {hasMilestone && (
                  <div className="ml-auto shrink-0 flex flex-col items-end">
                    {canClaim ? (
                      <button
                        type="button"
                        onClick={() => handleClaim(arena)}
                        disabled={claiming === arena.index}
                        className="animate-upgrade-glow px-3 py-2 rounded-xl bg-gradient-to-b from-emerald-300 to-emerald-500 hover:brightness-110 active:scale-95 text-slate-950 font-black text-[11px] uppercase leading-tight cursor-pointer transition-all disabled:opacity-60"
                      >
                        {claiming === arena.index ? '…' : 'Забрать'}
                        <span className="block text-[9px] font-extrabold opacity-85 normal-case">
                          {getMilestonePreviewLabel(arena.index)}
                        </span>
                      </button>
                    ) : claimed ? (
                      <span className="px-2.5 py-1 rounded-lg border border-emerald-500/35 bg-emerald-500/12 text-emerald-300 text-[10px] font-extrabold">
                        ✓ Получено
                      </span>
                    ) : (
                      <div className="px-2.5 py-1.5 rounded-xl border border-slate-700/80 bg-slate-900/80 text-center">
                        <div className="text-[9px] font-extrabold uppercase text-amber-200/80">
                          Капсула
                        </div>
                        <div className="text-[9px] font-semibold text-slate-400">
                          {getMilestonePreviewLabel(arena.index)}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-t border-slate-800 bg-slate-950/70 text-[11px] text-slate-400">
          <span>Кубки начисляются и снимаются в боях против ИИ</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-black uppercase cursor-pointer"
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
};
