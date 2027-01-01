import { expect, test, type Page } from '@playwright/test';
import { current, makeRoom, myTurn, phone, placeWord, step } from './helpers';

const shot = (p: Page, name: string) => (process.env.SHOTS ? p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }) : undefined);
const write = async (p: Page, to: string, text: string) => {
  await p.getByRole('textbox', { name: `Message ${to}` }).fill(text);
  await p.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(p.getByRole('log').getByText(text)).toBeVisible();
};

test('friends chat in a game and on the Friends side', async ({ browser }) => {
  const a = await phone(browser, 'Aarav'), b = await phone(browser, 'Meera', 1);
  await b.goto(await makeRoom(a));
  await myTurn(a);
  await a.getByRole('button', { name: 'Chat with Meera' }).click();
  await write(a, 'Meera', 'Ready to lose?');
  await expect(b.getByText('Aarav: Ready to lose?')).toBeVisible();
  await expect(b.getByLabel('1 new')).toBeVisible();
  await b.getByRole('button', { name: 'Chat with Aarav' }).click();
  await write(b, 'Aarav', 'In your dreams!');
  await expect(a.getByRole('log').getByText('In your dreams!')).toBeVisible();
  await shot(a, 'game-chat');
  // The ladder stays in view, and a move shows while the chat is open on both phones.
  const first = [...(await current(a))];
  await a.getByRole('button', { name: 'Change letter 1,' }).click();
  await expect(a.getByRole('group', { name: 'Keyboard' })).toBeVisible();
  const word = await step(a);
  expect(word).not.toBe(first.join(''));
  await expect(b.locator(`[aria-label="Current word: ${word}"]`)).toBeInViewport({ ratio: 1 });
  await expect(b.getByRole('log')).toBeVisible();
  await expect(b.getByText('Your turn. Tap the letter')).toBeVisible();
  await a.getByRole('button', { name: 'Chat with Meera' }).click();
  await b.getByRole('button', { name: 'Too slow!' }).click();
  await a.getByRole('button', { name: 'Close chat' }).click();
  await expect(a.getByText('Meera said: Too slow!')).toBeVisible();
  await b.getByRole('button', { name: 'Play', exact: true }).click();
  await step(b);
  await expect(a.getByText('Your turn. Tap the letter')).toBeVisible({ timeout: 10_000 }); // the quick line stays for 5 seconds

  // Become friends, then talk outside the game.
  const name = await b.evaluate(() => JSON.parse(localStorage.getItem('rungle.session')!).state.me.username as string);
  await a.goto('/friends');
  await a.getByLabel('Add someone by username').fill(name);
  await a.getByRole('button', { name: 'Add', exact: true }).click();
  await b.goto('/friends');
  await b.getByRole('button', { name: 'Accept' }).click();
  await a.getByRole('link', { name: 'Chat with Meera' }).click();
  await expect(a.getByRole('log').getByText('In your dreams!')).toBeVisible(); // kept from the game
  await write(a, 'Meera', 'Another one tonight?');
  await expect(b.getByRole('status', { name: 'Message from Aarav' })).toBeVisible();
  await shot(b, 'friends-popup');
  await b.getByRole('button', { name: 'Open chat' }).click();
  await expect(b.getByRole('log').getByText('Another one tonight?')).toBeVisible();
  await shot(b, 'friend-chat');
  await b.reload();
  await expect(b.getByRole('log').getByText('Another one tonight?')).toBeVisible();
});

test('strangers chat in their game, with contact details hidden', async ({ browser }) => {
  const a = await phone(browser, 'Robin'), b = await phone(browser, 'Sparrow', 3);
  for (const p of [a, b]) { await p.goto('/anyone'); await p.getByRole('button', { name: '6 letters' }).click(); }
  await expect(a.getByText(/You, \d+s|Sparrow, \d+s/)).toBeVisible({ timeout: 20_000 });
  await a.getByRole('button', { name: 'Chat with Sparrow' }).click();
  await expect(a.getByText("You don't know Sparrow. Keep your number and address to yourself.")).toBeVisible();
  await a.setViewportSize({ width: 340, height: 640 });
  await expect(a.locator('[aria-label^="Current word"]')).toBeInViewport({ ratio: 1 });
  await expect(a.getByRole('textbox', { name: 'Message Sparrow' })).toBeInViewport({ ratio: 1 });
  await shot(a, 'stranger-chat');
  // About what is left on a phone when its own keyboard is open.
  await a.setViewportSize({ width: 390, height: 500 });
  await expect(a.locator('[aria-label^="Current word"]')).toBeInViewport({ ratio: 1 });
  await expect(a.getByRole('textbox', { name: 'Message Sparrow' })).toBeInViewport({ ratio: 1 });
  await shot(a, 'keyboard-open');
  await a.getByRole('textbox', { name: 'Message Sparrow' }).fill('call me 98765 43210');
  await a.keyboard.press('Enter');
  await expect(b.getByText(/^Robin: call me \*+$/)).toBeVisible();
  await a.getByRole('button', { name: 'Report or block' }).click();
  await expect(a.getByRole('button', { name: 'Block Sparrow' })).toBeVisible();
});

test('sounds and buzzes follow the game and can be switched off', async ({ browser }) => {
  const p = await phone(browser, 'Aarav');
  await p.addInitScript(() => {
    const w = window as unknown as { tones: number; buzzes: number };
    w.tones = 0; w.buzzes = 0;
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => { w.buzzes++; return true; } });
    const real = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () { w.tones++; return real.call(this); };
  });
  const counts = () => p.evaluate(() => { const w = window as unknown as { tones: number; buzzes: number }; return [w.tones, w.buzzes] as const; });
  await p.goto('/solo/new?from=TOOL&to=SHOE');
  await p.getByRole('button', { name: 'Start climbing' }).click();
  await placeWord(p, 'TOOT');
  await expect.poll(async () => (await counts()).every((n) => n >= 3)).toBe(true);
  await p.keyboard.press('1'); await p.keyboard.press('x'); await p.keyboard.press('Enter');
  await expect(p.getByText(/XOOT isn't in our word list\. \S+/)).toBeVisible();
  await shot(p, 'solo-tease');
  await p.goto('/me');
  await p.getByRole('switch', { name: 'Sounds' }).click();
  await p.getByRole('switch', { name: 'Music' }).click();
  await p.getByRole('switch', { name: 'Vibration' }).click();
  await p.getByRole('switch', { name: 'Teasing lines' }).click();
  await shot(p, 'me');
  await p.goto('/solo');
  await expect(p.getByRole('button', { name: 'Turn sounds on' })).toBeVisible();
  await placeWord(p, 'SOOT');
  await p.keyboard.press('1'); await p.keyboard.press('x'); await p.keyboard.press('Enter');
  await expect(p.getByText("XOOT isn't in our word list.", { exact: true })).toBeVisible();
  expect(await counts()).toEqual([0, 0]);
});
