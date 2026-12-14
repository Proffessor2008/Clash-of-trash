export type FriendlyMode = 'standard' | 'draft' | 'megadraft';

export interface FriendlyModeDef {
  id: FriendlyMode;
  name: string;
  short: string;
  description: string;
  icon: string;
  accent: string;
}

export const FRIENDLY_MODES: FriendlyModeDef[] = [
  {
    id: 'standard',
    name: 'Обычный бой',
    short: 'Классика',
    description: 'Ваша колода против колоды друга. Турнирный стандарт: карты и башни не выше 3-го уровня.',
    icon: '⚔️',
    accent: '#38bdf8',
  },
  {
    id: 'draft',
    name: 'Обычный драфт',
    short: 'Draft',
    description: '4 скрытые пары. Выбирайте одну карту — вторая уходит сопернику. Полный состав колод раскрывается в бою.',
    icon: '🎴',
    accent: '#e879f9',
  },
  {
    id: 'megadraft',
    name: 'Мегавыбор',
    short: 'Mega Draft',
    description: 'Общий открытый пул. Змейка 1–2–2–2–2–2–2–2–1: собирайте колоду, читая пики соперника.',
    icon: '🧠',
    accent: '#fbbf24',
  },
];

export function getFriendlyMode(id: string | null | undefined): FriendlyModeDef {
  return FRIENDLY_MODES.find((mode) => mode.id === id) ?? FRIENDLY_MODES[0];
}

export function isFriendlyMode(value: unknown): value is FriendlyMode {
  return value === 'standard' || value === 'draft' || value === 'megadraft';
}
