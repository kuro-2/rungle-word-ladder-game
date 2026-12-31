import type { Ladder, PlayerSlot, WordLength } from '@rungle/shared';
import type { RoomKind, RoomStatus, Style, Timer } from '@rungle/shared/protocol';

export type Person = { id: string; name: string; username: string; avatar: number };

/** Everything needed to bring a room back after a restart. Saved as one JSON value. */
export type RoomState = {
  code: string;
  kind: RoomKind;
  style: Style;
  letters: WordLength;
  timer: Timer;
  status: RoomStatus;
  players: [Person | null, Person | null];
  /** Chose to leave. Coming back clears it. */
  left: [boolean, boolean];
  /** Together: one shared ladder. Race: one each. */
  ladders: Ladder[];
  versions: number[];
  turn: PlayerSlot | null;
  firstTurn: PlayerSlot;
  /** Missed turns in a row. */
  missed: [number, number];
  hints: number;
  startBest: number;
  winner: PlayerSlot | null;
  endReason: 'solved' | 'idle' | null;
  undoAskedBy: PlayerSlot | null;
  nextAskedBy: PlayerSlot | null;
  round: number;
  lastMoveAt: number;
};
