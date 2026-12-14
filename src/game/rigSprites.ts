import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { UnitRig } from '../components/UnitRig';
import { CARD_ORDER } from './constants';
import type { CardId, Team } from './types';

/**
 * Rasterised SVG rigs for the canvas battlefield.
 *
 * The deck previews and the arena must show the same model, so the battlefield
 * draws the very same UnitRig markup: it is rendered into a hidden node, read
 * back as SVG, cached as an <img> and blitted with drawImage.
 */
const cache = new Map<string, HTMLImageElement>();
const keyOf = (cardId: CardId, team: Team): string => `${cardId}:${team}`;

/** Per-card size tweak so every silhouette sits naturally on its radius. */
export const SPRITE_SCALE: Partial<Record<CardId, number>> = {
  fighter: 1.14,
  archer: 1.14,
  bulwark: 1.1,
  valkyrie: 1.12,
  stalker: 1.14,
  cryomage: 1.12,
  sniper: 1.12,
  mortar: 1.1,
  medic: 1.12,
  interceptor: 1.1,
  imp: 1.12,
  swarm: 1.5,
  golem: 1.0,
  golemite: 0.92,
  leviathan: 0.98,
  dreadnought: 1.02,
  colossus: 1.05,
  drill: 1.08,
  reactor: 1.0,
  pylon: 1.0,
  crossbow: 1.0,
  orb: 1.05,
  frost: 1.05,
  log: 1.0,
  haste: 1.0,
  flak: 1.0,
  glitch: 1.0,
  shards: 1.278,
  wasps: 1.32,
  raider: 1.12,
  duelist: 1.12,
  pyromancer: 1.06,
  necromancer: 1.155,
  drake: 1.15,
  inferno: 2.4,
  rocket: 1.0,
  desant: 1.0,
  fang: 2.0,
  crater: 2.2,
  stormtroopers: 1.78,
  ram: 1.8,
  icebreaker: 1.47,
};

let host: HTMLDivElement | null = null;
let started = false;

function renderRigSvg(cardId: CardId, team: Team): string {
  if (!host) return '';
  const container = document.createElement('div');
  host.appendChild(container);
  const root = createRoot(container);
  flushSync(() => {
    root.render(createElement(UnitRig, { cardId, mode: 'sprite', state: 'idle', team }));
  });
  const svg = container.querySelector('svg');
  const markup = svg ? svg.outerHTML : '';
  root.unmount();
  container.remove();
  if (!markup) return '';
  // The data URI needs an explicit namespace and a raster size for crisp downscaling.
  return markup
    .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" ')
    // Drop the baked floor shadow: it rotates with air units and would sit beside them.
    .replace(/<ellipse[^>]*fill="#020617"[^>]*\/>/g, '');
}

/** Ready sprite for drawImage, or null while the cache is still warming up. */
export function getRigSprite(cardId: CardId, team: Team): HTMLImageElement | null {
  return cache.get(keyOf(cardId, team)) ?? null;
}

/** Build every rig in small slices so the first frame of the battle stays smooth. */
export function initRigSprites(): void {
  if (started || typeof document === 'undefined') return;
  started = true;
  host = document.createElement('div');
  host.style.cssText =
    'position:fixed;left:-9999px;top:0;width:320px;height:320px;overflow:hidden;pointer-events:none;opacity:0;';
  document.body.appendChild(host);

  let index = 0;
  const step = () => {
    const startedAt = performance.now();
    while (index < CARD_ORDER.length && performance.now() - startedAt < 10) {
      const cardId = CARD_ORDER[index++];
      for (const team of ['blue', 'red'] as const) {
        try {
          const svg = renderRigSvg(cardId, team);
          if (!svg) continue;
          const img = new Image();
          img.decoding = 'async';
          const key = keyOf(cardId, team);
          img.onload = () => cache.set(key, img);
          img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        } catch {
          // A broken rig must never break the battle; the canvas fallback stays.
        }
      }
    }
    if (index < CARD_ORDER.length) {
      window.setTimeout(step, 24);
    } else {
      host?.remove();
      host = null;
    }
  };
  window.setTimeout(step, 80);
}
