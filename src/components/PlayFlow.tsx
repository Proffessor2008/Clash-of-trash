import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArenaApi, ApiError, type SessionWire } from '../net/api';
import { ArenaSocket, type ServerMessage } from '../net/socket';
import { clearStoredSession, loadStoredSession, storeSession } from '../net/session';
import type { DraftStateWire } from '../game/net-protocol';
import type { FriendlyMode } from '../game/friendlyModes';
import type { OnlineHandoff } from './OnlineModal';
import { DraftOverlay } from './DraftOverlay';

interface PlayFlowProps {
  apiBase: string;
  socketUrl: string;
  mode: 'battle' | 'login' | 'duo';
  inviteTo?: number;
  inviteMode?: FriendlyMode;
  acceptInviteId?: number;
  onClose: () => void;
  onBattleStart: (handoff: OnlineHandoff) => void;
  onSession: (session: SessionWire, api: ArenaApi) => void;
}

type Stage = 'loading' | 'auth' | 'verify' | 'searching' | 'drafting';

/**
 * Account gate + matchmaking in one compact flow.
 * Battle mode: restore or create a session, connect the socket and join the queue
 * immediately; the server falls back to a bot after its matchmaking window.
 * Login mode: just sign in and hand the profile back to the menu.
 */
export const PlayFlow: React.FC<PlayFlowProps> = ({
  apiBase,
  socketUrl,
  mode,
  inviteTo,
  inviteMode = 'standard',
  acceptInviteId,
  onClose,
  onBattleStart,
  onSession,
}) => {
  const api = useMemo(() => new ArenaApi(apiBase), [apiBase]);
  const [stage, setStage] = useState<Stage>('loading');
  const [session, setSession] = useState<SessionWire | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [nick, setNick] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [verifyEmail, setVerifyEmail] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftStateWire | null>(null);
  const [queue, setQueue] = useState<{
    searching: boolean;
    secondsLeft: number;
    found: number;
    needed: number;
    message: string;
    phase: 'pairing' | 'filling';
  }>({
    searching: false,
    secondsLeft: 0,
    found: 0,
    needed: 4,
    message: '',
    phase: 'pairing',
  });

  const sessionRef = useRef<SessionWire | null>(null);
  const socketRef = useRef<ArenaSocket | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);
  const statusUnsubRef = useRef<(() => void) | null>(null);
  const handoffRef = useRef(false);
  const deadlineRef = useRef<number | null>(null);
  const rejoinRef = useRef(false);
  const joinedRef = useRef(false);
  const draftRef = useRef<DraftStateWire | null>(null);

  const handleMessage = useCallback(
    (msg: ServerMessage) => {
      if (msg.t === 'queue.status') {
        deadlineRef.current = msg.searching ? Date.now() + msg.secondsLeft * 1000 : null;
        setQueue({
          searching: msg.searching,
          secondsLeft: msg.secondsLeft,
          found: 0,
          needed: 4,
          message: '',
          phase: 'pairing',
        });
        return;
      }
      if (msg.t === 'duo.queue.status') {
        deadlineRef.current = msg.searching ? Date.now() + msg.secondsLeft * 1000 : null;
        setQueue({
          searching: msg.searching,
          secondsLeft: msg.secondsLeft,
          found: msg.found,
          needed: msg.needed,
          message: msg.message,
          phase: msg.phase,
        });
        return;
      }
      if (msg.t === 'match.resume') {
        const socket = socketRef.current;
        const active = sessionRef.current;
        if (!socket || !active) return;
        handoffRef.current = true;
        onBattleStart({
          info: {
            t: 'match.start',
            matchId: msg.matchId,
            mode: msg.mode,
            ranked: msg.ranked,
            side: msg.side,
            seat: msg.seat,
            teammate: msg.teammate,
            opponents: msg.opponents,
            opponent: msg.opponent,
            difficulty: msg.difficulty,
          },
          socket,
          api,
          session: active,
        });
        return;
      }
      if (msg.t === 'draft.state') {
        draftRef.current = msg;
        setDraft(msg);
        setStage('drafting');
        return;
      }
      if (msg.t === 'draft.canceled') {
        draftRef.current = null;
        setDraft(null);
        setStage('searching');
        setError(msg.reason);
        return;
      }
      if (msg.t === 'match.start') {
        const active = sessionRef.current;
        const socket = socketRef.current;
        if (!active || !socket) return;
        draftRef.current = null;
        setDraft(null);
        handoffRef.current = true;
        onBattleStart({ info: msg, socket, api, session: active });
        return;
      }
      if (msg.t === 'error') setError(msg.message);
    },
    [api, onBattleStart]
  );

  const start = useCallback(
    async (next: SessionWire) => {
      sessionRef.current = next;
      setSession(next);
      onSession(next, api);
      if (mode === 'login') {
        onClose();
        return;
      }
      setStage('searching');
      const socket = new ArenaSocket(socketUrl);
      socketRef.current = socket;
      unsubRef.current = socket.onMessage(handleMessage);
      // After an automatic reconnect, re-ask the server: it either re-queues us
      // or resends the bot match that was already created.
      statusUnsubRef.current = socket.onStatus((connected) => {
        if (!connected || handoffRef.current || !joinedRef.current || draftRef.current) return;
        if (!acceptInviteId && !inviteTo) {
          socket.send({ t: mode === 'duo' ? 'duo.queue.poll' : 'queue.poll' });
        }
      });
      try {
        await socket.connect(() => api.wsTicket().then((result) => result.ticket));
        if (handoffRef.current) return;
        joinedRef.current = true;
        socket.send(
          acceptInviteId
            ? { t: 'battle.accept', inviteId: acceptInviteId }
            : inviteTo
              ? { t: 'battle.invite', toUserId: inviteTo, friendlyMode: inviteMode }
              : mode === 'duo'
                ? { t: 'duo.queue.join' }
                : { t: 'queue.join' }
        );
      } catch {
        setError('Не удалось подключиться к серверу матчей');
      }
    },
    [api, handleMessage, inviteMode, mode, onClose, onSession, socketUrl]
  );

  const startRef = useRef(start);
  useEffect(() => {
    startRef.current = start;
  }, [start]);

  useEffect(() => {
    let cancelled = false;
    const restore = async () => {
      const stored = loadStoredSession();
      if (!stored) {
        if (!cancelled) setStage('auth');
        return;
      }
      api.setToken(stored.token);
      try {
        const restored = await api.me();
        if (!cancelled) await startRef.current(restored);
      } catch (error) {
        // A rejected token means the session is really gone; a transient
        // network failure must keep the stored login for the next attempt.
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          clearStoredSession();
        }
        if (!cancelled) setStage('auth');
      }
    };
    void restore();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The countdown runs locally and is only corrected by server ticks, so a missed
  // packet can never freeze the searching screen.
  useEffect(() => {
    if (stage !== 'searching' || inviteTo || acceptInviteId) return;
    rejoinRef.current = false;
    let rejoinTimer = 0;
    const timer = window.setInterval(() => {
      if (deadlineRef.current === null) return;
      const left = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
      setQueue((prev) =>
        prev.secondsLeft === left ? prev : { ...prev, searching: true, secondsLeft: left }
      );
      if (left === 0 && !rejoinRef.current) {
        // If the start packet was lost, ask again: the server resends the
        // already-created bot match instead of starting a second 10s window.
        rejoinRef.current = true;
        rejoinTimer = window.setTimeout(
          () => socketRef.current?.send({ t: mode === 'duo' ? 'duo.queue.poll' : 'queue.poll' }),
          1200
        );
      }
    }, 250);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(rejoinTimer);
    };
  }, [stage, inviteTo, acceptInviteId, mode]);

  useEffect(() => {
    return () => {
      if (draftRef.current) {
        socketRef.current?.send({ t: 'draft.cancel', draftId: draftRef.current.draftId });
      }
      unsubRef.current?.();
      unsubRef.current = null;
      statusUnsubRef.current?.();
      statusUnsubRef.current = null;
      if (!handoffRef.current) {
        socketRef.current?.close();
        socketRef.current = null;
      }
    };
  }, []);

  const cancel = () => {
    if (draftRef.current) {
      socketRef.current?.send({ t: 'draft.cancel', draftId: draftRef.current.draftId });
    }
    socketRef.current?.send({ t: mode === 'duo' ? 'duo.queue.leave' : 'queue.leave' });
    socketRef.current?.close();
    socketRef.current = null;
    onClose();
  };

  useEffect(() => {
    if (stage !== 'verify') return;
    const timer = window.setInterval(() => setResendIn((value) => (value > 0 ? value - 1 : 0)), 1000);
    return () => window.clearInterval(timer);
  }, [stage]);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (authMode === 'login') {
        const next = await api.login({ email, password });
        storeSession(next);
        api.setToken(next.token);
        await start(next);
        return;
      }
      const result = await api.register({ email, nick, password });
      if ('verificationRequired' in result) {
        setEmail(result.email);
        setVerifyEmail(result.email);
        setCode('');
        setNotice('Код подтверждения отправлен на ' + result.email);
        setResendIn(60);
        setStage('verify');
        return;
      }
      storeSession(result);
      api.setToken(result.token);
      await start(result);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'email_not_verified') {
        setVerifyEmail(email);
        setCode('');
        setNotice('Введите код из письма, отправленного на ' + email);
        setResendIn(0);
        setError(null);
        setStage('verify');
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Не удалось выполнить вход');
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (busy) return;
    const clean = code.replace(/\D/g, '').slice(0, 6);
    if (clean.length !== 6) {
      setError('Введите 6 цифр из письма');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await api.verifyEmail({ email: verifyEmail, code: clean });
      storeSession(next);
      api.setToken(next.token);
      await start(next);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось подтвердить почту');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (busy || resendIn > 0) return;
    setBusy(true);
    setError(null);
    try {
      await api.resendVerification(verifyEmail);
      setNotice('Код отправлен повторно на ' + verifyEmail);
      setResendIn(60);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось отправить код');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/86 backdrop-blur-md p-4">
      <div className="panel-scroll max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-cyan-400/35 bg-[#081124]/97 p-4 shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-black uppercase tracking-wide text-white">
              {stage === 'verify'
                ? 'Подтверждение почты'
                : mode === 'battle'
                  ? 'Поиск боя'
                  : mode === 'duo'
                    ? 'Поиск 2×2'
                    : 'Аккаунт'}
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {stage === 'verify'
                ? 'Введите код из письма, чтобы завершить регистрацию'
                : mode === 'battle'
                  ? 'Аккаунт нужен для сохранения прогресса'
                  : mode === 'duo'
                    ? 'Командный бой · без рейтинга и наград'
                    : 'Войдите, чтобы прогресс сохранялся на всех устройствах'}
            </p>
          </div>
          <button
            type="button"
            onClick={cancel}
            className="w-7 h-7 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 text-lg leading-none"
            aria-label="Закрыть"
          >
            ×
          </button>
        </div>

        {stage === 'loading' && (
          <div className="py-10 text-center text-sm text-slate-400">Проверяем сессию…</div>
        )}

        {stage === 'auth' && (
          <div className="mt-3">
            <div className="flex rounded-xl bg-slate-950 border border-slate-800 p-0.5">
              {(['login', 'register'] as const).map((entry) => (
                <button
                  key={entry}
                  type="button"
                  onClick={() => {
                    setAuthMode(entry);
                    setError(null);
                  }}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-black uppercase cursor-pointer ${
                    authMode === entry ? 'bg-cyan-400 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  {entry === 'login' ? 'Вход' : 'Регистрация'}
                </button>
              ))}
            </div>

            <div className="mt-3 flex flex-col gap-2">
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="E-mail"
                type="email"
                autoComplete="email"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-400"
              />
              {authMode === 'register' && (
                <input
                  value={nick}
                  onChange={(e) => setNick(e.target.value)}
                  placeholder="Ник (3–16 символов)"
                  maxLength={16}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-400"
                />
              )}
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Пароль"
                type="password"
                autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void submit();
                }}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-400"
              />
            </div>

            {error && <div className="mt-2 text-[11px] font-bold text-rose-300">{error}</div>}

            <button
              type="button"
              onClick={() => void submit()}
              disabled={busy || !email.trim() || !password}
              className="mt-3 w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 text-sm font-black uppercase disabled:opacity-40 cursor-pointer"
            >
              {busy ? 'Подождите…' : authMode === 'login' ? 'Войти' : 'Создать аккаунт'}
            </button>
          </div>
        )}

        {stage === 'verify' && (
          <div className="mt-4">
            <div className="text-center text-[12px] text-slate-400 leading-snug">
              Мы отправили 6-значный код на{' '}
              <span className="text-slate-100 font-bold break-all">{verifyEmail}</span>. Код действует 15 минут.
            </div>
            <input
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void verify();
              }}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              className="mt-3 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-center text-2xl font-black tracking-[0.4em] text-cyan-100 placeholder:text-slate-700 focus:outline-none focus:border-cyan-400"
            />
            {notice && !error && (
              <div className="mt-2 text-[11px] font-bold text-emerald-300 text-center">{notice}</div>
            )}
            {error && <div className="mt-2 text-[11px] font-bold text-rose-300 text-center">{error}</div>}
            <button
              type="button"
              onClick={() => void verify()}
              disabled={busy || code.length !== 6}
              className="mt-3 w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 text-sm font-black uppercase disabled:opacity-40 cursor-pointer"
            >
              {busy ? 'Проверяем…' : 'Подтвердить'}
            </button>
            <button
              type="button"
              onClick={() => void resend()}
              disabled={busy || resendIn > 0}
              className="mt-2 w-full py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-bold uppercase disabled:opacity-40 cursor-pointer"
            >
              {resendIn > 0 ? `Отправить код ещё раз (${resendIn} с)` : 'Отправить код ещё раз'}
            </button>
            <button
              type="button"
              onClick={() => {
                setStage('auth');
                setError(null);
                setNotice(null);
              }}
              className="mt-2 w-full py-2 rounded-xl border border-slate-800 bg-slate-950 hover:bg-slate-900 text-slate-500 text-[11px] font-bold uppercase cursor-pointer"
            >
              Назад ко входу
            </button>
          </div>
        )}

        {stage === 'searching' && (
          <div className="mt-4 text-center">
            <div className="text-2xl font-black text-cyan-200 tabular-nums">
              {acceptInviteId
                ? 'Принимаем приглашение…'
                : inviteTo
                  ? 'Приглашение отправлено…'
                  : mode === 'duo'
                    ? queue.found >= 2
                      ? `Найдено ${queue.found}/4 игроков`
                      : 'Поиск 2×2 · 1/4'
                    : `Поиск боя… ${queue.secondsLeft}с`}
            </div>
            {mode === 'duo' && !acceptInviteId && !inviteTo && (
              <div className="mt-2 flex items-center justify-center gap-1.5">
                {[0, 1, 2, 3].map((index) => (
                  <span
                    key={index}
                    className={`h-2.5 w-2.5 rounded-full border ${
                      index < queue.found
                        ? 'border-cyan-200 bg-cyan-300 shadow-[0_0_8px_rgba(34,211,238,0.7)]'
                        : 'border-slate-600 bg-slate-900'
                    }`}
                  />
                ))}
              </div>
            )}
            <p className="mt-2 text-[11.5px] leading-snug text-slate-400">
              {inviteTo
                ? 'Бой начнётся, когда друг примет приглашение. Кубки и карты за дружеский бой не меняются.'
                : mode === 'duo'
                  ? queue.found >= 2
                    ? `Найдено ${queue.found}/4. Ещё до ${queue.secondsLeft} с — затем пустые места займут боты.`
                    : 'Сначала найдём второго игрока, затем 10 секунд будем добирать ещё двоих. Пустые места займут боты.'
                  : 'Если живой соперник не найдётся за 10 секунд, сервер подберёт бота со случайной сложностью — вы всё равно начнёте бой.'}
            </p>
            {session && (
              <div className="mt-2 text-[10.5px] text-slate-500">
                {session.user.nick} #{session.user.tag}
              </div>
            )}
            {error && <div className="mt-2 text-[11px] font-bold text-rose-300">{error}</div>}
            <button
              type="button"
              onClick={cancel}
              className="mt-3 w-full py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-bold uppercase cursor-pointer"
            >
              Отменить
            </button>
          </div>
        )}
      </div>
    </div>
    {draft && (
      <DraftOverlay
        state={draft}
        onPick={(cardId) => {
          socketRef.current?.send({ t: 'draft.pick', draftId: draft.draftId, cardId });
        }}
        onCancel={cancel}
      />
    )}
    </>
  );
};
