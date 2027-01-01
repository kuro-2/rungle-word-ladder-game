import { SLURS } from './slurs';
import type { Entry } from './wordlist';

/** A real word with its meanings, `null` for not a word, or `unsure` when the dictionary can't be reached. */
export type Found = Entry | null | 'unsure';
type Fetch = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

const SOURCE = 'https://en.wiktionary.org/api/rest_v1/page/definition/';
const WAIT_MS = 5000;
const RETRY_MS = 800;

// Names, symbols, prefixes and single letters are not words for a ladder.
const KINDS: Record<string, string> = {
  noun: 'noun', verb: 'verb', adjective: 'adj', adverb: 'adv', pronoun: 'other', preposition: 'other', conjunction: 'other',
  interjection: 'other', determiner: 'other', article: 'other', numeral: 'other', particle: 'other', contraction: 'other',
};
const NOT_REAL = /misspelling|letter-case|eye dialect|nonstandard spelling|(initialism|abbreviation|acronym|clipping of the phrase)\b|ISO \d/i;
const FORM = /\b(?:plural|past|participle|tense|comparative|superlative|singular|gerund)\b.* of ([a-z]+)\b/i;
const RUDE = /sex|genital|intercourse|offensive|slur|breast|prostitut|penis|vulgar|obscene|ethnic/i;

const plain = (html: string) => html
  .replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, '')
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&[lg]t;/g, '')
  .replace(/\s+/g, ' ').trim();

/** Decides from Wiktionary's answer whether this is an English word. */
export function judge(answer: unknown): Entry | null {
  const sections = (answer as { en?: { partOfSpeech?: string; definitions?: { definition?: string }[] }[] } | null)?.en;
  if (!Array.isArray(sections)) return null;
  let base = '', real = false;
  const meanings: [string, string][] = [];
  for (const { partOfSpeech = '', definitions = [] } of sections) {
    const kind = KINDS[partOfSpeech.toLowerCase()];
    if (!kind) continue;
    for (const { definition = '' } of definitions) {
      const text = plain(definition);
      if (!text || NOT_REAL.test(text)) continue;
      real = true;
      const form = FORM.exec(text);
      if (form) base ||= form[1]!.toUpperCase();
      if (meanings.length < 3 && !RUDE.test(text)) meanings.push([kind, text.replace(/[.;:]$/, '').slice(0, 160)]);
    }
  }
  return real ? [base, ...meanings] : null;
}

/** Asks Wiktionary, the open dictionary, about one word. Free, no key, works from phones and the server. */
export async function lookUp(word: string, fetcher: Fetch, headers?: Record<string, string>): Promise<Found> {
  if (!/^[A-Z]{3,6}$/.test(word) || SLURS.has(word)) return null;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT_MS);
  try {
    const ask = () => fetcher(SOURCE + word.toLowerCase(), { headers, signal: stop.signal });
    let res = await ask();
    if (!res.ok && res.status !== 404) { // busy: wait a moment and try once more
      await new Promise((r) => setTimeout(r, RETRY_MS));
      res = await ask();
    }
    if (res.status === 404) return null;
    return res.ok ? judge(await res.json()) : 'unsure';
  } catch {
    return 'unsure';
  } finally {
    clearTimeout(timer);
  }
}
