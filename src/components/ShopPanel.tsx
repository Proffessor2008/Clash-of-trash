import React, { useCallback, useEffect, useState } from 'react';
import { CARDS } from '../game/constants';
import type { CardId } from '../game/types';
import type { ArenaApi } from '../net/api';
import { CardArt } from './CardArt';

interface ShopPanelProps {
  api: ArenaApi | null;
  onRequireAuth: () => void;
  onSessionRefresh: () => void;
}

interface ShopState {
  day: string;
  cards: CardId[];
  claimed: boolean;
  resetAt: number;
}

function formatLeft(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export const ShopPanel: React.FC<ShopPanelProps> = ({ api, onRequireAuth, onSessionRefresh }) => {
  const [state, setState] = useState<ShopState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    if (!api) return;
    try {
      setState(await api.shop());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Магазин недоступен');
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (!api) {
    return (
      <div className="rounded-2xl border border-slate-700/70 bg-slate-950/70 p-5 text-center">
        <div className="text-3xl mb-2">🎁</div>
        <h3 className="text-lg font-black text-white">Ежедневный магазин</h3>
        <p className="text-xs text-slate-400 mt-1">Войдите в аккаунт, чтобы забирать бесплатные карты каждый день.</p>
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
      <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-amber-950/30 via-slate-950/60 to-slate-950/60 p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-black uppercase tracking-wide text-amber-200">Бесплатные карты дня</h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              2 случайные карты каждые сутки. Сброс в 00:00 МСК.
            </p>
          </div>
          <span className="px-2 py-1 rounded-lg bg-slate-950/80 border border-slate-700 text-[11px] font-black tabular-nums text-amber-200">
            {state ? formatLeft(state.resetAt - now) : '—'}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {(state?.cards ?? []).map((cardId) => {
            const card = CARDS[cardId];
            return (
              <div
                key={cardId}
                className="relative rounded-xl border border-amber-300/40 bg-slate-950/80 p-2.5 flex flex-col items-center text-center"
              >
                <div
                  className="w-16 h-16 rounded-xl border border-white/15 flex items-center justify-center"
                  style={{ backgroundImage: `radial-gradient(circle at 50% 48%, ${card.accent}33, #020617 75%)` }}
                >
                  <CardArt cardId={cardId} team="blue" className="w-14 h-14" />
                </div>
                <div className="mt-1 text-xs font-black text-slate-100 leading-tight">{card.name}</div>
                <div className="text-[9.5px] font-bold text-amber-300/90 uppercase tracking-wide">
                  {card.subtitle}
                </div>
                <div className="mt-1 text-[10px] font-black text-emerald-300">+2 карты</div>
              </div>
            );
          })}
          {!state && <div className="col-span-2 text-center text-xs text-slate-500 py-6">Загрузка…</div>}
        </div>

        <button
          type="button"
          disabled={busy || !state || state.claimed}
          onClick={() => {
            if (!state || state.claimed) return;
            setBusy(true);
            setError(null);
            void api
              .claimShop()
              .then((result) => {
                setState((prev) => (prev ? { ...prev, claimed: true } : prev));
                setNotice(`Получены карты: ${result.cards.map((id) => CARDS[id].name).join(', ')}`);
                onSessionRefresh();
              })
              .catch((err) => setError(err instanceof Error ? err.message : 'Не удалось забрать карты'))
              .finally(() => setBusy(false));
          }}
          className={`mt-3 w-full py-2.5 rounded-xl text-sm font-black uppercase tracking-wide cursor-pointer transition-all ${
            state?.claimed
              ? 'bg-slate-800 text-slate-500 cursor-default'
              : 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 hover:brightness-110'
          }`}
        >
          {state?.claimed ? 'На сегодня получено' : busy ? 'Забираем…' : 'Забрать 2 карты'}
        </button>
        {notice && <div className="mt-2 text-[11px] font-bold text-emerald-300">{notice}</div>}
        {error && <div className="mt-2 text-[11px] font-bold text-rose-300">{error}</div>}
      </div>

      <div className="rounded-2xl border border-slate-700/70 bg-slate-950/60 p-3 text-[11px] text-slate-400">
        Карты добавляются к вашему прогрессу: 2 копии каждой. Уровень повышается в разделе «Колоды», когда
        накопится достаточно копий.
      </div>
    </div>
  );
};
