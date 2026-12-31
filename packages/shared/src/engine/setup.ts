import { bestSwaps, newLadder } from './engine';
import type { Puzzle, WordLength, WordSet } from './types';

export type PairProblem = 'WRONG_LENGTH' | 'SAME_WORD' | 'UNKNOWN_WORD' | 'NO_ROUTE';
export type PairCheck =
  | { ok: true; swaps: number; message: string }
  | { ok: false; problem: PairProblem; message: string };

export const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

/** R7: a game never starts unless a ladder exists. One clear message for each case. */
export function checkPair(
  start: string,
  target: string,
  letters: WordLength,
  everyday: WordSet,
  all: WordSet,
): PairCheck {
  const no = (problem: PairProblem, message: string): PairCheck => ({ ok: false, problem, message });
  if (start.length !== letters || target.length !== letters)
    return no('WRONG_LENGTH', `Both words need ${letters} letters.`);
  if (start === target) return no('SAME_WORD', 'Pick two different words.');
  for (const word of [start, target])
    if (!all.has(word)) return no('UNKNOWN_WORD', `${word} isn't in our word list.`);
  const best = bestSwaps(newLadder(start, target), everyday, all);
  if (best === null) return no('NO_ROUTE', "There's no ladder between these. Try another pair.");
  return { ok: true, swaps: best, message: `This works. Best route: ${plural(best, 'swap')}.` };
}

/** A random suggested pair, different from the last one. */
export function pickPuzzle(
  puzzles: readonly Puzzle[],
  previous?: { start: string; target: string } | null,
  random: () => number = Math.random,
): Puzzle {
  const pool = previous
    ? puzzles.filter(([a, b]) => a !== previous.start || b !== previous.target)
    : puzzles;
  const puzzle = pool[Math.floor(random() * pool.length)] ?? puzzles[0];
  if (!puzzle) throw new Error('No puzzles');
  return puzzle;
}
