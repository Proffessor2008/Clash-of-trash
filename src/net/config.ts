/**
 * Where the client looks for the match server.
 *
 * Priority:
 *   1. window.__ARENA_CONFIG__ — runtime override, editable in the built index.html;
 *   2. VITE_API_BASE / VITE_WS_URL — baked in at build time;
 *   3. same origin — when the Node server also serves the client.
 */

function runtimeConfig(): Window['__ARENA_CONFIG__'] {
  return typeof window !== 'undefined' ? window.__ARENA_CONFIG__ : undefined;
}

const runtime = runtimeConfig();
const buildApiBase = (import.meta.env?.VITE_API_BASE ?? '').trim();
const buildWsUrl = (import.meta.env?.VITE_WS_URL ?? '').trim();

export const ONLINE_API_BASE = (runtime?.apiBase ?? buildApiBase).replace(/\/+$/, '');

export function onlineSocketUrl(): string {
  const explicit = (runtime?.wsUrl ?? buildWsUrl).trim();
  if (explicit) return explicit;
  if (typeof window === 'undefined') return 'ws://127.0.0.1:8787/ws';
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}
