import { buildApp } from './app';
import { config } from './config';
import { openDb } from './db/index';
import { log } from './log';

const { db, close: closeDb } = await openDb();
const { app, queries, close } = await buildApp(db);
await queries.cleanRooms();
await app.listen({ port: config.port, host: '0.0.0.0' });
log.info(`Rungle server is ready on port ${config.port}`);

let stopping = false;
async function stop(signal: string) {
  if (stopping) return;
  stopping = true;
  log.info(`${signal}: saving rooms`);
  setTimeout(() => process.exit(1), 20_000).unref();
  try {
    await close();
    await closeDb();
  } catch (e) {
    log.error({ err: (e as Error).message }, 'stopping was not clean');
  }
  process.exit(0);
}
process.on('SIGTERM', () => void stop('SIGTERM'));
process.on('SIGINT', () => void stop('SIGINT'));
process.on('unhandledRejection', (e) => log.error({ err: (e as Error)?.message }, 'unhandled rejection'));
