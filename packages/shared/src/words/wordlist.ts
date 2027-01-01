/** First item is the base word ("WENT" has "GO") or empty. Then up to three meanings. */
export type Entry = [base: string, ...meanings: [kind: string, text: string][]];

export type WordList = {
  /** Every word we know without asking. Grows as live checks find more. */
  all: Set<string>;
  /** Common words, for bots, hints and the best route. */
  everyday: Set<string>;
  /** Friendly, well-known words that may start or end a puzzle. */
  ends: string[];
};

/**
 * Reads the built word data: one word per line, split by tabs.
 * WORD, level (1 accepted, 2 everyday, 3 may start or end a puzzle), base word, then "kind:meaning" up to three times.
 */
export function readWords(text: string, onEntry?: (word: string, rest: string[]) => void): WordList {
  const all = new Set<string>(), everyday = new Set<string>(), ends: string[] = [];
  for (const line of text.split('\n')) {
    if (!line) continue;
    const [word = '', level = '1', ...rest] = line.split('\t');
    all.add(word);
    if (level >= '2') everyday.add(word);
    if (level === '3') ends.push(word);
    onEntry?.(word, rest);
  }
  return { all, everyday, ends };
}

export const toEntry = ([base = '', ...meanings]: string[]): Entry => [
  base,
  ...meanings.map((m): [string, string] => [m.slice(0, m.indexOf(':')), m.slice(m.indexOf(':') + 1)]),
];
