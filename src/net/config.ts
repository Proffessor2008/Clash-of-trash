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

/** Capacitor injects window.Capacitor before page scripts run. */
function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  try {
    if (cap?.isNativePlatform?.()) return true;
  } catch {
    // ignore bridge errors and use the location fallback
  }
  // Capacitor Android serves the bundle from https://localhost.
  return window.location.hostname === 'localhost' && window.location.protocol === 'https:';
}

/** Bundled Android/iOS builds talk to the production server explicitly. */
const NATIVE_API_BASE = 'https://clash-of-trash.onrender.com';
const NATIVE_WS_URL = 'wss://clash-of-trash.onrender.com/ws';

export const ONLINE_API_BASE = (
  runtime?.apiBase ?? buildApiBase ?? (isNativeApp() ? NATIVE_API_BASE : '')
).replace(/\/+$/, '');

export function onlineSocketUrl(): string {
  const explicit = (runtime?.wsUrl ?? buildWsUrl).trim();
  if (explicit) return explicit;
  if (isNativeApp()) return NATIVE_WS_URL;
  if (typeof window === 'undefined') return 'ws://127.0.0.1:8787/ws';
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}
