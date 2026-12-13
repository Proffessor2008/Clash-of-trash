import React, { useEffect } from 'react';
import {
  BATTLE_MODES,
  getBattleMode,
  type BattleModeId,
} from '../game/battleModes';

interface BattleModeModalProps {
  selected: BattleModeId;
  onSelect: (mode: BattleModeId) => void;
  onClose: () => void;
}

const CloseIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" className={className} aria-hidden="true">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

const CheckIcon: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7" />
  </svg>
);

export const BattleModeModal: React.FC<BattleModeModalProps> = ({ selected, onSelect, onClose }) => {
  const selectedInfo = getBattleMode(selected);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/84 backdrop-blur-md"
      style={{
        paddingTop: 'max(0.75rem, var(--safe-t))',
        paddingBottom: 'max(0.75rem, var(--safe-b))',
        paddingLeft: 'max(0.75rem, var(--safe-l))',
        paddingRight: 'max(0.75rem, var(--safe-r))',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Выбор режима боя"
      onClick={onClose}
    >
      <div
        className="panel-scroll animate-tab-enter flex w-full max-w-md flex-col overflow-y-auto rounded-3xl border border-cyan-400/35 bg-[#050c19] shadow-[0_24px_80px_rgba(0,0,0,0.88)] sm:max-w-lg"
        style={{ maxHeight: 'calc(100dvh - 1.5rem - var(--safe-t) - var(--safe-b))' }}
        onClick={(event) => event.stopPropagation()}
      >
        {/* Glossy blue banner, echoing the Clash-style mode screen */}
        <div className="relative shrink-0 overflow-hidden bg-gradient-to-b from-[#39baff] via-[#1276d6] to-[#0a4f9e] px-4 pb-3.5 pt-3">
          <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent" />
          <span className="pointer-events-none absolute -left-8 -top-10 h-28 w-28 rounded-full bg-cyan-200/25 blur-2xl" />
          <div className="relative text-center">
            <div className="text-[9px] font-black uppercase tracking-[0.3em] text-cyan-100/85">Trash Manal</div>
            <h2 className="text-xl font-black uppercase tracking-wide text-white [text-shadow:0_2px_0_rgba(3,28,63,0.92),0_0_10px_rgba(130,225,255,0.6)]">
              Режимы боя
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-xl border border-white/25 bg-[#062246]/55 text-white/90 transition-colors hover:bg-[#062246]/85 cursor-pointer"
            aria-label="Закрыть"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="flex flex-col gap-2.5 p-3.5 sm:p-4">
          {BATTLE_MODES.map((mode) => {
            const active = mode.id === selected;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onSelect(mode.id)}
                aria-pressed={active}
                className={`group relative flex w-full items-center gap-3 overflow-hidden rounded-2xl border-2 p-2.5 text-left transition-[transform,filter] duration-150 active:scale-[0.99] cursor-pointer ${
                  active ? '' : 'hover:brightness-110'
                } ${mode.available ? '' : 'opacity-90'}`}
                style={{
                  borderColor: active ? mode.accent : `${mode.accent}55`,
                  background: `linear-gradient(120deg, ${mode.accent}2e, #071022 64%, #050c18 100%)`,
                  boxShadow: active ? `0 0 0 1px ${mode.accent}66, 0 0 24px ${mode.accent}30` : undefined,
                }}
              >
                <span className="pointer-events-none absolute inset-x-1 top-0.5 h-1/3 rounded-t-xl bg-gradient-to-b from-white/15 to-transparent" />
                <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-[#020a17]/65 text-[29px] shadow-[inset_0_2px_8px_rgba(0,0,0,0.5)]">
                  <span className="drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]">{mode.icon}</span>
                </span>

                <span className="relative min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[15px] font-black uppercase tracking-wide text-white [text-shadow:0_2px_0_rgba(4,23,54,0.8)]">
                      {mode.title}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide ${
                        mode.available
                          ? 'border-emerald-300/40 bg-emerald-400/15 text-emerald-200'
                          : 'border-amber-300/45 bg-amber-400/15 text-amber-200'
                      }`}
                    >
                      {mode.tag}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[10px] font-semibold leading-snug text-slate-400">
                    {mode.subtitle}
                  </span>
                </span>

                <span
                  className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                    active ? 'text-slate-950' : 'border-slate-600/80 bg-slate-900/60 text-transparent'
                  }`}
                  style={active ? { backgroundColor: mode.accent, borderColor: mode.accent } : undefined}
                >
                  <CheckIcon />
                </span>
              </button>
            );
          })}

          <div className="mt-1 rounded-xl border border-slate-700/70 bg-slate-950/70 px-3 py-2">
            <div className="flex items-center justify-between gap-2 text-[10px] font-bold">
              <span className="text-slate-400">Выбран режим</span>
              <span className="font-black uppercase tracking-wide" style={{ color: selectedInfo.accent }}>
                {selectedInfo.title}
              </span>
            </div>
            {!selectedInfo.available && (
              <p className="mt-1 text-[9.5px] font-semibold leading-snug text-amber-200/85">
                {selectedInfo.hint}
              </p>
            )}
          </div>

          <p className="text-center text-[9px] font-semibold text-slate-500">
            Выбор режима сохраняется на этом устройстве
          </p>
        </div>
      </div>
    </div>
  );
};
