import { useCallback, useEffect, useState } from 'react';
import { CHEST_TIERS } from '../game/chests';
import type { ArenaApi, ChestOpenWire, ChestsWire } from '../net/api';
import { ChestArt } from './ChestArt';
import { ChestModal } from './ChestModal';

interface ChestSlotsProps {
  api: ArenaApi | null;
  onRequireAuth: () => void;
  onSessionRefresh: () => void;
  onGoShop: () => void;
}

export function ChestSlots({ api, onRequireAuth, onSessionRefresh, onGoShop }: ChestSlotsProps) {
  const [data, setData] = useState<ChestsWire | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [active, setActive] = useState<ChestOpenWire | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!api) {
      setData(null);
      return;
    }
    setLoading(true);
    try {
      setData(await api.chests());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Сундуки недоступны');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const open = (id: number) => {
    if (!api || busyId !== null) return;
    setBusyId(id);
    setError(null);
    void api
      .openChest(id)
      .then((result) => {
        setActive(result);
        onSessionRefresh();
        return load();
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Не удалось открыть сундук'))
      .finally(() => setBusyId(null));
  };

  if (!api) {
    return (
      <section className="mx-auto mt-3 w-full rounded-2xl border border-slate-700/60 bg-[#071022]/80 p-3 text-center">
        <div className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Сундуки</div>
        <p className="mt-1 text-[11px] text-slate-400">Войдите в аккаунт, чтобы получать и открывать сундуки.</p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-2 rounded-xl bg-cyan-400 px-4 py-1.5 text-xs font-black uppercase text-slate-950 cursor-pointer"
        >
          Войти
        </button>
      </section>
    );
  }

  const slots = data?.slots ?? [null, null, null, null];

  return (
    <section className="mx-auto mt-3 w-full rounded-2xl border border-cyan-400/20 bg-[#071022]/88 p-3 shadow-[0_18px_50px_rgba(0,0,0,0.45)] backdrop-blur-md">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-black uppercase tracking-wide text-slate-100">Сундуки</h3>
            <span className="rounded-md border border-amber-300/35 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-black uppercase text-amber-200">
              без кубков
            </span>
          </div>
          <p className="mt-0.5 text-[10px] font-semibold text-slate-400">
            50% за первые 4 рейтинговые победы дня · {data ? `${data.winsToday}/${data.maxWins}` : '—'}
          </p>
        </div>
        <div className="text-right">
          <div className="text-[9px] font-black uppercase tracking-wider text-slate-500">Свободно</div>
          <div className="text-sm font-black tabular-nums text-cyan-200">{data?.freeSlots ?? 4}/4</div>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-4 gap-1.5 sm:gap-2">
        {slots.map((chest, slot) => {
          if (!chest) {
            return (
              <div
                key={`empty-${slot}`}
                className="flex min-h-[112px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-700/80 bg-slate-950/45 p-1 text-center"
              >
                <span className="text-lg text-slate-700">◇</span>
                <span className="mt-0.5 text-[8px] font-black uppercase tracking-wide text-slate-600">Пусто</span>
              </div>
            );
          }
          const def = CHEST_TIERS[chest.tier];
          return (
            <button
              key={chest.id}
              type="button"
              disabled={busyId !== null}
              onClick={() => open(chest.id)}
              className="group relative flex min-h-[112px] flex-col items-center justify-between overflow-hidden rounded-xl border bg-slate-950/70 p-1 text-center transition-transform hover:-translate-y-0.5 disabled:opacity-60 cursor-pointer"
              style={{ borderColor: `${def.accent}55` }}
              title={`Открыть: ${def.name}`}
            >
              <span
                className="pointer-events-none absolute inset-0 opacity-30"
                style={{ background: `radial-gradient(circle at 50% 38%, ${def.accent}55, transparent 70%)` }}
              />
              <ChestArt tier={chest.tier} className="relative z-10 h-[74px] w-full" />
              <span className="relative z-10 w-full truncate text-[8px] font-black uppercase tracking-wide text-slate-200">
                {def.name}
              </span>
              <span
                className="relative z-10 mt-0.5 w-full rounded-md py-0.5 text-[8px] font-black uppercase text-slate-950"
                style={{ backgroundColor: def.accentSoft }}
              >
                {busyId === chest.id ? '…' : 'Открыть'}
              </span>
            </button>
          );
        })}
      </div>

      {data?.dailyBonus.available && (
        <button
          type="button"
          onClick={onGoShop}
          className="mt-2 w-full rounded-xl border border-emerald-300/35 bg-emerald-500/10 py-1.5 text-[10px] font-black uppercase tracking-wide text-emerald-200 hover:bg-emerald-500/20 cursor-pointer"
        >
          🎁 Бонусный сундук дня ждёт в магазине
        </button>
      )}

      {data && data.freeSlots === 0 && (
        <p className="mt-1.5 text-[9.5px] font-bold text-amber-200/80">Слоты заполнены — откройте сундук, чтобы освободить место.</p>
      )}
      {loading && !data && <p className="mt-2 text-center text-[10px] text-slate-500">Загрузка…</p>}
      {error && <p className="mt-1.5 text-[10px] font-bold text-rose-300">{error}</p>}

      <ChestModal data={active} autoOpen onClose={() => setActive(null)} />
    </section>
  );
}
