import React from 'react';
import { CARDS } from '../game/constants';
import type { HudPlayerSnapshot, Team } from '../game/types';
import { UnitRig } from './UnitRig';

interface PlayerTrayProps {
  team: Team;
  player: HudPlayerSnapshot;
  doubleEnergy: boolean;
  tripleEnergy: boolean;
  compact?: boolean;
  /** Smaller fixed-height companion rail used for the 2v2 teammate's hand. */
  ally?: boolean;
  rotated?: boolean;
  showLevels?: boolean;
  keyHints?: [string, string, string, string];
  draggingSlot: number | null;
  deniedSlot: number | null;
  readOnly?: boolean;
  /** Emote trigger placed above the next-card preview, splitting its column 50/50. */
  emoteControl?: React.ReactNode;
  /** Optional compact utility controls at the end of the energy row (Mute). */
  extraControls?: React.ReactNode;
  onCardPointerDown: (team: Team, slot: number, e: React.PointerEvent<HTMLButtonElement>) => void;
}

const ROLE_TAG: Record<string, string> = {
  orb: 'АОЕ',
  frost: 'ЗАМ.',
  haste: 'БАФ',
  pylon: 'ТУР.',
  reactor: 'СПАВН',
  valkyrie: '360°',
  cryomage: 'ЛЁД',
  sniper: 'ЛУЧ',
  dreadnought: 'ОСАДА',
  interceptor: 'ВОЗД.',
  golem: 'ТАНК',
  swarm: '×4',
};

export const PlayerTray: React.FC<PlayerTrayProps> = ({
  team,
  player,
  doubleEnergy,
  tripleEnergy,
  compact = false,
  ally = false,
  rotated = false,
  showLevels = false,
  keyHints,
  draggingSlot,
  deniedSlot,
  readOnly = false,
  emoteControl,
  extraControls,
  onCardPointerDown,
}) => {
  const isBlue = team === 'blue';
  const wholeEnergy = Math.floor(player.energy);
  const maxEnergy = Math.max(1, player.maxEnergy || 10);
  const fillPct = Math.min(100, (player.energy / maxEnergy) * 100);

  const shellTone = isBlue
    ? 'border-cyan-400/25 bg-[#081224]/92 shadow-[0_-6px_28px_rgba(6,182,212,0.14)]'
    : 'border-rose-400/25 bg-[#1a0c18]/92 shadow-[0_6px_28px_rgba(244,63,94,0.14)]';

  const barGradient = doubleEnergy
    ? 'from-fuchsia-500 via-purple-400 to-amber-300'
    : isBlue
      ? 'from-sky-600 via-cyan-400 to-sky-200'
      : 'from-rose-700 via-rose-500 to-amber-300';

  const badgeGradient = doubleEnergy
    ? 'from-fuchsia-500 to-amber-400 text-slate-950'
    : isBlue
      ? 'from-cyan-400 to-sky-500 text-slate-950'
      : 'from-rose-400 to-orange-400 text-slate-950';

  return (
    <div
      className={`w-full ${ally ? 'max-w-[500px] h-full' : 'max-w-[560px]'} mx-auto border backdrop-blur-md touch-none ${shellTone} ${
        ally
          ? 'px-1.5 py-1 rounded-lg'
          : compact
            ? 'px-2 py-1.5 rounded-xl'
            : 'px-2.5 sm:px-3 py-2 rounded-t-2xl sm:rounded-2xl'
      } ${rotated ? 'rotate-180' : ''}`}
      data-team-tray={team}
      data-ally-tray={ally ? 'true' : undefined}
    >
      {/* Next card slot + 4 active playable cards */}
      <div className={`flex items-stretch gap-[var(--tray-gap)]`}>
        {/* Left column: emote button (top half) + next-card preview (bottom half) */}
        {emoteControl ? (
          <div
            className={`flex shrink-0 flex-col gap-[var(--tray-gap)] ${
              ally
                ? 'w-[var(--tray-next-w-ally)]'
                : compact
                  ? 'w-[var(--tray-next-w-compact)]'
                  : 'w-[var(--tray-next-w)]'
            }`}
            data-emote-next-column
          >
            <div className="flex min-h-0 flex-1" data-emote-slot>
              {emoteControl}
            </div>
            <div
              className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-lg border border-slate-700/70 bg-slate-950/75"
              title={`Следующая карта: ${CARDS[player.nextCard].name}`}
              data-next-card-preview
            >
              <span
                className={`pointer-events-none absolute left-1 top-0.5 z-10 font-bold uppercase leading-none tracking-wider text-slate-400 ${
                  compact ? 'text-[5.5px]' : 'text-[6px] sm:text-[7px]'
                }`}
              >
                След.
              </span>
              <UnitRig
                cardId={player.nextCard}
                team={team}
                mode="thumb"
                className={`rig-thumb mt-1 ${
                  compact
                    ? 'w-[calc(var(--tray-rig-compact)*0.58)] h-[calc(var(--tray-rig-compact)*0.58)]'
                    : 'w-[calc(var(--tray-rig)*0.56)] h-[calc(var(--tray-rig)*0.56)]'
                }`}
              />
              <span
                className={`pointer-events-none absolute bottom-0.5 right-0.5 z-10 flex items-center justify-center rounded border border-amber-300/35 bg-slate-950/90 px-0.5 font-black leading-none text-amber-200 tabular-nums ${
                  compact ? 'h-[11px] min-w-[11px] text-[7px]' : 'h-[13px] min-w-[13px] text-[8px]'
                }`}
              >
                {CARDS[player.nextCard].cost}
              </span>
            </div>
          </div>
        ) : (
          /* Next card queue indicator (full height when the emote control is not present) */
          <div
            className={`flex flex-col items-center justify-center shrink-0 rounded-lg border border-slate-700/70 bg-slate-950/75 ${
              ally
                ? 'w-[var(--tray-next-w-ally)] px-0.5 py-0'
                : compact
                  ? 'w-[var(--tray-next-w-compact)] px-1 py-0.5'
                  : 'w-[var(--tray-next-w)] px-1 py-1'
            }`}
            title={`Следующая карта: ${CARDS[player.nextCard].name}`}
            data-next-card-preview
          >
            <span
              className={`${
                ally ? 'text-[7px] mb-0' : 'text-[8px] mb-0.5'
              } font-bold uppercase tracking-wider text-slate-400 leading-none`}
            >
              След.
            </span>
            <UnitRig
              cardId={player.nextCard}
              team={team}
              mode="thumb"
              className={`rig-thumb ${
                ally
                  ? 'w-[calc(var(--tray-rig-ally)*0.72)] h-[calc(var(--tray-rig-ally)*0.72)]'
                  : compact
                    ? 'w-[calc(var(--tray-rig-compact)*0.72)] h-[calc(var(--tray-rig-compact)*0.72)]'
                    : 'w-[calc(var(--tray-rig)*0.7)] h-[calc(var(--tray-rig)*0.7)]'
              }`}
            />
            <span
              className={`${
                ally ? 'text-[8px] mt-0' : 'text-[9px] mt-0.5'
              } font-extrabold text-slate-300 tabular-nums leading-none`}
            >
              {CARDS[player.nextCard].cost}
            </span>
          </div>
        )}

        {/* 4 active cards */}
        <div className="grid grid-cols-4 flex-1 gap-[var(--tray-gap)]">
          {player.hand.map((cardId, slot) => {
            const def = CARDS[cardId];
            const ratio = Math.min(1, player.energy / def.cost);
            const affordable = player.energy >= def.cost;
            const selected = player.selectedSlot === slot;
            const dragging = draggingSlot === slot;
            const denied = deniedSlot === slot;
            const tag = ROLE_TAG[cardId];

            const activeBorder = isBlue
              ? selected
                ? 'border-cyan-300 ring-2 ring-cyan-300/70 shadow-[0_0_18px_rgba(34,211,238,0.55)]'
                : affordable
                  ? 'border-cyan-500/45 hover:border-cyan-300/80'
                  : 'border-slate-700/70'
              : selected
                ? 'border-rose-300 ring-2 ring-rose-300/70 shadow-[0_0_18px_rgba(251,113,133,0.55)]'
                : affordable
                  ? 'border-rose-500/45 hover:border-rose-300/80'
                  : 'border-slate-700/70';

            return (
              <button
                key={`${slot}-${player.slotVersions[slot]}`}
                type="button"
                onPointerDown={(e) => {
                  if (!readOnly) onCardPointerDown(team, slot, e);
                }}
                className={`relative group flex flex-col items-center justify-between overflow-hidden ${
                  ally ? 'rounded-lg' : 'rounded-xl'
                } border bg-gradient-to-b from-slate-800/90 via-slate-900/95 to-slate-950 transition-transform duration-150 ${
                  readOnly ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
                } touch-none focus:outline-none animate-card-enter ${activeBorder} ${
                  ally
                    ? 'h-[var(--tray-card-h-ally)] py-0.5 px-0.5'
                    : compact
                      ? 'h-[var(--tray-card-h-compact)] py-1 px-0.5'
                      : 'h-[var(--tray-card-h)] py-1 sm:py-1.5 px-1'
                } ${
                  dragging
                    ? 'scale-90 opacity-45'
                    : selected
                      ? ally
                        ? ''
                        : '-translate-y-1.5 scale-[1.03]'
                      : affordable
                        ? 'hover:-translate-y-0.5'
                        : 'opacity-85'
                } ${denied ? 'animate-card-deny border-red-400' : ''}`}
              >
                {/* Energy recharge dark curtain dropping as energy nears card cost */}
                {!affordable && (
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 bg-slate-950/72 border-b border-white/15 transition-[height] duration-75 z-10"
                    style={{ height: `${Math.round((1 - ratio) * 100)}%` }}
                  />
                )}

                {/* Subtle card-specific accent aura inside ready frames */}
                {affordable && (
                  <div
                    className="pointer-events-none absolute inset-0 opacity-24"
                    style={{
                      background: `radial-gradient(circle at 50% 42%, ${def.accent}, transparent 72%)`,
                    }}
                  />
                )}

                {/* Energy cost beveled crystal chip */}
                <span
                  className={`absolute z-20 flex items-center justify-center rounded-md font-black tabular-nums shadow-[0_2px_6px_rgba(0,0,0,0.55)] ${
                    ally
                      ? 'top-0.5 left-0.5 min-w-[14px] h-[14px] text-[8px] px-0.5'
                      : compact
                        ? 'top-1 left-1 min-w-[17px] h-[17px] text-[10px] px-1'
                        : 'top-1 left-1 min-w-[21px] h-[21px] text-[11px] px-1'
                  } ${
                    affordable
                      ? def.rarity === 'epic'
                        ? 'bg-gradient-to-br from-fuchsia-300 to-purple-500 text-slate-950'
                        : isBlue
                          ? 'bg-gradient-to-br from-cyan-200 to-sky-400 text-slate-950'
                          : 'bg-gradient-to-br from-rose-200 to-rose-500 text-slate-950'
                      : 'bg-slate-800 text-slate-400 border border-slate-600/80'
                  }`}
                >
                  {def.cost}
                </span>

                {/* Upgraded card level badge */}
                {showLevels && (player.cardLevels[cardId] ?? 1) > 1 && (
                  <span
                    className={`absolute left-1 z-20 rounded px-1 font-black tabular-nums leading-[12px] border shadow-sm ${
                      compact ? 'top-[20px] text-[7px]' : 'top-[24px] text-[8px]'
                    } ${
                      (player.cardLevels[cardId] ?? 1) >= 10
                        ? 'bg-amber-400 border-amber-100 text-slate-950'
                        : (player.cardLevels[cardId] ?? 1) >= 5
                          ? 'bg-purple-950/90 border-fuchsia-400/80 text-fuchsia-200'
                          : 'bg-slate-950/90 border-amber-300/75 text-amber-200'
                    }`}
                  >
                    Ур.{player.cardLevels[cardId]}
                  </span>
                )}

                {/* Desktop hotkeys shown discreetly on mouse/keyboard layouts */}
                {keyHints && (
                  <span className="hidden md:inline-flex absolute top-1 right-1 z-20 items-center justify-center rounded bg-slate-950/80 border border-slate-600/60 px-1 text-[8px] font-bold text-slate-400 leading-[13px]">
                    {keyHints[slot]}
                  </span>
                )}

                {/* Role indicator tag */}
                {tag && !keyHints && !ally && (
                  <span className="absolute top-1 right-1 z-20 rounded bg-slate-950/75 px-1 text-[7px] font-extrabold tracking-wide text-slate-300 leading-[13px]">
                    {tag}
                  </span>
                )}

                {/* Procedural vector archetype icon */}
                <div className={`relative z-0 flex items-center justify-center flex-1 ${ally ? 'mt-0.5' : compact ? 'mt-0.5' : 'mt-1'}`}>
                  <UnitRig
                    cardId={cardId}
                    team={team}
                    mode="thumb"
                    className={`rig-thumb ${
                      ally
                        ? 'w-[var(--tray-rig-ally)] h-[var(--tray-rig-ally)]'
                        : compact
                          ? 'w-[var(--tray-rig-compact)] h-[var(--tray-rig-compact)]'
                          : 'w-[var(--tray-rig)] h-[var(--tray-rig)]'
                    } drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] transition-transform duration-150 ${
                      affordable ? 'group-hover:scale-105' : 'saturate-50'
                    }`}
                  />
                </div>

                {/* Short card title */}
                <span
                  className={`relative z-20 w-full truncate text-center font-bold leading-tight tracking-tight ${
                    ally ? 'text-[8px]' : compact ? 'text-[9px] sm:text-[10px]' : 'text-[10px] sm:text-[11px]'
                  } ${affordable ? 'text-slate-100' : 'text-slate-400'}`}
                >
                  {def.name}
                </span>

                {/* Subtle bottom accent rim bar when ready */}
                {affordable && (
                  <span
                    className="pointer-events-none absolute inset-x-2 bottom-0 h-[2.5px] rounded-full opacity-90"
                    style={{ backgroundColor: def.accent, boxShadow: `0 0 8px ${def.accent}` }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Continuous segmented 0-10 Energy Gauge */}
      <div className={`flex items-center ${ally ? 'gap-1.5 mt-1' : compact ? 'gap-2 mt-1.5' : 'gap-2 mt-2'}`}>
        <div
          className={`flex items-center justify-center shrink-0 rounded-lg bg-gradient-to-br font-black tabular-nums shadow ${badgeGradient} ${
            ally ? 'w-6 h-4 text-[10px]' : compact ? 'w-7 h-5 text-xs' : 'w-9 h-6 text-sm'
          } ${doubleEnergy ? 'animate-surge' : ''}`}
        >
          {wholeEnergy}
        </div>

        <div
          className={`relative flex-1 overflow-hidden rounded-full border bg-slate-950/90 ${
            doubleEnergy ? 'border-fuchsia-400/70' : 'border-slate-700/80'
          } ${
            ally
              ? 'h-[clamp(7px,1.0dvh,10px)]'
              : compact
                ? 'h-[clamp(10px,1.5dvh,14px)]'
                : 'h-[clamp(12px,1.9dvh,18px)]'
          }`}
        >
          {/* Main luminous plasma fill */}
          <div
            className={`absolute inset-y-0 left-0 bg-gradient-to-r ${barGradient} transition-[width] duration-75`}
            style={{ width: `${fillPct}%` }}
          >
            <div className="absolute inset-0 energy-sheen" />
          </div>

          {/* 10 crisp discrete unit divider ticks */}
          <div className="pointer-events-none absolute inset-0 grid grid-cols-10">
            {Array.from({ length: 10 }).map((_, idx) => (
              <div
                key={idx}
                className={`h-full ${idx < 9 ? 'border-r border-slate-950/65' : ''}`}
              />
            ))}
          </div>

          {/* Fractional edge glint */}
          {fillPct > 2 && fillPct < 100 && (
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-1 bg-white/85 blur-[1px]"
              style={{ left: `calc(${fillPct}% - 2px)` }}
            />
          )}
        </div>

        <div
          className={`shrink-0 font-extrabold tabular-nums tracking-tight ${
            ally ? 'text-[8.5px] min-w-[20px]' : compact ? 'text-[10px] min-w-[26px]' : 'text-xs min-w-[32px]'
          } text-right ${doubleEnergy ? 'text-fuchsia-300' : 'text-slate-400'}`}
        >
          {tripleEnergy ? '×3⚡' : doubleEnergy ? '×2⚡' : `${maxEnergy}⚡`}
        </div>
        {extraControls}
      </div>
    </div>
  );
};
