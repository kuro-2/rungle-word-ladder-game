import { expect, test } from '@playwright/test';
import { phone, placeWord } from './helpers';

test('music plays during a game and stops when it should', async ({ browser }) => {
  const p = await phone(browser, 'Aarav');
  await p.addInitScript(() => {
    const w = window as unknown as { tones: number };
    w.tones = 0;
    const real = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () { w.tones++; return real.call(this); };
  });
  const added = async () => {
    const count = () => p.evaluate(() => (window as unknown as { tones: number }).tones);
    await p.waitForTimeout(700); // what was already lined up
    const from = await count();
    await p.waitForTimeout(1500);
    return (await count()) - from;
  };
  await p.goto('/solo/new?from=TOOL&to=TOOT');
  await p.getByRole('button', { name: 'Start climbing' }).click();
  expect(await added()).toBeGreaterThan(5);
  await p.getByRole('button', { name: 'Turn sounds off' }).click();
  expect(await added()).toBe(0);
  await p.getByRole('button', { name: 'Turn sounds on' }).click();
  expect(await added()).toBeGreaterThan(5);
  await placeWord(p, 'TOOT');
  await expect(p.getByRole('region', { name: 'Result' })).toBeVisible();
  expect(await added()).toBe(0);

  // Muting brings back only what was on.
  await p.goto('/me');
  await p.getByRole('switch', { name: 'Music' }).click();
  await p.goto('/solo/new?from=TOOL&to=SHOE');
  await p.getByRole('button', { name: 'Start climbing' }).click();
  await p.getByRole('button', { name: 'Turn sounds off' }).click();
  await p.getByRole('button', { name: 'Turn sounds on' }).click();
  expect(await added()).toBe(0);
});
