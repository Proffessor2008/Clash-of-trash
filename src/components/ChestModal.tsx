import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CARDS } from '../game/constants';
import { CHEST_TIERS } from '../game/chests';
import type { ChestOpenWire, CardRewardWire } from '../net/api';
import { ChestArt } from './ChestArt';
import { UnitRig } from './UnitRig';

type Step =
  | { kind: 'coins'; amount: number }
  | { kind: 'card'; card: CardRewardWire };

interface ChestModalProps {
  data: ChestOpenWire | null;
  onClose: () => void;
  /** Slot chests open immediately: skip the intro and reveal the whole bundle. */
  autoOpen?: boolean;
}

const RARITY_ORDER: Record<string, number> = { core: 0, rare: 1, epic: 2 };

export function ChestModal({ data, onClose, autoOpen = false }: ChestModalProps) {
  const [stage, setStage] = useState<'intro' | 'opening' | 'reveal' | 'done'>(autoOpen ? 'opening' : 'intro');
  const [revealed, setRevealed] = useState(0);

  useLayoutEffect(() => {
    setStage(autoOpen ? 'opening' : 'intro');
    setRevealed(0);
  }, [data, autoOpen]);

  const steps = useMemo<Step[]>(() => {
    if (!data) return [];
    const cards = [...data.rewards.cards].sort(
      (a, b) => (RARITY_ORDER[CARDS[a.cardId].rarity] ?? 0) - (RARITY_ORDER[CARDS[b.cardId].rarity] ?? 0)
    );
    return [
      ...(data.rewards.coins > 0 ? [{ kind: 'coins' as const, amount: data.rewards.coins }] : []),
      ...cards.map((card) => ({ kind: 'card' as const, card })),
    ];
  }, [data]);

  useEffect(() => {
    if (stage !== 'opening') return;
    const timer = window.setTimeout(() => {
      setStage('reveal');
      setRevealed((current) => Math.max(autoOpen ? steps.length : 1, current, 1));
    }, 850);
    return () => window.clearTimeout(timer);
  }, [stage, autoOpen, steps.length]);

  if (!data) return null;

  const def = CHEST_TIERS[data.tier];
  const current = steps[Math.max(0, revealed - 1)];
  const busy = stage === 'opening';

  const advance = () => {
    if (stage === 'intro') {
      setStage('opening');
      return;
    }
    if (stage === 'opening') return;
    if (revealed < steps.length) {
      setRevealed((current) => current + 1);
      return;
    }
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-slate-950/88 p-3 backdrop-blur-md sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Открытие сундука"
    >
      <div
        className="relative my-auto w-full max-w-[420px] overflow-hidden rounded-3xl border bg-[#061021]/97 shadow-[0_28px_100px_rgba(0,0,0,0.9)]"
        style={{ borderColor: `${def.accent}66` }}
      >
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-56 opacity-70"
          style={{ background: `radial-gradient(circle at 50% 20%, ${def.accent}33, transparent 68%)` }}
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть"
          className="absolute right-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-950/80 text-lg leading-none text-slate-300 hover:text-white"
        >
          ×
        </button>

        <div className="relative z-10 px-5 pb-5 pt-4 text-center">
          <div className="text-[10px] font-black uppercase tracking-[0.25em] text-slate-400">
            {data.source === 'daily' ? 'Бонус дня' : data.source === 'shop' ? 'Покупка в магазине' : 'Награда за победу'}
          </div>
          <h2 className="mt-0.5 text-xl font-black uppercase tracking-wide text-white">{def.name}</h2>
          <p className="text-[11px] font-bold" style={{ color: def.accentSoft }}>
            {def.subtitle}
          </p>

          <div className="relative mx-auto mt-1 h-[178px] w-[200px]">
            <ChestArt
              tier={data.tier}
              state={stage === 'intro' ? 'closed' : stage === 'opening' ? 'opening' : 'open'}
              className="h-full w-full"
            />
          </div>

          {stage === 'intro' && (
            <p className="mx-auto mt-1 max-w-[280px] text-[11.5px] leading-snug text-slate-400">
              Нажмите, чтобы открыть. Награды выдаются по одной — монеты, затем карты.
            </p>
          )}

          {stage === 'opening' && (
            <p className="mt-1 text-sm font-black uppercase tracking-widest text-cyan-200">
              Открываем…
            </p>
          )}

          {stage !== 'intro' && stage !== 'opening' && (
            <div className="mt-1">
              {autoOpen ? (
                <>
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                    Выпавшие награды
                  </p>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    {steps.map((step, index) =>
                      step.kind === 'coins' ? (
                        <div
                          key={`${step.kind}-${index}`}
                          className="chest-pop flex items-center justify-center gap-2 rounded-xl border border-amber-300/45 bg-amber-400/12 px-2 py-2.5"
                          style={{ animationDelay: `${index * 70}ms` }}
                        >
                          <span className="text-2xl">🪙</span>
                          <div className="text-left">
                            <div className="text-[9px] font-black uppercase tracking-wider text-amber-200/80">Монеты</div>
                            <div className="text-lg font-black tabular-nums leading-tight text-amber-100">+{step.amount}</div>
                          </div>
                        </div>
                      ) : (
                        <div
                          key={`${step.kind}-${index}`}
                          className="chest-pop relative flex flex-col items-center rounded-xl border border-slate-600/70 bg-slate-950/80 p-1.5 text-center"
                          style={{ animationDelay: `${index * 70}ms` }}
                        >
                          <div
                            className="flex h-14 w-14 items-center justify-center rounded-lg border border-white/15"
                            style={{
                              backgroundImage: `radial-gradient(circle at 50% 48%, ${CARDS[step.card.cardId].accent}44, #020617 75%)`,
                            }}
                          >
                            <UnitRig mode="thumb" cardId={step.card.cardId} team="blue" className="h-12 w-12" />
                          </div>
                          <div className="mt-1 w-full truncate text-[10px] font-black text-slate-100">
                            {CARDS[step.card.cardId].name}
                          </div>
                          <div className="text-[10px] font-black text-emerald-300">+{step.card.amount} копий</div>
                          {step.card.canUpgradeNow && (
                            <span className="absolute right-1 top-1 rounded border border-amber-300/50 bg-amber-400/15 px-1 text-[8px] font-black text-amber-200">
                              ↑
                            </span>
                          )}
                        </div>
                      )
                    )}
                  </div>
                  <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-emerald-300/80">
                    Награды уже добавлены в профиль
                  </p>
                </>
              ) : (
                <>
                  {current?.kind === 'coins' && (
                    <div className="chest-pop mx-auto flex max-w-[250px] items-center justify-center gap-3 rounded-2xl border border-amber-300/45 bg-amber-400/12 px-4 py-3">
                      <span className="text-3xl">🪙</span>
                      <div className="text-left">
                        <div className="text-[10px] font-black uppercase tracking-wider text-amber-200/80">Монеты</div>
                        <div className="text-2xl font-black tabular-nums text-amber-100">+{current.amount}</div>
                      </div>
                    </div>
                  )}
                  {current?.kind === 'card' && (
                    <div className="chest-pop mx-auto flex max-w-[270px] items-center gap-3 rounded-2xl border border-slate-600/70 bg-slate-950/80 p-2.5 text-left">
                      <div
                        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-white/15"
                        style={{
                          backgroundImage: `radial-gradient(circle at 50% 48%, ${CARDS[current.card.cardId].accent}44, #020617 75%)`,
                        }}
                      >
                        <UnitRig mode="thumb" cardId={current.card.cardId} team="blue" className="h-14 w-14" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-black text-slate-100">
                          {CARDS[current.card.cardId].name}
                        </div>
                        <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          {CARDS[current.card.cardId].subtitle}
                        </div>
                        <div className="mt-0.5 text-sm font-black text-emerald-300">+{current.card.amount} копий</div>
                        {current.card.canUpgradeNow && (
                          <div className="mt-0.5 inline-flex rounded border border-amber-300/50 bg-amber-400/15 px-1.5 py-0.5 text-[9px] font-black uppercase text-amber-200">
                            Можно улучшить
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="mt-2 flex items-center justify-center gap-1.5">
                    {steps.map((step, index) => (
                      <span
                        key={`${step.kind}-${index}`}
                        className={`h-1.5 rounded-full transition-all ${
                          index < revealed ? 'w-4' : 'w-1.5 bg-slate-700'
                        }`}
                        style={index < revealed ? { backgroundColor: def.accent } : undefined}
                      />
                    ))}
                  </div>
                  <p className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {revealed < steps.length ? 'Нажмите, чтобы продолжить' : 'Все награды получены'}
                  </p>
                </>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={advance}
            className={`mt-4 w-full rounded-2xl py-3 text-sm font-black uppercase tracking-wide transition-all ${
              busy
                ? 'cursor-wait bg-slate-800 text-slate-500'
                : 'cursor-pointer text-slate-950 hover:brightness-110 active:scale-[0.98]'
            }`}
            style={busy ? undefined : { background: `linear-gradient(90deg, ${def.accentSoft}, ${def.accent})` }}
          >
            {stage === 'intro'
              ? 'Открыть сундук'
              : stage === 'opening'
                ? 'Открываем…'
                : revealed < steps.length
                  ? 'Дальше'
                  : 'Забрать'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
