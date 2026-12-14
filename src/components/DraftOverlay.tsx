import { useEffect, useMemo, useState } from 'react';
import { CARDS } from '../game/constants';
import type { CardId } from '../game/types';
import type { DraftCardGroup, DraftStateWire } from '../game/net-protocol';
import { UnitRig } from './UnitRig';

interface DraftOverlayProps {
  state: DraftStateWire;
  onPick: (cardId: CardId) => void;
  onCancel: () => void;
}

const GROUP_LABEL: Record<DraftCardGroup, string> = {
  tank: 'Танки',
  spell: 'Заклинания',
  building: 'Постройки',
  air: 'Воздух и ПВО',
  support: 'Поддержка',
};

const GROUP_ORDER: DraftCardGroup[] = ['tank', 'spell', 'building', 'air', 'support'];

function CardChoice({
  cardId,
  team,
  disabled,
  picked,
  onClick,
}: {
  cardId: CardId;
  team: 'blue' | 'red';
  disabled?: boolean;
  picked?: boolean;
  onClick?: () => void;
}) {
  const def = CARDS[cardId];
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`relative flex min-h-[92px] flex-col items-center justify-center overflow-hidden rounded-xl border p-1.5 text-center transition-all ${
        disabled ? 'cursor-default opacity-55' : 'cursor-pointer hover:-translate-y-0.5 hover:brightness-110'
      } ${picked ? 'ring-2 ring-amber-300/70' : ''}`}
      style={{
        borderColor: team === 'blue' ? 'rgba(56,189,248,0.45)' : 'rgba(251,113,133,0.45)',
        background:
          team === 'blue'
            ? 'linear-gradient(180deg, rgba(8,30,50,0.95), rgba(2,10,20,0.95))'
            : 'linear-gradient(180deg, rgba(50,12,24,0.95), rgba(20,4,10,0.95))',
      }}
      title={`${def.name} · ${def.cost} энергии`}
    >
      <span className="absolute left-1 top-1 z-10 flex h-4 min-w-4 items-center justify-center rounded bg-slate-950/85 px-1 text-[9px] font-black text-amber-200">
        {def.cost}
      </span>
      <UnitRig mode="thumb" cardId={cardId} team={team} className="h-11 w-11" />
      <span className="mt-0.5 w-full truncate text-[9px] font-black leading-tight text-slate-100">{def.name}</span>
      {picked && (
        <span className="absolute right-1 top-1 rounded bg-amber-400 px-1 text-[7px] font-black uppercase text-slate-950">
          взят
        </span>
      )}
    </button>
  );
}

export function DraftOverlay({ state, onPick, onCancel }: DraftOverlayProps) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  const secondsLeft = Math.max(0, Math.ceil((state.turnEndsAt - now) / 1000));
  const mega = state.mode === 'megadraft';
  const modeLabel = mega ? 'Мегавыбор' : 'Обычный драфт';
  const poolByGroup = useMemo(() => {
    if (!state.pool) return [];
    return GROUP_ORDER.map((group) => ({
      group,
      cards: state.pool!.filter((card) => card.group === group),
    })).filter((entry) => entry.cards.length > 0);
  }, [state.pool]);

  const pickedBy = (cardId: CardId) => {
    if (!state.pool) return null;
    return state.pool.find((card) => card.id === cardId)?.owner ?? null;
  };

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-[#030712]/97 backdrop-blur-md">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-3 py-2.5">
        <div className="min-w-0">
          <div className="text-[9px] font-black uppercase tracking-[0.25em] text-cyan-300/80">Дружеский бой</div>
          <h2 className="truncate text-lg font-black uppercase tracking-wide text-white">{modeLabel}</h2>
        </div>
        <div className="flex items-center gap-2">
          <div className={`rounded-xl border px-3 py-1.5 text-center tabular-nums ${
            state.yourTurn ? 'border-amber-300/60 bg-amber-400/15 text-amber-100' : 'border-slate-700 bg-slate-900 text-slate-400'
          }`}>
            <div className="text-[8px] font-black uppercase tracking-wider">
              {state.yourTurn
                ? 'Ваш ход'
                : state.mode === 'draft' && state.yourPicks.length >= 4
                  ? 'Вы готовы'
                  : 'Ход соперника'}
            </div>
            <div className="text-lg font-black leading-none">
              {state.yourTurn ? `${secondsLeft}с` : state.mode === 'draft' && state.yourPicks.length >= 4 ? '✓' : '…'}
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[10px] font-black uppercase text-slate-300"
          >
            Выйти
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        <div className="mx-auto w-full max-w-[920px]">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-slate-400">
            <span>
              Раунд {state.round}/{state.totalRounds} · ваших карт: {state.yourPicks.length}
              {mega
                ? ` · у соперника: ${state.opponentPicks?.length ?? 0}`
                : ` · соперник уже отдал вам: ${state.hiddenReceived}`}
            </span>
            <span className={state.yourTurn ? 'text-amber-200' : 'text-slate-500'}>
              {state.yourTurn ? 'Выбирайте карту' : 'Соперник собирает колоду…'}
            </span>
          </div>
          <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-slate-900">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-fuchsia-400 transition-[width] duration-300"
              style={{ width: `${Math.min(100, ((state.round - 1) / state.totalRounds) * 100)}%` }}
            />
          </div>

          {mega && (
            <div className="space-y-3">
              {poolByGroup.map(({ group, cards }) => (
                <div key={group}>
                  <div className="mb-1 text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">
                    {GROUP_LABEL[group]}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-8">
                    {cards.map((card) => {
                      const owner = pickedBy(card.id);
                      return (
                        <CardChoice
                          key={card.id}
                          cardId={card.id}
                          team={owner ?? 'blue'}
                          disabled={!state.yourTurn || owner !== null}
                          picked={owner !== null}
                          onClick={() => onPick(card.id)}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {!mega && (
            <div className="mx-auto max-w-[620px]">
              {state.yourTurn && state.offer ? (
                <>
                  <div className="mb-2 text-center text-xs font-black uppercase tracking-widest text-amber-200">
                    Выберите одну карту
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {state.offer.map((cardId) => (
                      <button
                        key={cardId}
                        type="button"
                        onClick={() => onPick(cardId)}
                        className="group flex min-h-[150px] flex-col items-center justify-center rounded-2xl border border-cyan-400/35 bg-gradient-to-b from-slate-900 to-slate-950 p-3 transition-all hover:-translate-y-0.5 hover:border-cyan-300/70"
                      >
                        <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-white/10 bg-slate-950/80">
                          <UnitRig mode="thumb" cardId={cardId} team="blue" className="h-14 w-14" />
                        </div>
                        <div className="mt-1 text-sm font-black text-slate-100">{CARDS[cardId].name}</div>
                        <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          {CARDS[cardId].subtitle} · {CARDS[cardId].cost} энергии
                        </div>
                        <div className="mt-1 rounded border border-emerald-300/40 bg-emerald-400/10 px-1.5 py-0.5 text-[8px] font-black uppercase text-emerald-200">
                          Взять себе
                        </div>
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-center text-[10px] font-semibold text-slate-500">
                    Отвергнутая карта уйдёт в колоду соперника. Он не видит вашу пару.
                  </p>
                </>
              ) : (
                <div className="rounded-2xl border border-slate-700/70 bg-slate-950/60 p-8 text-center">
                  <div className="text-3xl">{state.mode === 'draft' && state.yourPicks.length >= 4 ? '✅' : '⏳'}</div>
                  <div className="mt-2 text-sm font-black uppercase tracking-wide text-slate-200">
                    {state.mode === 'draft' && state.yourPicks.length >= 4
                      ? 'Вы выбрали все 4 карты'
                      : 'Соперник выбирает карту'}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {state.mode === 'draft' && state.yourPicks.length >= 4
                      ? 'Ждём, пока соперник закончит свои выборы. Бой начнётся автоматически.'
                      : 'Следующая пара появится здесь автоматически.'}
                  </p>
                </div>
              )}

              <div className="mt-3">
                <div className="mb-1 text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">Ваши карты</div>
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                  {state.yourPicks.map((cardId, index) => (
                    <CardChoice key={`${cardId}-${index}`} cardId={cardId} team="blue" disabled />
                  ))}
                  {Array.from({ length: Math.max(0, 4 - state.yourPicks.length) }).map((_, index) => (
                    <div
                      key={`empty-${index}`}
                      className="flex min-h-[92px] items-center justify-center rounded-xl border border-dashed border-slate-800 text-[9px] font-black uppercase text-slate-700"
                    >
                      ?
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
