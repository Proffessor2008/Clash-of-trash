import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CARDS } from '../game/constants';
import { UnitRig } from './UnitRig';
import type { ArenaApi, FriendWire, FriendsWire, PublicProfileWire } from '../net/api';
import { FRIENDLY_MODES, type FriendlyMode } from '../game/friendlyModes';

interface FriendsPanelProps {
  api: ArenaApi | null;
  onRequireAuth: () => void;
  onSessionRefresh: () => void;
  onInvite?: (userId: number, mode: FriendlyMode) => void;
}

/** A friend counts as online both in the lobby and while in a battle. */
const isFriendOnline = (friend: FriendWire): boolean =>
  friend.online || friend.presence === 'online' || friend.presence === 'in_battle';

export const FriendsPanel: React.FC<FriendsPanelProps> = ({
  api,
  onRequireAuth,
  onSessionRefresh,
  onInvite,
}) => {
  const [friends, setFriends] = useState<FriendsWire | null>(null);
  const [code, setCode] = useState('');
  const [link, setLink] = useState('');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedFriend, setSelectedFriend] = useState<FriendWire | null>(null);
  const [friendProfile, setFriendProfile] = useState<PublicProfileWire | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [modePickerOpen, setModePickerOpen] = useState(false);

  // Online friends go first; the original roster order is kept inside both groups.
  const sortedFriends = useMemo(() => {
    const roster = friends?.friends ?? [];
    return roster
      .map((friend, index) => ({ friend, index }))
      .sort((a, b) => {
        const onlineDelta = Number(isFriendOnline(b.friend)) - Number(isFriendOnline(a.friend));
        return onlineDelta || a.index - b.index;
      })
      .map(({ friend }) => friend);
  }, [friends]);

  const load = useCallback(async () => {
    if (!api) return;
    try {
      const [friendsData, codeData] = await Promise.all([api.friends(), api.friendCode()]);
      setFriends(friendsData);
      setCode(codeData.code);
      setLink(`${window.location.origin}/?friend=${codeData.code}`);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить друзей');
    }
  }, [api]);

  useEffect(() => {
    void load();
    // Presence changes over time; refresh the roster while the tab is open.
    const timer = window.setInterval(() => {
      void load();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [load]);

  const act = async (run: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setError(null);
    try {
      await run();
      setNotice(message);
      await load();
      onSessionRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка');
    } finally {
      setBusy(false);
    }
  };

  const copy = async (value: string, message: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(message);
    } catch {
      setNotice(value);
    }
  };

  if (!api) {
    return (
      <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-700/70 bg-slate-950/70 p-5 text-center">
        <div className="text-3xl mb-2">👥</div>
        <h3 className="text-lg font-black text-white">Друзья</h3>
        <p className="text-xs text-slate-400 mt-1">Войдите в аккаунт, чтобы добавлять друзей и приглашать их в бой.</p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-3 px-4 py-2 rounded-xl bg-cyan-400 text-slate-950 text-sm font-black uppercase cursor-pointer"
        >
          Войти
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:items-start">
      {/* Invite / code */}
      <div className="rounded-2xl border border-fuchsia-400/30 bg-fuchsia-950/15 p-3.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-sm font-black uppercase tracking-wide text-fuchsia-100">Добавить друга</h3>
          <button
            type="button"
            onClick={() => copy(link, 'Ссылка-приглашение скопирована')}
            className="px-2.5 py-1 rounded-lg bg-fuchsia-400 text-slate-950 text-[11px] font-black uppercase cursor-pointer"
          >
            Скопировать ссылку
          </button>
        </div>
        <p className="text-[11px] text-slate-400 mt-1">
          Ваш код: <span className="font-black tracking-widest text-fuchsia-200">{code}</span> · ссылка
          открывает игру и добавляет вас автоматически
        </p>
        <div className="mt-2 flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value.toUpperCase())}
            placeholder="Код друга"
            maxLength={32}
            className="flex-1 min-w-0 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-black tracking-widest text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-fuchsia-400"
          />
          <button
            type="button"
            disabled={busy || input.trim().length < 4}
            onClick={() => {
              const value = input.trim();
              if (!value) return;
              void act(async () => {
                const result = await api.claimFriend(value);
                setInput('');
                setNotice(result.status === 'already' ? 'Этот игрок уже в друзьях' : 'Друг добавлен');
              }, 'Друг добавлен');
            }}
            className="px-3 py-2 rounded-xl bg-fuchsia-400 text-slate-950 text-xs font-black uppercase disabled:opacity-40 cursor-pointer"
          >
            Добавить
          </button>
        </div>
        {notice && <div className="mt-2 text-[11px] font-bold text-emerald-300">{notice}</div>}
        {error && <div className="mt-2 text-[11px] font-bold text-rose-300">{error}</div>}
      </div>

      {/* Incoming */}
      {friends && friends.incoming.length > 0 && (
        <div className="rounded-2xl border border-amber-400/35 bg-amber-950/15 p-3">
          <div className="text-[10px] font-black uppercase tracking-wider text-amber-200 mb-1.5">
            Заявки в друзья · {friends.incoming.length}
          </div>
          {friends.incoming.map((request) => (
            <div key={request.friendshipId} className="flex items-center justify-between gap-2 py-1">
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-100 truncate">{request.nick}</div>
                <div className="text-[10px] text-slate-500">#{request.tag}</div>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void act(() => api.acceptFriend(request.friendshipId), 'Заявка принята')}
                  className="px-2 py-1 rounded-lg bg-emerald-400 text-slate-950 text-[10px] font-black uppercase cursor-pointer"
                >
                  Принять
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void act(() => api.declineFriend(request.friendshipId), 'Заявка отклонена')}
                  className="px-2 py-1 rounded-lg border border-slate-600 text-slate-300 text-[10px] font-black uppercase cursor-pointer"
                >
                  Скрыть
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Friends */}
      <div className="rounded-2xl border border-slate-700/70 bg-slate-950/60 p-3">
        <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
          Друзья · {friends?.friends.length ?? 0}
        </div>
        {friends && friends.friends.length === 0 && (
          <p className="text-[11px] text-slate-500">Пока никого. Отправьте ссылку или введите код друга.</p>
        )}
        <div className="flex flex-col divide-y divide-slate-800/70">
          {sortedFriends.map((friend) => (
            <div
              key={friend.friendshipId}
              role="button"
              tabIndex={0}
              onClick={() => {
                setSelectedFriend(friend);
                setFriendProfile(null);
                if (!api) return;
                setProfileLoading(true);
                void api
                  .user(friend.userId)
                  .then((profile) => setFriendProfile(profile))
                  .catch(() => setFriendProfile(null))
                  .finally(() => setProfileLoading(false));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedFriend(friend);
                }
              }}
              className="flex items-center justify-between gap-2 py-1.5 cursor-pointer hover:bg-slate-900/40 rounded-lg px-1 transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    friend.presence === 'in_battle'
                      ? 'bg-amber-400'
                      : friend.online
                        ? 'bg-emerald-400'
                        : 'bg-slate-600'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-100 truncate">{friend.nick}</div>
                  <div className="text-[10px] text-slate-500">
                    #{friend.tag} · 🏆 {friend.trophies}
                  </div>
                </div>
              </div>
              <span
                className={`shrink-0 px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase ${
                  friend.presence === 'in_battle'
                    ? 'bg-amber-400/20 text-amber-200 border border-amber-300/40'
                    : friend.online
                      ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-300/40'
                      : 'bg-slate-800 text-slate-400 border border-slate-600/50'
                }`}
              >
                {friend.presence === 'in_battle' ? 'В бою' : friend.online ? 'В сети' : 'Офлайн'}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation();
                  void act(() => api.removeFriend(friend.friendshipId), 'Удалён из друзей');
                }}
                className="px-2 py-1 rounded-lg border border-rose-500/40 text-rose-300 text-[10px] font-bold cursor-pointer"
              >
                Удалить
              </button>
            </div>
          ))}
        </div>
      </div>

      {selectedFriend &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4"
            onClick={() => setSelectedFriend(null)}
          >
          <div
            className="panel-scroll max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-cyan-400/35 bg-[#081124] p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-lg font-black text-white truncate">{selectedFriend.nick}</div>
                <div className="text-[11px] font-bold text-cyan-300/80">#{selectedFriend.tag}</div>
                <div className="text-[11px] text-slate-400">🏆 {selectedFriend.trophies} кубков</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFriend(null)}
                className="w-7 h-7 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 text-lg leading-none"
                aria-label="Закрыть"
              >
                ×
              </button>
            </div>

            {profileLoading && <div className="mt-3 text-xs text-slate-400">Загружаем профиль…</div>}

            {friendProfile && (
              <div className="mt-3 rounded-xl border border-slate-700/70 bg-slate-950/70 p-3">
                <div className="grid grid-cols-4 gap-1.5 text-center">
                  {[
                    ['Победы', friendProfile.user.wins ?? 0, 'text-emerald-300'],
                    ['Пораж.', friendProfile.user.losses ?? 0, 'text-rose-300'],
                    ['Ничьи', friendProfile.user.draws ?? 0, 'text-slate-300'],
                    [
                      'Винрейт',
                      (() => {
                        const w = friendProfile.user.wins ?? 0;
                        const l = friendProfile.user.losses ?? 0;
                        const d = friendProfile.user.draws ?? 0;
                        const total = w + l + d;
                        return total ? `${Math.round((w / total) * 100)}%` : '—';
                      })(),
                      'text-amber-200',
                    ],
                  ].map(([label, value, tone]) => (
                    <div key={String(label)} className="rounded-lg border border-slate-700/70 bg-slate-950/70 px-1 py-1.5">
                      <div className={`text-sm font-black tabular-nums ${tone}`}>{value}</div>
                      <div className="text-[8.5px] uppercase tracking-wide text-slate-500">{label}</div>
                    </div>
                  ))}
                </div>
                {friendProfile.mainDeck && (
                  <div className="mt-2">
                    <div className="text-[9px] font-black uppercase tracking-wider text-slate-500 mb-1">
                      Колода · {friendProfile.mainDeck.name}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {friendProfile.mainDeck.cards.map((cardId, index) => (
                        <div
                          key={`${cardId}-${index}`}
                          className="relative flex aspect-square flex-col items-center justify-center overflow-hidden rounded-lg border border-slate-700/80 bg-gradient-to-b from-slate-800/80 via-slate-900/90 to-slate-950 px-0.5 py-1"
                        >
                          <UnitRig
                            cardId={cardId}
                            mode="thumb"
                            team="blue"
                            className="rig-thumb h-10 w-10 drop-shadow-[0_2px_5px_rgba(0,0,0,0.55)] sm:h-12 sm:w-12"
                          />
                          <span className="mt-0.5 w-full truncate text-center text-[7.5px] font-extrabold leading-tight text-slate-200">
                            {CARDS[cardId].name}
                          </span>
                          <span className="absolute left-0.5 top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded bg-slate-950/85 px-0.5 text-[7.5px] font-black text-amber-200">
                            {CARDS[cardId].cost}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="mt-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setModePickerOpen(true)}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-400 to-violet-400 text-slate-950 text-xs font-black uppercase cursor-pointer"
              >
                Пригласить на дружеский бой
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedFriend(null);
                  setModePickerOpen(false);
                }}
                className="w-full py-2 rounded-xl border border-slate-700 bg-slate-900 text-slate-300 text-xs font-bold uppercase cursor-pointer"
              >
                Закрыть
              </button>
            </div>
          </div>
          </div>,
          document.body
        )}

      {modePickerOpen &&
        selectedFriend &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/88 backdrop-blur-md p-3 sm:p-4"
            onClick={() => setModePickerOpen(false)}
          >
            <div
              className="panel-scroll max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-fuchsia-400/40 bg-[#081124] p-4 shadow-[0_24px_80px_rgba(0,0,0,0.85)]"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[9px] font-black uppercase tracking-[0.22em] text-fuchsia-300/80">
                    Дружеский бой
                  </div>
                  <h3 className="text-lg font-black uppercase tracking-wide text-white">Выберите режим</h3>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {selectedFriend.nick} #{selectedFriend.tag} · кубки и награды не меняются
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModePickerOpen(false)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-lg leading-none text-slate-300"
                  aria-label="Закрыть"
                >
                  ×
                </button>
              </div>

              <div className="mt-3 flex flex-col gap-2">
                {FRIENDLY_MODES.map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      onInvite?.(selectedFriend.userId, mode.id);
                      setModePickerOpen(false);
                      setSelectedFriend(null);
                    }}
                    className="group flex items-start gap-2.5 rounded-xl border bg-slate-950/80 p-2.5 text-left transition-all hover:-translate-y-0.5 hover:brightness-110"
                    style={{ borderColor: `${mode.accent}55` }}
                  >
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-xl"
                      style={{ borderColor: `${mode.accent}66`, backgroundColor: `${mode.accent}18` }}
                    >
                      {mode.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="text-sm font-black text-slate-100">{mode.name}</span>
                        <span className="rounded border px-1 py-0.5 text-[7px] font-black uppercase" style={{ borderColor: `${mode.accent}55`, color: mode.accent }}>
                          {mode.short}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[10px] leading-snug text-slate-400">{mode.description}</span>
                    </span>
                    <span className="mt-1 shrink-0 text-[10px] font-black uppercase" style={{ color: mode.accent }}>
                      →
                    </span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setModePickerOpen(false)}
                className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-900 py-2 text-xs font-bold uppercase text-slate-300"
              >
                Отмена
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
