import type { Entry } from './wordlist';

/** A real word with its meanings, `null` for not a word, or `unsure` when the dictionary can't be reached. */
export type Found = Entry | null | 'unsure';
type Fetch = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

const SOURCE = 'https://en.wiktionary.org/api/rest_v1/page/definition/';
const WAIT_MS = 5000;
const RETRY_MS = 800;

// Names, symbols and prefixes are not words for a ladder. Slang, swear words and short forms (LOL) are.
const KINDS: Record<string, string> = {
  noun: 'noun', verb: 'verb', adjective: 'adj', adverb: 'adv', pronoun: 'other', preposition: 'other', conjunction: 'other',
  interjection: 'other', determiner: 'other', article: 'other', phrase: 'other', numeral: 'other', particle: 'other', contraction: 'other',
};
const isTypo = (text: string) => /ISO \d/.test(text) || (/misspelling/i.test(text) && !/deliberate/i.test(text));
const FORM = /\b(?:plural|past|participle|tense|comparative|superlative|singular|gerund)\b.* of ([a-z]+)\b/i;
// Kinder meanings come first. A rude one shows only when there is no other.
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
  const clean: [string, string][] = [], rude: [string, string][] = [];
  for (const { partOfSpeech = '', definitions = [] } of sections) {
    const kind = KINDS[partOfSpeech.toLowerCase()];
    if (!kind) continue;
    for (const { definition = '' } of definitions) {
      const text = plain(definition);
      if (!text || isTypo(text)) continue;
      real = true;
      const form = FORM.exec(text);
      if (form) base ||= form[1]!.toUpperCase();
      (RUDE.test(text) ? rude : clean).push([kind, text.replace(/[.;:]$/, '').slice(0, 160)]);
    }
  }
  return real ? [base, ...(clean.length ? clean : rude).slice(0, 3)] : null;
}

/** Asks Wiktionary, the open dictionary, about one word. Free, no key, works from phones and the server. */
export async function lookUp(word: string, fetcher: Fetch, headers?: Record<string, string>): Promise<Found> {
  if (!/^[A-Z]{3,6}$/.test(word)) return null;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT_MS);
  try {
    const ask = async (page: string): Promise<Found> => {
      const get = () => fetcher(SOURCE + page, { headers, signal: stop.signal });
      let res = await get();
      if (!res.ok && res.status !== 404) { // busy: wait a moment and try once more
        await new Promise((r) => setTimeout(r, RETRY_MS));
        res = await get();
      }
      if (res.status === 404) return null;
      return res.ok ? judge(await res.json()) : 'unsure';
    };
    return (await ask(word.toLowerCase())) ?? (await ask(word)); // short forms such as DNA have their page in capitals
  } catch {
    return 'unsure';
  } finally {
    clearTimeout(timer);
  }
}
