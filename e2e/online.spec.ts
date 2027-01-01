import { expect, test } from '@playwright/test';
import { climb, current, makeRoom, myTurn, phone, step, target } from './helpers';

test('two friends finish a Together game, with a refresh in the middle', async ({ browser }) => {
  const a = await phone(browser, 'Aarav'), b = await phone(browser, 'Meera', 1);
  const link = await makeRoom(a);
  await b.goto(link);
  await expect(b.getByText('Aarav is thinking')).toBeVisible({ timeout: 20_000 });
  await myTurn(a);
  const word = await step(a);
  await expect(b.locator(`[aria-label="Current word: ${word}"]`)).toBeVisible();
  // Blue is always me, orange is always them.
  await expect(a.locator('[aria-label^="Current word"] [data-by="me"]')).toHaveCount(1);
  await expect(b.locator('[aria-label^="Current word"] [data-by="them"]')).toHaveCount(1);
  await Promise.all([a.reload(), b.reload()]);
  await climb(a, b, b);

  await a.getByRole('button', { name: 'New words' }).click();
  await expect(b.getByText('Aarav wants another ladder.')).toBeVisible();
  await b.getByRole('button', { name: 'New words' }).click();
  await myTurn(b); // the other one starts now
});

test('two friends finish a Race, with a refresh in the middle', async ({ browser }) => {
  const a = await phone(browser, 'Aarav'), b = await phone(browser, 'Meera', 1);
  await b.goto(await makeRoom(a, 'Race'));
  await expect(a.getByText('Go! Tap the letter')).toBeVisible();
  await expect(a.getByRole('button', { name: 'Hint' })).toHaveCount(0);
  const start = await current(b);
  await step(a);
  await expect(b.getByText(/Aarav, \d+ to go/)).toBeVisible();
  expect(await current(b)).toBe(start); // their words stay secret
  await a.reload();
  for (let i = 0, top = false; i < 20 && !top; i++) {
    await expect(a.getByText('Go! Tap the letter')).toBeVisible();
    const word = await step(a);
    top = word === (await target(a));
    if (!top) await expect(a.locator(`[aria-label="Current word: ${word}"]`)).toBeVisible();
  }
  await expect(a.getByRole('heading', { name: 'You got there first!' })).toBeVisible();
  await expect(b.getByRole('heading', { name: 'Aarav got there first' })).toBeVisible();
  await b.getByRole('button', { name: 'Aarav', exact: true }).click();
  await expect(b.locator('[aria-label^="Current word"] [data-by="them"]')).toHaveCount(1);
});

test('a guest from a link picks a name and lands in the room; a third is turned away', async ({ browser }) => {
  const a = await phone(browser, 'Aarav');
  const link = await makeRoom(a);
  const b = await (await browser.newContext()).newPage();
  await b.goto(link);
  await b.getByLabel('Your name in the game').fill('Meera');
  await b.getByRole('button', { name: 'Start playing' }).click();
  await expect(b.getByText('Aarav is thinking')).toBeVisible();
  const c = await phone(browser, 'Third');
  await c.goto(link);
  await expect(c.getByRole('heading', { name: 'This ladder already has two climbers' })).toBeVisible();
  await c.goto('/r/ZZZZZZ');
  await expect(c.getByRole('heading', { name: 'This ladder is gone' })).toBeVisible();
});

test('going back one needs a yes, reactions arrive, and a bot can finish', async ({ browser }) => {
  const a = await phone(browser, 'Aarav'), b = await phone(browser, 'Meera', 1);
  await b.goto(await makeRoom(a));
  await expect(b.getByText('Aarav is thinking')).toBeVisible({ timeout: 20_000 });
  await myTurn(a);
  const start = await current(a), word = await step(a);
  await myTurn(b);
  await a.getByRole('button', { name: 'Go back one' }).click();
  await b.getByRole('button', { name: 'Yes, go back' }).click();
  await expect(a.locator(`[aria-label="Current word: ${start}"]`)).toBeVisible();
  await myTurn(a);
  await a.getByRole('button', { name: `Change letter ${[...start].findIndex((c, i) => c !== word[i]) + 1},` }).click();
  await a.keyboard.press(word[[...start].findIndex((c, i) => c !== word[i])]!);
  await a.keyboard.press('Enter');
  await expect(a.getByText(`${word} was taken off this ladder. Try another word.`)).toBeVisible();
  await b.getByRole('button', { name: 'Chat with Aarav' }).click();
  await b.getByRole('button', { name: 'Nice one!' }).click();
  await a.keyboard.press('Escape');
  await expect(b.getByText('You said: Nice one!')).toBeVisible();
  await expect(a.getByText('Meera said: Nice one!')).toBeVisible();

  await b.getByRole('button', { name: 'Leave game' }).click();
  await b.getByRole('button', { name: 'Leave', exact: true }).click();
  await a.getByRole('button', { name: 'Finish with a bot' }).click();
  await expect(a).toHaveURL(/\/bot$/);
  await expect(a.getByText('Dot', { exact: true })).toBeVisible();
});

test('two strangers match, finish and become friends', async ({ browser }) => {
  const a = await phone(browser, 'Quick'), b = await phone(browser, 'Quack', 3);
  await a.goto('/anyone');
  await expect(a.getByText('4-letter words, building one ladder')).toBeVisible();
  await b.goto('/anyone');
  await expect(a.getByText(/You, \d+s/)).toBeVisible({ timeout: 15_000 });
  await climb(a, b);
  await a.getByRole('button', { name: 'Add Quack as a friend' }).click();
  await expect(a.getByText('Friend request sent')).toBeVisible();
  await b.goto('/friends');
  await b.getByRole('button', { name: 'Accept' }).click();
  await expect(b.getByRole('heading', { name: 'Online now' })).toBeVisible();
  await a.goto('/friends');
  await expect(a.getByText('Quack')).toBeVisible();

  // Block takes effect at once.
  await a.getByRole('link', { name: 'Chat with Quack' }).click();
  await a.getByRole('button', { name: 'More about Quack' }).click();
  await a.getByRole('button', { name: 'Report or block' }).click();
  await a.getByRole('button', { name: 'Block Quack' }).click();
  await expect(a.getByText('No friends here yet.')).toBeVisible();
  await expect(b.getByText('No friends here yet.')).toBeVisible();

  await a.goto('/me');
  await a.getByRole('button', { name: 'Delete my account' }).click();
  await a.getByRole('button', { name: 'Delete it all' }).click();
  await expect(a.getByLabel('Your name in the game')).toHaveValue('');
});

test('someone playing a bot keeps their place and can join', async ({ browser }) => {
  const a = await phone(browser, 'Patient'), b = await phone(browser, 'Newcomer', 2);
  for (const p of [a, b]) { await p.goto('/anyone'); await p.getByRole('button', { name: '5 letters' }).click(); if (p === a) { await p.getByRole('link', { name: 'Play a bot while I wait' }).click(); await p.getByRole('button', { name: 'Play with Pip' }).click(); await expect(p.getByText('Your turn.')).toBeVisible(); } }
  await a.getByRole('button', { name: 'Join them' }).click();
  await expect(a.getByText(/You, \d+s|Newcomer, \d+s/)).toBeVisible();
  await expect(b.getByText(/^Patient(, \d+s)?$/)).toBeVisible();
});
