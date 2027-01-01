import type { Ladder, LadderStatus, PlayerSlot, Reject, WordSet } from './types';
import { UNSAID } from '../words/unsaid';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const otherSlot = (slot: PlayerSlot): PlayerSlot => (slot === 0 ? 1 : 0);

export function newLadder(start: string, target: string): Ladder {
  return { start, target, moves: [{ word: start, by: null, index: null }], banned: [] };
}

export function currentWord(ladder: Ladder): string {
  return ladder.moves[ladder.moves.length - 1]?.word ?? ladder.start;
}

/** Swaps made so far. */
export const swaps = (ladder: Ladder): number => ladder.moves.length - 1;

export function swapLetter(word: string, index: number, letter: string): string {
  return word.slice(0, index) + letter + word.slice(index + 1);
}

/** Every position where two words of the same length differ. */
export function diffs(a: string, b: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) out.push(i);
  return out;
}

export function neighbours(word: string, words: WordSet): string[] {
  const out: string[] = [];
  for (let i = 0; i < word.length; i++) {
    for (const letter of ALPHABET) {
      if (letter === word[i]) continue;
      const next = swapLetter(word, i, letter);
      if (words.has(next)) out.push(next);
    }
  }
  return out;
}

/** Used and banned words, never the target. */
export function blockedWords(ladder: Ladder): Set<string> {
  const blocked = new Set([...ladder.moves.map((m) => m.word), ...ladder.banned]);
  blocked.delete(ladder.target);
  return blocked;
}

export function checkMove(
  ladder: Ladder,
  next: string,
  words: WordSet,
): { ok: true; index: number } | { ok: false; reason: Reject } {
  const current = currentWord(ladder);
  if (next.length !== current.length) return { ok: false, reason: 'WRONG_LENGTH' };
  const changed = diffs(current, next);
  const index = changed[0];
  if (index === undefined || changed.length !== 1) return { ok: false, reason: 'NOT_ONE_LETTER' };
  if (!words.has(next)) return { ok: false, reason: 'NOT_A_WORD' };
  if (ladder.moves.some((m) => m.word === next)) return { ok: false, reason: 'ALREADY_USED' };
  if (ladder.banned.includes(next)) return { ok: false, reason: 'BANNED' };
  return { ok: true, index };
}

/** Adds a word that `checkMove` has accepted. Returns a new ladder. */
export function applyMove(ladder: Ladder, next: string, by: PlayerSlot): Ladder {
  const index = diffs(currentWord(ladder), next)[0] ?? null;
  return { ...ladder, moves: [...ladder.moves, { word: next, by, index }] };
}

export const canGoBack = (ladder: Ladder): boolean => ladder.moves.length > 1;

/** "Go back one": takes off the last word and bans it. The start word always stays. */
export function goBack(ladder: Ladder): Ladder {
  const last = ladder.moves[ladder.moves.length - 1];
  if (!last || !canGoBack(ladder)) return ladder;
  return { ...ladder, moves: ladder.moves.slice(0, -1), banned: [...ladder.banned, last.word] };
}

/** Each word's neighbours, worked out once per word list. Add words with `addWord` so this stays right. */
const known = new WeakMap<WordSet, Map<string, string[]>>();
export function knownNeighbours(word: string, words: WordSet): string[] {
  let byWord = known.get(words);
  if (!byWord) known.set(words, (byWord = new Map()));
  let found = byWord.get(word);
  if (!found) byWord.set(word, (found = neighbours(word, words)));
  return found;
}

/** Adds a word found by a live check, so routes can use it from now on. */
export function addWord(words: Set<string>, word: string): void {
  if (words.has(word)) return;
  words.add(word);
  const byWord = known.get(words);
  for (const near of neighbours(word, words)) byWord?.get(near)?.push(word);
}

/**
 * Shortest path from `from` to `target`, both included. Searches from both ends at once and always
 * grows the smaller side, so a pair with no ladder is found out quickly too.
 * The target is always allowed as the last step, even when it is not in `words`,
 * so a rare target can still have a route made of everyday words.
 */
export function route(
  from: string,
  target: string,
  words: WordSet,
  blocked: ReadonlySet<string> = new Set(),
): string[] | null {
  if (from === target) return [from];
  if (from.length !== target.length) return null;
  type Side = { goal: string; cameFrom: Map<string, string | null>; edge: string[] };
  const up: Side = { goal: target, cameFrom: new Map([[from, null]]), edge: [from] };
  const down: Side = { goal: from, cameFrom: new Map([[target, null]]), edge: [target] };

  const trail = (side: Side, word: string): string[] => {
    const path: string[] = [];
    for (let w: string | null | undefined = word; w; w = side.cameFrom.get(w)) path.push(w);
    return path;
  };
  while (up.edge.length && down.edge.length) {
    const side = up.edge.length <= down.edge.length ? up : down;
    const other = side === up ? down : up;
    const next: string[] = [];
    for (const word of side.edge) {
      const near = knownNeighbours(word, words);
      // The two ends may be missing from `words`, so look for them separately.
      const meet = diffs(word, side.goal).length === 1 ? side.goal : near.find((w) => other.cameFrom.has(w));
      if (meet) {
        const mine = trail(side, word).reverse(), theirs = trail(other, meet);
        return side === up ? [...mine, ...theirs] : [...mine, ...theirs].reverse();
      }
      for (const w of near) {
        if (side.cameFrom.has(w) || blocked.has(w)) continue;
        side.cameFrom.set(w, word);
        next.push(w);
      }
    }
    side.edge = next;
  }
  return null;
}

/** Best route from the current word: everyday words first, then the full list, and words the game would rather not say last. */
export function bestRoute(ladder: Ladder, everyday: WordSet, all: WordSet): string[] | null {
  const from = currentWord(ladder);
  const blocked = blockedWords(ladder);
  return route(from, ladder.target, everyday, blocked) 
    ?? route(from, ladder.target, all, new Set([...blocked, ...UNSAID])) ?? route(from, ladder.target, all, blocked);
}

/** The same, as a number of swaps. */
export function bestSwaps(ladder: Ladder, everyday: WordSet, all: WordSet): number | null {
  const path = bestRoute(ladder, everyday, all);
  return path ? path.length - 1 : null;
}

export function legalMoves(ladder: Ladder, words: WordSet): string[] {
  const used = new Set([...ladder.moves.map((m) => m.word), ...ladder.banned]);
  return neighbours(currentWord(ladder), words).filter((w) => !used.has(w));
}

export function status(ladder: Ladder, all: WordSet): LadderStatus {
  if (currentWord(ladder) === ladder.target) return 'won';
  if (legalMoves(ladder, all).length === 0) return 'stuck';
  return route(currentWord(ladder), ladder.target, all, blockedWords(ladder)) ? 'playing' : 'noRoute';
}

/** Level 1 says which letter to change. Level 2 also says what to change it to. */
export function hint(
  ladder: Ladder,
  level: 1 | 2,
  everyday: WordSet,
  all: WordSet,
): { index: number; letter?: string } | null {
  const next = bestRoute(ladder, everyday, all)?.[1];
  if (!next) return null;
  const index = diffs(currentWord(ladder), next)[0];
  if (index === undefined) return null;
  return level === 1 ? { index } : { index, letter: next[index] };
}
