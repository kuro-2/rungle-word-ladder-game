import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from '../config';
import { log } from '../log';
import * as schema from './schema';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

// Next to the bundle once built, in src/db while developing.
const migrationsFolder = fileURLToPath([new URL('./migrations/', import.meta.url)].find((u) => fs.existsSync(u)) ?? new URL('./db/migrations/', import.meta.url));

/** Opens the database and brings its tables up to date. Neon when set, else a small one on this computer. */
export async function openDb(url = config.databaseUrl, localData = config.localData): Promise<{ db: Db; close: () => Promise<void> }> {
  if (url) {
    const { default: pg } = await import('pg');
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const { migrate } = await import('drizzle-orm/node-postgres/migrator');
    const pool = new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 15_000 });
    // Neon closes idle connections when it sleeps. Without this handler that would crash the server.
    pool.on('error', (e) => log.warn({ err: e.message }, 'idle database connection closed'));
    const db = drizzle(pool, { schema });
    await retry(() => migrate(db, { migrationsFolder }));
    return { db, close: () => pool.end() };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  const memory = localData === 'memory';
  if (!memory) fs.mkdirSync(localData, { recursive: true });
  const client = new PGlite(memory ? undefined : localData);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  log.info(memory ? 'using a database in memory' : 'DATABASE_URL is empty, using the local built-in database');
  return { db, close: () => client.close() };
}

const DROPPED = /ECONNRESET|EPIPE|ETIMEDOUT|ECONNREFUSED|57P01|57P03|08\d{3}|terminat|Connection (closed|ended)|timeout exceeded/i;

/** Tries once more when the connection was dropped, which happens as Neon falls asleep or wakes. */
export async function retry<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    const cause = (e as { cause?: unknown }).cause;
    const text = [e, cause].map((x) => `${(x as { code?: string })?.code ?? ''} ${(x as Error)?.message ?? ''}`).join(' ');
    if (!DROPPED.test(text)) throw e;
    return work();
  }
}
