import type { WordList } from '../words/wordlist';
import { bestSwaps, knownNeighbours, newLadder } from './engine';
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

const SHORTEST = 3;
const LONGEST = 7;
const KEEP = 400;

/** Adds a pair to the words someone has played lately. */
export const remember = (recent: readonly string[], ...pair: string[]): string[] => [...recent, ...pair].slice(-KEEP);

/**
 * Makes a new puzzle on the spot, always solvable with everyday words.
 * Picks a start word, walks outwards one swap at a time to see everything it can reach, then picks how
 * hard it should be and a word at that distance. Words in `recent` (oldest first) are left out; only when
 * nothing else is left do the oldest of them come back, and then in new pairs for as long as there are any.
 */
export function makePuzzle(
  { everyday, ends }: Pick<WordList, 'everyday' | 'ends'>,
  recent: readonly string[] = [],
  random: () => number = Math.random,
): Puzzle {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const goals = new Set(ends);
  const pairs = new Set<string>();
  for (let i = 0; i + 1 < recent.length; i += 2) pairs.add(`${recent[i]} ${recent[i + 1]}`).add(`${recent[i + 1]} ${recent[i]}`);
  for (let keep = recent.length; ; keep = Math.floor(keep / 2)) {
    const avoid = new Set(keep ? recent.slice(-keep) : []);
    const starts = ends.filter((w) => !avoid.has(w));
    while (starts.length) {
      const at = Math.floor(random() * starts.length);
      const start = starts[at]!;
      starts[at] = starts[starts.length - 1]!;
      starts.pop();
      const seen = new Set([start]);
      const byDistance: [number, string[]][] = [];
      let edge = [start];
      for (let swaps = 1; swaps <= LONGEST && edge.length; swaps++) {
        const next: string[] = [];
        for (const word of edge) for (const w of knownNeighbours(word, everyday)) if (!seen.has(w)) { seen.add(w); next.push(w); }
        const found = swaps < SHORTEST ? [] : next.filter((w) => goals.has(w) && !avoid.has(w) && !pairs.has(`${start} ${w}`));
        if (found.length) byDistance.push([swaps, found]);
        edge = next;
      }
      if (!byDistance.length) continue;
      const [swaps, targets] = pick(byDistance);
      return [start, pick(targets), swaps];
    }
    if (!keep && !pairs.size) throw new Error('No puzzles');
    if (!keep) pairs.clear();
  }
}
