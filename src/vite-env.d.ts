/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the match server, e.g. https://arena.example.com (no trailing slash). */
  readonly VITE_API_BASE?: string;
  /** WebSocket endpoint, e.g. wss://arena.example.com/ws. */
  readonly VITE_WS_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window {
  /** Optional runtime override injected into the built index.html. */
  __ARENA_CONFIG__?: { apiBase?: string; wsUrl?: string };
}
