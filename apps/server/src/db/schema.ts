import { sql } from 'drizzle-orm';
import { boolean, check, index, jsonb, pgTable, primaryKey, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { Ladder } from '@rungle/shared';
import type { RoomState } from '../rooms/state';

const time = (name: string) => timestamp(name, { withTimezone: true });

export const players = pgTable('players', {
  id: uuid('id').primaryKey(),
  username: text('username').notNull().unique(),
  name: text('name').notNull(),
  avatar: smallint('avatar').notNull(),
  googleSub: text('google_sub').unique(),
  createdAt: time('created_at').notNull(),
  lastSeenAt: time('last_seen_at'),
});
const player = (name: string) => uuid(name).references(() => players.id, { onDelete: 'set null' });
const owned = (name: string) => uuid(name).references(() => players.id, { onDelete: 'cascade' });

export const sessions = pgTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  playerId: owned('player_id').notNull(),
  createdAt: time('created_at').notNull(),
  expiresAt: time('expires_at').notNull(),
}, (t) => [index('sessions_player').on(t.playerId)]);

/** One row per pair, with a < b. */
export const friendships = pgTable('friendships', {
  a: owned('a').notNull(),
  b: owned('b').notNull(),
  status: text('status').$type<'pending' | 'accepted'>().notNull(),
  askedBy: uuid('asked_by').notNull(),
  createdAt: time('created_at').notNull(),
}, (t) => [primaryKey({ columns: [t.a, t.b] }), check('a_before_b', sql`${t.a} < ${t.b}`), index('friendships_b').on(t.b)]);

export const blocks = pgTable('blocks', {
  blocker: owned('blocker').notNull(),
  blocked: owned('blocked').notNull(),
}, (t) => [primaryKey({ columns: [t.blocker, t.blocked] }), index('blocks_blocked').on(t.blocked)]);

export const reports = pgTable('reports', {
  id: uuid('id').primaryKey(),
  reporter: player('reporter'),
  reported: owned('reported'),
  roomCode: text('room_code'),
  reason: text('reason').notNull(),
  /** What they last wrote to the one reporting, as proof. */
  messages: jsonb('messages').$type<{ text: string; at: number }[]>(),
  createdAt: time('created_at').notNull(),
});

/** Chat. Kept for 30 days. */
export const messages = pgTable('messages', {
  id: uuid('id').primaryKey(),
  sender: owned('sender').notNull(),
  recipient: owned('recipient').notNull(),
  text: text('text').notNull(),
  seen: boolean('seen').notNull().default(false),
  createdAt: time('created_at').notNull(),
}, (t) => [index('messages_pair').on(t.recipient, t.sender, t.createdAt), index('messages_sender').on(t.sender), index('messages_created').on(t.createdAt)]);

export const rooms = pgTable('rooms', {
  code: text('code').primaryKey(),
  style: text('style').notNull(),
  letters: smallint('letters').notNull(),
  status: text('status').notNull(),
  player1: player('player1'),
  player2: player('player2'),
  state: jsonb('state').$type<RoomState>().notNull(),
  updatedAt: time('updated_at').notNull(),
  expiresAt: time('expires_at').notNull(),
}, (t) => [index('rooms_expires').on(t.expiresAt)]);

export const games = pgTable('games', {
  id: uuid('id').primaryKey(),
  style: text('style').notNull(),
  letters: smallint('letters').notNull(),
  startWord: text('start_word').notNull(),
  targetWord: text('target_word').notNull(),
  bestRoute: smallint('best_route'),
  player1: player('player1'),
  player2: player('player2'),
  /** Null in Together, where both win. */
  winner: player('winner'),
  ladders: jsonb('ladders').$type<Ladder[]>().notNull(),
  hints: smallint('hints').notNull().default(0),
  finishedAt: time('finished_at').notNull(),
}, (t) => [index('games_player1').on(t.player1, t.finishedAt), index('games_player2').on(t.player2, t.finishedAt)]);
