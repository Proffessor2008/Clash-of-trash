import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

export class HttpError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface RequestContext {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  params: Record<string, string>;
  body: unknown;
  userId: number | null;
}

export type RouteHandler = (ctx: RequestContext) => Promise<void> | void;

interface Route {
  method: string;
  segments: string[];
  handler: RouteHandler;
  auth: boolean;
}

export function json(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  });
  res.end(body);
}

export function readJson(req: IncomingMessage, limit = 64 * 1024): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        reject(new HttpError(413, 'payload_too_large', 'Тело запроса слишком большое'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new HttpError(400, 'invalid_json', 'Некорректный JSON'));
      }
    });
    req.on('error', reject);
  });
}

export class Router {
  private readonly routes: Route[] = [];

  public add(
    method: string,
    pattern: string,
    handler: RouteHandler,
    options: { auth?: boolean } = {}
  ): void {
    this.routes.push({
      method,
      segments: pattern.split('/').filter(Boolean),
      handler,
      auth: options.auth ?? false,
    });
  }

  public async handle(req: IncomingMessage, res: ServerResponse, resolveUser: (req: IncomingMessage) => number | null): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const segments = url.pathname.split('/').filter(Boolean);

    let matched: { route: Route; params: Record<string, string> } | null = null;
    for (const route of this.routes) {
      if (route.method !== (req.method ?? 'GET')) continue;
      if (route.segments.length !== segments.length) continue;
      const params: Record<string, string> = {};
      let ok = true;
      for (let i = 0; i < route.segments.length; i++) {
        const expected = route.segments[i];
        const actual = segments[i];
        if (expected.startsWith(':')) {
          params[expected.slice(1)] = decodeURIComponent(actual);
        } else if (expected !== actual) {
          ok = false;
          break;
        }
      }
      if (ok) {
        matched = { route, params };
        break;
      }
    }

    if (!matched) {
      json(res, 404, { error: { code: 'not_found', message: 'Маршрут не найден' } });
      return;
    }

    const userId = resolveUser(req);
    if (matched.route.auth && userId === null) {
      json(res, 401, { error: { code: 'unauthorized', message: 'Требуется вход' } });
      return;
    }

    let body: unknown = {};
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      body = await readJson(req);
    }

    const ctx: RequestContext = { req, res, url, params: matched.params, body, userId };
    try {
      await matched.route.handler(ctx);
    } catch (error) {
      if (error instanceof HttpError) {
        json(res, error.status, { error: { code: error.code, message: error.message } });
        return;
      }
      console.error('[api] unhandled error', error);
      json(res, 500, { error: { code: 'internal', message: 'Внутренняя ошибка' } });
    }
  }
}

export function createHttpServer(): Server {
  return createServer();
}
