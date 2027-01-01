import { expect, type Browser, type Page } from '@playwright/test';
import fs from 'node:fs';
import { route } from '../packages/shared/src/engine/engine';
import { readWords, type WordList } from '../packages/shared/src/words/wordlist';

const lists = new Map<number, WordList>();
const words = (n: number) => {
  if (!lists.has(n)) lists.set(n, readWords(fs.readFileSync(`apps/web/public/dict/${n}.txt`, 'utf8')));
  return lists.get(n)!;
};

/** A new phone with its own storage, already named. */
export async function phone(browser: Browser, name: string, face = 0): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  // Tests never depend on the real Wiktionary. DOSA is a word there, the rest are not.
  await page.route('https://en.wiktionary.org/**', (r) => (r.request().url().endsWith('/dosa')
    ? r.fulfill({ json: { en: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'A thin South Indian pancake.' }] }] }, headers: { 'access-control-allow-origin': '*' } })
    : r.fulfill({ status: 404, json: {}, headers: { 'access-control-allow-origin': '*' } })));
  page.on('pageerror', (e) => { throw e; });
  await page.addInitScript(([n, f]) => {
    if (!localStorage.getItem('rungle.session')) localStorage.setItem('rungle.session', JSON.stringify({ state: { name: n, avatar: f, token: null, me: null }, version: 1 }));
  }, [name, face] as const);
  return page;
}

export const current = async (p: Page) => (await p.locator('[aria-label^="Current word: "]').getAttribute('aria-label'))!.slice(14);
export const target = async (p: Page) => (await p.locator('[aria-label^="Word to reach: "]').getAttribute('aria-label'))!.slice(15);

export async function placeWord(p: Page, next: string) {
  const now = await current(p);
  const i = [...now].findIndex((c, k) => c !== next[k]);
  await p.getByRole('button', { name: `Change letter ${i + 1},` }).click();
  await p.getByRole('group', { name: 'Keyboard' }).getByRole('button', { name: next[i], exact: true }).click();
  await p.getByRole('button', { name: `Place ${next}` }).click();
}
/** Plays the best step from here. */
export async function step(p: Page) {
  const from = await current(p), to = await target(p), { everyday, all } = words(from.length);
  const next = (route(from, to, everyday) ?? route(from, to, all))![1]!;
  await placeWord(p, next);
  return next;
}
export const myTurn = (p: Page) => expect(p.getByText('Your turn. Tap the letter')).toBeVisible();
export const done = (p: Page) => p.getByRole('region', { name: 'Result' }).isVisible();

/** Two players take turns until the top. */
export async function climb(a: Page, b: Page, first: Page = a) {
  let who = first;
  for (let i = 0; i < 30; i++) {
    await myTurn(who);
    const word = await step(who), end = word === (await target(who));
    who = who === a ? b : a;
    if (end) break;
    await expect(who.locator(`[aria-label="Current word: ${word}"]`)).toBeVisible();
  }
  for (const p of [a, b]) await expect(p.getByRole('heading', { name: 'You made it to' })).toBeVisible();
}

export async function makeRoom(p: Page, style: 'Together' | 'Race' = 'Together') {
  await p.goto('/new');
  await p.getByRole('button', { name: style }).click();
  await p.getByRole('button', { name: 'Get the invite link' }).click();
  await expect(p.getByRole('heading', { name: 'Your ladder needs a friend' })).toBeVisible({ timeout: 15_000 });
  return new URL(p.url()).pathname;
}
