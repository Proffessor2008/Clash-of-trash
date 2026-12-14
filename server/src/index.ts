import { loadConfig } from './config';
import { createApp } from './app';
import { loadDotEnv } from './env';

async function main(): Promise<void> {
  if (loadDotEnv()) console.log('[arena] .env загружен');
  const configuredSecret = process.env.AUTH_SECRET?.trim() ?? '';
  if ((process.env.NODE_ENV === 'production' || process.env.RENDER === 'true') && configuredSecret.length < 32) {
    throw new Error('AUTH_SECRET обязателен в production: задайте случайную строку длиной не менее 32 символов.');
  }
  if (!configuredSecret) {
    console.warn('[arena] AUTH_SECRET не задан: используется эфемерный секрет процесса (сессии сбросятся при перезапуске).');
  }
  const config = loadConfig();
  const app = await createApp(config);
  const port = await app.listen();
  console.log(`[arena] API + WS listening on http://${config.host}:${port} (db: ${config.databaseUrl ? 'postgres' : config.dbPath})`);

  let shuttingDown = false;

  const shutdown = (signal: string): void => {
    if (shuttingDown) {
      console.warn(`[arena] ${signal} повторно: принудительное завершение`);
      process.exit(1);
    }
    shuttingDown = true;
    console.log(`[arena] ${signal}, shutting down`);
    const deadline = setTimeout(() => {
      console.error('[arena] shutdown timeout, forcing exit');
      process.exit(1);
    }, 10_000);
    void app
      .close()
      .then(() => {
        clearTimeout(deadline);
        console.log('[arena] shutdown complete');
        process.exit(0);
      })
      .catch((error) => {
        console.error('[arena] shutdown failed', error);
        clearTimeout(deadline);
        process.exit(1);
      });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('uncaughtException', (error) => {
    console.error('[arena] uncaught exception', error);
    shutdown('uncaughtException');
  });
  process.on('unhandledRejection', (reason) => {
    // Log the rejection instead of silently terminating. Individual async
    // handlers catch their own errors; this is the last-resort visibility.
    console.error('[arena] unhandled rejection', reason);
  });
}

void main().catch((error) => {
  console.error('[arena] failed to start', error);
  process.exit(1);
});
