import { z } from 'zod';
import type { Ladder, LadderStatus, Move, PlayerSlot, WordLength } from './engine/types';
import { AVATAR_COUNT, CHAT_MAX, REACTIONS } from './reactions';

export * from './reactions';

export const REPORT_REASONS = ['rude_name', 'annoying', 'cheating', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type Style = 'together' | 'race';
export type Timer = 0 | 30 | 60;
export type RoomKind = 'friend' | 'anyone';
export type RoomStatus = 'waiting' | 'playing' | 'finished';

// ---- messages from the phone

const letters = z.union([z.literal(3), z.literal(4), z.literal(5), z.literal(6)]);
const word = z.string().regex(/^[A-Z]{3,6}$/);
const code = z.string().regex(/^[A-Z0-9]{6}$/);
const chatText = z.string().max(CHAT_MAX * 2)
  .transform((s) => s.normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, ' ').trim())
  .pipe(z.string().min(1).max(CHAT_MAX));
const nothing = z.object({}).optional();

export const clientMessages = {
  'room:create': z
    .object({
      letters,
      style: z.enum(['together', 'race']),
      timer: z.union([z.literal(0), z.literal(30), z.literal(60)]),
      start: word.optional(),
      target: word.optional(),
    })
    .refine((m) => (m.start === undefined) === (m.target === undefined)),
  'room:join': z.object({ code }),
  'room:leave': nothing,
  'move:play': z.object({ word, version: z.number().int().nonnegative() }),
  'move:hint': z.object({ level: z.union([z.literal(1), z.literal(2)]) }),
  'undo:ask': nothing,
  'undo:answer': z.object({ yes: z.boolean() }),
  'round:next': nothing,
  react: z.object({ id: z.number().int().min(0).max(REACTIONS.length - 1) }),
  'queue:join': z.object({ letters }),
  'queue:leave': nothing,
  'friend:invite': z.object({ playerId: z.uuid(), code }),
  'chat:send': z.object({ playerId: z.uuid(), text: chatText }),
  'chat:seen': z.object({ playerId: z.uuid() }),
} as const;

export type ClientEvent = keyof typeof clientMessages;
export type ClientData<E extends ClientEvent> = z.infer<(typeof clientMessages)[E]>;

export type ErrorCode =
  | 'BAD_MESSAGE' | 'TOO_FAST' | 'SERVER_ERROR'
  | 'NOT_FOUND' | 'ROOM_FULL' | 'NOT_IN_ROOM'
  | 'BAD_WORDS' | 'NOT_PLAYING' | 'NOT_YOUR_TURN' | 'STALE' | 'NOT_ALLOWED'
  | 'WRONG_LENGTH' | 'NOT_ONE_LETTER' | 'NOT_A_WORD' | 'CANT_CHECK' | 'ALREADY_USED' | 'BANNED';

export type Ack<T = unknown> = ({ ok: true } & T) | { ok: false; code: ErrorCode };

export type AckData = {
  'room:create': { code: string };
  'room:join': { room: RoomView };
  'move:play': { version: number };
  'move:hint': { index: number; letter?: string; hints: number };
  'chat:send': { message: ChatMessage };
};
export type AckFor<E extends ClientEvent> = Ack<E extends keyof AckData ? AckData[E] : unknown>;

// ---- messages from the server

/** `at` is the server's clock. */
export type ChatMessage = { id: string; from: string; to: string; text: string; at: number };

export type PlayerView = {
  id: string;
  name: string;
  username: string;
  avatar: number;
  online: boolean;
  /** They chose to leave, not just lost connection. */
  left: boolean;
  /** Server time when we stop waiting for them. */
  graceEndsAt: number | null;
};

/** Everything one player may see. In Race the other ladder stays hidden until the end. */
export type RoomView = {
  code: string;
  kind: RoomKind;
  style: Style;
  letters: WordLength;
  timer: Timer;
  status: RoomStatus;
  slot: PlayerSlot;
  players: [PlayerView | null, PlayerView | null];
  ladder: Ladder;
  otherLadder: Ladder | null;
  ladderStatus: LadderStatus;
  version: number;
  turn: PlayerSlot | null;
  turnEndsAt: number | null;
  /** Swaps left from the current word. Null means no way through. */
  bestRoute: number | null;
  /** Best route from the start word, for the result. */
  startBest: number;
  /** Race only: the other player's swaps to go. */
  toGo: number | null;
  winner: PlayerSlot | null;
  endReason: 'solved' | 'idle' | null;
  hints: number;
  undoAskedBy: PlayerSlot | null;
  nextAskedBy: PlayerSlot | null;
  round: number;
  /** Server clock, so phones with a wrong clock still count down correctly. */
  now: number;
};

export type ServerEvents = {
  'room:state': (room: RoomView) => void;
  'move:played': (m: {
    move: Move; version: number; turn: PlayerSlot | null; turnEndsAt: number | null;
    bestRoute: number | null; ladderStatus: LadderStatus; now: number;
  }) => void;
  'race:progress': (m: { slot: PlayerSlot; toGo: number | null }) => void;
  'game:over': (m: { winner: PlayerSlot | null; ladders: Ladder[]; bestRoute: number }) => void;
  'undo:asked': (m: { by: PlayerSlot }) => void;
  'undo:done': (m: { version: number }) => void;
  'player:presence': (m: { slot: PlayerSlot; online: boolean; left: boolean; graceEndsAt: number | null; now: number }) => void;
  'queue:matched': (m: { code: string }) => void;
  reacted: (m: { slot: PlayerSlot; id: number }) => void;
  'friend:invited': (m: { from: { id: string; name: string; avatar: number }; code: string }) => void;
  /** Goes to both people, on every phone and tab they have open. */
  'chat:message': (m: { message: ChatMessage; name: string }) => void;
  'friend:changed': (m: Record<string, never>) => void;
  /** Addition to the documented list: this phone is out of the room, and why. */
  'room:closed': (m: { reason: 'noShow' | 'replaced' | 'gone' }) => void;
};

// ---- HTTP

export const nameSchema = z
  .string()
  .transform((s) => s.normalize('NFC').replace(/\s+/g, ' ').trim())
  .pipe(z.string().min(2).max(14).regex(/^[\p{L}\p{M}\p{N} ._'-]+$/u));
export const avatarSchema = z.number().int().min(0).max(AVATAR_COUNT - 1);
export const profileSchema = z.object({ name: nameSchema, avatar: avatarSchema });

export type Me = { id: string; name: string; username: string; avatar: number; google: boolean };
export type SignedIn = { token: string; me: Me };
export type FriendStatus = 'online' | 'playing' | 'away';
export type FriendView = {
  id: string; name: string; username: string; avatar: number;
  status: FriendStatus; lastSeenAt: string | null;
  /** Messages from them not read yet. */
  unread: number;
};
export type PersonView = { id: string; name: string; username: string; avatar: number };
export type FriendsView = { friends: FriendView[]; asking: PersonView[]; asked: PersonView[] };
export type HttpError =
  | 'BAD_REQUEST' | 'RUDE_NAME' | 'NOT_SIGNED_IN' | 'TOO_FAST' | 'NOT_FOUND'
  | 'THAT_IS_YOU' | 'GOOGLE_FAILED' | 'SERVER_ERROR';
