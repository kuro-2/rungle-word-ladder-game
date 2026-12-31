import { describe, expect, it } from 'vitest';
import {
  applyMove, bestRoute, bestSwaps, botMove, canGoBack, checkMove, checkPair, currentWord, goBack, hint,
  neighbours, newLadder, pickPuzzle, route, status, type Ladder,
} from '../src';
import { load } from './dict';

const four = load(4);
const six = load(6);
const play = (ladder: Ladder, ...words: string[]) =>
  words.reduce((l, w, i) => applyMove(l, w, i % 2 ? 1 : 0), ladder);
const small = (...w: string[]) => new Set(w);

describe('checkMove', () => {
  const l = play(newLadder('TOOL', 'SHOE'), 'TOOT');
  it.each([
    ['TOO', 'WRONG_LENGTH'],
    ['TOOT', 'NOT_ONE_LETTER'],
    ['SOOL', 'NOT_ONE_LETTER'],
    ['XOOT', 'NOT_A_WORD'],
    ['TOOL', 'ALREADY_USED'],
  ])('refuses %s: %s', (word, reason) => {
    expect(checkMove(l, word, four.all)).toEqual({ ok: false, reason });
  });
  it('refuses a banned word', () => {
    const back = goBack(applyMove(l, 'SOOT', 1));
    expect(currentWord(back)).toBe('TOOT');
    expect(checkMove(back, 'SOOT', four.all)).toEqual({ ok: false, reason: 'BANNED' });
  });
  it('accepts a good word and says which letter changed', () => {
    expect(checkMove(l, 'SOOT', four.all)).toEqual({ ok: true, index: 0 });
  });
});

describe('ladder', () => {
  it('keeps who changed which letter', () => {
    const l = play(newLadder('TOOL', 'SHOE'), 'TOOT', 'SOOT');
    expect(l.moves).toEqual([
      { word: 'TOOL', by: null, index: null },
      { word: 'TOOT', by: 0, index: 3 },
      { word: 'SOOT', by: 1, index: 0 },
    ]);
  });
  it('never removes the start word', () => {
    const l = newLadder('TOOL', 'SHOE');
    expect(canGoBack(l)).toBe(false);
    expect(goBack(l)).toBe(l);
  });
  it('knows won, stuck, no route and playing', () => {
    expect(status(play(newLadder('TOOL', 'SHOE'), 'TOOT', 'SOOT', 'SHOT', 'SHOE'), four.all)).toBe('won');
    expect(status(newLadder('TOOL', 'SHOE'), four.all)).toBe('playing');
    const words = small('AAA', 'AAB', 'ABB', 'BBB', 'AAC');
    expect(status(play(newLadder('AAB', 'BBB'), 'AAA', 'AAC'), small('AAA', 'AAB', 'AAC', 'BBB'))).toBe('stuck');
    // AAA -> AAC is still legal, but the only way to BBB went through AAB
    expect(status(play(newLadder('AAB', 'BBB'), 'AAA'), words)).toBe('noRoute');
  });
  it('can finish on a target that is only one step away', () => {
    expect(status(play(newLadder('AAB', 'BBB'), 'ABB', 'BBB'), small('AAB', 'ABB', 'BBB'))).toBe('won');
  });
});

describe('best route', () => {
  const best = (a: string, b: string, d = four) => bestSwaps(newLadder(a, b), d.everyday, d.all);
  it('matches the known answers', () => {
    expect(best('TOOL', 'SHOE')).toBe(4);
    expect(best('COLD', 'WARM')).toBe(4);
    expect(route('SCHOOL', 'FRIEND', six.everyday)).toBeNull();
  });
  it('avoids used and banned words', () => {
    const l = play(newLadder('TOOL', 'SHOE'), 'TOOT', 'SOOT');
    expect(bestRoute(l, four.everyday, four.all)).toEqual(['SOOT', 'SHOT', 'SHOE']);
    const back = goBack(applyMove(l, 'SHOT', 0));
    expect(bestRoute(back, four.everyday, four.all)).not.toContain('SHOT');
  });
  it('agrees with a plain search for the shortest way, blocked words included', () => {
    const plain = (from: string, to: string, words: Set<string>, blocked: Set<string>) => {
      const far = new Map([[from, 0]]), queue = [from];
      for (const w of queue) for (const n of neighbours(w, { has: (x) => x === to || (words.has(x) && !blocked.has(x)) })) {
        if (n === to) return far.get(w)! + 1;
        if (!far.has(n)) { far.set(n, far.get(w)! + 1); queue.push(n); }
      }
      return null;
    };
    const three = load(3), list = [...three.all];
    for (let i = 0; i < 150; i++) {
      const pick = (k: number) => list[(i * k + k) % list.length]!;
      const [a, b] = [pick(37), pick(101)];
      if (a === b) continue;
      const blocked = new Set(list.filter((w, k) => (k + i) % 3 === 0 && w !== b));
      const path = route(a, b, three.everyday, blocked);
      expect(path ? path.length - 1 : null, `${a} ${b}`).toBe(plain(a, b, three.everyday, blocked));
      path?.slice(1).forEach((w, k) => { expect(neighbours(path[k]!, new Set([w]))).toEqual([w]); expect(w === b || (three.everyday.has(w) && !blocked.has(w))).toBe(true); });
    }
  });
  it('falls back to the full list', () => {
    const all = small('AAA', 'AAB', 'ABB', 'BBB');
    expect(bestSwaps(newLadder('AAA', 'BBB'), small('AAA', 'BBB'), all)).toBe(3);
  });
  it('gives hints in two steps', () => {
    const l = play(newLadder('TOOL', 'SHOE'), 'TOOT', 'SOOT');
    expect(hint(l, 1, four.everyday, four.all)).toEqual({ index: 1 });
    expect(hint(l, 2, four.everyday, four.all)).toEqual({ index: 1, letter: 'H' });
  });
});

describe('choosing words', () => {
  const check = (a: string, b: string) => checkPair(a, b, 4, four.everyday, four.all);
  it('gives one clear message', () => {
    expect(check('WIL', 'TAME').message).toBe('Both words need 4 letters.');
    expect(check('WILD', 'WILD').message).toBe('Pick two different words.');
    expect(check('ZZXY', 'TAME').message).toBe("ZZXY isn't in our word list.");
    expect(check('WILD', 'TAME').message).toBe('This works. Best route: 5 swaps.');
  });
  it('refuses a pair with no ladder', () => {
    const lonely = [...four.all].find((w) => neighbours(w, four.all).length === 0)!;
    expect(check('WILD', lonely)).toMatchObject({ ok: false, problem: 'NO_ROUTE' });
  });
  it('does not repeat the last pair', () => {
    const p = [['A', 'B', 3, ''], ['C', 'D', 3, '']] as [string, string, number, string][];
    for (let i = 0; i < 20; i++) expect(pickPuzzle(p, { start: 'A', target: 'B' })[0]).toBe('C');
  });
});

describe('bots', () => {
  const run = (bot: 'pip' | 'dot' | 'max', a: string, b: string) => {
    let l = newLadder(a, b);
    for (let i = 0; i < 200 && status(l, four.all) === 'playing'; i++) {
      const w = botMove(bot, l, 1, four.everyday, four.all)!;
      expect(checkMove(l, w, four.all).ok).toBe(true);
      l = applyMove(l, w, 1);
    }
    return l;
  };
  it('Max always takes the shortest way', () => {
    expect(run('max', 'TOOL', 'SHOE').moves).toHaveLength(5);
    expect(run('max', 'COLD', 'WARM').moves).toHaveLength(5);
  });
  it('Pip never leaves the ladder with no way on', () => {
    for (let i = 0; i < 8; i++) expect(['won', 'playing']).toContain(status(run('pip', 'WILD', 'TAME'), four.all));
  });
  it('Dot makes legal moves', () => {
    for (let i = 0; i < 5; i++) run('dot', 'MOON', 'STAR');
  });
});
