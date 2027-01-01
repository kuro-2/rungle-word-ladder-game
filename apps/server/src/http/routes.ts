import { avatarSchema, nameSchema, profileSchema, REPORT_REASONS, type ChatMessage, type FriendsView, type HttpError, type Me, type SignedIn } from '@rungle/shared/protocol';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';
import { config } from '../config';
import type { Player, Queries } from '../db/queries';
import { Limiter } from '../limits';
import { log } from '../log';
import { addressOf, type Live } from '../realtime/sockets';
import { isRude } from './names';
import { hashToken, newToken } from './tokens';

const STATUS: Record<HttpError, number> = {
  BAD_REQUEST: 400, RUDE_NAME: 400, THAT_IS_YOU: 400, NOT_SIGNED_IN: 401, GOOGLE_FAILED: 401, NOT_FOUND: 404, TOO_FAST: 429, SERVER_ERROR: 500,
};
class Refused extends Error { constructor(readonly code: HttpError) { super(code); } }

/** Checks a Google ID token and returns only the account number. Tests put their own in place. */
export type CheckGoogle = (idToken: string) => Promise<string | null>;
const google = new OAuth2Client();
const askGoogle: CheckGoogle = async (idToken) => {
  if (!config.googleClientId) return null;
  const ticket = await google.verifyIdToken({ idToken, audience: config.googleClientId });
  return ticket.getPayload()?.sub ?? null;
};

export function addRoutes(app: FastifyInstance, db: Queries, live: Live, checkGoogle: CheckGoogle = askGoogle): void {
  // While developing, one computer plays every part, so the per-address limit is loose.
  const guests = new Limiter(config.production ? 10 : 1000, 3_600_000);
  const googleTries = new Limiter(config.production ? 30 : 1000, 3_600_000);
  const requests = new Limiter(20, 3_600_000);
  const changes = new Limiter(60, 60_000);
  const { presence, rooms, queue } = live;

  app.setErrorHandler((e, _req, reply) => {
    const status = (e as { statusCode?: number }).statusCode;
    const code: HttpError = e instanceof Refused ? e.code : e instanceof z.ZodError || (status && status < 500) ? 'BAD_REQUEST' : 'SERVER_ERROR';
    if (code === 'SERVER_ERROR') log.error({ err: (e as Error).message }, 'a request failed');
    return reply.code(STATUS[code]).send({ error: code });
  });
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'NOT_FOUND' }));

  const address = (req: FastifyRequest) => addressOf(req.headers, req.ip);
  const bearer = (req: FastifyRequest) => /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1] ?? null;
  const whoIs = async (req: FastifyRequest): Promise<Player | null> => { const t = bearer(req); return t ? db.playerByToken(hashToken(t)) : null; };
  const must = async (req: FastifyRequest): Promise<Player> => {
    const me = await whoIs(req);
    if (!me) throw new Refused('NOT_SIGNED_IN');
    if (!changes.allow(me.id)) throw new Refused('TOO_FAST');
    return me;
  };
  const asMe = (p: Player): Me => ({ id: p.id, name: p.name, username: p.username, avatar: p.avatar, google: !!p.googleSub });
  const signIn = async (p: Player): Promise<SignedIn> => { const token = newToken(); await db.addSession(hashToken(token), p.id); return { token, me: asMe(p) }; };
  const idIn = (req: FastifyRequest) => z.object({ id: z.uuid() }).parse(req.params).id;
  const kick = (id: string) => { queue.leave(id); rooms.dropPlayer(id); for (const s of presence.sockets(id)) live.io.in(s).disconnectSockets(true); };

  app.get('/healthz', () => ({ ok: true }));

  app.post('/auth/guest', async (req) => {
    const { name, avatar } = profileSchema.parse(req.body);
    if (isRude(name)) throw new Refused('RUDE_NAME');
    if (!guests.allow(address(req))) throw new Refused('TOO_FAST');
    return signIn(await db.createPlayer(name, avatar));
  });

  app.post('/auth/google', async (req) => {
    const body = z.object({ idToken: z.string().min(1).max(4096), name: nameSchema.optional().catch(undefined), avatar: avatarSchema.catch(0) }).parse(req.body);
    if (!googleTries.allow(address(req))) throw new Refused('TOO_FAST');
    const sub = await checkGoogle(body.idToken).catch(() => null);
    if (!sub) throw new Refused('GOOGLE_FAILED');
    const guest = await whoIs(req);
    const known = await db.playerByGoogle(sub);
    if (known) {
      // Only a guest is merged. Another Google account keeps its own friends.
      if (guest && guest.id !== known.id && !guest.googleSub) { kick(guest.id); await db.mergeGuest(guest.id, known.id); kick(known.id); }
      return signIn(known);
    }
    if (guest && !guest.googleSub) return signIn((await db.updatePlayer(guest.id, { googleSub: sub }))!);
    const name = body.name && !isRude(body.name) ? body.name : 'Climber';
    return signIn(await db.createPlayer(name, body.avatar, sub));
  });

  app.get('/me', async (req) => asMe(await must(req)));
  app.patch('/me', async (req) => {
    const me = await must(req);
    const change = profileSchema.partial().parse(req.body);
    if (change.name && isRude(change.name)) throw new Refused('RUDE_NAME');
    if (change.name === undefined && change.avatar === undefined) return asMe(me);
    const now = (await db.updatePlayer(me.id, change))!;
    presence.rename({ id: now.id, name: now.name, username: now.username, avatar: now.avatar });
    return asMe(now);
  });
  app.delete('/me', async (req) => {
    const me = await must(req);
    kick(me.id);
    await db.deletePlayer(me.id);
    return { ok: true };
  });

  app.get('/friends', async (req): Promise<FriendsView> => {
    const me = await must(req);
    const view: FriendsView = { friends: [], asking: [], asked: [] };
    const unread = await db.unread(me.id);
    for (const { person: p, status, askedBy } of await db.friendRows(me.id)) {
      const person = { id: p.id, name: p.name, username: p.username, avatar: p.avatar };
      if (status === 'pending') (askedBy === me.id ? view.asked : view.asking).push(person);
      else view.friends.push({ ...person, status: !presence.online(p.id) ? 'away' : rooms.isPlaying(p.id) ? 'playing' : 'online', lastSeenAt: p.lastSeenAt?.toISOString() ?? null, unread: unread.get(p.id) ?? 0 });
    }
    view.friends.sort((a, b) => a.name.localeCompare(b.name));
    return view;
  });
  app.post('/friends', async (req) => {
    const me = await must(req);
    const { username } = z.object({ username: z.string().trim().toLowerCase().min(1).max(40) }).parse(req.body);
    if (!requests.allow(me.id)) throw new Refused('TOO_FAST');
    if (username === me.username) throw new Refused('THAT_IS_YOU');
    const them = await db.playerByUsername(username);
    if (!them) throw new Refused('NOT_FOUND');
    // Someone who blocked you looks the same as someone who has not answered yet.
    if ((await db.blockedWith(me.id)).includes(them.id)) return { status: 'pending' };
    const status = await db.askFriend(me.id, them.id);
    if (status === 'accepted') presence.setFriends(me.id, them.id, true);
    else presence.emit(them.id, 'friend:changed', {});
    return { status };
  });
  app.post('/friends/:id/accept', async (req) => {
    const me = await must(req);
    const id = idIn(req);
    if (!(await db.acceptFriend(me.id, id))) throw new Refused('NOT_FOUND');
    presence.setFriends(me.id, id, true);
    return { ok: true };
  });
  app.delete('/friends/:id', async (req) => {
    const me = await must(req);
    const id = idIn(req);
    await db.removeFriend(me.id, id);
    presence.setFriends(me.id, id, false);
    return { ok: true };
  });

  /** Opening a chat also marks it read. */
  app.get('/chats/:id', async (req): Promise<{ messages: ChatMessage[] }> => {
    const me = await must(req);
    const id = idIn(req);
    const friends = (await db.friendRows(me.id)).some((f) => f.person.id === id && f.status === 'accepted');
    if (!friends && (!rooms.together(me.id, id) || (await db.blockedWith(me.id)).includes(id))) throw new Refused('NOT_FOUND');
    await db.markSeen(me.id, id);
    return { messages: await db.chat(me.id, id) };
  });

  app.post('/blocks/:id', async (req) => {
    const me = await must(req);
    const id = idIn(req);
    if (id === me.id) throw new Refused('THAT_IS_YOU');
    if (!(await db.playerExists(id))) throw new Refused('NOT_FOUND');
    await db.block(me.id, id);
    presence.setBlocked(me.id, id, true);
    rooms.split(me.id, id);
    return { ok: true };
  });
  app.delete('/blocks/:id', async (req) => {
    const me = await must(req);
    const id = idIn(req);
    await db.unblock(me.id, id);
    // The other one may have blocked too, so look again instead of guessing.
    if (!(await db.blockedWith(me.id)).includes(id)) presence.setBlocked(me.id, id, false);
    return { ok: true };
  });
  app.post('/reports', async (req) => {
    const me = await must(req);
    const body = z.object({ playerId: z.uuid(), reason: z.enum(REPORT_REASONS), roomCode: z.string().max(6).optional() }).parse(req.body);
    if (!requests.allow(`report:${me.id}`)) throw new Refused('TOO_FAST');
    if (!(await db.playerExists(body.playerId))) throw new Refused('NOT_FOUND');
    await db.report(me.id, body.playerId, body.reason, body.roomCode ?? null);
    return { ok: true };
  });
}
