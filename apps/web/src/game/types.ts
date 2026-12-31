import type { Ladder, LadderStatus, PlayerSlot, WordLength } from '@rungle/shared';

export type Other = {
  id: string | null;
  username: string | null;
  name: string;
  avatar: number;
  online: boolean;
  left: boolean;
  /** This phone's time when we stop waiting for them. */
  graceEndsAt: number | null;
};

/** What the game screen draws. Local and online games both produce this. */
export type GameView = {
  /** Changes with every new pair of words. */
  id: string;
  mode: 'friend' | 'anyone' | 'bot' | 'solo';
  style: 'together' | 'race';
  letters: WordLength;
  me: PlayerSlot;
  other: Other | null;
  ladder: Ladder;
  otherLadder: Ladder | null;
  ladderStatus: LadderStatus;
  finished: boolean;
  endReason: 'solved' | 'idle' | null;
  winner: PlayerSlot | null;
  /** Null in Race, where both play at once. */
  turn: PlayerSlot | null;
  /** This phone's time. */
  turnEndsAt: number | null;
  bestRoute: number | null;
  startBest: number;
  hints: number;
  toGo: number | null;
  undoAskedBy: PlayerSlot | null;
  nextAskedBy: PlayerSlot | null;
  /** A move is on its way to the server, or the connection is down. */
  waiting: boolean;
  lostConnection: boolean;
  said: { slot: PlayerSlot; text: string } | null;
};

export type GameActions = {
  /** Resolves to a message when the word is refused. */
  play: (word: string) => Promise<string | null>;
  hint: (level: 1 | 2) => Promise<{ index: number; letter?: string } | null>;
  undo: () => void;
  answerUndo: (yes: boolean) => void;
  next: () => void;
  leave: () => void;
  react: (id: number) => void;
  finishWithBot: () => void;
};
