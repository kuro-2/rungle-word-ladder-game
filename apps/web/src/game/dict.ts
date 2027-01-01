import { addWord, lookUp, makePuzzle, readWords, remember, toEntry, type Entry, type Found, type Puzzle, type WordLength, type WordList } from '@rungle/shared';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Dict = WordList & { meaning: (word: string) => Entry | undefined };

/** Kept on this phone: words found by a live check, and words played lately so puzzles don't repeat. */
type Kept = { found: Record<string, Entry>; recent: Partial<Record<WordLength, string[]>> };
const KEEP_FOUND = 1000;
const useKept = create<Kept>()(persist((): Kept => ({ found: {}, recent: {} }), { name: 'rungle.words', version: 1 }));

const loaded = new Map<WordLength, Dict>();
const loading = new Map<WordLength, Promise<Dict>>();

async function load(n: WordLength): Promise<Dict> {
  const res = await fetch(`/dict/${n}.txt`);
  // A missing file comes back as the app's own page, so look at the type too.
  if (!res.ok || res.headers.get('content-type')?.includes('html')) throw new Error(`dict ${n}: ${res.status}`);
  const raw = new Map<string, string[]>();
  const list = readWords(await res.text(), (word, rest) => raw.set(word, rest));
  for (const word of Object.keys(useKept.getState().found)) if (word.length === n) addWord(list.all, word);
  const dict: Dict = {
    ...list,
    meaning: (word) => {
      const own = raw.get(word);
      const entry = own && toEntry(own);
      return entry && entry.length > 1 ? entry : (useKept.getState().found[word] ?? entry);
    },
  };
  loaded.set(n, dict);
  return dict;
}

/** Loads only the chosen length. The service worker keeps it for playing offline. */
export function loadDict(n: WordLength): Promise<Dict> {
  let promise = loading.get(n);
  if (!promise) {
    promise = load(n);
    promise.catch(() => loading.delete(n));
    loading.set(n, promise);
  }
  return promise;
}

const asking = new Map<string, Promise<Found>>();
/** Asks the live dictionary about one word and remembers real ones on this phone. */
export function askDictionary(word: string): Promise<Found> {
  const known = useKept.getState().found[word];
  if (known) return Promise.resolve(known);
  let answer = asking.get(word);
  if (!answer) {
    answer = lookUp(word, (url, init) => fetch(url, init)).then((found) => {
      if (found === 'unsure') asking.delete(word); // try again next time
      else if (found) {
        useKept.setState((s) => ({ found: Object.fromEntries([...Object.entries(s.found), [word, found]].slice(-KEEP_FOUND)) }));
        const list = loaded.get(word.length as WordLength);
        if (list) addWord(list.all, word);
      }
      return found;
    });
    asking.set(word, answer);
  }
  return answer;
}

/** A new puzzle without the words played lately on this phone. */
export const newPuzzle = (dict: Dict, n: WordLength): Puzzle => makePuzzle(dict, useKept.getState().recent[n]);
export const played = (n: WordLength, start: string, target: string) =>
  useKept.setState((s) => ({ recent: { ...s.recent, [n]: remember(s.recent[n] ?? [], start, target) } }));

export function useDict(n: WordLength | undefined): { dict: Dict | null; failed: boolean; retry: () => void } {
  const [, redraw] = useState(0);
  const [failed, setFailed] = useState<WordLength | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!n || loaded.has(n)) return;
    let live = true;
    loadDict(n).then(() => live && redraw((x) => x + 1), () => live && setFailed(n));
    return () => { live = false; };
  }, [n, attempt]);
  return {
    dict: (n && loaded.get(n)) ?? null,
    failed: failed !== null && failed === n && !loaded.has(n),
    retry: () => { setFailed(null); setAttempt((a) => a + 1); },
  };
}
