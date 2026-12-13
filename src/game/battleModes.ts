export type BattleModeId = 'ranked' | 'local2p' | 'training' | 'duo';

export interface BattleModeInfo {
  id: BattleModeId;
  title: string;
  subtitle: string;
  icon: string;
  accent: string;
  available: boolean;
  tag: string;
  cta: string;
  hint: string;
}

/**
 * The complete mode catalogue shown by the battle-mode picker.
 *
 * Only `ranked` and `local2p` are playable today. Training and 2v2 are
 * intentionally selectable placeholders so the shell is ready for their
 * gameplay implementation.
 */
export const BATTLE_MODES: readonly BattleModeInfo[] = [
  {
    id: 'ranked',
    title: 'Рейтинг 1×1',
    subtitle: 'Подбор живого соперника, иначе — бой против ИИ',
    icon: '⚔️',
    accent: '#22d3ee',
    available: true,
    tag: 'Сейчас',
    cta: 'В бой',
    hint: 'Найдём живого игрока в сети, иначе — бой против ИИ',
  },
  {
    id: 'local2p',
    title: '2 игрока',
    subtitle: 'Дружеская дуэль за одним экраном',
    icon: '🎮',
    accent: '#fb7185',
    available: true,
    tag: 'Сейчас',
    cta: '2 игрока',
    hint: 'Один экран, два игрока: верхний управляет красными, нижний — синими',
  },
  {
    id: 'training',
    title: 'Тренировка',
    subtitle: 'Спокойный бой против ИИ без рейтинга',
    icon: '🎯',
    accent: '#34d399',
    available: true,
    tag: 'Сейчас',
    cta: 'Тренировка',
    hint: 'Гибкие правила, уровни, колоды и ИИ · без кубков и наград',
  },
  {
    id: 'duo',
    title: '2 на 2',
    subtitle: 'Командный бой четырёх игроков',
    icon: '👥',
    accent: '#c084fc',
    available: true,
    tag: 'Сейчас',
    cta: '2 на 2',
    hint: 'Отдельная очередь 2×2 · без рейтинга · добор ботами',
  },
];

const STORAGE_KEY = 'reactor_arena_battle_mode_v1';

export function getBattleMode(id: BattleModeId): BattleModeInfo {
  return BATTLE_MODES.find((mode) => mode.id === id) ?? BATTLE_MODES[0];
}

export function loadBattleMode(): BattleModeId {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw && BATTLE_MODES.some((mode) => mode.id === raw)) return raw as BattleModeId;
  } catch {
    // storage may be unavailable in private mode
  }
  return 'ranked';
}

export function saveBattleMode(id: BattleModeId): void {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // storage may be unavailable in private mode
  }
}
