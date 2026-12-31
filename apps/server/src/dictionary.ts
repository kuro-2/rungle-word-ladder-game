import { LENGTHS, type Puzzle, type WordLength } from '@rungle/shared';
import fs from 'node:fs';

export type Words = { all: Set<string>; everyday: Set<string>; puzzles: Puzzle[] };

// Next to the bundle once built, in the web app while developing.
const folder = [new URL('./dict/', import.meta.url), new URL('../../web/public/dict/', import.meta.url)].find((u) => fs.existsSync(u));
const read = <T>(file: string): T => JSON.parse(fs.readFileSync(new URL(`${file}.json`, folder), 'utf8')) as T;

/** Word lists only. Meanings are dropped to save memory. */
export const words = Object.fromEntries(
  LENGTHS.map((n) => [n, {
    all: new Set(Object.keys(read<Record<string, unknown>>(`${n}`))),
    everyday: new Set(read<string[]>(`everyday-${n}`)),
    puzzles: read<Puzzle[]>(`puzzles-${n}`),
  }]),
) as Record<WordLength, Words>;
