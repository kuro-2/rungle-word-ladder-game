import { addWord, LENGTHS, lookUp, makePuzzle, readWords, remember, type Puzzle, type WordLength, type WordList } from '@rungle/shared';
import fs from 'node:fs';

// Next to the bundle once built, in the web app while developing.
const folder = [new URL('./dict/', import.meta.url), new URL('../../web/public/dict/', import.meta.url)].find((u) => fs.existsSync(u));

/** Word lists only. Meanings are dropped to save memory. */
export const words = Object.fromEntries(
  LENGTHS.map((n) => [n, readWords(fs.readFileSync(new URL(`${n}.txt`, folder), 'utf8'))]),
) as Record<WordLength, WordList>;

// ---- words we don't carry

const KEEP = 5000;
const trim = (map: Map<string, unknown>) => { if (map.size > KEEP) map.delete(map.keys().next().value!); };
const answers = new Map<string, Promise<'yes' | 'no' | 'unsure'>>();

/** Checks a word with the live dictionary once, then remembers the answer. Nothing goes to our database. */
export function isReal(word: string): Promise<'yes' | 'no' | 'unsure'> {
  const list = words[word.length as WordLength];
  if (!list) return Promise.resolve('no');
  if (list.all.has(word)) return Promise.resolve('yes');
  let answer = answers.get(word);
  if (!answer) {
    answer = lookUp(word, fetch, { 'User-Agent': 'word-ladder-game/1.0' }).then((found) => {
      if (found === 'unsure') { answers.delete(word); return 'unsure'; }
      if (!found) return 'no';
      addWord(list.all, word);
      answers.delete(word);
      return 'yes';
    });
    answers.set(word, answer);
    trim(answers);
  }
  return answer;
}

// ---- puzzles

const recent = new Map<string, string[]>();
const key = (playerId: string, n: WordLength) => `${playerId}:${n}`;

/** A new puzzle without words these players had lately. In memory only. */
export function newPuzzle(playerIds: string[], n: WordLength, random?: () => number): Puzzle {
  return makePuzzle(words[n], playerIds.flatMap((id) => recent.get(key(id, n)) ?? []), random);
}
export function played(playerIds: string[], n: WordLength, start: string, target: string): void {
  for (const id of playerIds) {
    const k = key(id, n), list = remember(recent.get(k) ?? [], start, target);
    recent.delete(k); // the newest players stay longest
    recent.set(k, list);
    trim(recent);
  }
}
