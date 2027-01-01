import { clientMessages, type AckFor, type ClientData, type ClientEvent, type ErrorCode, type ServerEvents } from '@rungle/shared/protocol';
import { randomUUID } from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { originAllowed } from '../config';
import type { Queries } from '../db/queries';
import { hashToken } from '../http/tokens';
import { Limiter } from '../limits';
import { isReal } from '../dictionary';
import { log } from '../log';
import { RoomManager, type Send } from '../rooms/manager';
import type { Person } from '../rooms/state';
import { tidy } from './chat';
import { Presence } from './presence';
import { Queue } from './queue';

type Data = { playerId: string; address: string; person: Person; relations: Awaited<ReturnType<Presence['relations']>>; room?: string };
type Io = Server<Record<string, (...a: unknown[]) => void>, ServerEvents, Record<string, never>, Data>;
type S = Socket<Record<string, (...a: unknown[]) => void>, ServerEvents, Record<string, never>, Data>;

export type Live = { io: Io; rooms: RoomManager; presence: Presence; queue: Queue; close: () => Promise<void> };

/** Render puts the visitor's address in a header. Its own proxy writes it, so it can be trusted there. */
export function addressOf(headers: Record<string, string | string[] | undefined>, direct: string): string {
  const one = (h: string | string[] | undefined) => (Array.isArray(h) ? h[0] : h)?.split(',')[0]?.trim();
  return one(headers['cf-connecting-ip']) || one(headers['x-forwarded-for']) || direct;
}

export function startSockets(http: HttpServer, db: Queries): Live {
  const io: Io = new Server(http, {
    cors: { origin: (origin, done) => done(null, originAllowed(origin)) },
    // Browsers do not apply CORS to web sockets, so check here as well.
    allowRequest: (req, done) => done(null, originAllowed(req.headers.origin)),
    maxHttpBufferSize: 4096,
    pingInterval: 10_000,
    pingTimeout: 10_000,
  });
  const send: Send = (id, event, ...data) => { io.to(id).emit(event, ...data); };
  const presence = new Presence(db, send);
  const rooms = new RoomManager(db, send, (ids) => ids.forEach((id) => presence.tellFriends(id)));
  const queue = new Queue(presence, rooms);
  let closing = false;

  const messages = new Limiter(20, 10_000);
  const chats = new Limiter(8, 10_000);
  const newRooms = new Limiter(5, 60_000);
  const wrongCodes = new Limiter(20, 60_000);

  io.use(async (socket, next) => {
    try {
      const token: unknown = socket.handshake.auth.token;
      const player = typeof token === 'string' && token ? await db.playerByToken(hashToken(token)) : null;
      if (!player) return next(new Error('NOT_SIGNED_IN'));
      const relations = await presence.relations(player.id);
      const { id, name, username, avatar } = player;
      socket.data = { playerId: id, address: addressOf(socket.handshake.headers, socket.handshake.address), person: { id, name, username, avatar }, relations };
      next();
    } catch (e) {
      log.error({ err: (e as Error).message }, 'could not sign a socket in');
      next(new Error('SERVER_ERROR'));
    }
  });

  const leaveRoom = (socket: S, left: boolean) => {
    const code = socket.data.room;
    if (!code) return;
    socket.data.room = undefined;
    rooms.detach(code, socket.id, left);
    presence.tellFriends(socket.data.playerId);
  };

  io.on('connection', (socket: S) => {
    const { playerId, address } = socket.data;
    presence.arrive(socket.data.person, socket.id, socket.data.relations);
    queue.back(playerId);
    const me = (): Person => presence.person(playerId)!;
    const seat = () => rooms.seat(socket.data.room, socket.id);
    const no = (code: ErrorCode) => ({ ok: false as const, code });

    const handlers: { [E in ClientEvent]: (data: ClientData<E>) => AckFor<E> | Promise<AckFor<E>> } = {
      'room:create': async (m) => {
        if (!newRooms.allow(playerId)) return no('TOO_FAST');
        const made = await rooms.create({ ...m, players: [me(), null] });
        return 'error' in made ? no(made.error) : { ok: true, code: made.code };
      },
      'room:join': async ({ code }) => {
        if (wrongCodes.full(address)) return no('TOO_FAST');
        if (socket.data.room !== code) leaveRoom(socket, false);
        const joined = await rooms.join(code, me(), socket.id, presence.blocked(playerId));
        if ('error' in joined) {
          if (joined.error === 'NOT_FOUND') wrongCodes.allow(address);
          return no(joined.error);
        }
        if (!socket.connected) { rooms.detach(code, socket.id, false); return no('SERVER_ERROR'); }
        socket.data.room = code;
        queue.remove(playerId);
        presence.tellFriends(playerId);
        return { ok: true, room: joined.room.view(joined.slot) };
      },
      'room:leave': () => { leaveRoom(socket, true); return { ok: true }; },
      'move:play': async ({ word, version }) => {
        const s = seat();
        if (!s) return no('NOT_IN_ROOM');
        const answer = s.room.play(s.slot, word, version);
        if (answer.ok || answer.code !== 'NOT_A_WORD') return answer;
        // Not in our list. Ask the live dictionary, then play it as a new move: the room may have changed meanwhile.
        const real = await isReal(word);
        if (real !== 'yes') return real === 'no' ? answer : no('CANT_CHECK');
        const now = seat();
        return now?.room === s.room ? now.room.play(now.slot, word, version) : no('NOT_IN_ROOM');
      },
      'move:hint': ({ level }) => { const s = seat(); return s ? s.room.hint(s.slot, level) : no('NOT_IN_ROOM'); },
      'undo:ask': () => { const s = seat(); return s ? s.room.askUndo(s.slot) : no('NOT_IN_ROOM'); },
      'undo:answer': ({ yes }) => { const s = seat(); return s ? s.room.answerUndo(s.slot, yes) : no('NOT_IN_ROOM'); },
      'round:next': () => { const s = seat(); return s ? s.room.askNext(s.slot) : no('NOT_IN_ROOM'); },
      react: ({ id }) => { const s = seat(); return s ? s.room.react(s.slot, id) : no('NOT_IN_ROOM'); },
      'queue:join': async ({ letters }) => { await queue.join(playerId, letters); return { ok: true }; },
      'queue:leave': () => { queue.leave(playerId); return { ok: true }; },
      'friend:invite': ({ playerId: friend, code }) => {
        const s = seat();
        const known = s?.room.state.code === code || socket.data.room === undefined;
        if (!known || !presence.areFriends(playerId, friend) || !presence.online(friend)) return no('NOT_FOUND');
        const { id, name, avatar } = me();
        presence.emit(friend, 'friend:invited', { from: { id, name, avatar }, code });
        return { ok: true };
      },
      'chat:send': async ({ playerId: to, text }) => {
        const friends = presence.areFriends(playerId, to);
        if (to === playerId || presence.blocked(playerId).has(to) || !(friends || rooms.together(playerId, to))) return no('NOT_ALLOWED');
        if (!chats.allow(playerId)) return no('TOO_FAST');
        const message = { id: randomUUID(), from: playerId, to, text: tidy(text, friends), at: Date.now() };
        await db.addMessage(message);
        for (const id of [to, playerId]) presence.emit(id, 'chat:message', { message, name: me().name });
        return { ok: true, message };
      },
      'chat:seen': async ({ playerId: them }) => { await db.markSeen(playerId, them); return { ok: true }; },
    };

    for (const event of Object.keys(clientMessages) as ClientEvent[]) {
      socket.on(event, async (raw: unknown, ack: unknown) => {
        const reply = typeof ack === 'function' ? (ack as (a: unknown) => void) : () => {};
        try {
          if (!messages.allow(playerId)) return reply(no('TOO_FAST'));
          const parsed = clientMessages[event].safeParse(raw);
          if (!parsed.success) return reply(no('BAD_MESSAGE'));
          reply(await (handlers[event] as (d: unknown) => unknown)(parsed.data));
        } catch (e) {
          log.error({ err: (e as Error).message, event, playerId }, 'a message failed');
          reply(no('SERVER_ERROR'));
        }
      });
    }

    socket.on('disconnect', () => {
      if (closing) return;
      leaveRoom(socket, false);
      if (!presence.depart(playerId, socket.id)) return;
      queue.gone(playerId);
      db.updatePlayer(playerId, { lastSeenAt: new Date() }).catch((e: Error) => log.warn({ err: e.message }, 'could not save last seen'));
    });
  });

  return {
    io, rooms, presence, queue,
    close: async () => {
      closing = true;
      await rooms.saveAll();
      await io.close();
    },
  };
}
