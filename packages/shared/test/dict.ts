import fs from 'node:fs';
import type { Puzzle } from '../src';
const read = (f: string) =>
  JSON.parse(fs.readFileSync(new URL(`../../../apps/web/public/dict/${f}.json`, import.meta.url), 'utf8'));
export const load = (n: number) => {
  const entries = read(String(n)) as Record<string, [string, ...[string, string][]]>;
  return {
    entries,
    all: new Set(Object.keys(entries)),
    everyday: new Set(read(`everyday-${n}`) as string[]),
    puzzles: read(`puzzles-${n}`) as Puzzle[],
  };
};
