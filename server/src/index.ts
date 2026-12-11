import { loadConfig } from './config';
import { createApp } from './app';
import { loadDotEnv } from './env';

async function main(): Promise<void> {
  if (loadDotEnv()) console.log('[arena] .env загружен');
  const config = loadConfig();
  const app = await createApp(config);
  const port = await app.listen();
  console.log(`[arena] API + WS listening on http://${config.host}:${port} (db: ${config.databaseUrl ? 'postgres' : config.dbPath})`);
  if (config.authSecret === 'dev-secret-change-me') {
    console.warn('[arena] WARNING: AUTH_SECRET не задан — токены подписаны публичным значением. Задайте AUTH_SECRET.');
  }

  const shutdown = (signal: string): void => {
    console.log(`[arena] ${signal}, shutting down`);
    void app.close().then(() => process.exit(0));
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

void main().catch((error) => {
  console.error('[arena] failed to start', error);
  process.exit(1);
});
