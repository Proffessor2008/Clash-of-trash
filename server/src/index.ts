import { loadConfig } from './config';
import { createApp } from './app';

async function main(): Promise<void> {
  const config = loadConfig();
  const app = await createApp(config);
  const port = await app.listen();
  console.log(`[arena] API + WS listening on http://${config.host}:${port} (db: ${config.databaseUrl ? 'postgres' : config.dbPath})`);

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
