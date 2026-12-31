import { describe, expect, it } from 'vitest';
import { route } from '../src';
import { load } from './dict';

const four = load(4);

describe('dictionary', () => {
  it.each([3, 4, 5, 6])('every %i-letter puzzle solves in its stated swaps', (n) => {
    const d = load(n);
    expect(d.puzzles.length).toBeGreaterThan(300);
    const wrong = d.puzzles.filter(([a, b, s]) => (route(a, b, d.everyday)?.length ?? 0) - 1 !== s);
    expect(wrong).toEqual([]);
  }, 60_000);
  it('has meanings for THE, WITH and WENT', () => {
    expect(load(3).entries.THE!.length).toBeGreaterThan(1);
    expect(four.entries.WITH!.length).toBeGreaterThan(1);
    expect(four.entries.WENT![0]).toBe('GO');
  });
});
