import { afterEach, expect, it, vi } from 'vitest';
import { isReal, newPuzzle, played, words } from '../src/dictionary';

afterEach(() => vi.unstubAllGlobals());
const answer = (status: number, body: unknown = {}) => { const f = vi.fn(async () => new Response(JSON.stringify(body), { status })); vi.stubGlobal('fetch', f); return f; };

it('asks about an unknown word once, then knows it', async () => {
  expect(words[4].all.has('QQDA')).toBe(false);
  const f = answer(200, { en: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'A test.' }] }] });
  expect(await Promise.all([isReal('QQDA'), isReal('QQDA')])).toEqual(['yes', 'yes']);
  expect(await isReal('QQDA')).toBe('yes');
  expect(f).toHaveBeenCalledTimes(1);
  expect(words[4].all.has('QQDA')).toBe(true);
});
it('remembers a no, and asks again after a failure', async () => {
  const no = answer(404);
  expect([await isReal('QQDB'), await isReal('QQDB')]).toEqual(['no', 'no']);
  expect(no).toHaveBeenCalledTimes(2); // once in small letters, once in capitals
  answer(503);
  expect(await isReal('QQDC')).toBe('unsure');
  answer(404);
  expect(await isReal('QQDC')).toBe('no');
});
it('never asks about words it has', async () => {
  const f = answer(500);
  expect(await isReal('TOOL')).toBe('yes');
  expect(f).not.toHaveBeenCalled();
});
it('leaves out words either player had lately', () => {
  const used = new Set<string>();
  for (let i = 0; i < 80; i++) {
    const [a, b] = newPuzzle(['p1', 'p2'], 4);
    expect(used.has(a) || used.has(b)).toBe(false);
    used.add(a).add(b);
    played([i % 2 ? 'p1' : 'p2'], 4, a, b);
  }
});
