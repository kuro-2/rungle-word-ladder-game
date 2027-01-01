import fs from 'node:fs';
import { readWords, toEntry, type Entry } from '../src';
export const load = (n: number) => {
  const entries: Record<string, Entry> = {};
  const text = fs.readFileSync(new URL(`../../../apps/web/public/dict/${n}.txt`, import.meta.url), 'utf8');
  return { ...readWords(text, (word, rest) => { entries[word] = toEntry(rest); }), entries };
};
