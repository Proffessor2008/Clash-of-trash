import React, { useEffect, useMemo, useState } from 'react';
import {
  BASE_ENERGY_RATE,
  BOT_DECKS,
  CARDS,
  CARD_ORDER,
  DEFAULT_BLUE_DECK,
} from '../game/constants';
import {
  DEFAULT_TRAINING_OPTIONS,
  clampNumber,
  sanitizeTrainingOptions,
  TRAINING_ENERGY_MULTIPLIERS,
  TRAINING_MAX_ENERGY_PRESETS,
  TRAINING_TIME_PRESETS,
  type TrainingOptions,
} from '../game/matchRules';
import type { CardId, Difficulty } from '../game/types';
import { UnitRig } from './UnitRig';

interface TrainingSetupProps {
  playerDeck: CardId[];
  initial?: TrainingOptions | null;
  onStart: (options: TrainingOptions) => void;
  onClose: () => void;
}

const STORAGE_KEY = 'reactor_arena_training_v1';
const CUSTOM_PRESET_KEY = 'reactor_arena_training_custom_v1';

type DeckSide = 'player' | 'ai';

function uniqueDeck(input: CardId[] | undefined, fallback: CardId[]): CardId[] {
  const valid = (input ?? []).filter((id): id is CardId => Boolean(CARDS[id]));
  const unique = [...new Set(valid)];
  if (unique.length === 8) return unique;
  return [...fallback].slice(0, 8);
}

function randomDeck(): CardId[] {
  const pool = [...CARD_ORDER];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 8);
}

function baseOptions(playerDeck: CardId[]): TrainingOptions {
  return {
    ...DEFAULT_TRAINING_OPTIONS,
    rules: { ...DEFAULT_TRAINING_OPTIONS.rules },
    playerDeck: uniqueDeck(playerDeck, DEFAULT_BLUE_DECK),
    aiDeck: uniqueDeck(BOT_DECKS[0] ?? DEFAULT_BLUE_DECK, DEFAULT_BLUE_DECK),
  };
}

function loadStoredOptions(playerDeck: CardId[]): TrainingOptions {
  const fallback = baseOptions(playerDeck);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = sanitizeTrainingOptions(JSON.parse(raw), fallback);
    return {
      ...parsed,
      playerDeck: uniqueDeck(parsed.playerDeck, fallback.playerDeck),
      aiDeck: uniqueDeck(parsed.aiDeck, fallback.aiDeck),
    };
  } catch {
    return fallback;
  }
}

function saveOptions(options: TrainingOptions): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(options));
  } catch {
    // storage may be unavailable
  }
}

function loadCustomPreset(playerDeck: CardId[]): TrainingOptions | null {
  const fallback = baseOptions(playerDeck);
  try {
    const raw = localStorage.getItem(CUSTOM_PRESET_KEY);
    if (!raw) return null;
    const parsed = sanitizeTrainingOptions(JSON.parse(raw), fallback);
    return {
      ...parsed,
      playerDeck: uniqueDeck(parsed.playerDeck, fallback.playerDeck),
      aiDeck: uniqueDeck(parsed.aiDeck, fallback.aiDeck),
    };
  } catch {
    return null;
  }
}

function saveCustomPreset(options: TrainingOptions): void {
  try {
    localStorage.setItem(CUSTOM_PRESET_KEY, JSON.stringify(options));
  } catch {
    // storage may be unavailable
  }
}

const PRESETS = [
  {
    id: 'quick',
    label: 'Быстрый бой',
    apply: (current: TrainingOptions): TrainingOptions => ({
      ...current,
      rules: {
        ...current.rules,
        durationSec: 120,
        timeLimit: true,
        winCondition: 'citadel',
        energyRatePerSec: BASE_ENERGY_RATE,
        startEnergy: 5,
        maxEnergy: 10,
        doubleEnergyAtSec: 60,
        infiniteEnergy: false,
        gameSpeed: 1,
      },
      aiEnabled: true,
      aiFrozen: false,
      difficulty: 'normal',
    }),
  },
  {
    id: 'economy',
    label: 'Экономика',
    apply: (current: TrainingOptions): TrainingOptions => ({
      ...current,
      rules: {
        ...current.rules,
        durationSec: 300,
        timeLimit: true,
        winCondition: 'crowns',
        energyRatePerSec: Math.round(BASE_ENERGY_RATE * 2 * 100) / 100,
        startEnergy: 8,
        maxEnergy: 20,
        doubleEnergyAtSec: 0,
        infiniteEnergy: false,
        gameSpeed: 1,
      },
      aiEnabled: true,
      aiFrozen: false,
      difficulty: 'normal',
    }),
  },
  {
    id: 'micro',
    label: 'Микро',
    apply: (current: TrainingOptions): TrainingOptions => ({
      ...current,
      rules: {
        ...current.rules,
        durationSec: 90,
        timeLimit: true,
        winCondition: 'crowns',
        energyRatePerSec: BASE_ENERGY_RATE,
        startEnergy: 5,
        maxEnergy: 10,
        doubleEnergyAtSec: 30,
        infiniteEnergy: false,
        gameSpeed: 1,
      },
      playerCardLevel: 1,
      aiCardLevel: 1,
      playerTowerLevel: 1,
      aiTowerLevel: 1,
      aiEnabled: true,
      aiFrozen: false,
      difficulty: 'tactician',
    }),
  },
  {
    id: 'sandbox',
    label: 'Песочница',
    apply: (current: TrainingOptions): TrainingOptions => ({
      ...current,
      rules: {
        ...current.rules,
        durationSec: 180,
        timeLimit: false,
        winCondition: 'none',
        energyRatePerSec: BASE_ENERGY_RATE,
        startEnergy: 10,
        maxEnergy: 99,
        doubleEnergyAtSec: null,
        infiniteEnergy: true,
        gameSpeed: 1,
      },
      aiEnabled: false,
      aiFrozen: true,
      difficulty: 'normal',
    }),
  },
] as const;

const DoubleEnergyOptions = [
  { value: null, label: 'Выкл' },
  { value: 60, label: 'За 60 с' },
  { value: 30, label: 'За 30 с' },
  { value: 0, label: 'Сразу' },
] as const;

const WinConditionOptions = [
  { value: 'citadel', label: 'Цитадель' },
  { value: 'crowns', label: 'Короны' },
  { value: 'none', label: 'Без победы' },
] as const;

const Chip: React.FC<{
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
  className?: string;
}> = ({ active, children, onClick, className = '' }) => (
  <button
    type="button"
    onClick={onClick}
    className={`rounded-lg border px-2 py-1.5 text-[10px] font-black uppercase transition-colors cursor-pointer ${
      active
        ? 'border-cyan-400/80 bg-cyan-500/20 text-cyan-100'
        : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
    } ${className}`}
  >
    {children}
  </button>
);

const Toggle: React.FC<{ active: boolean; label: string; onClick: () => void }> = ({
  active,
  label,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex items-center justify-between rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
      active
        ? 'border-cyan-400/70 bg-cyan-500/15'
        : 'border-slate-700/80 bg-slate-950/60 hover:bg-slate-900'
    }`}
  >
    <span className="text-[11px] font-bold text-slate-200">{label}</span>
    <span
      className={`ml-2 flex h-5 w-9 items-center rounded-full border px-0.5 transition-colors ${
        active ? 'border-cyan-300/70 bg-cyan-400/80' : 'border-slate-600 bg-slate-800'
      }`}
    >
      <span
        className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${
          active ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </span>
  </button>
);

const NumberField: React.FC<{
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  suffix?: string;
}> = ({ value, min, max, step = 1, onChange, suffix }) => (
  <label className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950 px-2 py-1.5">
    <input
      type="number"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(event) => onChange(clampNumber(Number(event.target.value), min, max, value))}
      className="w-14 bg-transparent text-center text-[12px] font-black tabular-nums text-slate-100 outline-none"
    />
    {suffix && <span className="text-[9px] font-bold text-slate-500">{suffix}</span>}
  </label>
);

export const TrainingSetup: React.FC<TrainingSetupProps> = ({ playerDeck, initial, onStart, onClose }) => {
  const [options, setOptions] = useState<TrainingOptions>(() => {
    if (initial) return initial;
    return loadStoredOptions(playerDeck);
  });
  const [deckSide, setDeckSide] = useState<DeckSide>('player');
  const [customSaved, setCustomSaved] = useState<boolean>(() => Boolean(loadCustomPreset(playerDeck)));

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const patchRules = (patch: Partial<TrainingOptions['rules']>) => {
    setOptions((current) => ({ ...current, rules: { ...current.rules, ...patch } }));
  };

  const patch = (patchValue: Partial<TrainingOptions>) => {
    setOptions((current) => ({ ...current, ...patchValue }));
  };

  const currentDeck = deckSide === 'player' ? options.playerDeck : options.aiDeck;
  const currentDeckSet = useMemo(() => new Set(currentDeck), [currentDeck]);
  const customPreset = useMemo(() => loadCustomPreset(playerDeck), [customSaved, playerDeck]);

  const toggleCard = (cardId: CardId) => {
    const side = deckSide;
    setOptions((current) => {
      const deck = side === 'player' ? current.playerDeck : current.aiDeck;
      let next: CardId[];
      if (deck.includes(cardId)) {
        next = deck.filter((id) => id !== cardId);
      } else if (deck.length >= 8) {
        return current;
      } else {
        next = [...deck, cardId];
      }
      return side === 'player' ? { ...current, playerDeck: next } : { ...current, aiDeck: next };
    });
  };

  const setDeck = (side: DeckSide, deck: CardId[]) => {
    setOptions((current) =>
      side === 'player' ? { ...current, playerDeck: deck } : { ...current, aiDeck: deck }
    );
  };

  const applyPreset = (apply: (current: TrainingOptions) => TrainingOptions) => {
    setOptions((current) => apply(current));
  };

  const saveCurrentAsCustom = () => {
    saveCustomPreset(options);
    setCustomSaved(true);
  };

  const decksValid = options.playerDeck.length === 8 && options.aiDeck.length === 8;

  const start = () => {
    if (!decksValid) return;
    const cleaned = sanitizeTrainingOptions(options, baseOptions(playerDeck));
    saveOptions(cleaned);
    onStart(cleaned);
  };

  const durationLabel = options.rules.timeLimit
    ? options.rules.durationSec >= 60
      ? `${Math.round(options.rules.durationSec / 60)} мин`
      : `${Math.round(options.rules.durationSec)} с`
    : '∞';

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/86 backdrop-blur-md"
      style={{
        paddingTop: 'max(0.75rem, var(--safe-t))',
        paddingBottom: 'max(0.75rem, var(--safe-b))',
        paddingLeft: 'max(0.75rem, var(--safe-l))',
        paddingRight: 'max(0.75rem, var(--safe-r))',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Настройки тренировки"
      onClick={onClose}
    >
      <div
        className="panel-scroll flex w-full max-w-2xl flex-col overflow-y-auto rounded-3xl border border-emerald-400/35 bg-[#050c19] shadow-[0_24px_80px_rgba(0,0,0,0.9)]"
        style={{ maxHeight: 'calc(100dvh - 1.5rem - var(--safe-t) - var(--safe-b))' }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="relative shrink-0 overflow-hidden bg-gradient-to-b from-[#34d399] via-[#0f9f76] to-[#08664f] px-4 pb-3.5 pt-3">
          <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
          <div className="relative text-center">
            <div className="text-[9px] font-black uppercase tracking-[0.3em] text-emerald-100/85">Trash Manal</div>
            <h2 className="text-xl font-black uppercase tracking-wide text-white [text-shadow:0_2px_0_rgba(2,40,31,0.9)]">
              Тренировка
            </h2>
            <p className="mt-0.5 text-[10px] font-semibold text-emerald-100/75">
              Без кубков, карт и монет · локальный бой
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-xl border border-white/25 bg-[#062246]/55 text-white transition-colors hover:bg-[#062246]/85 cursor-pointer"
            aria-label="Закрыть"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" className="h-4 w-4">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="flex flex-col gap-3 p-3.5 sm:p-4">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
            {PRESETS.map((preset) => (
              <Chip key={preset.id} active={false} onClick={() => applyPreset(preset.apply)}>
                {preset.label}
              </Chip>
            ))}
            <Chip active={false} onClick={() => customPreset && setOptions(customPreset)}>
              Свой
            </Chip>
          </div>
          <button
            type="button"
            onClick={saveCurrentAsCustom}
            className="text-center text-[9px] font-bold uppercase tracking-wide text-slate-500 hover:text-cyan-200 cursor-pointer"
          >
            💾 Сохранить текущие настройки как «Свой»
          </button>

          <section className="rounded-2xl border border-slate-700/70 bg-slate-950/60 p-3">
            <div className="mb-2 text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">Время</div>
            <div className="flex flex-wrap items-center gap-1.5">
              {TRAINING_TIME_PRESETS.map((seconds) => (
                <Chip
                  key={seconds}
                  active={options.rules.timeLimit && options.rules.durationSec === seconds}
                  onClick={() => patchRules({ durationSec: seconds, timeLimit: true })}
                >
                  {seconds / 60} мин
                </Chip>
              ))}
              <NumberField
                value={options.rules.durationSec}
                min={30}
                max={3600}
                step={10}
                onChange={(value) => patchRules({ durationSec: value, timeLimit: true })}
                suffix="с"
              />
              <Chip active={!options.rules.timeLimit} onClick={() => patchRules({ timeLimit: false })}>
                ∞ Бесконечно
              </Chip>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-700/70 bg-slate-950/60 p-3">
            <div className="mb-2 text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">Победа</div>
            <div className="grid grid-cols-3 gap-1.5">
              {WinConditionOptions.map((option) => (
                <Chip
                  key={option.value}
                  active={options.rules.winCondition === option.value}
                  onClick={() => patchRules({ winCondition: option.value })}
                >
                  {option.label}
                </Chip>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-700/70 bg-slate-950/60 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">Энергия</div>
              <span className="text-[9px] font-bold text-slate-500">база {BASE_ENERGY_RATE}/с</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {TRAINING_ENERGY_MULTIPLIERS.map((mult) => {
                const rate = Math.round(BASE_ENERGY_RATE * mult * 100) / 100;
                return (
                  <Chip
                    key={mult}
                    active={Math.abs(options.rules.energyRatePerSec - rate) < 0.001}
                    onClick={() => patchRules({ energyRatePerSec: rate, infiniteEnergy: false })}
                  >
                    ×{mult}
                  </Chip>
                );
              })}
              <NumberField
                value={Math.round(options.rules.energyRatePerSec * 100) / 100}
                min={0.1}
                max={2}
                step={0.05}
                onChange={(value) => patchRules({ energyRatePerSec: value, infiniteEnergy: false })}
                suffix="/с"
              />
              <Chip active={options.rules.infiniteEnergy} onClick={() => patchRules({ infiniteEnergy: !options.rules.infiniteEnergy })}>
                ∞ энергия
              </Chip>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="flex items-center justify-between gap-1 rounded-lg border border-slate-700/80 bg-slate-950 px-2 py-1.5 text-[10px] font-bold text-slate-300">
                Старт
                <NumberField value={options.rules.startEnergy} min={0} max={10} onChange={(value) => patchRules({ startEnergy: value })} />
              </div>
              <div className="col-span-1 flex items-center gap-1.5 sm:col-span-2">
                <span className="text-[10px] font-bold text-slate-400">Максимум</span>
                {TRAINING_MAX_ENERGY_PRESETS.map((max) => (
                  <Chip key={max} active={options.rules.maxEnergy === max} onClick={() => patchRules({ maxEnergy: max })}>
                    {max}
                  </Chip>
                ))}
              </div>
              <label className="flex items-center justify-between gap-1 rounded-lg border border-slate-700/80 bg-slate-950 px-2 py-1.5 text-[10px] font-bold text-slate-300">
                ×2 энергия
                <select
                  value={options.rules.doubleEnergyAtSec === null ? 'off' : String(options.rules.doubleEnergyAtSec)}
                  onChange={(event) => {
                    const value = event.target.value;
                    patchRules({ doubleEnergyAtSec: value === 'off' ? null : Number(value) });
                  }}
                  className="bg-transparent text-[10px] font-black text-cyan-200 outline-none"
                >
                  {DoubleEnergyOptions.map((option) => (
                    <option key={option.label} value={option.value === null ? 'off' : String(option.value)} className="bg-slate-900">
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-700/70 bg-slate-950/60 p-3">
            <div className="mb-2 text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">Карты и башни</div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-2">
                <div className="text-[9px] font-bold uppercase text-slate-500">Уровень карт игрока</div>
                <div className="mt-1 flex items-center gap-1.5">
                  <Chip active={options.playerCardLevel === 'profile'} onClick={() => patch({ playerCardLevel: 'profile' })}>
                    Свои
                  </Chip>
                  <NumberField
                    value={options.playerCardLevel === 'profile' ? 1 : options.playerCardLevel}
                    min={1}
                    max={10}
                    onChange={(value) => patch({ playerCardLevel: value })}
                  />
                </div>
              </div>
              <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-2">
                <div className="text-[9px] font-bold uppercase text-slate-500">Уровень карт ИИ</div>
                <div className="mt-1 flex items-center gap-1.5">
                  <NumberField value={options.aiCardLevel} min={1} max={10} onChange={(value) => patch({ aiCardLevel: value })} />
                </div>
              </div>
              <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-2">
                <div className="text-[9px] font-bold uppercase text-slate-500">Башни игрока</div>
                <div className="mt-1 flex items-center gap-1.5">
                  <NumberField value={options.playerTowerLevel} min={1} max={10} onChange={(value) => patch({ playerTowerLevel: value })} />
                </div>
              </div>
              <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-2">
                <div className="text-[9px] font-bold uppercase text-slate-500">Башни ИИ</div>
                <div className="mt-1 flex items-center gap-1.5">
                  <NumberField value={options.aiTowerLevel} min={1} max={10} onChange={(value) => patch({ aiTowerLevel: value })} />
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <div className="flex rounded-xl border border-slate-800 bg-slate-950 p-0.5">
                {(['player', 'ai'] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => setDeckSide(side)}
                    className={`rounded-lg px-3 py-1 text-[10px] font-black uppercase cursor-pointer ${
                      deckSide === side ? 'bg-emerald-400 text-slate-950' : 'text-slate-400'
                    }`}
                  >
                    {side === 'player' ? 'Колода игрока' : 'Колода ИИ'}
                  </button>
                ))}
              </div>
              <span className={`text-[10px] font-black tabular-nums ${currentDeck.length === 8 ? 'text-emerald-300' : 'text-amber-300'}`}>
                {currentDeck.length}/8
              </span>
              <button
                type="button"
                onClick={() =>
                  setDeck(deckSide, deckSide === 'player' ? uniqueDeck(playerDeck, DEFAULT_BLUE_DECK) : randomDeck())
                }
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[9px] font-black uppercase text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                {deckSide === 'player' ? 'Текущая' : 'Случайная'}
              </button>
            </div>

            <div className="mt-2 grid grid-cols-4 gap-1.5 sm:grid-cols-6">
              {CARD_ORDER.map((id) => {
                const card = CARDS[id];
                const active = currentDeckSet.has(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => toggleCard(id)}
                    className={`relative flex flex-col items-center rounded-lg border p-1 transition-colors cursor-pointer ${
                      active
                        ? 'border-emerald-400/80 bg-emerald-950/40'
                        : 'border-slate-700/70 bg-slate-900/50 hover:border-slate-500'
                    }`}
                  >
                    <UnitRig mode="thumb" cardId={id} team="blue" className="h-8 w-8" />
                    <span className="mt-0.5 w-full truncate text-center text-[7.5px] font-bold text-slate-200">
                      {card.name}
                    </span>
                    <span className="absolute left-0.5 top-0.5 text-[7px] font-black text-amber-200">{card.cost}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-700/70 bg-slate-950/60 p-3">
            <div className="mb-2 text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">ИИ</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['normal', 'tactician'] as Difficulty[]).map((difficulty) => (
                <Chip
                  key={difficulty}
                  active={options.difficulty === difficulty}
                  onClick={() => patch({ difficulty })}
                >
                  {difficulty === 'normal' ? 'Обычный' : 'Тактик'}
                </Chip>
              ))}
              <Chip active={options.aiEnabled} onClick={() => patch({ aiEnabled: !options.aiEnabled })}>
                {options.aiEnabled ? 'ИИ вкл' : 'ИИ выкл'}
              </Chip>
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              <Toggle active={options.aiFrozen} label="Заморозить ИИ" onClick={() => patch({ aiFrozen: !options.aiFrozen })} />
              <div className="flex items-center justify-center rounded-xl border border-slate-700/70 bg-slate-900/50 px-2 text-[9px] font-semibold text-slate-500">
                Заморозка останавливает решения ИИ
              </div>
            </div>
          </section>

          <div className="sticky bottom-0 -mx-1 mt-1 flex items-center justify-between gap-2 rounded-xl border border-slate-700/70 bg-[#050c19]/98 px-2 py-2 backdrop-blur-md">
            <div className="min-w-0 text-[9px] font-bold leading-tight text-slate-500">
              <div className="truncate text-slate-300">
                {durationLabel} · {options.rules.timeLimit ? 'таймер' : 'без таймера'} ·{' '}
                {options.rules.winCondition === 'none'
                  ? 'песочница'
                  : options.rules.winCondition === 'crowns'
                    ? 'короны'
                    : 'цитадель'}
              </div>
              <div className={decksValid ? 'text-emerald-400' : 'text-amber-300'}>
                {decksValid ? 'Колоды готовы (8/8)' : 'Выберите по 8 карт для обеих колод'}
              </div>
            </div>
            <button
              type="button"
              disabled={!decksValid}
              onClick={start}
              className={`shrink-0 rounded-xl px-4 py-2.5 text-xs font-black uppercase tracking-wide transition-all ${
                decksValid
                  ? 'bg-gradient-to-r from-emerald-400 to-teal-300 text-slate-950 shadow-[0_4px_0_#065f46] hover:brightness-110 active:translate-y-[2px] cursor-pointer'
                  : 'border border-slate-700 bg-slate-900 text-slate-600 cursor-not-allowed'
              }`}
            >
              Начать
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
