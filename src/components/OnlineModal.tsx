import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MatchStartWire } from '../game/net-protocol';
import type { CardId } from '../game/types';
import { CARDS } from '../game/constants';
import { ArenaApi, ApiError, type FriendWire, type FriendsWire, type HistoryEntryWire, type SessionWire, type UserWire } from '../net/api';
import { Avatar, AvatarPicker, parseAvatar, serializeAvatar, type AvatarConfig } from './Avatar';
import { ArenaSocket, type ServerMessage } from '../net/socket';
import { loadStoredSession, storeSession, clearStoredSession } from '../net/session';

export interface OnlineHandoff {
  info: MatchStartWire;
  socket: ArenaSocket;
  api: ArenaApi;
  session: SessionWire;
}

interface OnlineModalProps {
  apiBase: string;
  socketUrl: string;
  onClose: () => void;
  onBattleStart: (handoff: OnlineHandoff) => void;
  onSession?: (session: SessionWire, api: ArenaApi) => void;
  autoQueue?: boolean;
}

type Stage = 'loading' | 'auth' | 'lobby';

const presenceLabel: Record<FriendWire['presence'], string> = {
  online: 'в сети',
  in_battle: 'в бою',
  offline: 'не в сети',
};

const presenceDot: Record<FriendWire['presence'], string> = {
  online: 'bg-emerald-400',
  in_battle: 'bg-amber-400',
  offline: 'bg-slate-600',
};

export const OnlineModal: React.FC<OnlineModalProps> = ({
  apiBase,
  socketUrl,
  onClose,
  onBattleStart,
  onSession,
  autoQueue = false,
}) => {
  const [stage, setStage] = useState<Stage>('loading');
  const [session, setSession] = useState<SessionWire | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [nick, setNick] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<'play' | 'friends' | 'history'>('play');
  const [editingProfile, setEditingProfile] = useState(false);
  const [nickDraft, setNickDraft] = useState('');
  const [avatarDraft, setAvatarDraft] = useState<AvatarConfig>(parseAvatar(undefined));
  const [history, setHistory] = useState<HistoryEntryWire[]>([]);
  const [requested, setRequested] = useState<number[]>([]);
  const [friends, setFriends] = useState<FriendsWire>({ friends: [], incoming: [], outgoing: [] });
  const [queue, setQueue] = useState<{ searching: boolean; secondsLeft: number }>({ searching: false, secondsLeft: 0 });
  const [connected, setConnected] = useState(false);
  const [invite, setInvite] = useState<{
    inviteId: number;
    from: { id: number; nick: string; tag: string; avatar: string; trophies: number } | null;
    expiresAt: number;
  } | null>(null);
  const [invitedFriend, setInvitedFriend] = useState<FriendWire | null>(null);
  const [friendProfile, setFriendProfile] = useState<{ user: UserWire; mainDeck: { name: string; cards: CardId[] } | null } | null>(null);
  const [clock, setClock] = useState(Date.now());

  const socketRef = useRef<ArenaSocket | null>(null);
  const autoQueuedRef = useRef(false);
  const unsubRef = useRef<(() => void) | null>(null);
  const statusUnsubRef = useRef<(() => void) | null>(null);
  const apiRef = useRef<ArenaApi | null>(null);
  const sessionRef = useRef<SessionWire | null>(null);
  const handoffRef = useRef(false);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const api = useMemo(() => new ArenaApi(apiBase), [apiBase]);

  const refreshFriends = useCallback(async () => {
    try {
      const list = await api.friends();
      setFriends(list);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setStage('auth');
      }
    }
  }, [api]);

  const handleMessage = useCallback(
    (msg: ServerMessage) => {
      switch (msg.t) {
        case 'queue.status':
          setQueue({ searching: msg.searching, secondsLeft: msg.secondsLeft });
          break;
        case 'match.resume': {
          if (handoffRef.current) break;
          handoffRef.current = true;
          const socket = socketRef.current;
          const currentSession = sessionRef.current;
          if (socket && currentSession) {
            onBattleStart({
              info: {
                t: 'match.start',
                matchId: msg.matchId,
                mode: msg.mode,
                ranked: msg.ranked,
                side: msg.side,
                opponent: msg.opponent,
              },
              socket,
              api,
              session: currentSession,
            });
          }
          break;
        }
        case 'match.start': {
          if (handoffRef.current) break;
          handoffRef.current = true;
          const socket = socketRef.current;
          const currentSession = sessionRef.current;
          if (socket && currentSession) {
            onBattleStart({ info: msg, socket, api, session: currentSession });
          }
          break;
        }
        case 'battle.invite':
          setInvite({ inviteId: msg.inviteId, from: msg.from, expiresAt: msg.expiresAt });
          break;
        case 'battle.declined':
          setNotice('Соперник отклонил дружеский бой');
          break;
        case 'battle.invite.sent':
          setNotice('Приглашение отправлено');
          break;
        case 'friends.request':
        case 'friends.accepted':
          setNotice(msg.t === 'friends.request' ? 'Новая заявка в друзья' : 'Заявка принята');
          void refreshFriends();
          break;
        case 'presence.update':
          setFriends((prev) => ({
            friends: prev.friends.map((friend) =>
              friend.userId === msg.userId ? { ...friend, presence: msg.status, online: msg.status !== 'offline' } : friend
            ),
            incoming: prev.incoming,
            outgoing: prev.outgoing,
          }));
          break;
        case 'error':
          setError(msg.message);
          break;
        default:
          break;
      }
    },
    [api, onBattleStart, refreshFriends]
  );

  const connectSocket = useCallback(
    async () => {
      const socket = new ArenaSocket(socketUrl);
      socketRef.current = socket;
      statusUnsubRef.current = socket.onStatus(setConnected);
      unsubRef.current = socket.onMessage(handleMessage);
      await socket.connect(() => api.wsTicket().then((result) => result.ticket));
      apiRef.current = api;
      return socket;
    },
    [api, handleMessage, socketUrl]
  );

  const finishAuth = useCallback(
    async (next: SessionWire) => {
      storeSession(next);
      api.setToken(next.token);
      setSession(next);
      sessionRef.current = next;
      setStage('lobby');
      onSession?.(next, api);
      await connectSocket();
      await refreshFriends();
    },
    [api, connectSocket, refreshFriends]
  );

  // Restore an existing session on mount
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
        const session = await api.me();
        if (cancelled) return;
        await finishAuth(session);
      } catch (error) {
        // Keep the stored session on transient network errors; drop it only
        // when the server explicitly rejects the token.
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

  // Unsubscribe/close the socket only if the battle did not take it over
  useEffect(() => {
    return () => {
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

  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (invite && invite.expiresAt <= clock) setInvite(null);
  }, [invite, clock]);

  useEffect(() => {
    if (tab !== 'history' || !session) return;
    let cancelled = false;
    api
      .history()
      .then((result) => {
        if (!cancelled) setHistory(result.matches);
      })
      .catch(() => {
        if (!cancelled) setError('Не удалось загрузить историю');
      });
    return () => {
      cancelled = true;
    };
  }, [tab, session, api]);

  const startEditingProfile = () => {
    if (!session) return;
    setNickDraft(session.user.nick);
    setAvatarDraft(parseAvatar(session.user.avatar));
    setEditingProfile(true);
  };

  const saveProfile = async () => {
    try {
      const updated = await api.patchMe({ nick: nickDraft, avatar: serializeAvatar(avatarDraft) });
      setSession(updated);
      sessionRef.current = updated;
      onSession?.(updated, api);
      setEditingProfile(false);
      setNotice('Профиль сохранён');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось сохранить профиль');
    }
  };

  const addFriendFromHistory = async (userId: number) => {
    try {
      await api.requestFriend(userId);
      setRequested((prev) => [...prev, userId]);
      await refreshFriends();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось отправить заявку');
    }
  };

  const submitAuth = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result =
        authMode === 'login'
          ? await api.login({ email, password })
          : await api.register({ email, nick, password });
      if ('verificationRequired' in result) {
        setError('Подтвердите e-mail: введите код из письма в окне входа');
        return;
      }
      await finishAuth(result);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось подключиться к серверу');
    } finally {
      setBusy(false);
    }
  };

  const logout = () => {
    void apiRef.current?.logout().catch(() => undefined);
    socketRef.current?.close();
    socketRef.current = null;
    clearStoredSession();
    setSession(null);
    setStage('auth');
    setFriends({ friends: [], incoming: [], outgoing: [] });
  };

  useEffect(() => {
    if (!autoQueue || stage !== 'lobby' || !connected || autoQueuedRef.current) return;
    autoQueuedRef.current = true;
    joinQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoQueue, stage, connected]);

  const joinQueue = () => {
    setError(null);
    socketRef.current?.send({ t: 'queue.join' });
    setQueue({ searching: true, secondsLeft: 10 });
  };

  const leaveQueue = () => {
    socketRef.current?.send({ t: 'queue.leave' });
    setQueue({ searching: false, secondsLeft: 0 });
  };

  const inviteFriend = (friend: FriendWire) => {
    setError(null);
    socketRef.current?.send({ t: 'battle.invite', toUserId: friend.userId, friendlyMode: 'standard' });
    setInvitedFriend(friend);
    setNotice('Приглашение отправлено');
  };

  const answerInvite = (accept: boolean) => {
    if (!invite) return;
    socketRef.current?.send(
      accept ? { t: 'battle.accept', inviteId: invite.inviteId } : { t: 'battle.decline', inviteId: invite.inviteId }
    );
    setInvite(null);
  };

  const openFriendProfile = async (friend: FriendWire) => {
    try {
      const profile = await api.user(friend.userId);
      setFriendProfile({ user: profile.user, mainDeck: profile.mainDeck });
    } catch {
      setError('Не удалось загрузить профиль');
    }
  };

  const acceptRequest = async (request: FriendWire) => {
    await api.acceptFriend(request.friendshipId);
    await refreshFriends();
    setNotice('Теперь вы друзья');
  };

  const declineRequest = async (request: FriendWire) => {
    await api.declineFriend(request.friendshipId);
    await refreshFriends();
  };

  const cancelRequest = async (request: FriendWire) => {
    await api.removeFriend(request.friendshipId);
    await refreshFriends();
  };

  const removeFriend = async (friend: FriendWire) => {
    await api.removeFriend(friend.friendshipId);
    await refreshFriends();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 backdrop-blur-md p-2.5 sm:p-5">
      <div className="w-full max-w-[460px] max-h-[92dvh] overflow-y-auto rounded-2xl border border-cyan-400/35 bg-[#081124]/97 p-4 shadow-[0_24px_80px_rgba(0,0,0,0.82)]">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-black tracking-wide text-white">ОНЛАЙН</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 font-black cursor-pointer"
            aria-label="Закрыть"
          >
            ✕
          </button>
        </div>

        {stage === 'loading' && <div className="py-10 text-center text-sm text-slate-400">Проверяем сессию…</div>}

        {stage === 'auth' && (
          <form onSubmit={submitAuth} className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-950/90 border border-slate-700/75 mb-1">
              {(['login', 'register'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setAuthMode(mode)}
                  className={`py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                    authMode === mode ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-400/60' : 'text-slate-400'
                  }`}
                >
                  {mode === 'login' ? 'Вход' : 'Регистрация'}
                </button>
              ))}
            </div>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="E-mail"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400"
            />
            {authMode === 'register' && (
              <input
                type="text"
                required
                value={nick}
                onChange={(e) => setNick(e.target.value)}
                placeholder="Ник (3–16 символов)"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400"
              />
            )}
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Пароль"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={busy}
              className="mt-1 w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 font-black uppercase tracking-wide cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Подключение…' : authMode === 'login' ? 'Войти' : 'Создать аккаунт'}
            </button>
            <p className="text-[10px] text-slate-500 text-center">
              Прогресс хранится на сервере: кубки, карты и обе колоды.
            </p>
          </form>
        )}

        {stage === 'lobby' && session && (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-700/70 bg-slate-950/70 px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <Avatar value={session.user.avatar} className="w-9 h-9 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-100 truncate">{session.user.nick}</div>
                  <div className="text-[10px] text-slate-500 font-bold">
                    #{session.user.tag} · {session.profile.trophies} кубков
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={startEditingProfile}
                  className="px-2 py-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 text-cyan-200 text-[10px] font-bold cursor-pointer"
                >
                  Профиль
                </button>
                <span className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-rose-500'}`} />
                <button type="button" onClick={logout} className="text-[10px] font-bold text-slate-400 hover:text-rose-300 cursor-pointer">
                  Выйти
                </button>
              </div>
            </div>

            {editingProfile && (
              <div className="flex flex-col gap-2 rounded-xl border border-cyan-400/35 bg-slate-950/80 p-3">
                <div className="flex items-center gap-2">
                  <Avatar value={serializeAvatar(avatarDraft)} className="w-10 h-10 shrink-0" />
                  <input
                    type="text"
                    value={nickDraft}
                    onChange={(e) => setNickDraft(e.target.value)}
                    placeholder="Ник"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-400"
                  />
                </div>
                <AvatarPicker value={avatarDraft} onChange={setAvatarDraft} />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void saveProfile()}
                    className="flex-1 py-1.5 rounded-lg bg-cyan-400 text-slate-950 text-xs font-black cursor-pointer"
                  >
                    Сохранить
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingProfile(false)}
                    className="flex-1 py-1.5 rounded-lg border border-slate-600 text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    Отмена
                  </button>
                </div>
              </div>
            )}

            {invite && (
              <div className="rounded-xl border border-fuchsia-400/60 bg-fuchsia-500/15 px-3 py-2">
                <div className="text-xs font-extrabold text-fuchsia-100">
                  {invite.from?.nick ?? 'Игрок'} вызывает вас на дружеский бой
                </div>
                <div className="mt-1.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => answerInvite(true)}
                    className="flex-1 py-1.5 rounded-lg bg-fuchsia-400 text-slate-950 text-xs font-black cursor-pointer"
                  >
                    Принять
                  </button>
                  <button
                    type="button"
                    onClick={() => answerInvite(false)}
                    className="flex-1 py-1.5 rounded-lg border border-slate-600 text-slate-200 text-xs font-bold cursor-pointer"
                  >
                    Отклонить
                  </button>
                </div>
              </div>
            )}

            {notice && <div className="text-[11px] font-semibold text-emerald-300">{notice}</div>}
            {error && <div className="text-[11px] font-semibold text-rose-300">{error}</div>}

            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-950/90 border border-slate-700/75">
              {(['play', 'friends', 'history'] as const).map((entry) => (
                <button
                  key={entry}
                  type="button"
                  onClick={() => setTab(entry)}
                  className={`py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                    tab === entry ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-400/60' : 'text-slate-400'
                  }`}
                >
                  {entry === 'play' ? 'Бой' : entry === 'friends' ? `Друзья (${friends.friends.length})` : 'История'}
                </button>
              ))}
            </div>

            {tab === 'play' && (
              <div className="rounded-xl border border-slate-700/70 bg-slate-950/60 p-3">
                {!queue.searching ? (
                  <button
                    type="button"
                    onClick={joinQueue}
                    disabled={!connected}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 font-black uppercase tracking-wide cursor-pointer disabled:opacity-60"
                  >
                    В бой
                  </button>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <div className="text-sm font-black text-cyan-200">Поиск боя… {queue.secondsLeft}с</div>
                    <div className="text-[10px] text-slate-400 text-center">
                      Если живой соперник не найдётся за 10 секунд, сервер подберёт бота со случайной сложностью.
                    </div>
                    <button
                      type="button"
                      onClick={leaveQueue}
                      className="px-4 py-1.5 rounded-lg border border-slate-600 text-slate-300 text-xs font-bold cursor-pointer"
                    >
                      Отменить
                    </button>
                  </div>
                )}
              </div>
            )}

            {tab === 'friends' && (
              <div className="flex flex-col gap-2">
                {friends.incoming.length > 0 && (
                  <section>
                    <div className="text-[10px] font-black uppercase tracking-wider text-amber-300 mb-1">Входящие заявки</div>
                    {friends.incoming.map((request) => (
                      <div key={request.friendshipId} className="flex items-center justify-between rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1.5 mb-1">
                        <span className="text-xs font-bold text-slate-100">{request.nick}</span>
                        <div className="flex gap-1">
                          <button type="button" onClick={() => void acceptRequest(request)} className="px-2 py-1 rounded bg-emerald-500 text-slate-950 text-[10px] font-black cursor-pointer">
                            Принять
                          </button>
                          <button type="button" onClick={() => void declineRequest(request)} className="px-2 py-1 rounded border border-slate-600 text-slate-300 text-[10px] font-bold cursor-pointer">
                            Отклонить
                          </button>
                        </div>
                      </div>
                    ))}
                  </section>
                )}

                {friends.outgoing.length > 0 && (
                  <section>
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Отправленные</div>
                    {friends.outgoing.map((request) => (
                      <div key={request.friendshipId} className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-900/60 px-2.5 py-1.5 mb-1">
                        <span className="text-xs font-bold text-slate-300">{request.nick}</span>
                        <button type="button" onClick={() => void cancelRequest(request)} className="px-2 py-1 rounded border border-slate-600 text-slate-400 text-[10px] font-bold cursor-pointer">
                          Отозвать
                        </button>
                      </div>
                    ))}
                  </section>
                )}

                <section>
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Друзья</div>
                  {friends.friends.length === 0 && (
                    <div className="text-[11px] text-slate-500">
                      Пока никого. Добавить в друзья можно из истории боёв или по профилю игрока.
                    </div>
                  )}
                  {friends.friends.map((friend) => (
                    <div key={friend.friendshipId} className="flex items-center justify-between gap-2 rounded-lg border border-slate-700/70 bg-slate-900/60 px-2.5 py-1.5 mb-1">
                      <button type="button" onClick={() => void openFriendProfile(friend)} className="flex items-center gap-2 min-w-0 text-left cursor-pointer">
                        <Avatar value={friend.avatar} className="w-7 h-7 shrink-0" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1">
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${presenceDot[friend.presence]}`} />
                            <span className="block text-xs font-bold text-slate-100 truncate">{friend.nick}</span>
                          </span>
                          <span className="block text-[9px] text-slate-500">{presenceLabel[friend.presence]}</span>
                        </span>
                      </button>
                      <div className="flex gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={friend.presence !== 'online'}
                          onClick={() => inviteFriend(friend)}
                          className="px-2 py-1 rounded bg-cyan-400 text-slate-950 text-[10px] font-black cursor-pointer disabled:opacity-40 disabled:cursor-default"
                        >
                          В бой
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeFriend(friend)}
                          className="px-1.5 py-1 rounded border border-slate-700 text-slate-500 text-[10px] font-bold cursor-pointer"
                          aria-label="Удалить друга"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </section>

                {friendProfile && (
                  <section className="rounded-xl border border-cyan-400/30 bg-slate-950/70 p-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Avatar value={friendProfile.user.avatar} className="w-6 h-6 shrink-0" />
                        <div className="text-xs font-black text-cyan-200 truncate">
                          {friendProfile.user.nick} <span className="text-slate-500">#{friendProfile.user.tag}</span>
                        </div>
                      </div>
                      <button type="button" onClick={() => setFriendProfile(null)} className="text-[10px] text-slate-400 cursor-pointer">
                        Закрыть
                      </button>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {friendProfile.user.trophies} кубков · {friendProfile.user.level} ур.
                    </div>
                    {friendProfile.mainDeck && (
                      <div className="mt-1.5">
                        <div className="text-[9px] font-black uppercase tracking-wider text-slate-500 mb-0.5">
                          Мейн-колода «{friendProfile.mainDeck.name}»
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {friendProfile.mainDeck.cards.map((card) => (
                            <span key={card} className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[9px] font-bold text-slate-200">
                              {CARDS[card].name}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {invitedFriend && (
                  <div className="text-[10px] text-cyan-300">
                    Приглашение отправлено: {invitedFriend.nick}. Ждём ответа…
                  </div>
                )}
              </div>
            )}

            {tab === 'history' && (
              <div className="flex flex-col gap-1">
                {history.length === 0 && (
                  <div className="text-[11px] text-slate-500">Пока нет боёв — сыграйте первый.</div>
                )}
                {history.map((match) => {
                  const won = match.winner === match.mySide;
                  const draw = match.winner === 'draw';
                  const friend = friends.friends.find((entry) => entry.userId === match.opponentId);
                  const outgoing = friends.outgoing.some((entry) => entry.userId === match.opponentId);
                  const sent = match.opponentId !== null && requested.includes(match.opponentId);
                  return (
                    <div
                      key={match.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-700/70 bg-slate-900/60 px-2.5 py-1.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {match.opponent ? (
                          <Avatar value={match.opponent.avatar} className="w-7 h-7 shrink-0" />
                        ) : (
                          <span className="w-7 h-7 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-[10px]">
                            🤖
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-100 truncate">
                            {match.opponent ? match.opponent.nick : 'Бот'}
                            <span className="ml-1 text-[9px] font-normal text-slate-500">
                              {match.mode === 'friendly' ? 'дружеский' : match.mode === 'bot' ? 'с ботом' : 'рейтинг'}
                            </span>
                          </div>
                          <div className="text-[9px] text-slate-500">
                            {new Date(match.startedAt).toLocaleDateString('ru-RU')} · {match.blueCrowns}:{match.redCrowns}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-[10px] font-black ${draw ? 'text-amber-300' : won ? 'text-emerald-300' : 'text-rose-300'}`}
                        >
                          {draw ? 'Ничья' : won ? 'Победа' : 'Поражение'}
                        </span>
                        {match.opponent && !friend && !outgoing && !sent && (
                          <button
                            type="button"
                            onClick={() => void addFriendFromHistory(match.opponent!.id)}
                            className="px-1.5 py-1 rounded border border-cyan-400/50 text-cyan-200 text-[10px] font-black cursor-pointer"
                            title="Добавить в друзья"
                          >
                            ＋
                          </button>
                        )}
                        {match.opponent && (friend || outgoing || sent) && (
                          <span className="text-[9px] text-slate-500">
                            {friend ? 'в друзьях' : 'заявка'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
