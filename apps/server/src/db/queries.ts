import { and, count, desc, eq, inArray, lt, or, sql } from 'drizzle-orm';
import { randomInt, randomUUID } from 'node:crypto';
import type { Ladder } from '@rungle/shared';
import type { ChatMessage } from '@rungle/shared/protocol';
import type { RoomState } from '../rooms/state';
import { retry, type Db } from './index';
import { blocks, friendships, games, messages, players, reports, rooms, sessions } from './schema';

export type Player = typeof players.$inferSelect;
export type FinishedGame = {
  id: string; style: string; letters: number; startWord: string; targetWord: string; bestRoute: number;
  player1: string | null; player2: string | null; winner: string | null; ladders: Ladder[]; hints: number;
};

export const SESSION_DAYS = 180;
const DAY = 86_400_000;
export const ROOM_LIFE_MS = DAY;
const CHAT_LIFE_MS = 30 * DAY;
const CHAT_SHOWN = 100;
const pair = (x: string, y: string) => (x < y ? { a: x, b: y } : { a: y, b: x });
const isPair = (x: string, y: string) => { const p = pair(x, y); return and(eq(friendships.a, p.a), eq(friendships.b, p.b)); };

/** "Aarav S." -> "aaravs". Names without Latin letters get a friendly stand-in. */
export function usernameBase(name: string): string {
  const base = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return base.length >= 2 ? base.slice(0, 14) : 'climber';
}

export class Queries {
  constructor(readonly db: Db) {}

  // ---- players and sessions

  async createPlayer(name: string, avatar: number, googleSub: string | null = null): Promise<Player> {
    const base = usernameBase(name);
    for (let attempt = 0; ; attempt++) {
      const digits = Math.min(6, 2 + Math.floor(attempt / 2));
      const username = `${base}.${randomInt(10 ** (digits - 1), 10 ** digits)}`;
      const [made] = await retry(() => this.db.insert(players)
        .values({ id: randomUUID(), username, name, avatar, googleSub, createdAt: new Date() })
        .onConflictDoNothing({ target: players.username }).returning());
      if (made) return made;
      if (attempt > 12) throw new Error('No free username');
    }
  }
  async addSession(tokenHash: string, playerId: string): Promise<void> {
    const now = Date.now();
    await retry(() => this.db.insert(sessions).values({ tokenHash, playerId, createdAt: new Date(now), expiresAt: new Date(now + SESSION_DAYS * DAY) }));
  }
  async playerByToken(tokenHash: string): Promise<Player | null> {
    const [row] = await retry(() => this.db.select().from(sessions).innerJoin(players, eq(players.id, sessions.playerId)).where(eq(sessions.tokenHash, tokenHash)));
    const now = Date.now();
    if (!row || row.sessions.expiresAt.getTime() < now) return null;
    // Renews with use, but at most about once a week, to keep writes few.
    if (row.sessions.expiresAt.getTime() < now + (SESSION_DAYS - 7) * DAY)
      await retry(() => this.db.update(sessions).set({ expiresAt: new Date(now + SESSION_DAYS * DAY) }).where(eq(sessions.tokenHash, tokenHash)));
    return row.players;
  }
  async playerByUsername(username: string): Promise<Player | null> {
    return (await retry(() => this.db.select().from(players).where(eq(players.username, username))))[0] ?? null;
  }
  async playerExists(id: string): Promise<boolean> {
    return (await retry(() => this.db.select({ id: players.id }).from(players).where(eq(players.id, id)))).length > 0;
  }
  async playerByGoogle(sub: string): Promise<Player | null> {
    return (await retry(() => this.db.select().from(players).where(eq(players.googleSub, sub))))[0] ?? null;
  }
  async updatePlayer(id: string, change: Partial<Pick<Player, 'name' | 'avatar' | 'googleSub' | 'lastSeenAt'>>): Promise<Player | null> {
    return (await retry(() => this.db.update(players).set(change).where(eq(players.id, id)).returning()))[0] ?? null;
  }
  /** Friends, sessions, blocks and open rooms go too. Finished games stay for the other player, without this one. */
  async deletePlayer(id: string): Promise<void> {
    await retry(() => this.db.transaction(async (tx) => {
      await tx.delete(rooms).where(or(eq(rooms.player1, id), eq(rooms.player2, id)));
      await tx.delete(players).where(eq(players.id, id));
    }));
  }

  /** A guest signs in with a Google account we already know: their friends, blocks and games move over. */
  async mergeGuest(guest: string, into: string): Promise<void> {
    await retry(() => this.db.transaction(async (tx) => {
      const rows = await tx.select().from(friendships).where(or(eq(friendships.a, guest), eq(friendships.b, guest)));
      for (const row of rows) {
        const friend = row.a === guest ? row.b : row.a;
        if (friend === into) continue;
        const moved = { ...pair(friend, into), status: row.status, askedBy: row.askedBy === guest ? into : row.askedBy, createdAt: row.createdAt };
        await tx.insert(friendships).values(moved).onConflictDoUpdate({
          target: [friendships.a, friendships.b],
          set: { status: sql`case when ${friendships.status} = 'accepted' or excluded.status = 'accepted' or ${friendships.askedBy} <> excluded.asked_by then 'accepted' else 'pending' end` },
        });
      }
      for (const b of await tx.select().from(blocks).where(or(eq(blocks.blocker, guest), eq(blocks.blocked, guest)))) {
        const moved = { blocker: b.blocker === guest ? into : b.blocker, blocked: b.blocked === guest ? into : b.blocked };
        if (moved.blocker === moved.blocked) continue;
        await tx.insert(blocks).values(moved).onConflictDoNothing();
        await tx.delete(friendships).where(isPair(moved.blocker, moved.blocked));
      }
      await tx.update(games).set({ player1: into }).where(eq(games.player1, guest));
      await tx.update(games).set({ player2: into }).where(eq(games.player2, guest));
      await tx.update(games).set({ winner: into }).where(eq(games.winner, guest));
      await tx.update(messages).set({ sender: into }).where(eq(messages.sender, guest));
      await tx.update(messages).set({ recipient: into }).where(eq(messages.recipient, guest));
      await tx.update(reports).set({ reported: into }).where(eq(reports.reported, guest));
      await tx.update(reports).set({ reporter: into }).where(eq(reports.reporter, guest));
      await tx.delete(rooms).where(or(eq(rooms.player1, guest), eq(rooms.player2, guest)));
      await tx.delete(players).where(eq(players.id, guest));
    }));
  }

  // ---- friends and blocks

  async friendRows(id: string) {
    const rows = await retry(() => this.db.select().from(friendships).where(or(eq(friendships.a, id), eq(friendships.b, id))));
    if (!rows.length) return [];
    const others = rows.map((r) => (r.a === id ? r.b : r.a));
    const people = new Map((await retry(() => this.db.select().from(players).where(inArray(players.id, others)))).map((p) => [p.id, p]));
    return rows.flatMap((r) => { const person = people.get(r.a === id ? r.b : r.a); return person ? [{ person, status: r.status, askedBy: r.askedBy }] : []; });
  }
  /** Asks. When the other one already asked, or both ask at the same moment, they become friends. */
  async askFriend(me: string, them: string): Promise<'pending' | 'accepted'> {
    const [row] = await retry(() => this.db.insert(friendships)
      .values({ ...pair(me, them), status: 'pending', askedBy: me, createdAt: new Date() })
      .onConflictDoUpdate({
        target: [friendships.a, friendships.b],
        set: { status: sql`case when ${friendships.askedBy} <> excluded.asked_by then 'accepted' else ${friendships.status} end` },
      }).returning());
    return row!.status;
  }
  async acceptFriend(me: string, them: string): Promise<boolean> {
    const done = await retry(() => this.db.update(friendships).set({ status: 'accepted' })
      .where(and(isPair(me, them), eq(friendships.askedBy, them))).returning());
    return done.length > 0;
  }
  async removeFriend(me: string, them: string): Promise<void> {
    await retry(() => this.db.delete(friendships).where(isPair(me, them)));
  }
  async block(me: string, them: string): Promise<void> {
    await retry(() => this.db.transaction(async (tx) => {
      await tx.insert(blocks).values({ blocker: me, blocked: them }).onConflictDoNothing();
      await tx.delete(friendships).where(isPair(me, them));
    }));
  }
  async unblock(me: string, them: string): Promise<void> {
    await retry(() => this.db.delete(blocks).where(and(eq(blocks.blocker, me), eq(blocks.blocked, them))));
  }
  /** Blocked by me, or blocking me. Either way we never meet. */
  async blockedWith(id: string): Promise<string[]> {
    const rows = await retry(() => this.db.select().from(blocks).where(or(eq(blocks.blocker, id), eq(blocks.blocked, id))));
    return rows.map((r) => (r.blocker === id ? r.blocked : r.blocker));
  }
  async report(reporter: string, reported: string, reason: string, roomCode: string | null): Promise<void> {
    const said = await retry(() => this.db.select().from(messages).where(and(eq(messages.recipient, reporter), eq(messages.sender, reported))).orderBy(desc(messages.createdAt)).limit(20));
    const proof = said.length ? said.reverse().map((m) => ({ text: m.text, at: m.createdAt.getTime() })) : null;
    await retry(() => this.db.insert(reports).values({ id: randomUUID(), reporter, reported, reason, roomCode, messages: proof, createdAt: new Date() }));
  }

  // ---- chat

  async addMessage(m: ChatMessage): Promise<void> {
    await retry(() => this.db.insert(messages).values({ id: m.id, sender: m.from, recipient: m.to, text: m.text, createdAt: new Date(m.at) }).onConflictDoNothing());
  }
  /** The last messages between two people, oldest first. */
  async chat(me: string, them: string): Promise<ChatMessage[]> {
    const rows = await retry(() => this.db.select().from(messages)
      .where(or(and(eq(messages.sender, me), eq(messages.recipient, them)), and(eq(messages.sender, them), eq(messages.recipient, me))))
      .orderBy(desc(messages.createdAt)).limit(CHAT_SHOWN));
    return rows.reverse().map((m) => ({ id: m.id, from: m.sender, to: m.recipient, text: m.text, at: m.createdAt.getTime() }));
  }
  async markSeen(me: string, them: string): Promise<void> {
    await retry(() => this.db.update(messages).set({ seen: true }).where(and(eq(messages.recipient, me), eq(messages.sender, them), eq(messages.seen, false))));
  }
  async unread(me: string): Promise<Map<string, number>> {
    const rows = await retry(() => this.db.select({ from: messages.sender, n: count() }).from(messages).where(and(eq(messages.recipient, me), eq(messages.seen, false))).groupBy(messages.sender));
    return new Map(rows.map((r) => [r.from, r.n]));
  }

  // ---- rooms and finished games

  private roomRow(state: RoomState) {
    return {
      code: state.code, style: state.style, letters: state.letters, status: state.status,
      player1: state.players[0]?.id ?? null, player2: state.players[1]?.id ?? null,
      state, updatedAt: new Date(), expiresAt: new Date(state.lastMoveAt + ROOM_LIFE_MS),
    };
  }
  async saveRoom(state: RoomState, finished?: FinishedGame): Promise<void> {
    const { code, ...row } = this.roomRow(state);
    const save = (on: Pick<Db, 'insert'>) => on.insert(rooms).values({ code, ...row }).onConflictDoUpdate({ target: rooms.code, set: row });
    if (!finished) return void (await retry(() => save(this.db)));
    await retry(() => this.db.transaction(async (tx) => {
      await tx.insert(games).values({ ...finished, finishedAt: new Date() }).onConflictDoNothing();
      await save(tx);
    }));
  }
  async loadRoom(code: string): Promise<RoomState | null> {
    const [row] = await retry(() => this.db.select().from(rooms).where(eq(rooms.code, code)));
    return row && row.expiresAt.getTime() > Date.now() ? row.state : null;
  }
  async deleteRoom(code: string): Promise<void> {
    await retry(() => this.db.delete(rooms).where(eq(rooms.code, code)));
  }
  async cleanRooms(): Promise<void> {
    await retry(() => this.db.delete(rooms).where(lt(rooms.expiresAt, new Date())));
    await retry(() => this.db.delete(messages).where(lt(messages.createdAt, new Date(Date.now() - CHAT_LIFE_MS))));
  }
}
