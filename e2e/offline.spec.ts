import { expect, test } from '@playwright/test';
import { current, done, placeWord, phone, step } from './helpers';

test('first visit asks for a name, then shows Home', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Your name in the game').fill('A');
  await page.getByRole('button', { name: 'Start playing' }).click();
  await expect(page.getByText('Your name needs 2 to 14 letters.')).toBeVisible();
  await page.getByLabel('Your name in the game').fill('Aarav');
  await page.getByRole('button', { name: 'Orange, calm' }).click();
  await page.getByRole('button', { name: 'Start playing' }).click();
  await expect(page.getByRole('heading', { name: 'Swap one letter.' })).toBeVisible();
});

test('own words get one clear message', async ({ browser }) => {
  const p = await phone(browser, 'Aarav');
  await p.goto('/solo/new');
  await p.getByRole('button', { name: 'Pick my own' }).click();
  const go = p.getByRole('button', { name: 'Start climbing' });
  for (const [a, b, says] of [
    ['wil', 'tame', 'Both words need 4 letters.'],
    ['wild', 'wild', 'Pick two different words.'],
    ['zzxy', 'tame', "ZZXY isn't in our word list."],
    ['wild', 'ecru', "There's no ladder between these. Try another pair."],
  ] as const) {
    await p.getByLabel('Start word').fill(a);
    await p.getByLabel('Word to reach').fill(b);
    await expect(p.getByText(says)).toBeVisible();
    await expect(go).toBeDisabled();
  }
  await p.getByLabel('Word to reach').fill('tame');
  await expect(p.getByText('This works. Best route: 5 swaps.')).toBeVisible();
  await go.click();
  expect(await current(p)).toBe('WILD');
});

test('solo from a shared link: meanings, refusals, hints and the end', async ({ browser }) => {
  const p = await phone(browser, 'Aarav');
  await p.goto('/solo/new?from=TOOL&to=SHOE');
  await p.getByRole('button', { name: 'Start climbing' }).click();
  await expect(p.getByText('Tap the letter you want to change.')).toBeVisible();
  await p.keyboard.press('4');
  await p.keyboard.press('x');
  await p.keyboard.press('Enter');
  await expect(p.getByText("TOOX isn't in our word list.")).toBeVisible();
  await placeWord(p, 'TOOT');
  await p.reload();
  expect(await current(p)).toBe('TOOT');
  await p.getByRole('button', { name: 'Meaning of TOOL' }).click();
  await expect(p.getByRole('dialog', { name: 'Meaning of TOOL' })).toBeVisible();
  await p.keyboard.press('Escape');
  await placeWord(p, 'SOOT');
  await p.getByRole('button', { name: 'Hint' }).click();
  await p.getByRole('button', { name: 'Hint' }).click();
  await p.getByRole('button', { name: 'Place SHOT' }).click();
  await placeWord(p, 'SHOE');
  await expect(p.getByText('4 swaps. You matched the best route. 2 hints used.')).toBeVisible();
});

test('a real word we do not carry is checked live, kept, and has a meaning', async ({ browser }) => {
  const p = await phone(browser, 'Aarav');
  await p.goto('/solo/new?from=DOSE&to=DUST');
  await p.getByRole('button', { name: 'Start climbing' }).click();
  await placeWord(p, 'DOSA');
  await expect(p.locator('[aria-label="Current word: DOSA"]')).toBeVisible();
  await p.getByRole('button', { name: 'Meaning', exact: true }).click();
  await expect(p.getByText('A thin South Indian pancake')).toBeVisible();
  await p.reload();
  expect(await p.evaluate(() => localStorage.getItem('rungle.words'))).toContain('DOSA');
  expect(await current(p)).toBe('DOSA');
});

test('"Show another pair" keeps giving new words', async ({ browser }) => {
  const p = await phone(browser, 'Aarav');
  await p.goto('/solo/new');
  const seen = new Set<string>();
  for (let i = 0; i < 25; i++) {
    for (const label of ['Start word: ', 'Word to reach: ']) seen.add((await p.locator(`[aria-label^="${label}"]`).getAttribute('aria-label'))!);
    await p.getByRole('button', { name: 'Show another pair' }).click();
  }
  expect(seen.size).toBe(50);
});

for (const n of [3, 5, 6]) test(`a bot game with ${n} letters`, async ({ browser }) => {
  const p = await phone(browser, 'Aarav');
  await p.goto('/bot/new');
  await p.getByRole('button', { name: 'Max' }).click();
  await p.getByRole('button', { name: `${n} letters` }).click();
  await p.getByRole('button', { name: 'Play with Max' }).click();
  for (let i = 0; i < 12 && !(await done(p)); i++) {
    await expect(p.getByText('Your turn.').or(p.getByRole('region', { name: 'Result' }))).toBeVisible();
    if (!(await done(p))) await step(p);
    await p.waitForTimeout(100);
  }
  await expect(p.getByRole('heading', { name: 'You made it to' })).toBeVisible();
});

test('airplane mode after the first load: Solo still works, and people need a connection', async ({ browser }) => {
  const p = await phone(browser, 'Aarav');
  await p.goto('/');
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await expect.poll(() => p.evaluate(async () => (await (await caches.open('dict')).keys()).length), { timeout: 20_000 }).toBeGreaterThanOrEqual(1);
  await p.context().setOffline(true);
  await p.reload();
  await p.getByRole('link', { name: 'Solo' }).click();
  await p.getByRole('button', { name: 'Start climbing' }).click();
  await step(p);
  await p.goto('/anyone');
  await expect(p.getByRole('heading', { name: 'No internet' })).toBeVisible();
});

test('nothing scrolls sideways or off a 340 x 640 screen', async ({ browser }) => {
  const p = await phone(browser, 'Aarav');
  await p.setViewportSize({ width: 340, height: 640 });
  for (const path of ['/', '/me', '/new', '/bot/new', '/solo/new', '/privacy', '/anyone', '/friends']) {
    await p.goto(path);
    await p.waitForTimeout(200);
    if (path === '/anyone') await expect(p.getByText('Stop looking')).toBeVisible();
    expect(await p.evaluate(() => document.documentElement.scrollWidth), path).toBe(340);
  }
  await p.goto('/solo/new?from=BETTER&to=MASTER');
  await p.getByRole('button', { name: 'Start climbing' }).click();
  for (const el of [p.locator('[aria-label^="Current word"]'), p.getByRole('button', { name: 'M', exact: true })]) await expect(el).toBeInViewport({ ratio: 1 });
});
