import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { gzipSync } from 'node:zlib';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  statSync,
} from 'node:fs';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { verifyToken } from './auth';
import { registerApi } from './api';
import { registerAdmin } from './admin';
import type { ServerConfig } from './config';
import { Hub } from './hub';
import { createStore, type DataStore } from './store';
import { Router, json } from './http';
import { RateLimiter, clientIp } from './rateLimit';
import { getTokenVersion } from './sessionVersion';
import { createMailerFromConfig, describeMailProvider, smtpHostFor, type Mailer } from './mailer';

export interface AppHandle {
  server: Server;
  store: DataStore;
  hub: Hub;
  listen(): Promise<number>;
  close(): Promise<void>;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

/** Only the files that are actually part of the built client may be served. */
function isAllowedStatic(relativePath: string): boolean {
  const posix = relativePath.split(sep).join('/');
  if (posix === 'index.html' || posix === 'admin.html' || posix === 'manifest.json' || posix === 'sw.js') return true;
  if (posix === '.well-known/assetlinks.json') return true;
  return /^(icons|assets)\/[A-Za-z0-9._-]+$/.test(posix);
}

function inlineHashes(markup: string): { scripts: string[]; styles: string[] } {
  const digest = (value: string): string =>
    `'sha256-${createHash('sha256').update(value, 'utf8').digest('base64')}'`;
  const scripts: string[] = [];
  const styles: string[] = [];
  for (const match of markup.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!/\bsrc\s*=/i.test(match[1]) && match[2].length > 0) scripts.push(digest(match[2]));
  }
  for (const match of markup.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    if (match[1].length > 0) styles.push(digest(match[1]));
  }
  return { scripts, styles };
}

function buildCsp(markup: string): string | null {
  const { scripts, styles } = inlineHashes(markup);
  if (scripts.length === 0 && styles.length === 0) return null;
  return [
    "default-src 'self'",
    `script-src 'self' ${scripts.join(' ')}`.trim(),
    `style-src 'self' ${styles.join(' ')}`.trim(),
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'self' data: blob:",
    "connect-src 'self' ws: wss: https: http:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export interface AppOptions {
  /** Override mail delivery (tests). Pass null to disable sending. */
  mailer?: Mailer | null;
}

export async function createApp(
  config: ServerConfig,
  storeOverride?: DataStore,
  options: AppOptions = {}
): Promise<AppHandle> {
  if (config.dbPath !== ':memory:') {
    mkdirSync(dirname(config.dbPath), { recursive: true });
  }

  const { store, close: closeStore } = storeOverride
    ? { store: storeOverride, close: () => storeOverride.close() }
    : await createStore(config);
  const server = createServer();
  // Bound slowloris-style attacks: small JSON bodies and no large uploads mean
  // these limits are far above any legitimate request.
  server.requestTimeout = 15_000;
  server.headersTimeout = 10_000;
  server.keepAliveTimeout = 15_000;
  server.maxHeadersCount = 100;
  const router = new Router();
  const mailer: Mailer | null =
    options.mailer !== undefined ? options.mailer : createMailerFromConfig(config);
  if (config.emailVerificationEnabled) {
    const provider = describeMailProvider(config);
    if (provider !== 'brevo' && provider !== 'notisend' && process.env.RENDER === 'true') {
      console.warn('[arena] Render blocks outbound SMTP; set NOTISEND_API_KEY (or BREVO_API_KEY) to deliver mail');
    }
    if (!mailer) {
      console.warn('[arena] email verification is enabled, but no mail provider is configured (GMAIL_USER/GMAIL_PASS or BREVO_API_KEY)');
    } else if (provider === 'notisend') {
      console.log('[arena] mail provider: NotiSend HTTP');
    } else if (provider === 'yandex') {
      console.log('[arena] mail provider: Yandex SMTP smtp.yandex.ru:465 secure=true');
    } else if (provider === 'smtp') {
      const host = config.smtpHost?.trim() || smtpHostFor(config.gmailUser ?? '');
      console.log(`[arena] mail provider: SMTP ${host}:${config.smtpPort} secure=${config.smtpSecure}`);
    } else {
      console.log('[arena] mail provider: Brevo HTTP');
    }
  }
  const hub = new Hub(store, config);
  const apiLimiter = new RateLimiter(config.now);

  const staticRoot = resolve(config.staticDir);
  const hasStatic = existsSync(join(staticRoot, 'index.html'));
  const realStaticRoot = hasStatic ? realpathSync(staticRoot) : staticRoot;
  const indexHtmlPath = join(staticRoot, 'index.html');
  interface CachedAsset {
    body: Buffer;
    gzip: Buffer;
    etag: string;
    contentType: string;
  }
  const cachedAssets = new Map<string, CachedAsset>();
  const cacheAsset = (relPath: string): void => {
    const full = join(staticRoot, relPath);
    if (!existsSync(full)) return;
    try {
      const body = readFileSync(full);
      cachedAssets.set(relPath.split(sep).join('/'), {
        body,
        gzip: gzipSync(body, { level: 9 }),
        etag: createHash('sha256').update(body).digest('base64url').slice(0, 27),
        contentType: MIME[extname(full)] ?? 'application/octet-stream',
      });
    } catch {
      // an unreadable optional asset is served as a normal 404/fallback
    }
  };
  let csp: string | null = null;
  if (hasStatic) {
    cacheAsset('index.html');
    cacheAsset('admin.html');
    cacheAsset('manifest.json');
    cacheAsset('sw.js');
    cacheAsset('.well-known/assetlinks.json');
    const indexMarkup = cachedAssets.get('index.html')?.body.toString('utf8') ?? '';
    const adminMarkup = cachedAssets.get('admin.html')?.body.toString('utf8') ?? '';
    if (indexMarkup || adminMarkup) csp = buildCsp(indexMarkup + '\n' + adminMarkup);
  }

  registerApi(router, store, config, hub, mailer);
  registerAdmin(router, store, config, hub);

  const resolveUser = async (req: IncomingMessage): Promise<number | null> => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) return null;
    const claims = verifyToken(header.slice(7).trim(), config.authSecret, config.now());
    if (!claims) return null;
    const version = await getTokenVersion(store, claims.userId);
    return claims.tokenVersion === version ? claims.userId : null;
  };

  const corsOrigin = (req: IncomingMessage): string | null => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : null;
    if (!origin) return null;
    if (config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) return origin;
    return null;
  };

  const applyCommonHeaders = (req: IncomingMessage, res: ServerResponse): void => {
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('x-frame-options', 'DENY');
    res.setHeader('referrer-policy', 'strict-origin-when-cross-origin');
    res.setHeader('permissions-policy', 'camera=(), microphone=(), geolocation=()');
    if (csp) res.setHeader('content-security-policy', csp);
    const forwardedProto = req.headers['x-forwarded-proto'];
    if ((typeof forwardedProto === 'string' && forwardedProto.split(',')[0].trim() === 'https') || 'encrypted' in req.socket) {
      res.setHeader('strict-transport-security', 'max-age=31536000; includeSubDomains');
    }
    const origin = corsOrigin(req);
    if (origin) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'Origin');
      res.setHeader('access-control-allow-headers', 'content-type, authorization, x-admin-key');
      res.setHeader('access-control-allow-methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
  };

  const sendPlain = (res: ServerResponse, status: number, text: string): void => {
    if (res.writableEnded || res.destroyed) return;
    res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    res.end(text);
  };

  const serveStatic = (req: IncomingMessage, res: ServerResponse, requestUrl: URL): void => {
    if (req.method !== 'GET') {
      sendPlain(res, 404, 'Not found');
      return;
    }
    let decoded: string;
    try {
      decoded = decodeURIComponent(requestUrl.pathname);
    } catch {
      sendPlain(res, 400, 'Bad request');
      return;
    }

    const requested = resolve(staticRoot, '.' + decoded);
    const rel = relative(staticRoot, requested);
    const inside =
      rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));

    let filePath: string | null = null;
    if (inside) {
      try {
        const stat = statSync(requested);
        if (stat.isFile()) {
          const real = realpathSync(requested);
          const realRel = relative(realStaticRoot, real);
          const realInside = realRel === '' || (realRel !== '..' && !realRel.startsWith(`..${sep}`) && !isAbsolute(realRel));
          if (realInside && isAllowedStatic(realRel)) filePath = real;
        }
      } catch {
        // Missing files fall through to the SPA index below.
      }
    }
    if (!filePath) filePath = indexHtmlPath;

    const relCache = relative(staticRoot, filePath).split(sep).join('/');
    const asset = cachedAssets.get(relCache);
    if (asset) {
      const wantsGzip = /\bgzip\b/i.test(String(req.headers['accept-encoding'] ?? ''));
      const etag = `"${asset.etag}${wantsGzip ? '-gz' : ''}"`;
      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, { etag, 'cache-control': 'no-cache', vary: 'Accept-Encoding' });
        res.end();
        return;
      }
      const body = wantsGzip ? asset.gzip : asset.body;
      const headers: Record<string, string | number> = {
        'content-type': asset.contentType,
        'content-length': body.length,
        etag,
        'cache-control': 'no-cache',
        vary: 'Accept-Encoding',
      };
      if (wantsGzip) headers['content-encoding'] = 'gzip';
      res.writeHead(200, headers);
      res.end(body);
      return;
    }

    let size: number;
    try {
      size = statSync(filePath).size;
    } catch {
      sendPlain(res, 404, 'Not found');
      return;
    }
    res.writeHead(200, {
      'content-type': MIME[extname(filePath)] ?? 'application/octet-stream',
      'content-length': size,
      'cache-control': 'no-cache',
    });
    const stream = createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) sendPlain(res, 500, 'Internal error');
      else res.destroy();
    });
    stream.pipe(res);
  };

  const handleRequest = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    let requestUrl: URL;
    try {
      requestUrl = new URL(req.url ?? '/', 'http://localhost');
    } catch {
      applyCommonHeaders(req, res);
      sendPlain(res, 400, 'Bad request');
      return;
    }
    applyCommonHeaders(req, res);

    if (req.method === 'OPTIONS') {
      if (!req.headers.origin || corsOrigin(req)) {
        res.writeHead(204);
        res.end();
      } else {
        sendPlain(res, 403, 'Origin not allowed');
      }
      return;
    }

    if (req.method === 'GET' && hasStatic && !requestUrl.pathname.startsWith('/api')) {
      serveStatic(req, res, requestUrl);
      return;
    }
    if (
      config.rateLimitEnabled &&
      requestUrl.pathname.startsWith('/api/') &&
      requestUrl.pathname !== '/api/health' &&
      requestUrl.pathname !== '/api/healthz' &&
      !apiLimiter.consume(`api:ip:${clientIp(req, config.trustProxy)}`, 600, 60_000)
    ) {
      json(res, 429, { error: { code: 'rate_limited', message: 'Слишком много запросов. Попробуйте позже.' } });
      return;
    }
    await router.handle(req, res, resolveUser);
  };

  server.on('request', (req, res) => {
    void handleRequest(req, res).catch((error) => {
      console.error('[http] unhandled request error', error);
      if (res.headersSent) {
        res.destroy();
        return;
      }
      try {
        json(res, 500, { error: { code: 'internal', message: 'Внутренняя ошибка' } });
      } catch {
        res.destroy();
      }
    });
  });

  server.on('clientError', (error, socket) => {
    if (socket.writable) {
      socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    } else {
      socket.destroy(error);
    }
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
        server.closeIdleConnections?.();
        server.close(() => {
          void hub.drain(3000).finally(() => {
            void closeStore().finally(() => resolve());
          });
        });
      }),
  };
}
