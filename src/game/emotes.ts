import type { CardId } from './types';

export type EmoteKind = 'emote' | 'phrase';
export type EmoteCategory = 'standard' | 'exclusive';
export type EmoteSoundId =
  | 'fanfare'
  | 'laugh'
  | 'oops'
  | 'troll'
  | 'rage'
  | 'panic'
  | 'wow'
  | 'cool'
  | 'fire'
  | 'scheme'
  | 'threat'
  | 'dance'
  | 'phrase_luck'
  | 'phrase_gg'
  | 'phrase_oops'
  | 'phrase_wow';

export type EmoteAnimation =
  | 'emote-bounce'
  | 'emote-shake'
  | 'emote-wobble'
  | 'emote-sway'
  | 'emote-jitter'
  | 'emote-spin'
  | 'emote-float'
  | 'emote-stomp'
  | 'emote-dance';

export interface EmoteDef {
  id: string;
  name: string;
  /** Inline SVG badge shown in the corner and in the deck catalog. */
  svgIcon: string;
  soundEffect: EmoteSoundId;
  category: EmoteCategory;
  /** Existing unit whose animated rig stars in this emote. */
  unit: CardId;
  /** CSS motion class applied to the whole emote art. */
  animation: EmoteAnimation;
  /** Short exclamation drawn over the art. */
  shout: string;
  accent: string;
}

export interface EmotePhraseDef {
  id: string;
  name: string;
  text: string;
  svgIcon: string;
  soundEffect: EmoteSoundId;
  category: EmoteCategory;
}

export type EmoteItem = EmoteDef | EmotePhraseDef;

export const EMOTE_DECK_SIZE = 8;
export const EMOTE_COOLDOWN_MS = 3000;
export const EMOTE_BUBBLE_MS = 2800;
export const EMOTE_DECK_STORAGE_KEY = 'reactor_arena_emote_deck_v1';

export const EMOTE_ICONS = {
  "crown": "<svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M3 18h18l-1.6-9-4.9 3.2L12 5.5 9.5 12.2 4.6 9z\"/><rect x=\"3\" y=\"19.2\" width=\"18\" height=\"2\" rx=\"1\"/></svg>",
  "joy": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" aria-hidden=\"true\"><path d=\"M7.2 9.2c1.2-2.3 3.2-3.5 4.8-3.5s3.6 1.2 4.8 3.5\"/><path d=\"M7 14.2c1.4 2.2 3 3.3 5 3.3s3.6-1.1 5-3.3\"/><path d=\"M4.5 12.6 2.6 11M19.5 12.6l1.9-1.6\"/></svg>",
  "drop": "<svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M12 2.8c3.3 4.5 5.6 7.5 5.6 10.8A5.6 5.6 0 0 1 12 19.2a5.6 5.6 0 0 1-5.6-5.6c0-3.3 2.3-6.3 5.6-10.8Z\"/><path d=\"M9.4 12.8c.3 1.7 1.3 2.8 2.8 3.1\" stroke=\"#fff\" stroke-width=\"1.5\" stroke-linecap=\"round\" fill=\"none\" opacity=\".7\"/></svg>",
  "eye": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M2.5 12c3-4.4 5.8-6.5 9.5-6.5s6.5 2.1 9.5 6.5c-3 4.4-5.8 6.5-9.5 6.5S5.5 16.4 2.5 12Z\"/><circle cx=\"12\" cy=\"12\" r=\"2.8\" fill=\"currentColor\" stroke=\"none\"/></svg>",
  "anger": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" aria-hidden=\"true\"><path d=\"M9 3.8c.7 2.5.7 4 0 5.7M15 3.8c-.7 2.5-.7 4 0 5.7M9 20.2c.7-2.5.7-4 0-5.7M15 20.2c-.7-2.5-.7-4 0-5.7M3.8 9c2.5.7 4 .7 5.7 0M3.8 15c2.5-.7 4-.7 5.7 0M20.2 9c-2.5.7-4 .7-5.7 0M20.2 15c-2.5-.7-4-.7-5.7 0\"/></svg>",
  "alert": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.1\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 3.2 22 20H2L12 3.2Z\"/><path d=\"M12 9.2v5\"/><circle cx=\"12\" cy=\"17\" r=\"1.2\" fill=\"currentColor\" stroke=\"none\"/></svg>",
  "star": "<svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"m12 2.6 2.8 5.7 6.3.9-4.6 4.4 1.1 6.3L12 16.9l-5.6 3 1.1-6.3L2.9 9.2l6.3-.9L12 2.6Z\"/></svg>",
  "snow": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" aria-hidden=\"true\"><path d=\"M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9 4l3 3 3-3M9 20l3-3 3 3\"/></svg>",
  "flame": "<svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M12.4 2.6c1.7 3.4 5.6 5.8 5.6 10.3A6 6 0 0 1 12 21a6 6 0 0 1-6-6.1c0-2.2 1-4.1 2.8-5.7.2 1.8.8 3 1.9 3.7-.2-3.8.8-7.1 3.7-10.3Z\"/><path d=\"M12 14.2c1.2 1.2 2.2 2.3 2.2 3.8A2.2 2.2 0 0 1 12 20.2a2.2 2.2 0 0 1-2.2-2.2c0-1.5 1-2.6 2.2-3.8Z\" fill=\"#fff\" opacity=\".5\"/></svg>",
  "rune": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4L12 2.8Z\"/><path d=\"M12 7v10M8.2 9.2 12 12l3.8-2.8M8.2 14.8 12 12l3.8 2.8\"/></svg>",
  "bolt": "<svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M13.2 2.4 4.4 13.7h6.1L8.7 21.6l9.5-12.3h-6.3l1.3-6.9Z\"/></svg>",
  "music": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M9 17.5V5.2l10.5-2v12.3\"/><ellipse cx=\"6.4\" cy=\"17.6\" rx=\"2.7\" ry=\"2.3\" fill=\"currentColor\" stroke=\"none\"/><ellipse cx=\"16.9\" cy=\"15.6\" rx=\"2.7\" ry=\"2.3\" fill=\"currentColor\" stroke=\"none\"/></svg>",
  "chat": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 5.2h16v10.4H11l-4.7 3.2v-3.2H4V5.2Z\"/><path d=\"M8 9h8M8 12h5\"/></svg>"
} as const;

/**
 * Battle emotes are built on the existing animated unit rigs: each scene uses a
 * real in-game unit plus its own CSS motion, shout and SVG emotion badge.
 * Default deck = first eight; the other four are interchangeable extras.
 */
export const EMOTES: readonly EmoteDef[] = [
  {
    "id": "victory",
    "name": "Победа",
    "unit": "fighter",
    "shout": "УРА!",
    "animation": "emote-bounce",
    "soundEffect": "fanfare",
    "category": "standard",
    "accent": "#fbbf24",
    "svgIcon": "<svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M3 18h18l-1.6-9-4.9 3.2L12 5.5 9.5 12.2 4.6 9z\"/><rect x=\"3\" y=\"19.2\" width=\"18\" height=\"2\" rx=\"1\"/></svg>"
  },
  {
    "id": "laugh",
    "name": "Смех",
    "unit": "archer",
    "shout": "ХА-ХА!",
    "animation": "emote-shake",
    "soundEffect": "laugh",
    "category": "standard",
    "accent": "#a78bfa",
    "svgIcon": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" aria-hidden=\"true\"><path d=\"M7.2 9.2c1.2-2.3 3.2-3.5 4.8-3.5s3.6 1.2 4.8 3.5\"/><path d=\"M7 14.2c1.4 2.2 3 3.3 5 3.3s3.6-1.1 5-3.3\"/><path d=\"M4.5 12.6 2.6 11M19.5 12.6l1.9-1.6\"/></svg>"
  },
  {
    "id": "oops",
    "name": "Упс",
    "unit": "medic",
    "shout": "УПС!",
    "animation": "emote-wobble",
    "soundEffect": "oops",
    "category": "standard",
    "accent": "#4ade80",
    "svgIcon": "<svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M12 2.8c3.3 4.5 5.6 7.5 5.6 10.8A5.6 5.6 0 0 1 12 19.2a5.6 5.6 0 0 1-5.6-5.6c0-3.3 2.3-6.3 5.6-10.8Z\"/><path d=\"M9.4 12.8c.3 1.7 1.3 2.8 2.8 3.1\" stroke=\"#fff\" stroke-width=\"1.5\" stroke-linecap=\"round\" fill=\"none\" opacity=\".7\"/></svg>"
  },
  {
    "id": "troll",
    "name": "Троллинг",
    "unit": "stalker",
    "shout": "ХЕ-ХЕ",
    "animation": "emote-sway",
    "soundEffect": "troll",
    "category": "standard",
    "accent": "#c084fc",
    "svgIcon": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M2.5 12c3-4.4 5.8-6.5 9.5-6.5s6.5 2.1 9.5 6.5c-3 4.4-5.8 6.5-9.5 6.5S5.5 16.4 2.5 12Z\"/><circle cx=\"12\" cy=\"12\" r=\"2.8\" fill=\"currentColor\" stroke=\"none\"/></svg>"
  },
  {
    "id": "rage",
    "name": "Ярость",
    "unit": "golem",
    "shout": "ГРРР!",
    "animation": "emote-shake",
    "soundEffect": "rage",
    "category": "standard",
    "accent": "#fb7185",
    "svgIcon": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" aria-hidden=\"true\"><path d=\"M9 3.8c.7 2.5.7 4 0 5.7M15 3.8c-.7 2.5-.7 4 0 5.7M9 20.2c.7-2.5.7-4 0-5.7M15 20.2c-.7-2.5-.7-4 0-5.7M3.8 9c2.5.7 4 .7 5.7 0M3.8 15c2.5-.7 4-.7 5.7 0M20.2 9c-2.5.7-4 .7-5.7 0M20.2 15c-2.5-.7-4-.7-5.7 0\"/></svg>"
  },
  {
    "id": "panic",
    "name": "Паника",
    "unit": "imp",
    "shout": "ААА!",
    "animation": "emote-jitter",
    "soundEffect": "panic",
    "category": "standard",
    "accent": "#f59e0b",
    "svgIcon": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.1\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 3.2 22 20H2L12 3.2Z\"/><path d=\"M12 9.2v5\"/><circle cx=\"12\" cy=\"17\" r=\"1.2\" fill=\"currentColor\" stroke=\"none\"/></svg>"
  },
  {
    "id": "wow",
    "name": "Восторг",
    "unit": "valkyrie",
    "shout": "ВАУ!",
    "animation": "emote-spin",
    "soundEffect": "wow",
    "category": "standard",
    "accent": "#f472b6",
    "svgIcon": "<svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"m12 2.6 2.8 5.7 6.3.9-4.6 4.4 1.1 6.3L12 16.9l-5.6 3 1.1-6.3L2.9 9.2l6.3-.9L12 2.6Z\"/></svg>"
  },
  {
    "id": "cool",
    "name": "Холод",
    "unit": "cryomage",
    "shout": "КУЛ",
    "animation": "emote-float",
    "soundEffect": "cool",
    "category": "standard",
    "accent": "#67e8f9",
    "svgIcon": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" aria-hidden=\"true\"><path d=\"M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9 4l3 3 3-3M9 20l3-3 3 3\"/></svg>"
  },
  {
    "id": "fire",
    "name": "Огонь",
    "unit": "drake",
    "shout": "ОГОНЬ!",
    "animation": "emote-bounce",
    "soundEffect": "fire",
    "category": "standard",
    "accent": "#fb923c",
    "svgIcon": "<svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M12.4 2.6c1.7 3.4 5.6 5.8 5.6 10.3A6 6 0 0 1 12 21a6 6 0 0 1-6-6.1c0-2.2 1-4.1 2.8-5.7.2 1.8.8 3 1.9 3.7-.2-3.8.8-7.1 3.7-10.3Z\"/><path d=\"M12 14.2c1.2 1.2 2.2 2.3 2.2 3.8A2.2 2.2 0 0 1 12 20.2a2.2 2.2 0 0 1-2.2-2.2c0-1.5 1-2.6 2.2-3.8Z\" fill=\"#fff\" opacity=\".5\"/></svg>"
  },
  {
    "id": "scheme",
    "name": "Хитрость",
    "unit": "necromancer",
    "shout": "ХМ...",
    "animation": "emote-sway",
    "soundEffect": "scheme",
    "category": "standard",
    "accent": "#34d399",
    "svgIcon": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4L12 2.8Z\"/><path d=\"M12 7v10M8.2 9.2 12 12l3.8-2.8M8.2 14.8 12 12l3.8 2.8\"/></svg>"
  },
  {
    "id": "threat",
    "name": "Угроза",
    "unit": "dreadnought",
    "shout": "ГРОЗА",
    "animation": "emote-stomp",
    "soundEffect": "threat",
    "category": "standard",
    "accent": "#fbbf24",
    "svgIcon": "<svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M13.2 2.4 4.4 13.7h6.1L8.7 21.6l9.5-12.3h-6.3l1.3-6.9Z\"/></svg>"
  },
  {
    "id": "dance",
    "name": "Танец",
    "unit": "pyromancer",
    "shout": "ДЖАГА",
    "animation": "emote-dance",
    "soundEffect": "dance",
    "category": "standard",
    "accent": "#f97316",
    "svgIcon": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M9 17.5V5.2l10.5-2v12.3\"/><ellipse cx=\"6.4\" cy=\"17.6\" rx=\"2.7\" ry=\"2.3\" fill=\"currentColor\" stroke=\"none\"/><ellipse cx=\"16.9\" cy=\"15.6\" rx=\"2.7\" ry=\"2.3\" fill=\"currentColor\" stroke=\"none\"/></svg>"
  }
] as const;

/** Four quick replies shown under the 4×2 emote grid in battle. */
export const EMOTE_PHRASES: readonly EmotePhraseDef[] = [
  {
    "id": "phrase_luck",
    "name": "Удачи!",
    "text": "Удачи!",
    "svgIcon": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 5.2h16v10.4H11l-4.7 3.2v-3.2H4V5.2Z\"/><path d=\"M8 9h8M8 12h5\"/></svg>",
    "soundEffect": "phrase_luck",
    "category": "standard"
  },
  {
    "id": "phrase_gg",
    "name": "Отличная игра!",
    "text": "Отличная игра!",
    "svgIcon": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 5.2h16v10.4H11l-4.7 3.2v-3.2H4V5.2Z\"/><path d=\"M8 9h8M8 12h5\"/></svg>",
    "soundEffect": "phrase_gg",
    "category": "standard"
  },
  {
    "id": "phrase_oops",
    "name": "Упс!",
    "text": "Упс!",
    "svgIcon": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 5.2h16v10.4H11l-4.7 3.2v-3.2H4V5.2Z\"/><path d=\"M8 9h8M8 12h5\"/></svg>",
    "soundEffect": "phrase_oops",
    "category": "standard"
  },
  {
    "id": "phrase_wow",
    "name": "Вау!",
    "text": "Вау!",
    "svgIcon": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 5.2h16v10.4H11l-4.7 3.2v-3.2H4V5.2Z\"/><path d=\"M8 9h8M8 12h5\"/></svg>",
    "soundEffect": "phrase_wow",
    "category": "standard"
  }
] as const;

export const DEFAULT_EMOTE_DECK: readonly string[] = ["victory","laugh","oops","troll","rage","panic","wow","cool"] as const;

const EMOTE_BY_ID = new Map<string, EmoteDef>(EMOTES.map((emote) => [emote.id, emote]));
const PHRASE_BY_ID = new Map<string, EmotePhraseDef>(EMOTE_PHRASES.map((phrase) => [phrase.id, phrase]));

export function getEmoteDef(id: string): EmoteDef | undefined {
  return EMOTE_BY_ID.get(id);
}

export function getEmotePhrase(id: string): EmotePhraseDef | undefined {
  return PHRASE_BY_ID.get(id);
}

export function getEmoteItem(kind: EmoteKind, id: string): EmoteItem | undefined {
  return kind === 'phrase' ? PHRASE_BY_ID.get(id) : EMOTE_BY_ID.get(id);
}

export function isValidEmotePayload(kind: unknown, id: unknown): boolean {
  if (kind !== 'emote' && kind !== 'phrase') return false;
  if (typeof id !== 'string' || id.length === 0 || id.length > 48) return false;
  return kind === 'phrase' ? PHRASE_BY_ID.has(id) : EMOTE_BY_ID.has(id);
}

/** Force any stored deck into the canonical 8-slot shape: known, unique, default-filled. */
export function normalizeEmoteDeck(value: unknown): string[] {
  const picked: string[] = [];
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (typeof entry === 'string' && EMOTE_BY_ID.has(entry) && !picked.includes(entry)) {
        picked.push(entry);
      }
    }
  }
  for (const fallback of DEFAULT_EMOTE_DECK) {
    if (picked.length >= EMOTE_DECK_SIZE) break;
    if (!picked.includes(fallback)) picked.push(fallback);
  }
  return picked.slice(0, EMOTE_DECK_SIZE);
}

export function loadEmoteDeck(): string[] {
  try {
    const raw = localStorage.getItem(EMOTE_DECK_STORAGE_KEY);
    if (!raw) return normalizeEmoteDeck(DEFAULT_EMOTE_DECK);
    return normalizeEmoteDeck(JSON.parse(raw));
  } catch {
    return normalizeEmoteDeck(DEFAULT_EMOTE_DECK);
  }
}

export function saveEmoteDeck(ids: readonly string[]): string[] {
  const normalized = normalizeEmoteDeck(ids);
  try {
    localStorage.setItem(EMOTE_DECK_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // storage may be unavailable in private mode
  }
  return normalized;
}
