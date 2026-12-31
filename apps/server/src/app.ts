import cors from '@fastify/cors';
import Fastify from 'fastify';
import { originAllowed } from './config';
import type { Db } from './db/index';
import { Queries } from './db/queries';
import { addRoutes, type CheckGoogle } from './http/routes';
import { startSockets } from './realtime/sockets';

/** The whole server, without opening a port. Tests use this too. */
export async function buildApp(db: Db, checkGoogle?: CheckGoogle) {
  const queries = new Queries(db);
  const app = Fastify({ bodyLimit: 16_384 });
  await app.register(cors, { origin: (origin, done) => done(null, originAllowed(origin)), methods: ['GET', 'POST', 'PATCH', 'DELETE'], allowedHeaders: ['Authorization', 'Content-Type'], maxAge: 86_400 });
  const live = startSockets(app.server, queries);
  addRoutes(app, queries, live, checkGoogle);
  return { app, live, queries, close: async () => { await live.close(); await app.close(); } };
}
