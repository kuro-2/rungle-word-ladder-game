import type { ServerEvents } from '@rungle/shared/protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FinishedGame } from '../src/db/queries';
import { RoomManager, type RoomStore, type Seat } from '../src/rooms/manager';
import type { RoomState } from '../src/rooms/state';

const A = { id: 'a', name: 'Aarav', username: 'aarav.42', avatar: 0 };
const M = { id: 'm', name: 'Meera', username: 'meera.17', avatar: 1 };
const none = new Set<string>();

class Store implements RoomStore {
  rooms = new Map<string, RoomState>();
  games: FinishedGame[] = [];
  writes = 0;
  async saveRoom(s: RoomState, g?: FinishedGame) { this.writes++; this.rooms.set(s.code, structuredClone(s)); if (g) this.games.push(g); }
  async loadRoom(code: string) { return structuredClone(this.rooms.get(code)) ?? null; }
  async deleteRoom(code: string) { this.rooms.delete(code); }
  async cleanRooms() {}
}

let store: Store, rooms: RoomManager, sent: { to: string; event: string; data: unknown }[];
const setup = () => { rooms = new RoomManager(store, (to, event, ...data) => sent.push({ to, event, data: data[0] })); };
const got = <E extends keyof ServerEvents>(to: string, event: E) => sent.filter((s) => s.to === to && s.event === event).map((s) => s.data as Parameters<ServerEvents[E]>[0]);

async function start(o: { style?: 'together' | 'race'; timer?: 0 | 30 | 60; kind?: 'friend' | 'anyone' } = {}) {
  const made = await rooms.create({ letters: 4, style: o.style ?? 'together', timer: o.timer ?? 0, start: 'TOOL', target: 'SHOE', kind: o.kind, players: o.kind === 'anyone' ? [A, M] : [A, null] });
  if ('error' in made) throw new Error(made.error);
  const a = (await rooms.join(made.code, A, 'sa', none)) as Seat;
  const m = (await rooms.join(made.code, M, 'sm', none)) as Seat;
  return { code: made.code, room: a.room, a: a.slot, m: m.slot };
}

beforeEach(() => { vi.useFakeTimers(); store = new Store(); sent = []; setup(); });
afterEach(() => vi.useRealTimers());

describe('a room', () => {
  it('refuses words with no ladder, and unknown words', async () => {
    const make = (start: string, target: string) => rooms.create({ letters: 4, style: 'together', timer: 0, start, target, players: [A, null] });
    expect(await make('ZZXY', 'TAME')).toEqual({ error: 'BAD_WORDS' });
    expect(await make('TAME', 'TAME')).toEqual({ error: 'BAD_WORDS' });
    expect(await rooms.create({ letters: 5, style: 'together', timer: 0, start: 'TOOL', target: 'SHOE', players: [A, null] })).toEqual({ error: 'BAD_WORDS' });
  });
  it('starts when the second player joins, and is full for a third', async () => {
    const { code, room } = await start();
    expect(room.state.status).toBe('playing');
    expect(room.view(0)).toMatchObject({ turn: 0, bestRoute: 4, startBest: 4 });
    expect(await rooms.join(code, { ...A, id: 'x' }, 'sx', none)).toEqual({ error: 'ROOM_FULL' });
    expect(await rooms.join('NOPE22', A, 'sa', none)).toEqual({ error: 'NOT_FOUND' });
  });
  it('plays a Together game to the end and saves it', async () => {
    const { room } = await start();
    expect(room.play(1, 'TOOT', 0)).toEqual({ ok: false, code: 'NOT_YOUR_TURN' });
    expect(room.play(0, 'TOOT', 0)).toEqual({ ok: true, version: 1 });
    expect(room.play(0, 'TOOT', 0)).toEqual({ ok: false, code: 'STALE' }); // a double tap
    expect(room.play(0, 'SOOT', 1)).toEqual({ ok: false, code: 'NOT_YOUR_TURN' });
    expect(room.play(1, 'SOAT', 1)).toEqual({ ok: false, code: 'NOT_ONE_LETTER' });
    expect(room.play(1, 'XOOT', 1)).toEqual({ ok: false, code: 'NOT_A_WORD' });
    expect(room.play(1, 'TOOL', 1)).toEqual({ ok: false, code: 'ALREADY_USED' });
    expect(room.play(1, 'SOOT', 1).ok).toBe(true);
    expect(room.play(0, 'SHOT', 2).ok).toBe(true);
    expect(room.play(1, 'SHOE', 3).ok).toBe(true);
    expect(room.view(0)).toMatchObject({ status: 'finished', winner: null, endReason: 'solved', turn: null });
    expect(got('sa', 'game:over')).toHaveLength(1);
    expect(room.play(0, 'SHOW', 4)).toEqual({ ok: false, code: 'NOT_PLAYING' });
    await vi.advanceTimersByTimeAsync(0);
    expect(store.games).toHaveLength(1);
    expect(store.games[0]).toMatchObject({ startWord: 'TOOL', targetWord: 'SHOE', bestRoute: 4, winner: null });
  });
  it('needs both to go back one, and bans the word', async () => {
    const { room } = await start();
    expect(room.askUndo(0)).toEqual({ ok: false, code: 'NOT_ALLOWED' });
    room.play(0, 'TOOT', 0);
    room.askUndo(0);
    expect(room.answerUndo(0, true).ok).toBe(false); // not your own question
    room.answerUndo(1, false);
    expect(room.view(0)).toMatchObject({ version: 1, undoAskedBy: null, turn: 1 });
    room.askUndo(0);
    room.answerUndo(1, true);
    expect(room.view(0)).toMatchObject({ version: 2, turn: 0, ladder: { banned: ['TOOT'] } });
    expect(room.play(0, 'TOOT', 2)).toEqual({ ok: false, code: 'BANNED' });
  });
  it('counts each hint once per word and refuses out of turn', async () => {
    const { room } = await start();
    expect(room.hint(1, 1).ok).toBe(false);
    expect(room.hint(0, 1)).toMatchObject({ ok: true, hints: 1 });
    expect(room.hint(0, 1)).toMatchObject({ ok: true, hints: 1 });
    expect(room.hint(0, 2)).toMatchObject({ ok: true, hints: 2 });
  });
  it('starts a new round when both ask, with the other player first', async () => {
    const { room } = await start();
    room.askNext(0);
    expect(room.view(1)).toMatchObject({ round: 1, nextAskedBy: 0 });
    room.askNext(0);
    expect(room.state.round).toBe(1);
    room.askNext(1);
    expect(room.view(1)).toMatchObject({ round: 2, turn: 1, nextAskedBy: null, version: 0 });
    expect(room.state.ladders[0]!.moves).toHaveLength(1);
  });
  it('limits reactions to one every 2 seconds', async () => {
    const { room } = await start();
    expect(room.react(0, 1).ok).toBe(true);
    expect(room.react(0, 1)).toEqual({ ok: false, code: 'TOO_FAST' });
    vi.advanceTimersByTime(2000);
    expect(room.react(0, 1).ok).toBe(true);
  });
});

describe('Race', () => {
  it('gives the win to the first message when both finish together', async () => {
    const { room } = await start({ style: 'race' });
    for (const [i, w] of ['TOOT', 'SOOT', 'SHOT'].entries()) { expect(room.play(0, w, i).ok).toBe(true); expect(room.play(1, w, i).ok).toBe(true); }
    expect(room.play(1, 'SHOE', 3).ok).toBe(true);
    expect(room.play(0, 'SHOE', 3)).toEqual({ ok: false, code: 'NOT_PLAYING' });
    expect(room.view(0).winner).toBe(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(store.games[0]!.winner).toBe('m');
  });
  it("never sends the other player's words before the end", async () => {
    const { room } = await start({ style: 'race' });
    sent = [];
    room.play(0, 'TOOT', 0);
    expect(sent.filter((s) => s.to === 'sm').map((s) => s.event)).toEqual(['race:progress']);
    expect(got('sm', 'race:progress')).toEqual([{ slot: 0, toGo: 3 }]);
    expect(room.view(1).otherLadder).toBeNull();
    expect(JSON.stringify(room.view(1))).not.toContain('TOOT');
    expect(room.hint(0, 1)).toEqual({ ok: false, code: 'NOT_ALLOWED' });
  });
  it('lets a player go back on their own ladder without asking', async () => {
    const { room } = await start({ style: 'race' });
    room.play(0, 'TOOT', 0);
    expect(room.askUndo(0).ok).toBe(true);
    expect(room.view(0).ladder.moves).toHaveLength(1);
  });
});

describe('the turn timer', () => {
  it('passes the turn with no word added', async () => {
    const { room } = await start({ timer: 30 });
    expect(room.view(0).turnEndsAt).toBe(Date.now() + 30_000);
    vi.advanceTimersByTime(30_000);
    expect(room.view(0)).toMatchObject({ turn: 1, version: 0, status: 'playing' });
  });
  it('ends an Anyone game after three missed turns in a row', async () => {
    const { room } = await start({ timer: 60, kind: 'anyone' });
    const words = ['TOOT', 'SOOT'];
    for (let i = 0; i < 2; i++) { vi.advanceTimersByTime(60_000); room.play(1, words[i]!, i); }
    expect(room.state.status).toBe('playing');
    vi.advanceTimersByTime(60_000);
    expect(room.view(1)).toMatchObject({ status: 'finished', endReason: 'idle' });
  });
  it('stops while nobody is there, and never saves by itself', async () => {
    const { room, code } = await start({ timer: 30 });
    await vi.advanceTimersByTimeAsync(5000);
    const writes = store.writes;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(store.writes).toBe(writes);
    rooms.detach(code, 'sa', false); rooms.detach(code, 'sm', false);
    expect(vi.getTimerCount()).toBeLessThanOrEqual(1); // only the one that frees memory
    expect(room.view(0).turnEndsAt).toBeNull();
  });
});

describe('saving and coming back', () => {
  it('writes at most every 5 seconds', async () => {
    const { room } = await start();
    await vi.advanceTimersByTimeAsync(0);
    const first = store.writes;
    room.play(0, 'TOOT', 0); room.play(1, 'SOOT', 1);
    await vi.advanceTimersByTimeAsync(4000);
    expect(store.writes).toBe(first);
    await vi.advanceTimersByTimeAsync(1500);
    expect(store.writes).toBe(first + 1);
  });
  it('carries on after a restart', async () => {
    const { room, code } = await start({ timer: 30 });
    room.play(0, 'TOOT', 0);
    await rooms.saveAll();
    setup(); // a new server
    const [m, a] = (await Promise.all([rooms.join(code, M, 's1', none), rooms.join(code, A, 's2', none)])) as [Seat, Seat];
    expect(m.room).toBe(a.room);
    expect(m.room.view(m.slot)).toMatchObject({ version: 1, turn: 1, turnEndsAt: Date.now() + 30_000 });
    expect(m.room.play(m.slot, 'SOOT', 1).ok).toBe(true);
  });
  it('expires a day after the last move', async () => {
    const { code } = await start();
    rooms.detach(code, 'sa', false); rooms.detach(code, 'sm', false);
    vi.setSystemTime(Date.now() + 25 * 3_600_000);
    expect(await rooms.join(code, A, 'sa', none)).toEqual({ error: 'NOT_FOUND' });
  });
  it('replaces an older tab, and ignores its goodbye', async () => {
    const { code, room } = await start();
    await rooms.join(code, A, 'sa2', none);
    expect(got('sa', 'room:closed')).toEqual([{ reason: 'replaced' }]);
    rooms.detach(code, 'sa', false);
    expect(room.online[0]).toBe(true);
  });
  it('tells the other player about a lost connection, with 45 seconds of grace', async () => {
    const { code } = await start();
    rooms.detach(code, 'sa', false);
    expect(got('sm', 'player:presence').at(-1)).toMatchObject({ slot: 0, online: false, left: false, graceEndsAt: Date.now() + 45_000 });
  });
  it('ends the game at once when someone blocks', async () => {
    const { code } = await start();
    rooms.split('a', 'm');
    expect(got('sm', 'player:presence').at(-1)).toMatchObject({ slot: 0, online: false, left: true });
    expect(await rooms.join(code, A, 'sa', new Set(['m']))).toEqual({ error: 'NOT_FOUND' });
  });
});
