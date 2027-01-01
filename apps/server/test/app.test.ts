import type { FriendsView, RoomView, SignedIn } from '@rungle/shared/protocol';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { eq } from 'drizzle-orm';
import { openDb, type Db } from '../src/db/index';
import { reports } from '../src/db/schema';

let server: Awaited<ReturnType<typeof buildApp>>, closeDb: () => Promise<void>, url: string, database: Db;
const sockets: Socket[] = [];

beforeAll(async () => {
  const { db, close } = await openDb('', 'memory');
  closeDb = close;
  database = db;
  server = await buildApp(db, async (t) => (t.startsWith('google-') ? t : null));
  await server.app.listen({ port: 0, host: '127.0.0.1' });
  url = `http://127.0.0.1:${(server.app.server.address() as AddressInfo).port}`;
}, 60_000);
afterEach(() => { for (const s of sockets.splice(0)) s.disconnect(); });
afterAll(async () => { await server.close(); await closeDb(); });

const call = async <T = Record<string, unknown>>(who: SignedIn | null, method: string, path: string, body?: unknown) => {
  const res = await fetch(url + path, { method, headers: { ...(who && { Authorization: `Bearer ${who.token}` }), ...(body !== undefined && { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: (await res.json()) as T };
};
const guest = async (name: string) => (await call<SignedIn>(null, 'POST', '/auth/guest', { name, avatar: 1 })).data;
const friends = async (who: SignedIn) => (await call<FriendsView>(who, 'GET', '/friends')).data;
const connect = async (who: SignedIn) => {
  const s = io(url, { auth: { token: who.token }, transports: ['websocket'], reconnection: false, forceNew: true });
  sockets.push(s);
  await new Promise<void>((ok, bad) => { s.on('connect', ok); s.on('connect_error', bad); });
  return s;
};
const next = <T>(s: Socket, event: string) => new Promise<T>((r) => s.once(event, r));
const ask = (s: Socket, event: string, data: unknown = {}) => s.emitWithAck(event, data) as Promise<{ ok: boolean; code?: string; room?: RoomView }>;

describe('accounts', () => {
  it('makes a guest with a unique username', async () => {
    const a = await guest('Aarav'), b = await guest('Aarav');
    expect(a.me.username).toMatch(/^aarav\.\d+$/);
    expect(a.me.username).not.toBe(b.me.username);
    expect((await call(a, 'GET', '/me')).data).toMatchObject({ name: 'Aarav', google: false });
  });
  it('refuses rude and bad names', async () => {
    const make = async (name: string) => (await call(null, 'POST', '/auth/guest', { name, avatar: 0 })).data;
    expect(await make('fuck')).toEqual({ error: 'RUDE_NAME' });
    expect(await make('f.u.c.k')).toEqual({ error: 'RUDE_NAME' });
    for (const bad of ['A', '   ', 'x'.repeat(15), '<b>hi</b>']) expect(await make(bad)).toEqual({ error: 'BAD_REQUEST' });
    expect(await make('Tomás')).toMatchObject({ me: { name: 'Tomás' } });
    expect(await make('मीरा')).toMatchObject({ me: { username: expect.stringMatching(/^climber\./) } });
  });
  it('needs a real token', async () => {
    expect((await call(null, 'GET', '/me')).status).toBe(401);
    await expect(connect({ token: 'nope' } as SignedIn)).rejects.toThrow('NOT_SIGNED_IN');
  });
  it('deletes an account', async () => {
    const a = await guest('Goner'), b = await guest('Stayer');
    await call(a, 'POST', '/friends', { username: b.me.username });
    await call(b, 'POST', `/friends/${a.me.id}/accept`);
    expect((await call(a, 'DELETE', '/me')).status).toBe(200);
    expect((await call(a, 'GET', '/me')).status).toBe(401);
    expect((await friends(b)).friends).toEqual([]);
  });
});

describe('friends', () => {
  it('become friends when both ask at once', async () => {
    const a = await guest('Asha'), b = await guest('Bela');
    await Promise.all([call(a, 'POST', '/friends', { username: b.me.username }), call(b, 'POST', '/friends', { username: a.me.username })]);
    expect((await friends(a)).friends.map((f) => f.name)).toEqual(['Bela']);
    expect((await friends(b)).friends.map((f) => f.name)).toEqual(['Asha']);
  });
  it('asks, cannot accept its own request, and declines in silence', async () => {
    const a = await guest('Asker'), b = await guest('Other');
    await call(a, 'POST', '/friends', { username: b.me.username });
    expect((await call(a, 'POST', `/friends/${b.me.id}/accept`)).status).toBe(404);
    expect((await friends(b)).asking).toHaveLength(1);
    await call(b, 'DELETE', `/friends/${a.me.id}`);
    expect((await friends(a)).asked).toHaveLength(0);
    expect((await call(a, 'POST', '/friends', { username: a.me.username })).data).toEqual({ error: 'THAT_IS_YOU' });
    expect((await call(a, 'POST', '/friends', { username: 'nobody.1' })).data).toEqual({ error: 'NOT_FOUND' });
  });
  it('shows who is online and passes on an invite', async () => {
    const a = await guest('Inviter'), b = await guest('Invited');
    await call(a, 'POST', '/friends', { username: b.me.username });
    await call(b, 'POST', `/friends/${a.me.id}/accept`);
    const sa = await connect(a), sb = await connect(b);
    expect((await friends(a)).friends[0]).toMatchObject({ status: 'online' });
    const { code } = await ask(sa, 'room:create', { letters: 4, style: 'together', timer: 0 }) as unknown as { code: string };
    const invited = next<{ code: string }>(sb, 'friend:invited');
    expect((await ask(sa, 'friend:invite', { playerId: b.me.id, code })).ok).toBe(true);
    expect(await invited).toMatchObject({ code, from: { name: 'Inviter' } });
    const stranger = await guest('Stranger');
    expect((await ask(sa, 'friend:invite', { playerId: stranger.me.id, code })).ok).toBe(false);
  });
  it('blocking ends the friendship and the game, and hides new requests', async () => {
    const a = await guest('Blocker'), b = await guest('Blocked');
    await call(a, 'POST', '/friends', { username: b.me.username });
    await call(b, 'POST', `/friends/${a.me.id}/accept`);
    const sa = await connect(a), sb = await connect(b);
    const { code } = (await ask(sa, 'room:create', { letters: 4, style: 'together', timer: 0 })) as unknown as { code: string };
    await ask(sa, 'room:join', { code });
    expect((await ask(sb, 'room:join', { code })).room!.status).toBe('playing');
    const gone = next<{ left: boolean }>(sb, 'player:presence');
    await call(a, 'POST', `/blocks/${b.me.id}`);
    expect((await gone).left).toBe(true);
    expect((await friends(b)).friends).toEqual([]);
    expect((await call(b, 'POST', '/friends', { username: a.me.username })).data).toEqual({ status: 'pending' });
    expect((await friends(a)).asking).toEqual([]);
    expect((await ask(sa, 'room:join', { code })).code).toBe('NOT_FOUND');
    expect((await call(a, 'POST', '/reports', { playerId: b.me.id, reason: 'annoying', roomCode: code })).status).toBe(200);
  });
});

describe('chat', () => {
  type Said = { message: { text: string; from: string }; name: string };
  const history = async (who: SignedIn, them: SignedIn) => call<{ messages: { text: string }[]; error?: string }>(who, 'GET', `/chats/${them.me.id}`);
  const say = (s: Socket, to: SignedIn, text: string) => ask(s, 'chat:send', { playerId: to.me.id, text });
  it('friends chat, see what they missed, and a block ends it', async () => {
    const a = await guest('Chatter'), b = await guest('Listener');
    await call(a, 'POST', '/friends', { username: b.me.username });
    const sa = await connect(a);
    expect((await say(sa, b, 'hello')).code).toBe('NOT_ALLOWED'); // not friends yet
    await call(b, 'POST', `/friends/${a.me.id}/accept`);
    expect((await say(sa, b, '  hi\n there ')).ok).toBe(true); // they are away, so it waits
    expect((await friends(b)).friends[0]!.unread).toBe(1);
    expect((await history(b, a)).data.messages.map((m) => m.text)).toEqual(['hi there']);
    expect((await friends(b)).friends[0]!.unread).toBe(0);
    const sb = await connect(b), heard = next<Said>(sa, 'chat:message');
    await say(sb, a, 'see www.example.com');
    expect(await heard).toMatchObject({ name: 'Listener', message: { text: 'see www.example.com', from: b.me.id } });
    expect((await say(sb, a, '   ')).code).toBe('BAD_MESSAGE');
    expect((await say(sb, a, 'x'.repeat(301))).code).toBe('BAD_MESSAGE');
    await call(a, 'POST', `/blocks/${b.me.id}`);
    expect((await say(sb, a, 'hey')).code).toBe('NOT_ALLOWED');
    expect((await history(b, a)).status).toBe(404);
  });
  it('strangers chat only while they share a game, without contact details, and reports keep proof', async () => {
    const a = await guest('Unknown'), b = await guest('Nobody'), c = await guest('Outsider');
    const sa = await connect(a), sb = await connect(b), sc = await connect(c);
    const { code } = (await ask(sa, 'room:create', { letters: 4, style: 'together', timer: 0 })) as unknown as { code: string };
    await ask(sa, 'room:join', { code });
    await ask(sb, 'room:join', { code });
    const heard = next<Said>(sb, 'chat:message');
    await say(sa, b, 'you fuck, mail me at me@site.com or +91 98765 43210');
    const { text } = (await heard).message;
    expect(text).not.toMatch(/fuck|site|98765/);
    expect(text).toMatch(/^you \*+, mail me at/);
    expect((await say(sc, a, 'hi')).code).toBe('NOT_ALLOWED');
    expect((await history(c, a)).status).toBe(404);
    await call(b, 'POST', '/reports', { playerId: a.me.id, reason: 'annoying', roomCode: code });
    expect((await database.select().from(reports).where(eq(reports.reported, a.me.id)))[0]!.messages).toMatchObject([{ text }]);
    for (let i = 0; i < 8; i++) await say(sb, a, `line ${i}`);
    expect((await say(sb, a, 'one more')).code).toBe('TOO_FAST');
  });
});

describe('Google', () => {
  const google = (who: SignedIn | null, idToken: string, name = 'Gita') => call<SignedIn>(who, 'POST', '/auth/google', { idToken, name, avatar: 2 });
  it('attaches to a guest, then merges a second guest into it', async () => {
    const first = await guest('Gita'), pal = await guest('Pal'), other = await guest('Otherpal'), shared = await guest('Shared');
    const g = (await google(first, 'google-1')).data;
    expect(g.me).toMatchObject({ id: first.me.id, google: true });
    for (const p of [pal, shared]) { await call(g, 'POST', '/friends', { username: p.me.username }); await call(p, 'POST', `/friends/${g.me.id}/accept`); }

    const second = await guest('Newphone');
    for (const p of [other, shared]) { await call(second, 'POST', '/friends', { username: p.me.username }); await call(p, 'POST', `/friends/${second.me.id}/accept`); }
    const merged = (await google(second, 'google-1')).data;
    expect(merged.me.id).toBe(first.me.id);
    expect((await friends(merged)).friends.map((f) => f.name)).toEqual(['Otherpal', 'Pal', 'Shared']);
    expect((await call(second, 'GET', '/me')).status).toBe(401);
  });
  it('refuses a bad token and hides Google details', async () => {
    expect((await google(null, 'fake')).data).toEqual({ error: 'GOOGLE_FAILED' });
    const made = (await google(null, 'google-2')).data;
    expect(Object.keys(made.me).sort()).toEqual(['avatar', 'google', 'id', 'name', 'username']);
  });
});

describe('play with anyone', () => {
  it('matches two strangers with a 60 second timer', async () => {
    const [a, b] = [await connect(await guest('Quick')), await connect(await guest('Quack'))];
    const both = Promise.all([next<{ code: string }>(a, 'queue:matched'), next<{ code: string }>(b, 'queue:matched')]);
    await ask(a, 'queue:join', { letters: 5 });
    await ask(b, 'queue:join', { letters: 5 });
    const [{ code }] = await both;
    expect((await ask(a, 'room:join', { code })).room!.status).toBe('waiting');
    expect((await ask(b, 'room:join', { code })).room).toMatchObject({ status: 'playing', kind: 'anyone', timer: 60, letters: 5 });
  });
  it('sends the other one back when someone says no', async () => {
    const [a, b] = [await connect(await guest('Yesman')), await connect(await guest('Noman'))];
    const matched = next<{ code: string }>(a, 'queue:matched');
    await ask(a, 'queue:join', { letters: 3 });
    await ask(b, 'queue:join', { letters: 3 });
    await ask(a, 'room:join', { code: (await matched).code });
    const closed = next(a, 'room:closed');
    await ask(b, 'queue:leave');
    expect(await closed).toEqual({ reason: 'noShow' });
  });
  it('never matches blocked players', async () => {
    const ga = await guest('Wally'), gb = await guest('Wanda');
    await call(ga, 'POST', `/blocks/${gb.me.id}`);
    const a = await connect(ga), b = await connect(gb);
    let met = false;
    a.on('queue:matched', () => { met = true; });
    await ask(a, 'queue:join', { letters: 6 });
    await ask(b, 'queue:join', { letters: 6 });
    const c = await connect(await guest('Carla'));
    expect(met).toBe(false);
    const found = next(a, 'queue:matched');
    await ask(c, 'queue:join', { letters: 6 });
    await found;
  });
});

describe('messages', () => {
  it('refuses nonsense and floods', async () => {
    const s = await connect(await guest('Flooder'));
    expect((await ask(s, 'move:play', { word: 'shot', version: -1 })).code).toBe('BAD_MESSAGE');
    expect((await ask(s, 'move:play', { word: 'SHOT', version: 1 })).code).toBe('NOT_IN_ROOM');
    const codes = await Promise.all(Array.from({ length: 25 }, () => ask(s, 'queue:leave')));
    expect(codes.filter((c) => c.code === 'TOO_FAST').length).toBeGreaterThanOrEqual(7);
  });
  it('answers the health check', async () => {
    expect((await call(null, 'GET', '/healthz')).data).toEqual({ ok: true });
  });
});
