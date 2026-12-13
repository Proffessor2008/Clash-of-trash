import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArenaApi, type HistoryEntryWire, type LeaderboardWire } from '../net/api';
import type { GraphicsQuality } from '../game/quality';

type SettingsView = 'hub' | 'history' | 'leaders' | 'graphics';

interface SettingsPanelProps {
  api: ArenaApi | null;
  apiBase: string;
  quality: GraphicsQuality;
  onQualityChange: (quality: GraphicsQuality) => void;
  muted: boolean;
  onToggleMute: () => void;
  fullscreenSupported: boolean;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onRequireAuth: () => void;
  onClose: () => void;
}

const HISTORY_LIMIT = 20;

const MODE_LABEL: Record<string, string> = {
  bot: 'ИИ',
  ranked: 'Рейтинг',
  friendly: 'Дружеский',
  '2v2': '2×2',
};

const QUALITY_OPTIONS = [
  { value: 'low', label: 'Низкая', hint: 'Макс. FPS' },
  { value: 'medium', label: 'Средняя', hint: 'Баланс' },
  { value: 'high', label: 'Высокая', hint: 'Все эффекты' },
] as const;

const BackIcon: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M15 5l-7 7 7 7" />
  </svg>
);

const ChevronIcon: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M9 5l7 7-7 7" />
  </svg>
);

const CloseIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" className={className} aria-hidden="true">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

const SoundGlyph: React.FC<{ muted: boolean; className?: string }> = ({ muted, className = 'h-4 w-4' }) =>
  muted ? (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <line x1="22" y1="9" x2="16" y2="15" />
      <line x1="16" y1="9" x2="22" y2="15" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );

const FullscreenGlyph: React.FC<{ active: boolean; className?: string }> = ({ active, className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    {active ? (
      <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
    ) : (
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    )}
  </svg>
);

/* Glossy "plastic" game button, following the blue Clash-style reference. */
const GlossyMenuButton: React.FC<{ icon: string; label: string; onClick: () => void }> = ({
  icon,
  label,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="group relative flex w-full items-center gap-3 overflow-hidden rounded-2xl border-2 border-[#062246] bg-gradient-to-b from-[#5bcaff] via-[#1e93f2] to-[#0a58b8] px-3 py-2.5 text-left shadow-[0_5px_0_#062246,0_12px_24px_rgba(0,0,0,0.42),inset_0_2px_0_rgba(255,255,255,0.55)] transition-[filter,transform] duration-100 hover:brightness-110 active:translate-y-[4px] active:shadow-[0_1px_0_#062246,0_4px_10px_rgba(0,0,0,0.35),inset_0_2px_0_rgba(255,255,255,0.4)] cursor-pointer"
  >
    <span className="pointer-events-none absolute inset-x-1 top-0.5 h-1/2 rounded-t-xl bg-gradient-to-b from-white/35 to-white/0" />
    <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-[#0a2a52]/30 text-[27px] shadow-[inset_0_2px_7px_rgba(0,0,0,0.45)]">
      <span className="drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]">{icon}</span>
    </span>
    <span className="relative min-w-0 flex-1">
      <span className="block truncate text-[13px] font-black uppercase leading-tight tracking-normal text-white [text-shadow:0_2px_0_rgba(4,23,54,0.92),0_0_8px_rgba(125,225,255,0.5)] sm:text-base sm:tracking-wide">
        {label}
      </span>
    </span>
    <ChevronIcon className="relative h-5 w-5 shrink-0 text-white/80 transition-transform group-hover:translate-x-0.5" />
  </button>
);

const SectionCard: React.FC<{ title: string; children: React.ReactNode; className?: string }> = ({
  title,
  children,
  className = '',
}) => (
  <section className={`rounded-2xl border border-slate-700/70 bg-slate-950/60 p-3 ${className}`}>
    <div className="mb-2 text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">{title}</div>
    {children}
  </section>
);

const LoadingBlock: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex flex-col items-center justify-center gap-2 py-10 text-xs font-bold text-slate-400">
    <span className="h-7 w-7 animate-spin rounded-full border-2 border-cyan-400/25 border-t-cyan-300" />
    {label}
  </div>
);

const ErrorBlock: React.FC<{ message: string; onRetry: () => void }> = ({ message, onRetry }) => (
  <div className="flex flex-col items-center gap-3 py-7 text-center">
    <div className="text-2xl">⚠️</div>
    <p className="text-xs font-bold text-rose-200">{message}</p>
    <button
      type="button"
      onClick={onRetry}
      className="rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3 py-1.5 text-[11px] font-black uppercase text-cyan-100 transition-colors hover:bg-cyan-500/25 cursor-pointer"
    >
      Повторить
    </button>
  </div>
);

const AuthPrompt: React.FC<{ text: string; onLogin: () => void }> = ({ text, onLogin }) => (
  <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-700/70 bg-slate-950/60 px-4 py-6 text-center">
    <div className="text-3xl">🔒</div>
    <p className="max-w-[280px] text-xs leading-snug text-slate-400">{text}</p>
    <button
      type="button"
      onClick={onLogin}
      className="rounded-xl border border-cyan-300/60 bg-gradient-to-b from-cyan-300 to-sky-400 px-4 py-2 text-xs font-black uppercase tracking-wide text-slate-950 shadow-[0_3px_0_#075985] transition-transform active:translate-y-[2px] cursor-pointer"
    >
      Войти
    </button>
  </div>
);

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  api,
  apiBase,
  quality,
  onQualityChange,
  muted,
  onToggleMute,
  fullscreenSupported,
  isFullscreen,
  onToggleFullscreen,
  onRequireAuth,
  onClose,
}) => {
  const [view, setView] = useState<SettingsView>('hub');
  const [history, setHistory] = useState<HistoryEntryWire[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [leaders, setLeaders] = useState<LeaderboardWire | null>(null);
  const [leadersLoading, setLeadersLoading] = useState(false);
  const [leadersError, setLeadersError] = useState<string | null>(null);

  // The leaderboard is public, so it works even before the player signs in.
  const publicApi = useMemo(() => (api ? null : new ArenaApi(apiBase)), [api, apiBase]);
  const leaderboardClient = api ?? publicApi;

  const loadHistory = useCallback(async () => {
    if (!api) return;
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const result = await api.history();
      setHistory(result.matches);
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : 'Не удалось загрузить историю');
    } finally {
      setHistoryLoading(false);
    }
  }, [api]);

  const loadLeaderboard = useCallback(async () => {
    if (!leaderboardClient) return;
    setLeadersLoading(true);
    setLeadersError(null);
    try {
      setLeaders(await leaderboardClient.leaderboard(50));
    } catch (error) {
      setLeadersError(error instanceof Error ? error.message : 'Не удалось загрузить рейтинг');
    } finally {
      setLeadersLoading(false);
    }
  }, [leaderboardClient]);

  useEffect(() => {
    if (view === 'history' && api) void loadHistory();
    if (view === 'leaders') void loadLeaderboard();
  }, [view, api, loadHistory, loadLeaderboard]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      if (view === 'hub') onClose();
      else setView('hub');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, onClose]);

  const heading =
    view === 'history' ? 'История боёв' : view === 'leaders' ? 'Списки лидеров' : view === 'graphics' ? 'Настройки' : 'Меню';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/82 backdrop-blur-md"
      style={{
        paddingTop: 'max(0.75rem, var(--safe-t))',
        paddingBottom: 'max(0.75rem, var(--safe-b))',
        paddingLeft: 'max(0.75rem, var(--safe-l))',
        paddingRight: 'max(0.75rem, var(--safe-r))',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Меню настроек"
      onClick={onClose}
    >
      <div
        className="panel-scroll flex w-full max-w-md flex-col overflow-y-auto rounded-3xl border border-cyan-400/35 bg-[#081124]/98 p-3.5 shadow-[0_24px_80px_rgba(0,0,0,0.86)] sm:max-w-lg sm:p-5"
        style={{ maxHeight: 'calc(100dvh - 1.5rem - var(--safe-t) - var(--safe-b))' }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center gap-2">
          {view === 'hub' ? (
            <span className="h-9 w-9 shrink-0" aria-hidden="true" />
          ) : (
            <button
              type="button"
              onClick={() => setView('hub')}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900/80 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
              aria-label="Назад"
            >
              <BackIcon />
            </button>
          )}

          <div className="min-w-0 flex-1 text-center">
            <div className="text-[9px] font-black uppercase tracking-[0.28em] text-cyan-300/80">Trash Manal</div>
            <h2 className="truncate text-lg font-black uppercase tracking-wide text-white">{heading}</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900/80 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
            aria-label="Закрыть"
          >
            <CloseIcon />
          </button>
        </div>

        {view === 'hub' && (
          <div className="animate-tab-enter flex flex-col gap-2.5">
            <GlossyMenuButton icon="📜" label="История боёв" onClick={() => setView('history')} />
            <GlossyMenuButton icon="🏆" label="Списки лидеров" onClick={() => setView('leaders')} />
            <GlossyMenuButton icon="⚙️" label="Настройки" onClick={() => setView('graphics')} />
            <p className="mt-1 text-center text-[10px] font-semibold text-slate-500">
              Параметры сохраняются автоматически
            </p>
          </div>
        )}

        {view === 'history' && (
          <div className="animate-tab-enter">
            {!api ? (
              <AuthPrompt
                text="Войдите в аккаунт, чтобы видеть историю своих боёв."
                onLogin={onRequireAuth}
              />
            ) : historyLoading || (!history && !historyError) ? (
              <LoadingBlock label="Загружаем историю…" />
            ) : historyError ? (
              <ErrorBlock message={historyError} onRetry={() => void loadHistory()} />
            ) : !history || history.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-slate-700/70 bg-slate-950/60 px-4 py-8 text-center">
                <div className="text-3xl">🕹️</div>
                <p className="text-xs font-bold text-slate-400">Боёв пока нет. Сыграйте первый матч!</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {history.slice(0, HISTORY_LIMIT).map((match) => {
                  const draw = match.winner === 'draw';
                  const won = match.winner === match.mySide;
                  const myCrowns = match.mySide === 'blue' ? match.blueCrowns : match.redCrowns;
                  const enemyCrowns = match.mySide === 'blue' ? match.redCrowns : match.blueCrowns;
                  const resultTone = draw
                    ? 'border-slate-600/70 bg-slate-800/55 text-slate-300'
                    : won
                      ? 'border-emerald-400/45 bg-emerald-500/12 text-emerald-200'
                      : 'border-rose-400/45 bg-rose-500/12 text-rose-200';
                  return (
                    <div
                      key={match.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-slate-700/70 bg-slate-950/60 px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-black text-slate-100">
                          {match.opponent ? `${match.opponent.nick} #${match.opponent.tag}` : match.mode === 'bot' ? 'Бот ИИ' : 'Соперник'}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[9px] font-bold text-slate-500">
                          <span className="rounded bg-slate-800/80 px-1.5 py-0.5 uppercase tracking-wide text-slate-300">
                            {MODE_LABEL[match.mode] ?? match.mode}
                          </span>
                          <span>{new Date(match.startedAt).toLocaleDateString('ru-RU')}</span>
                          <span className="text-slate-600">·</span>
                          <span className="tabular-nums text-slate-300">
                            {myCrowns}:{enemyCrowns}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg border px-2 py-1 text-[9px] font-black uppercase tracking-wide ${resultTone}`}
                      >
                        {draw ? 'Ничья' : won ? 'Победа' : 'Поражение'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {view === 'leaders' && (
          <div className="animate-tab-enter">
            {leadersLoading || (!leaders && !leadersError) ? (
              <LoadingBlock label="Считаем рейтинг…" />
            ) : leadersError ? (
              <ErrorBlock message={leadersError} onRetry={() => void loadLeaderboard()} />
            ) : !leaders || leaders.entries.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-slate-700/70 bg-slate-950/60 px-4 py-8 text-center">
                <div className="text-3xl">🏆</div>
                <p className="text-xs font-bold text-slate-400">Рейтинг пока пуст. Станьте первым!</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1 text-[9px] font-black uppercase tracking-[0.18em] text-slate-500">
                  <span>Топ-{leaders.entries.length} по кубкам</span>
                  <span>Кубки</span>
                </div>
                <div className="overflow-hidden rounded-2xl border border-slate-700/70">
                  {leaders.entries.map((entry, index) => {
                    const isMe = leaders.me?.userId === entry.userId;
                    const medal = entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : null;
                    return (
                      <div
                        key={entry.userId}
                        className={`flex items-center gap-2 px-2.5 py-1.5 ${
                          isMe
                            ? 'bg-cyan-500/12'
                            : index % 2 === 0
                              ? 'bg-slate-900/45'
                              : 'bg-slate-950/45'
                        }`}
                      >
                        <span
                          className={`flex w-6 shrink-0 items-center justify-center text-xs font-black tabular-nums ${
                            entry.rank <= 3 ? 'text-amber-300' : 'text-slate-500'
                          }`}
                        >
                          {medal ?? entry.rank}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate text-[13px] font-bold text-slate-100">{entry.nick}</span>
                            <span className="shrink-0 text-[9px] font-bold text-slate-500">#{entry.tag}</span>
                            {isMe && (
                              <span className="shrink-0 rounded bg-cyan-400 px-1 text-[8px] font-black uppercase text-slate-950">
                                Вы
                              </span>
                            )}
                          </div>
                          <div className="text-[9px] font-semibold text-slate-500">
                            Побед {entry.wins} · Ур. {entry.level}
                          </div>
                        </div>
                        <span className="shrink-0 text-xs font-black tabular-nums text-amber-200">
                          🏆 {entry.trophies}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {leaders.me && !leaders.entries.some((entry) => entry.userId === leaders.me!.userId) && (
                  <div className="flex items-center gap-2 rounded-2xl border border-cyan-400/40 bg-cyan-500/10 px-2.5 py-2">
                    <span className="flex w-6 shrink-0 items-center justify-center text-xs font-black tabular-nums text-cyan-200">
                      {leaders.me.rank}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-bold text-cyan-100">{leaders.me.nick}</div>
                      <div className="text-[9px] font-semibold text-cyan-300/70">Ваше место</div>
                    </div>
                    <span className="shrink-0 text-xs font-black tabular-nums text-amber-200">
                      🏆 {leaders.me.trophies}
                    </span>
                  </div>
                )}
                <p className="px-1 text-center text-[9px] font-semibold text-slate-500">
                  Рейтинг обновляется после каждого рейтингового боя
                </p>
              </div>
            )}
          </div>
        )}

        {view === 'graphics' && (
          <div className="animate-tab-enter flex flex-col gap-2.5">
            <SectionCard title="Графика">
              <div className="grid grid-cols-3 gap-1.5">
                {QUALITY_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => onQualityChange(option.value)}
                    className={`flex flex-col items-center rounded-xl border px-1 py-2 transition-colors cursor-pointer ${
                      quality === option.value
                        ? 'border-cyan-400/80 bg-cyan-500/20 text-cyan-100'
                        : 'border-slate-700/80 bg-slate-900/80 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className="text-[11px] font-black uppercase">{option.label}</span>
                    <span className="text-[8px] font-bold text-slate-500">{option.hint}</span>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[10px] leading-snug text-slate-500">
                Низкая отключает следы снарядов, лучи и большую часть частиц — помогает при фризах в онлайне.
              </p>
            </SectionCard>

            <SectionCard title="Звук и экран">
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="flex items-center justify-between rounded-xl border border-slate-700/80 bg-slate-900/70 px-2.5 py-2 transition-colors hover:bg-slate-800 cursor-pointer"
                >
                  <span className="flex items-center gap-2 text-xs font-bold text-slate-200">
                    <SoundGlyph muted={muted} className="h-4 w-4 text-cyan-300" />
                    Звук
                  </span>
                  <span className={`rounded-lg border px-2 py-0.5 text-[10px] font-black uppercase ${
                    muted
                      ? 'border-slate-600 bg-slate-800 text-slate-400'
                      : 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                  }`}>
                    {muted ? 'Выкл' : 'Вкл'}
                  </span>
                </button>

                {fullscreenSupported && (
                  <button
                    type="button"
                    onClick={onToggleFullscreen}
                    className="flex items-center justify-between rounded-xl border border-slate-700/80 bg-slate-900/70 px-2.5 py-2 transition-colors hover:bg-slate-800 cursor-pointer"
                  >
                    <span className="flex items-center gap-2 text-xs font-bold text-slate-200">
                      <FullscreenGlyph active={isFullscreen} className="h-4 w-4 text-cyan-300" />
                      Полный экран
                    </span>
                    <span className={`rounded-lg border px-2 py-0.5 text-[10px] font-black uppercase ${
                      isFullscreen
                        ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-100'
                        : 'border-slate-600 bg-slate-800 text-slate-400'
                    }`}>
                      {isFullscreen ? 'Вкл' : 'Выкл'}
                    </span>
                  </button>
                )}
              </div>
            </SectionCard>

            <p className="px-1 text-center text-[9px] font-semibold leading-snug text-slate-500">
              Настройки применяются сразу и сохраняются на этом устройстве.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
