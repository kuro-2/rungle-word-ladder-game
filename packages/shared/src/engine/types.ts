export type PlayerSlot = 0 | 1;
export type WordLength = 3 | 4 | 5 | 6;
export const LENGTHS: readonly WordLength[] = [3, 4, 5, 6];

/** One rung. The start word has `by` and `index` null. */
export type Move = { word: string; by: PlayerSlot | null; index: number | null };

export type Ladder = {
  start: string;
  target: string;
  moves: Move[];
  /** Words taken off with "Go back one". They stay banned for this ladder. */
  banned: string[];
};

export type Reject = 'WRONG_LENGTH' | 'NOT_ONE_LETTER' | 'NOT_A_WORD' | 'ALREADY_USED' | 'BANNED';
export type LadderStatus = 'playing' | 'won' | 'stuck' | 'noRoute';

/** Anything that can answer "is this a word?": a Set, or a Map with meanings. */
export type WordSet = { has(word: string): boolean };

export type Puzzle = [start: string, target: string, swaps: number, level: string];
