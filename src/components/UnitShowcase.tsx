import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { CARDS } from '../game/constants';
import { MATCHUPS } from '../game/matchups';
import { UnitRig } from './UnitRig';
import { WaveFigure as Figure, WaveAttackFx as AttackFx } from './WaveRigs';
import type { CardId } from '../game/types';

/**
 * Юнит-витрина: чистый SVG + CSS/JS анимации.
 *
 * Один и тот же SVG-риг переключает три состояния через класс корневого контейнера
 * (us-state-idle / us-state-move / us-state-attack). Все твины описаны в index.css,
 * поэтому состояние можно листать без перерисовки геометрии и без canvas.
 */
type UnitAnimState = 'idle' | 'move' | 'attack';

const SHOWCASE_UNITS: CardId[] = ['shards', 'wasps', 'raider', 'duelist', 'pyromancer', 'colossus'];

const STATE_LABEL: Record<UnitAnimState, string> = {
  idle: 'Idle',
  move: 'Move',
  attack: 'Attack',
};

const STATE_HINT: Record<UnitAnimState, string> = {
  idle: 'Левитация по Y, пульсация ромба-ядра, медленное вращение и дыхание боковых модулей.',
  move: 'Наклон корпуса вперёд, удлинение и мерцание шлейфов, стабилизация боковых модулей.',
  attack: 'Замах: ядро вспыхивает и сжимается. Выстрел: отдача корпуса назад, луч и разряд. Возврат.',
};

const LAYER_LABEL: Record<string, string> = { ground: 'Земля', air: 'Воздух' };
const TARGET_LABEL: Record<string, string> = {
  ground: 'Земля',
  both: 'Земля + воздух',
  buildings: 'Только здания',
};
const RIVER_LABEL: Record<string, string> = { bridge: 'Мост', ford: 'Вброд', air: 'Полёт' };
const ATTACK_LABEL: Record<string, string> = {
  melee: 'Ближний',
  ranged: 'Дальний',
  splash: 'По площади',
  beam: 'Луч',
  artillery: 'Артиллерия',
  heal: 'Лечение',
  none: 'Нет',
};

interface UnitShowcaseProps {
  onClose: () => void;
}

function StatRow({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-slate-800/70 py-1">
      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</span>
      <span className={`text-[11.5px] font-black tabular-nums ${accent ? 'text-amber-200' : 'text-slate-100'}`}>
        {value}
      </span>
    </div>
  );
}

export const UnitShowcase: React.FC<UnitShowcaseProps> = ({ onClose }) => {
  const uid = useId().replace(/:/g, '');
  const [unit, setUnit] = useState<CardId>('shards');
  const [state, setState] = useState<UnitAnimState>('idle');
  const [nonce, setNonce] = useState(0);
  const [auto, setAuto] = useState(false);
  const attackTimer = useRef<number | null>(null);

  const clearAttackTimer = useCallback(() => {
    if (attackTimer.current !== null) {
      window.clearTimeout(attackTimer.current);
      attackTimer.current = null;
    }
  }, []);

  const play = useCallback(
    (next: UnitAnimState) => {
      clearAttackTimer();
      setState(next);
      if (next === 'attack') {
        setNonce((n) => n + 1);
        attackTimer.current = window.setTimeout(() => {
          attackTimer.current = null;
          setState('idle');
        }, 1280);
      }
    },
    [clearAttackTimer]
  );

  const pickUnit = (next: CardId) => {
    setUnit(next);
    clearAttackTimer();
    setState('idle');
    setAuto(false);
  };

  useEffect(() => () => clearAttackTimer(), [clearAttackTimer]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === '1') play('idle');
      else if (event.key === '2') play('move');
      else if (event.key === '3') play('attack');
      else if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, play]);

  useEffect(() => {
    if (!auto) return;
    let cancelled = false;
    let timer = 0;
    const sequence: UnitAnimState[] = ['idle', 'move', 'attack'];
    let step = 0;
    const tick = () => {
      if (cancelled) return;
      step = (step + 1) % sequence.length;
      const next = sequence[step];
      play(next);
      timer = window.setTimeout(tick, next === 'attack' ? 2500 : 2200);
    };
    timer = window.setTimeout(tick, 1500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [auto, play]);

  const def = CARDS[unit];
  const count = def.count ?? 1;
  const dps = def.damage && def.attackInterval ? (def.damage / def.attackInterval) * count : 0;
  const matchup = MATCHUPS[unit];
  const cardArtOf = (id: CardId) => CARDS[id];

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/88 backdrop-blur-md p-2 sm:p-4" onClick={onClose}>
      <div
        className="w-full max-w-4xl max-h-[94dvh] overflow-y-auto rounded-2xl border border-cyan-400/35 bg-[#071022] shadow-[0_28px_90px_rgba(0,0,0,0.85)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 px-4 py-3">
          <div>
            <div className="text-[9px] font-black uppercase tracking-[0.22em] text-cyan-300/90">
              Волны 1–3 · Витрина юнитов
            </div>
            <h2 className="text-lg font-black text-white leading-tight">SVG + CSS анимация: Idle / Move / Attack</h2>
            <p className="text-[10.5px] text-slate-400">
              Чистый SVG, без canvas: переключайте состояние и смотрите, как меняется риг.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
            aria-label="Закрыть"
          >
            ×
          </button>
        </div>

        <div className="grid gap-3 p-3 sm:p-4 lg:grid-cols-[1fr_264px]">
          <div className="min-w-0">
            <div className="relative overflow-hidden rounded-xl border border-slate-700/80 us-stage">
              <svg viewBox="0 0 260 200" className="block w-full h-auto">
                <defs>
                  <radialGradient id={`${uid}-halo`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
                    <stop offset="60%" stopColor="#38bdf8" stopOpacity="0.08" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id={`${uid}-core-glow`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
                    <stop offset="45%" stopColor="#38bdf8" stopOpacity="0.5" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id={`${uid}-crystal`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="42%" stopColor="#7dd3fc" />
                    <stop offset="100%" stopColor="#0c4a6e" />
                  </linearGradient>
                  <linearGradient id={`${uid}-wing`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#ecfccb" stopOpacity="0.8" />
                    <stop offset="100%" stopColor="#a3e635" stopOpacity="0.08" />
                  </linearGradient>
                  <linearGradient id={`${uid}-abdomen`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#4c1d95" />
                    <stop offset="62%" stopColor="#7c3aed" />
                    <stop offset="100%" stopColor="#a3e635" />
                  </linearGradient>
                  <linearGradient id={`${uid}-hull`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#64748b" />
                    <stop offset="52%" stopColor="#334155" />
                    <stop offset="100%" stopColor="#0b1220" />
                  </linearGradient>
                  <linearGradient id={`${uid}-jet`} x1="100%" y1="0%" x2="0%" y2="0%">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                    <stop offset="35%" stopColor="#fb923c" stopOpacity="0.8" />
                    <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id={`${uid}-plate`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="55%" stopColor="#cbd5e1" />
                    <stop offset="100%" stopColor="#475569" />
                  </linearGradient>
                  <linearGradient id={`${uid}-blade`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#0ea5e9" />
                    <stop offset="55%" stopColor="#bae6fd" />
                    <stop offset="100%" stopColor="#ffffff" />
                  </linearGradient>
                  <linearGradient id={`${uid}-robe`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#a855f7" />
                    <stop offset="55%" stopColor="#4c1d95" />
                    <stop offset="100%" stopColor="#1e1b4b" />
                  </linearGradient>
                  <radialGradient id={`${uid}-ember-glow`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#fdba74" stopOpacity="0.5" />
                    <stop offset="60%" stopColor="#e879f9" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#e879f9" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id={`${uid}-wand`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="38%" stopColor="#fde047" />
                    <stop offset="72%" stopColor="#f97316" />
                    <stop offset="100%" stopColor="#e879f9" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id={`${uid}-steel`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#94a3b8" />
                    <stop offset="50%" stopColor="#475569" />
                    <stop offset="100%" stopColor="#1e293b" />
                  </linearGradient>
                  <linearGradient id={`${uid}-floor`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#0b1428" />
                    <stop offset="100%" stopColor="#04070f" />
                  </linearGradient>
                  <pattern id={`${uid}-grid`} width="26" height="26" patternUnits="userSpaceOnUse">
                    <path d="M26 0H0V26" fill="none" stroke="#38bdf8" strokeOpacity="0.12" strokeWidth="1" />
                  </pattern>
                  <filter id={`${uid}-blur`} x="-30%" y="-30%" width="160%" height="160%">
                    <feGaussianBlur stdDeviation="4" />
                  </filter>
                </defs>

                <rect width="260" height="200" fill={`url(#${uid}-floor)`} />
                <rect width="260" height="200" fill={`url(#${uid}-grid)`} />
                <ellipse cx="130" cy="164" rx="94" ry="26" fill={`url(#${uid}-halo)`} />
                <ellipse cx="130" cy="160" rx="40" ry="12" fill="#020617" opacity="0.55" />
                <g stroke="#38bdf8" strokeOpacity="0.22" strokeWidth="1.2">
                  <line x1="18" y1="176" x2="242" y2="176" strokeDasharray="3 8" />
                  <line x1="130" y1="18" x2="130" y2="186" strokeDasharray="2 10" strokeOpacity="0.12" />
                </g>

                <g className={`us-state-${state}`}>
                  <g transform="translate(130, 104)">
                    <Figure cardId={unit} uid={uid} />
                    {state === 'attack' && <AttackFx cardId={unit} nonce={nonce} />}
                  </g>
                </g>

                <g opacity="0.5" filter={`url(#${uid}-blur)`}>
                  <circle cx="226" cy="96" r="10" fill="#38bdf8" opacity={state === 'attack' ? 0.9 : 0.25} />
                </g>
                <g transform="translate(226, 96)">
                  <circle r="16" fill="none" stroke="#38bdf8" strokeOpacity="0.45" strokeWidth="1.4" strokeDasharray="4 5" />
                  <polygon points="0,-6 6,0 0,6 -6,0" fill="#38bdf8" opacity="0.5" />
                </g>
              </svg>
              <div className="pointer-events-none absolute left-2.5 top-2 text-[9px] font-black uppercase tracking-[0.18em] text-cyan-300/70">
                {def.name} · {STATE_LABEL[state]}
              </div>
              <div className="pointer-events-none absolute right-2.5 top-2 rounded bg-slate-950/70 px-1.5 py-0.5 text-[9px] font-bold text-slate-400 border border-slate-700/70">
                r {def.radius} · {def.moveLayer === 'air' ? 'air' : 'ground'}
              </div>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-2">
              {(['idle', 'move', 'attack'] as UnitAnimState[]).map((value, index) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setAuto(false);
                    play(value);
                  }}
                  className={`rounded-xl border px-2 py-2 text-center transition-all cursor-pointer ${
                    state === value
                      ? 'border-cyan-300 bg-cyan-400/15 text-cyan-100 shadow-[0_0_18px_rgba(34,211,238,0.25)]'
                      : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <div className="text-[11px] font-black uppercase tracking-wide">{STATE_LABEL[value]}</div>
                  <div className="text-[9px] font-bold text-slate-500">{index + 1}</div>
                </button>
              ))}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAuto((prev) => !prev)}
                className={`rounded-lg border px-2.5 py-1 text-[10px] font-black uppercase tracking-wide cursor-pointer ${
                  auto
                    ? 'border-amber-300/70 bg-amber-400/15 text-amber-200'
                    : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                Авто-цикл
              </button>
              <span className="text-[10px] leading-snug text-slate-500">{STATE_HINT[state]}</span>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SHOWCASE_UNITS.map((id) => {
                const c = cardArtOf(id);
                const active = id === unit;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => pickUnit(id)}
                    className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 text-left cursor-pointer transition-colors ${
                      active
                        ? 'border-cyan-400/80 bg-cyan-500/12'
                        : 'border-slate-700/80 bg-slate-900/60 hover:border-slate-500'
                    }`}
                  >
                    <UnitRig cardId={id} mode="thumb" team="blue" className="rig-thumb w-8 h-8 shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-[10.5px] font-black text-slate-100 truncate">{c.name}</span>
                      <span className="block text-[9px] font-bold text-amber-200/90">{c.cost}⚡</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 rounded-xl border border-slate-700/80 bg-slate-950/55 p-3">
            <div className="flex items-center gap-2">
              <UnitRig cardId={unit} mode="thumb" team="blue" className="rig-thumb w-11 h-11" />
              <div className="min-w-0">
                <div className="text-[13px] font-black text-white leading-tight">{def.name}</div>
                <div className="text-[9.5px] font-bold uppercase tracking-wider text-cyan-300/90">
                  {def.subtitle}
                </div>
              </div>
            </div>
            <p className="mt-2 text-[10.5px] leading-snug text-slate-300">{def.description}</p>
            <div className="mt-2 text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
              {matchup.role}
            </div>

            <div className="mt-2.5">
              <StatRow label="Эликсир" value={String(def.cost)} accent />
              {def.hp !== undefined && (
                <StatRow label="Здоровье" value={count > 1 ? `${def.hp} × ${count} (${def.hp * count})` : String(def.hp)} />
              )}
              {def.damage !== undefined && <StatRow label="Урон" value={String(def.damage)} />}
              {dps > 0 && <StatRow label="DPS" value={dps.toFixed(1)} />}
              {def.attackInterval !== undefined && <StatRow label="Интервал" value={def.attackInterval + 'с'} />}
              {def.range !== undefined && <StatRow label="Дальность" value={String(def.range)} />}
              {def.sightRange !== undefined && <StatRow label="Обзор" value={String(def.sightRange)} />}
              {def.speed !== undefined && <StatRow label="Скорость" value={String(def.speed)} />}
              {def.radius !== undefined && <StatRow label="Радиус" value={String(def.radius)} />}
              {def.deployTime !== undefined && <StatRow label="Деплой" value={def.deployTime + 'с'} />}
              {def.moveLayer && <StatRow label="Слой" value={LAYER_LABEL[def.moveLayer]} />}
              {def.targets && <StatRow label="Цели" value={TARGET_LABEL[def.targets]} />}
              {def.attackType && <StatRow label="Атака" value={ATTACK_LABEL[def.attackType] ?? def.attackType} />}
              {def.riverCrossing && <StatRow label="Река" value={RIVER_LABEL[def.riverCrossing]} />}
              {def.spellRadius !== undefined && <StatRow label="Радиус спелла" value={String(def.spellRadius)} />}
              {def.towerDamageMultiplier !== undefined && (
                <StatRow label="Урон башням" value={`×${def.towerDamageMultiplier}`} />
              )}
            </div>

            <div className="mt-2.5 grid gap-1 text-[10px] leading-snug">
              <div className="text-emerald-300/90">
                <span className="font-black uppercase tracking-wide">Силён:</span>{' '}
                <span className="text-slate-300">{matchup.strong.map((id) => CARDS[id].name).join(', ') || '—'}</span>
              </div>
              <div className="text-rose-300/90">
                <span className="font-black uppercase tracking-wide">Боится:</span>{' '}
                <span className="text-slate-300">{matchup.weak.map((id) => CARDS[id].name).join(', ') || '—'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-800 px-4 py-2.5">
          <span className="text-[9.5px] text-slate-500">
            Клавиши 1 / 2 / 3 переключают состояние, Esc закрывает. Палитра: #0F172A · #38BDF8 · #FFFFFF · #FACC15.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-gradient-to-r from-cyan-400 to-sky-400 px-3 py-1.5 text-[10.5px] font-black uppercase tracking-wide text-slate-950 hover:brightness-110 cursor-pointer"
          >
            Готово
          </button>
        </div>
      </div>
    </div>
  );
};