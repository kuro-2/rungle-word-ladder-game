import { describe, expect, it } from 'vitest';
import { PART, tunes } from '../src/game/tune';

const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

describe('music', () => {
  it('writes new music every time, never the same part twice in an evening', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const write = tunes(seeded(seed)), parts = Array.from({ length: 300 }, () => JSON.stringify(write()));
      expect(new Set(parts).size).toBe(300); // about 70 minutes
    }
  });
  it('stays in time, in hearing range, and ends every part with a joke', () => {
    const write = tunes(seeded(7)), jokes = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const part = write();
      expect(part.every((n, k) => n.at >= (part[k - 1]?.at ?? 0) && n.at < PART && n.long > 0)).toBe(true);
      for (const n of part) for (const p of [n.pitch, n.to ?? n.pitch]) { expect(p).toBeGreaterThanOrEqual(34); expect(p).toBeLessThanOrEqual(100); }
      const joke = part.filter((n) => n.at >= 56);
      expect(joke.length).toBeGreaterThan(0);
      jokes.add(joke[0]!.voice);
    }
    expect(jokes.size).toBe(5);
  });
});
