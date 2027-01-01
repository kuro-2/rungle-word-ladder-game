import { describe, expect, it } from 'vitest';
import { addWord, botMove, hint, judge, newLadder, lookUp, makePuzzle, remember, route } from '../src';
import { UNSAID } from '../src/words/unsaid';
import { load } from './dict';

const lists = Object.fromEntries([3, 4, 5, 6].map((n) => [n, load(n)])) as Record<number, ReturnType<typeof load>>;
const html = (partOfSpeech: string, ...definitions: string[]) => ({ en: [{ partOfSpeech, definitions: definitions.map((definition) => ({ definition })) }] });
const reply = (status: number, body: unknown = {}) => async () => ({ ok: status === 200, status, json: async () => body });

describe('word data', () => {
  it('has meanings for THE, WITH and WENT', () => {
    expect(lists[3]!.entries.THE!.length).toBeGreaterThan(1);
    expect(lists[4]!.entries.WITH!.length).toBeGreaterThan(1);
    expect(lists[4]!.entries.WENT![0]).toBe('GO');
  });
  it('knows ordinary words the source package left out, but never suggests them', () => {
    for (const w of ['PAWN', 'LUST', 'BUTT', 'SNATCH', 'PAWNS']) {
      expect(lists[w.length]!.all.has(w), w).toBe(true);
      expect(lists[w.length]!.everyday.has(w), w).toBe(false);
    }
  });
});

describe('slang and swear words', () => {
  it('are accepted, work offline, and never start a puzzle or count as everyday', () => {
    for (const w of ['FUCK', 'SHIT', 'BITCH', 'CUNT', 'WANKER', 'LOL', 'BRB', 'YOLO', 'SIMP', 'RIZZ', 'THICC', 'YEET', 'SUS', 'DNA', ...UNSAID].filter((x) => x.length <= 6)) {
      const list = lists[w.length]!;
      expect(list.all.has(w), w).toBe(true);
      expect(list.ends.includes(w), w).toBe(false);
      if (UNSAID.has(w)) expect(list.everyday.has(w), w).toBe(false);
    }
    expect(lists[4]!.entries.FUCK!.length).toBeGreaterThan(1);
  });
  it('ordinary words keep their ordinary meaning', () => {
    expect(lists[4]!.entries.COWS![0]).toBe('COW');
    expect(lists[5]!.entries.ROOTS![0]).toBe('ROOT');
    expect(lists[3]!.entries.CAP![1]![1]).toMatch(/headdress/);
  });
  it('bots and hints go around insults when there is another way', () => {
    const all = new Set(['FAT', 'FAG', 'RAT', 'RAG', 'FAN', 'RAN']), none = new Set<string>();
    const ladder = newLadder('FAT', 'RAG');
    expect(hint(ladder, 2, none, all)).toEqual({ index: 0, letter: 'R' });
    for (let i = 0; i < 60; i++) for (const bot of ['pip', 'dot', 'max'] as const) expect(botMove(bot, ladder, 0, none, all)).not.toBe('FAG');
  });
});

describe('makePuzzle', () => {
  it.each([3, 4, 5, 6])('200 games in a row with %i letters: all solvable, no pair twice', (n) => {
    const d = lists[n]!, pairs = new Set<string>();
    let recent: string[] = [];
    for (let i = 0; i < 200; i++) {
      const [a, b, swaps] = makePuzzle(d, recent);
      expect(route(a, b, d.everyday)!.length - 1).toBe(swaps);
      expect(swaps).toBeGreaterThanOrEqual(3);
      expect(swaps).toBeLessThanOrEqual(7);
      pairs.add(`${a} ${b}`);
      recent = remember(recent, a, b);
    }
    expect(pairs.size).toBe(200);
  });
  it.each([[3, 60], [4, 150], [5, 150], [6, 60]])('%i letters: no single word comes back within %i games', (n, games) => {
    const seen = new Set<string>();
    let recent: string[] = [];
    for (let i = 0; i < games; i++) {
      const [a, b] = makePuzzle(lists[n]!, recent);
      seen.add(a).add(b);
      recent = remember(recent, a, b);
    }
    expect(seen.size).toBe(games * 2);
  });
  it('still gives a puzzle when every word was played lately', () => {
    expect(makePuzzle(lists[3]!, lists[3]!.ends)[2]).toBeGreaterThanOrEqual(3);
  });
});

describe('live dictionary', () => {
  it('accepts real words with their meaning', () => {
    expect(judge(html('Noun', '', 'A round, flat <a href="/wiki/bread">bread</a>.'))).toEqual(['', ['noun', 'A round, flat bread']]);
    expect(judge(html('Noun', '<span>plural</span> of <i>dosa</i>'))?.[0]).toBe('DOSA');
  });
  it('refuses names, symbols, misspellings and other languages', () => {
    for (const no of [html('Proper noun', 'A city.'), html('Symbol', 'A code.'), html('Verb', 'Misspelling of receive.'), { fr: [] }, null])
      expect(judge(no)).toBeNull();
  });
  it('accepts slang, swear words and short forms', async () => {
    for (const yes of [html('Phrase', 'Alternative letter-case form of YOLO.'), html('Noun', 'Initialism of something.'), html('Article', 'Deliberate misspelling of the.'), html('Noun', 'An offensive word.')])
      expect(judge(yes)).not.toBeNull();
    expect(judge(html('Noun', 'A vulgar word.', 'A kind word.'))).toEqual(['', ['noun', 'A kind word']]);
    expect(judge(html('Noun', 'A vulgar word.'))).toEqual(['', ['noun', 'A vulgar word']]);
    const capitals = async (url: string) => (url.endsWith('/DNA') ? reply(200, html('Noun', 'Initialism of deoxyribonucleic acid.'))() : reply(404)());
    expect(await lookUp('DNA', capitals)).toEqual(['', ['noun', 'Initialism of deoxyribonucleic acid']]);
  });
  it('tells "not a word" from "could not ask"', async () => {
    expect(await lookUp('ZZXY', reply(404))).toBeNull();
    expect(await lookUp('DOSA', reply(429))).toBe('unsure');
    expect(await lookUp('DOSA', async () => { throw new Error('offline'); })).toBe('unsure');
    expect(await lookUp('DOSA', reply(200, html('Noun', 'A pancake.')))).toEqual(['', ['noun', 'A pancake']]);
  });
  it('a found word joins routes that were already worked out', () => {
    const words = new Set(['AAA', 'AAB', 'BBB']);
    expect(route('AAA', 'BBB', words)).toBeNull();
    addWord(words, 'ABB');
    expect(route('AAA', 'BBB', words)).toEqual(['AAA', 'AAB', 'ABB', 'BBB']);
  });
});
