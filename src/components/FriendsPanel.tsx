import React, { useCallback, useEffect, useState } from 'react';
import type { ArenaApi, FriendsWire, HistoryEntryWire } from '../net/api';

interface FriendsPanelProps {
  api: ArenaApi | null;
  onRequireAuth: () => void;
  onSessionRefresh: () => void;
}

export const FriendsPanel: React.FC<FriendsPanelProps> = ({ api, onRequireAuth, onSessionRefresh }) => {
  const [friends, setFriends] = useState<FriendsWire | null>(null);
  const [history, setHistory] = useState<HistoryEntryWire[]>([]);
  const [code, setCode] = useState('');
  const [link, setLink] = useState('');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!api) return;
    try {
      const [friendsData, historyData, codeData] = await Promise.all([api.friends(), api.history(), api.friendCode()]);
      setFriends(friendsData);
      setHistory(historyData.matches);
      setCode(codeData.code);
      setLink(`${window.location.origin}/?friend=${codeData.code}`);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить друзей');
    }
  }, [api]);

  useEffect(() => {
    void load();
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
      <div className="rounded-2xl border border-slate-700/70 bg-slate-950/70 p-5 text-center">
        <div className="text-3xl mb-2">👥</div>
        <h3 className="text-lg font-black text-white">Друзья и история</h3>
        <p className="text-xs text-slate-400 mt-1">Войдите в аккаунт, чтобы добавлять друзей и видеть историю боёв.</p>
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
    <div className="flex flex-col gap-3">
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
            maxLength={12}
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
          {friends?.friends.map((friend) => (
            <div key={friend.friendshipId} className="flex items-center justify-between gap-2 py-1.5">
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
                    {friend.presence === 'in_battle' ? ' · в бою' : friend.online ? ' · в сети' : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void act(() => api.removeFriend(friend.friendshipId), 'Удалён из друзей')}
                className="px-2 py-1 rounded-lg border border-rose-500/40 text-rose-300 text-[10px] font-bold cursor-pointer"
              >
                Удалить
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* History */}
      <div className="rounded-2xl border border-slate-700/70 bg-slate-950/60 p-3">
        <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">История боёв</div>
        {history.length === 0 && <p className="text-[11px] text-slate-500">Боёв пока нет.</p>}
        <div className="flex flex-col divide-y divide-slate-800/70">
          {history.slice(0, 20).map((match) => {
            const won = match.winner === match.mySide;
            const draw = match.winner === 'draw';
            return (
              <div key={match.id} className="flex items-center justify-between gap-2 py-1.5">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-200 truncate">
                    {match.opponent ? match.opponent.nick : 'Бот'}
                    <span className="ml-1.5 text-[9px] font-black uppercase text-slate-500">
                      {match.mode === 'bot' ? 'ИИ' : match.mode === 'friendly' ? 'дружеский' : 'рейтинг'}
                    </span>
                  </div>
                  <div className="text-[9.5px] text-slate-500">
                    {new Date(match.startedAt).toLocaleDateString('ru-RU')} · {match.blueCrowns}:{match.redCrowns}
                  </div>
                </div>
                <span
                  className={`text-[10px] font-black uppercase ${
                    draw ? 'text-slate-400' : won ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {draw ? 'Ничья' : won ? 'Победа' : 'Поражение'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
