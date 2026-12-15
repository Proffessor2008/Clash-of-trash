import React, { useState } from 'react';
import {
  DEFAULT_EMOTE_DECK,
  EMOTE_DECK_SIZE,
  EMOTES,
  EMOTE_PHRASES,
  getEmoteDef,
  loadEmoteDeck,
  saveEmoteDeck,
} from '../game/emotes';
import { EmoteArt } from './EmoteArt';

/**
 * Emote deck sub-tab inside the Decks screen.
 * 8 battle slots + catalog of available stickers (click-to-swap and drag-and-drop)
 * + four fixed quick phrases. Saved to localStorage immediately on every change.
 */
export const EmoteDeckEditor: React.FC = () => {
  const [deck, setDeck] = useState<string[]>(() => loadEmoteDeck());
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [pendingCatalogId, setPendingCatalogId] = useState<string | null>(null);
  const [dragSlot, setDragSlot] = useState<number | null>(null);
  const [dragCatalogId, setDragCatalogId] = useState<string | null>(null);
  const [dropSlot, setDropSlot] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const commit = (next: string[], message: string | null = null) => {
    const saved = saveEmoteDeck(next);
    setDeck(saved);
    setSelectedSlot(null);
    setPendingCatalogId(null);
    setDragSlot(null);
    setDragCatalogId(null);
    setDropSlot(null);
    setNotice(message);
  };

  const placeEmote = (id: string, slot: number) => {
    const def = getEmoteDef(id);
    if (!def) return;
    const next = [...deck];
    while (next.length < EMOTE_DECK_SIZE) next.push('');
    const existing = next.indexOf(id);
    if (existing >= 0 && existing !== slot) {
      next[existing] = next[slot] ?? '';
    }
    next[slot] = id;
    commit(next, `«${def.name}» установлена в слот ${slot + 1}`);
  };

  const swapSlots = (a: number, b: number) => {
    if (a === b) {
      setSelectedSlot(null);
      return;
    }
    const next = [...deck];
    while (next.length < EMOTE_DECK_SIZE) next.push('');
    [next[a], next[b]] = [next[b] ?? '', next[a] ?? ''];
    commit(next, `Слоты ${a + 1} и ${b + 1} поменялись местами`);
  };

  const clickSlot = (index: number) => {
    if (pendingCatalogId) {
      placeEmote(pendingCatalogId, index);
      return;
    }
    if (selectedSlot === null) {
      setSelectedSlot(index);
      setNotice(
        deck[index]
          ? `Слот ${index + 1} выбран — выберите эмоцию или другой слот для обмена`
          : `Слот ${index + 1} выбран — выберите эмоцию из коллекции`
      );
      return;
    }
    if (selectedSlot === index) {
      setSelectedSlot(null);
      setNotice(null);
      return;
    }
    swapSlots(selectedSlot, index);
  };

  const clickCatalog = (id: string) => {
    const def = getEmoteDef(id);
    if (!def) return;
    if (selectedSlot !== null) {
      placeEmote(id, selectedSlot);
      return;
    }
    if (pendingCatalogId === id) {
      setPendingCatalogId(null);
      setNotice(null);
      return;
    }
    const existing = deck.indexOf(id);
    if (existing >= 0) {
      setPendingCatalogId(null);
      setSelectedSlot(existing);
      setNotice(`«${def.name}» уже в слоте ${existing + 1} — выберите другой слот для обмена`);
      return;
    }
    setSelectedSlot(null);
    setPendingCatalogId(id);
    setNotice(`Выберите слот для «${def.name}»`);
  };

  const resetDeck = () => {
    commit([...DEFAULT_EMOTE_DECK], 'Колода эмоций сброшена к базовой');
  };

  const hint =
    notice ??
    (pendingCatalogId
      ? `Выберите слот для «${getEmoteDef(pendingCatalogId)?.name ?? ''}»`
      : selectedSlot !== null
        ? `Слот ${selectedSlot + 1} выбран — выберите эмоцию или другой слот для обмена`
        : 'Нажмите слот или эмоцию, чтобы выбрать; перетаскивайте для перестановки');
  const hintTone = pendingCatalogId
    ? 'border-fuchsia-400/45 bg-fuchsia-500/10 text-fuchsia-100'
    : selectedSlot !== null
      ? 'border-amber-300/40 bg-amber-400/10 text-amber-100'
      : 'border-slate-700/70 bg-slate-950/50 text-slate-400';

  return (
    <div className="panel-scroll flex-1 min-h-0 overflow-y-auto" data-emote-editor>
      <div className="mx-auto w-full max-w-5xl p-2 sm:p-4">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
              Боевая колода эмоций · {EMOTE_DECK_SIZE} слотов
            </div>
            <div className="text-[9px] font-semibold text-slate-500">
              Эти эмодзи появятся в бою в порядке слотов
            </div>
          </div>
          <button
            type="button"
            onClick={resetDeck}
            className="shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[9px] font-black uppercase tracking-wide text-slate-300 transition-colors hover:border-slate-500 hover:text-white cursor-pointer"
          >
            Сбросить
          </button>
        </div>

        <div
          className={`mb-2 flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-[9px] font-bold ${hintTone}`}
          data-emote-hint
          aria-live="polite"
        >
          <span className="min-w-0 truncate">{hint}</span>
          <span className="shrink-0 text-[8px] font-black uppercase tracking-wider text-slate-500">
            {deck.length}/{EMOTE_DECK_SIZE}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5 sm:gap-2" data-emote-slots>
          {Array.from({ length: EMOTE_DECK_SIZE }).map((_, index) => {
            const id = deck[index];
            const def = id ? getEmoteDef(id) : undefined;
            const selected = selectedSlot === index;
            const isDrop = dropSlot === index;
            const awaiting = pendingCatalogId !== null && !def;
            return (
              <div
                key={index}
                role="button"
                tabIndex={0}
                data-emote-slot={index}
                data-emote-slot-id={def?.id ?? ''}
                draggable={Boolean(def)}
                aria-label={
                  def
                    ? `Слот ${index + 1}: ${def.name}. Нажмите, чтобы выбрать`
                    : `Слот ${index + 1} пуст. Нажмите, чтобы выбрать`
                }
                onClick={() => clickSlot(index)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    clickSlot(index);
                  }
                }}
                onDragStart={(e) => {
                  if (!def) return;
                  setDragSlot(index);
                  setDragCatalogId(null);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', def.id);
                }}
                onDragEnd={() => {
                  setDragSlot(null);
                  setDropSlot(null);
                }}
                onDragOver={(e) => {
                  if (dragSlot === null && dragCatalogId === null) return;
                  e.preventDefault();
                  setDropSlot(index);
                }}
                onDragLeave={() => setDropSlot((prev) => (prev === index ? null : prev))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropSlot(null);
                  if (dragCatalogId) placeEmote(dragCatalogId, index);
                  else if (dragSlot !== null) swapSlots(dragSlot, index);
                }}
                className={`relative flex h-[86px] flex-col items-center justify-center rounded-xl border-2 transition-all select-none cursor-pointer sm:h-[104px] ${
                  isDrop
                    ? 'border-fuchsia-400 bg-fuchsia-500/20 scale-[1.02]'
                    : selected
                      ? 'border-amber-300 bg-amber-400/10 shadow-[0_0_16px_rgba(251,191,36,0.28)]'
                      : awaiting
                        ? 'border-dashed border-fuchsia-400/70 bg-fuchsia-500/8'
                        : def
                          ? 'border-cyan-400/45 bg-slate-950/70 hover:border-cyan-300/80'
                          : 'border-dashed border-slate-600/70 bg-slate-950/45 hover:border-slate-400'
                }`}
                style={
                  def
                    ? {
                        backgroundImage: `radial-gradient(circle at 50% 38%, ${def.accent}1f, transparent 74%)`,
                      }
                    : undefined
                }
              >
                <span className="absolute left-1 top-1 flex h-4 min-w-4 items-center justify-center rounded bg-slate-950/90 px-1 text-[7px] font-black tabular-nums text-slate-400 border border-slate-700/70">
                  {index + 1}
                </span>
                {def ? (
                  <>
                    <span className="absolute right-1 top-1 text-[9px] leading-none text-slate-600" aria-hidden="true">
                      ⋮⋮
                    </span>
                    <span className="relative block h-14 w-14 overflow-hidden rounded-lg sm:h-16 sm:w-16">
                      <EmoteArt emote={def} />
                    </span>
                    <span className="mt-0.5 w-full truncate px-1 text-center text-[9px] font-extrabold leading-tight text-slate-100">
                      {def.name}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-2xl font-thin leading-none text-slate-500">+</span>
                    <span className="mt-0.5 text-[8px] font-black uppercase tracking-wide text-slate-500">
                      Слот {index + 1}
                    </span>
                  </>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex items-end justify-between gap-2">
          <div>
            <div className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
              Коллекция эмоций · {EMOTES.length}
            </div>
            <div className="text-[9px] font-semibold text-slate-500">
              Выберите слот, затем эмоцию — или перетащите её в слот
            </div>
          </div>
          <span className="shrink-0 text-[8px] font-black uppercase tracking-wider text-slate-500">
            В колоде {deck.length}/{EMOTE_DECK_SIZE}
          </span>
        </div>

        <div className="mt-1.5 grid grid-cols-4 gap-1.5 sm:grid-cols-6 sm:gap-2" data-emote-catalog-grid>
          {EMOTES.map((emote) => {
            const inDeck = deck.includes(emote.id);
            const selectedHere = selectedSlot !== null && deck[selectedSlot] === emote.id;
            const pending = pendingCatalogId === emote.id;
            return (
              <button
                key={emote.id}
                type="button"
                data-emote-catalog={emote.id}
                draggable
                onClick={() => clickCatalog(emote.id)}
                onDragStart={(e) => {
                  setDragCatalogId(emote.id);
                  setDragSlot(null);
                  e.dataTransfer.effectAllowed = 'copy';
                  e.dataTransfer.setData('text/plain', emote.id);
                }}
                onDragEnd={() => {
                  setDragCatalogId(null);
                  setDropSlot(null);
                }}
                title={`${emote.name} — ${emote.shout}`}
                className={`relative flex flex-col items-center gap-0.5 rounded-xl border-2 p-1 transition-all cursor-pointer ${
                  pending
                    ? 'border-fuchsia-400 bg-fuchsia-500/15 -translate-y-0.5'
                    : selectedHere
                      ? 'border-amber-300 bg-amber-400/10'
                      : inDeck
                        ? 'border-cyan-400/45 bg-cyan-950/25'
                        : 'border-slate-700/80 bg-slate-950/60 hover:border-slate-500 hover:-translate-y-0.5'
                }`}
                style={{
                  backgroundImage: `radial-gradient(circle at 50% 34%, ${emote.accent}1c, transparent 74%)`,
                }}
              >
                <span className="relative block h-12 w-12 overflow-hidden rounded-lg bg-slate-950/60">
                  <EmoteArt emote={emote} showShout={false} />
                </span>
                <span className="w-full truncate text-center text-[8px] font-extrabold leading-tight text-slate-200">
                  {emote.name}
                </span>
                {inDeck && (
                  <span className="absolute right-1 top-1 rounded border border-cyan-400/40 bg-slate-950/88 px-1 text-[6.5px] font-black uppercase text-cyan-200">
                    <span className="hidden sm:inline">В колоде</span>
                    <span className="sm:hidden">✓</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-3 rounded-2xl border border-slate-700/70 bg-slate-950/55 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
                Быстрые фразы · {EMOTE_PHRASES.length}
              </div>
              <div className="text-[9px] font-semibold text-slate-500">
                Всегда доступны в бою под сеткой эмодзи
              </div>
            </div>
            <span className="shrink-0 text-[8px] font-black uppercase tracking-wider text-slate-500">
              {EMOTE_PHRASES.length}/4
            </span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {EMOTE_PHRASES.map((phrase) => (
              <div
                key={phrase.id}
                data-emote-phrase={phrase.id}
                className="flex min-w-0 items-center gap-1.5 rounded-xl border border-cyan-400/20 bg-slate-900/70 px-2 py-1.5"
              >
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 p-1 text-cyan-300 [&_svg]:h-full [&_svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: phrase.svgIcon }}
                  aria-hidden="true"
                />
                <span className="truncate text-[10px] font-extrabold text-slate-100">{phrase.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
