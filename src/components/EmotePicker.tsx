import React from 'react';
import {
  EMOTE_COOLDOWN_MS,
  type EmoteDef,
  type EmotePhraseDef,
} from '../game/emotes';
import { EmoteArt } from './EmoteArt';

const CloudIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M7 16.6a4.1 4.1 0 0 1-1.1-8A5.5 5.5 0 0 1 16.5 7a4 4 0 0 1 2.3 7.3v2.3H8.4L5 19.2v-2.6Z" />
    <circle cx="9" cy="12.1" r="1" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12.1" r="1" fill="currentColor" stroke="none" />
    <circle cx="15" cy="12.1" r="1" fill="currentColor" stroke="none" />
  </svg>
);

const CloudMutedIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M7 16.6a4.1 4.1 0 0 1-1.1-8A5.5 5.5 0 0 1 16.5 7a4 4 0 0 1 2.3 7.3v2.3H8.4L5 19.2v-2.6Z" opacity="0.7" />
    <path d="M4 4l16 16" strokeWidth="2.3" />
  </svg>
);

interface EmoteTriggerButtonProps {
  /** Seconds left on the send cooldown (0 when ready). */
  cooldownLeft: number;
  onTrigger: () => void;
  /** Bumped when the trigger is pressed during cooldown to replay the nudge. */
  nudgeKey?: number;
}

/**
 * Left-side emote trigger that sits above the next-card preview.
 * While cooling, the cloud stays visible underneath a translucent countdown
 * number and a thin recharge bar — the timer is an overlay on the button itself.
 */
export const EmoteTriggerButton: React.FC<EmoteTriggerButtonProps> = ({
  cooldownLeft,
  onTrigger,
  nudgeKey = 0,
}) => {
  const cooling = cooldownLeft > 0.02;
  const cooldownTotal = EMOTE_COOLDOWN_MS / 1000;
  const progress = cooling ? Math.max(0, Math.min(1, 1 - cooldownLeft / cooldownTotal)) : 1;
  return (
    <button
      key={`emote-trigger-${nudgeKey}`}
      type="button"
      onClick={onTrigger}
      data-emote-trigger
      aria-label={
        cooling ? `Эмодзи: перезарядка ${Math.ceil(cooldownLeft)} с` : 'Открыть панель эмодзи'
      }
      aria-disabled={cooling}
      title={cooling ? `Перезарядка: ${Math.ceil(cooldownLeft)} с` : 'Эмодзи'}
      className={`relative flex h-full w-full min-h-0 items-center justify-center overflow-hidden rounded-lg border transition-colors cursor-pointer ${
        cooling
          ? 'border-cyan-400/45 bg-slate-950/85 text-cyan-200'
          : 'border-cyan-400/30 bg-slate-950/80 text-cyan-200 hover:border-cyan-300/80 hover:bg-slate-900/90'
      } ${nudgeKey > 0 ? 'emote-trigger-nudge' : ''}`}
    >
      <CloudIcon
        className={`h-5 w-5 shrink-0 transition-opacity ${
          cooling ? 'opacity-30' : 'opacity-95'
        }`}
      />
      {cooling && (
        <>
          <span
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(6,182,212,0.10),rgba(2,6,23,0.45))]"
            aria-hidden="true"
          />
          <span
            className="relative text-[14px] font-black leading-none tabular-nums text-cyan-50/70 drop-shadow-[0_1px_2px_rgba(2,6,23,0.65)] sm:text-base"
            data-emote-cooldown
          >
            {Math.ceil(cooldownLeft)}
          </span>
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-cyan-300/20" aria-hidden="true">
            <span
              className="block h-full bg-cyan-300/60"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </span>
        </>
      )}
    </button>
  );
};

interface EmoteMuteButtonProps {
  muted: boolean;
  onToggleMute: () => void;
}

/** Crossed-cloud Mute control that stays at the end of the energy row. */
export const EmoteMuteButton: React.FC<EmoteMuteButtonProps> = ({ muted, onToggleMute }) => (
  <button
    type="button"
    onClick={onToggleMute}
    data-emote-mute
    aria-pressed={muted}
    aria-label={muted ? 'Включить эмодзи соперника' : 'Заглушить эмодзи соперника'}
    title={muted ? 'Эмодзи соперника заглушены — включить' : 'Заглушить эмодзи соперника'}
    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
      muted
        ? 'border-rose-400/70 bg-rose-500/20 text-rose-200'
        : 'border-slate-600/80 bg-slate-900/90 text-slate-400 hover:border-slate-400 hover:text-slate-200'
    }`}
  >
    <CloudMutedIcon className="h-4 w-4" />
  </button>
);

interface EmotePickerProps {
  emotes: EmoteDef[];
  phrases: EmotePhraseDef[];
  onPickEmote: (id: string) => void;
  onPickPhrase: (id: string) => void;
  onClose: () => void;
  className?: string;
}

/** Translucent popover above the player's tray: 4×2 emotes + four quick phrases. */
export const EmotePicker: React.FC<EmotePickerProps> = ({
  emotes,
  phrases,
  onPickEmote,
  onPickPhrase,
  onClose,
  className = '',
}) => (
  <div
    role="dialog"
    aria-label="Выбор эмодзи"
    data-emote-picker
    className={`rounded-2xl border border-cyan-400/40 bg-[#071022]/58 p-2 shadow-[0_18px_60px_rgba(0,0,0,0.7),0_0_24px_rgba(34,211,238,0.16)] backdrop-blur-xl ${className}`}
  >
    <div className="mb-1 flex items-center justify-end">
      <button
        type="button"
        onClick={onClose}
        aria-label="Закрыть панель эмодзи"
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-slate-600/70 bg-slate-950/45 text-[13px] leading-none text-slate-300 transition-colors hover:border-slate-400/80 hover:bg-slate-900/65 hover:text-white cursor-pointer"
      >
        ×
      </button>
    </div>

    <div className="grid grid-cols-4 grid-rows-2 gap-1.5" data-emote-grid>
      {emotes.map((emote) => (
        <button
          key={emote.id}
          type="button"
          data-emote-pick={emote.id}
          onClick={() => onPickEmote(emote.id)}
          title={`${emote.name} — ${emote.shout}`}
          className="group relative flex flex-col items-center gap-0.5 overflow-hidden rounded-xl border bg-slate-950/55 p-1 transition-all hover:-translate-y-0.5 hover:bg-slate-900/70 hover:brightness-110 active:scale-95 cursor-pointer"
          style={{
            borderColor: `${emote.accent}66`,
            backgroundImage: `radial-gradient(circle at 50% 28%, ${emote.accent}24, transparent 72%)`,
          }}
        >
          <span className="relative block h-11 w-11 overflow-hidden rounded-lg bg-slate-950/45 sm:h-12 sm:w-12">
            <EmoteArt emote={emote} showShout={false} />
          </span>
          <span className="w-full truncate text-center text-[8px] font-extrabold leading-tight text-slate-200">
            {emote.name}
          </span>
        </button>
      ))}
    </div>

    <div className="mt-2 border-t border-slate-700/50 pt-2">
      <div className="grid grid-cols-2 gap-1.5">
        {phrases.map((phrase) => (
          <button
            key={phrase.id}
            type="button"
            data-phrase-pick={phrase.id}
            onClick={() => onPickPhrase(phrase.id)}
            className="flex min-w-0 items-center justify-center gap-1 rounded-lg border border-cyan-400/25 bg-slate-900/55 px-2 py-1.5 text-[10px] font-extrabold text-slate-100 transition-colors hover:border-cyan-300/70 hover:bg-slate-800/70 cursor-pointer"
          >
            <span className="text-cyan-300" aria-hidden="true">«</span>
            <span className="truncate">{phrase.text}</span>
            <span className="text-cyan-300" aria-hidden="true">»</span>
          </button>
        ))}
      </div>
    </div>
  </div>
);
