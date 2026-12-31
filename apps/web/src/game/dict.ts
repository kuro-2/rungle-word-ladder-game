import type { Puzzle, WordLength } from '@rungle/shared';
import { useEffect, useState } from 'react';

export type Entry = [base: string, ...meanings: [pos: string, text: string][]];
export type Dict = { entries: Record<string, Entry>; all: Set<string>; everyday: Set<string>; puzzles: Puzzle[] };

const loaded = new Map<WordLength, Dict>();
const loading = new Map<WordLength, Promise<Dict>>();

async function read<T>(file: string): Promise<T> {
  const res = await fetch(`/dict/${file}.json`);
  if (!res.ok) throw new Error(`dict ${file}: ${res.status}`);
  return (await res.json()) as T;
}

/** Loads only the chosen length. The service worker keeps it for playing offline. */
export function loadDict(n: WordLength): Promise<Dict> {
  let promise = loading.get(n);
  if (!promise) {
    promise = Promise.all([read<Dict['entries']>(`${n}`), read<string[]>(`everyday-${n}`), read<Puzzle[]>(`puzzles-${n}`)])
      .then(([entries, everyday, puzzles]) => {
        const dict = { entries, all: new Set(Object.keys(entries)), everyday: new Set(everyday), puzzles };
        loaded.set(n, dict);
        return dict;
      });
    promise.catch(() => loading.delete(n));
    loading.set(n, promise);
  }
  return promise;
}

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
