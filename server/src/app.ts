import { createServer, type Server } from 'node:http';
import { verifyToken } from './auth';
import { registerApi } from './api';
import type { ServerConfig } from './config';
import { Hub } from './hub';
import { createStore, type DataStore } from './store';
import { Router } from './http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';

export interface AppHandle {
  server: Server;
  store: DataStore;
  hub: Hub;
  listen(): Promise<number>;
  close(): Promise<void>;
}

export async function createApp(config: ServerConfig, storeOverride?: DataStore): Promise<AppHandle> {
  if (config.dbPath !== ':memory:') {
    mkdirSync(dirname(config.dbPath), { recursive: true });
  }

  const { store, close: closeStore } = storeOverride
    ? { store: storeOverride, close: () => storeOverride.close() }
    : await createStore(config);
  const server = createServer();
  const router = new Router();
  const hub = new Hub(store, config);

  const staticRoot = resolve(config.staticDir);
  const hasStatic = existsSync(join(staticRoot, 'index.html'));
  const MIME: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.json': 'application/json; charset=utf-8',
    '.woff2': 'font/woff2',
  };

  registerApi(router, store, config, hub);

  const resolveUser = (req: import('node:http').IncomingMessage): number | null => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) return null;
    return verifyToken(header.slice(7).trim(), config.authSecret, config.now());
  };

  server.on('request', (req, res) => {
    const requestUrl = new URL(req.url ?? '/', 'http://localhost');
    if (req.method === 'GET' && hasStatic && !requestUrl.pathname.startsWith('/api')) {
      const requested = join(staticRoot, decodeURIComponent(requestUrl.pathname));
      const safePath = requested.startsWith(staticRoot) ? requested : staticRoot;
      const filePath =
        existsSync(safePath) && !statSync(safePath).isDirectory() ? safePath : join(staticRoot, 'index.html');
      const body = readFileSync(filePath);
      res.writeHead(200, {
        'content-type': MIME[extname(filePath)] ?? 'application/octet-stream',
        'cache-control': 'no-cache',
      });
      res.end(body);
      return;
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'content-type, authorization',
        'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      });
      res.end();
      return;
    }
    res.setHeader('access-control-allow-origin', '*');
    void router.handle(req, res, resolveUser);
  });

  hub.attach(server);

  return {
    server,
    store,
    hub,
    listen: () =>
      new Promise<number>((resolve, reject) => {
        server.once('error', reject);
        server.listen(config.port, config.host, () => {
          const address = server.address();
          resolve(typeof address === 'object' && address ? address.port : config.port);
        });
      }),
    close: () =>
      new Promise<void>((resolve) => {
        hub.close();
        server.close(() => {
          void closeStore().finally(() => resolve());
        });
      }),
  };
}
