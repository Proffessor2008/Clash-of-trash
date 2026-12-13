import React, { useCallback, useEffect, useState } from 'react';
import { CARDS } from '../game/constants';
import type { CardId } from '../game/types';
import type { ArenaApi, ChestOpenWire } from '../net/api';
import { UnitRig } from './UnitRig';
import { CHEST_TIERS, CHEST_TIER_LIST, type ChestTier } from '../game/chests';
import { ChestArt } from './ChestArt';
import { ChestModal } from './ChestModal';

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
  coins: number;
  dailyChest: { available: boolean; resetAt: number };
  freeChestSlots: number;
  chestOffers: Array<{ tier: ChestTier; price: number; bought: boolean }>;
  lots: Array<{ slot: number; cardId: CardId; price: number; bought: boolean }>;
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
  const [dailyChestResult, setDailyChestResult] = useState<ChestOpenWire | null>(null);
  const [buyingTier, setBuyingTier] = useState<ChestTier | null>(null);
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

  const buyChest = (tier: ChestTier) => {
    if (!api || buyingTier) return;
    setBuyingTier(tier);
    setError(null);
    void api
      .buyShopChest(tier)
      .then((result) => {
        setState((prev) =>
          prev
            ? {
                ...prev,
                coins: result.coins,
                freeChestSlots: result.freeChestSlots,
                chestOffers: prev.chestOffers.map((offer) =>
                  offer.tier === tier ? { ...offer, bought: true } : offer
                ),
              }
            : prev
        );
        setNotice(`${CHEST_TIERS[tier].name} куплен и добавлен в слоты`);
        onSessionRefresh();
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Не удалось купить сундук'))
      .finally(() => setBuyingTier(null));
  };

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (!api) {
    return (
      <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-700/70 bg-slate-950/70 p-5 text-center">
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
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:items-start">
      <div className="relative overflow-hidden rounded-2xl border border-cyan-300/35 bg-gradient-to-br from-cyan-950/35 via-slate-950/70 to-slate-950/70 p-4 md:col-span-2">
        <div
          className="pointer-events-none absolute inset-0 opacity-50"
          style={{ background: 'radial-gradient(circle at 16% 40%, rgba(56,189,248,0.22), transparent 55%)' }}
        />
        <div className="relative flex flex-col items-center gap-3 sm:flex-row sm:items-center">
          <ChestArt tier="common" state={state?.dailyChest?.available ? 'closed' : 'open'} className="h-28 w-28 shrink-0" />
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
              <h3 className="text-base font-black uppercase tracking-wide text-cyan-100">Бонусный сундук дня</h3>
              <span className="rounded-md border border-emerald-300/40 bg-emerald-400/10 px-1.5 py-0.5 text-[9px] font-black uppercase text-emerald-200">
                бесплатно
              </span>
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
              Один обычный сундук каждый день. Открывается моментально: монеты и карты без ожидания.
            </p>
            <div className="mt-1 text-[10px] font-bold tabular-nums text-slate-500">
              Сброс через {state ? formatLeft((state.dailyChest?.resetAt ?? state.resetAt) - now) : '—'}
            </div>
          </div>
          <button
            type="button"
            disabled={busy || !state || !state.dailyChest?.available}
            onClick={() => {
              if (!state || !state.dailyChest?.available) return;
              setBusy(true);
              setError(null);
              void api
                .claimDailyChest()
                .then((result) => {
                  setDailyChestResult(result);
                  setState((prev) =>
                    prev
                      ? {
                          ...prev,
                          coins: result.profile.coins,
                          dailyChest: { ...prev.dailyChest, available: false },
                        }
                      : prev
                  );
                  onSessionRefresh();
                })
                .catch((err) => setError(err instanceof Error ? err.message : 'Не удалось открыть сундук'))
                .finally(() => setBusy(false));
            }}
            className={`w-full shrink-0 rounded-xl px-4 py-2.5 text-xs font-black uppercase tracking-wide transition-all sm:w-auto ${
              state?.dailyChest?.available
                ? 'bg-gradient-to-r from-cyan-300 to-sky-400 text-slate-950 hover:brightness-110 cursor-pointer'
                : 'bg-slate-800 text-slate-500 cursor-default'
            }`}
          >
            {state?.dailyChest?.available ? (busy ? 'Открываем…' : 'Открыть моментально') : 'Открыт сегодня'}
          </button>
        </div>
        <ChestModal data={dailyChestResult} onClose={() => setDailyChestResult(null)} />
      </div>

      <div className="rounded-2xl border border-slate-700/70 bg-slate-950/60 p-4 md:col-span-2">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-base font-black uppercase tracking-wide text-slate-100">Типы сундуков</h3>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Шанс дропа за рейтинговую победу. Внутри — монеты и карты; эпический гарантирует эпик.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="rounded-md border border-amber-300/40 bg-amber-400/15 px-1.5 py-0.5 text-[9px] font-black text-amber-200">
              🪙 {state?.coins ?? 0}
            </span>
            <span className="rounded-md border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 text-[9px] font-black uppercase text-cyan-200">
              3 тира
            </span>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {CHEST_TIER_LIST.map((tier) => {
            const def = CHEST_TIERS[tier];
            const offer = state?.chestOffers?.find((entry) => entry.tier === tier);
            const bought = offer?.bought ?? false;
            const price = offer?.price ?? 0;
            const noSlot = (state?.freeChestSlots ?? 0) <= 0;
            const affordable = (state?.coins ?? 0) >= price;
            const canBuy = Boolean(offer) && !bought && !noSlot && affordable && !buyingTier;
            return (
              <div
                key={tier}
                className="relative overflow-hidden rounded-xl border bg-slate-950/80 p-2 text-center"
                style={{ borderColor: `${def.accent}44` }}
              >
                <div
                  className="pointer-events-none absolute inset-0 opacity-25"
                  style={{ background: `radial-gradient(circle at 50% 35%, ${def.accent}66, transparent 70%)` }}
                />
                <ChestArt tier={tier} className="relative z-10 mx-auto h-20 w-20" />
                <div className="relative z-10 mt-0.5 truncate text-[10px] font-black text-slate-100">{def.name}</div>
                <div className="relative z-10 text-[9px] font-bold uppercase tracking-wide" style={{ color: def.accentSoft }}>
                  {def.dropWeight}% дроп
                </div>
                <div className="relative z-10 mt-1 flex items-center justify-center gap-1 text-[10px] font-black tabular-nums text-amber-200">
                  🪙 {price || '—'}
                </div>
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => buyChest(tier)}
                  className={`relative z-10 mt-1 w-full rounded-lg py-1 text-[9px] font-black uppercase tracking-wide transition-colors ${
                    bought
                      ? 'cursor-default bg-slate-800 text-slate-500'
                      : noSlot
                        ? 'cursor-not-allowed bg-slate-900 text-slate-600'
                        : affordable
                          ? 'cursor-pointer bg-amber-400/20 text-amber-100 hover:bg-amber-400/30'
                          : 'cursor-not-allowed bg-rose-500/10 text-rose-300'
                  }`}
                >
                  {!state
                    ? '…'
                    : buyingTier === tier
                      ? 'Покупаем…'
                      : bought
                        ? 'Куплено сегодня'
                        : noSlot
                          ? 'Нет слота'
                          : affordable
                            ? 'Купить'
                            : 'Мало монет'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-amber-950/30 via-slate-950/60 to-slate-950/60 p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-black uppercase tracking-wide text-amber-200">Бесплатные карты дня</h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              2 случайные карты каждые сутки. Сброс в 00:00 МСК.
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="px-2 py-1 rounded-lg bg-slate-950/80 border border-slate-700 text-[11px] font-black tabular-nums text-amber-200">
              {state ? formatLeft(state.resetAt - now) : '—'}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-300/40 text-[10px] font-black text-amber-200">
              🪙 {state?.coins ?? 0}
            </span>
          </div>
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
                  <UnitRig mode="thumb" cardId={cardId} team="blue" className="w-14 h-14" />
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

      <div className="rounded-2xl border border-fuchsia-400/35 bg-gradient-to-br from-fuchsia-950/25 via-slate-950/60 to-slate-950/60 p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-black uppercase tracking-wide text-fuchsia-200">Лоты дня</h3>
            <p className="text-[11px] text-slate-400 mt-0.5">4 карты за монеты. Обновляются в 00:00 МСК.</p>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-300/40 text-[10px] font-black text-amber-200">
            🪙 {state?.coins ?? 0}
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {(state?.lots ?? []).map((lot) => {
            const card = CARDS[lot.cardId];
            const cheap = (state?.coins ?? 0) >= lot.price;
            return (
              <div
                key={lot.slot}
                className="rounded-xl border border-fuchsia-300/30 bg-slate-950/80 p-2.5 flex flex-col items-center text-center"
              >
                <div
                  className="w-14 h-14 rounded-xl border border-white/15 flex items-center justify-center"
                  style={{ backgroundImage: `radial-gradient(circle at 50% 48%, ${card.accent}33, #020617 75%)` }}
                >
                  <UnitRig mode="thumb" cardId={lot.cardId} team="blue" className="w-12 h-12" />
                </div>
                <div className="mt-1 text-[11px] font-black text-slate-100 leading-tight">{card.name}</div>
                <div className="text-[9px] font-bold text-fuchsia-300/90 uppercase tracking-wide">+3 карты</div>
                <button
                  type="button"
                  disabled={busy || lot.bought}
                  onClick={() => {
                    setBusy(true);
                    setError(null);
                    void api
                      .buyShopLot(lot.slot)
                      .then((result) => {
                        setState((prev) =>
                          prev
                            ? {
                                ...prev,
                                coins: result.coins,
                                lots: prev.lots.map((entry) =>
                                  entry.slot === lot.slot ? { ...entry, bought: true } : entry
                                ),
                              }
                            : prev
                        );
                        setNotice(`Куплено: ${CARDS[result.cardId].name} (+3 копии)`);
                        onSessionRefresh();
                      })
                      .catch((err) => setError(err instanceof Error ? err.message : 'Не удалось купить лот'))
                      .finally(() => setBusy(false));
                  }}
                  className={`mt-1.5 w-full py-1.5 rounded-lg text-[10px] font-black uppercase border cursor-pointer transition-colors ${
                    lot.bought
                      ? 'border-slate-700 bg-slate-900 text-slate-500'
                      : cheap
                        ? 'border-amber-300/60 bg-amber-400/20 text-amber-100 hover:bg-amber-400/30'
                        : 'border-rose-400/40 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  {lot.bought ? 'Куплено' : `🪙 ${lot.price}`}
                </button>
              </div>
            );
          })}
        </div>
        {notice && <div className="mt-2 text-[11px] font-bold text-emerald-300">{notice}</div>}
        {error && <div className="mt-2 text-[11px] font-bold text-rose-300">{error}</div>}
      </div>

      <div className="rounded-2xl border border-slate-700/70 bg-slate-950/60 p-3 text-[11px] text-slate-400 md:col-span-2">
        Карты добавляются к прогрессу: 2 копии из бесплатного набора и 3 из платного лота. Монеты начисляются
        за каждый бой; улучшения стоят копии и монеты.
      </div>
    </div>
  );
};
