import type { BotId } from '@rungle/shared';

/** Cheeky lines from the game and the bots. Friendly: about the climb, never about the person. */
const WRONG = ['Nice try!', 'Bold of you.', 'Points for creativity.', 'The dictionary said no.', 'Only in your dreams.', 'Sounds real, though.'];
const SLOW = ['Still there? The ladder misses you.', 'Take your time. The word can wait.', 'Did you climb down for a snack?', 'Psst. I know the next letter.', 'Even snails are overtaking you.', 'The letters are getting bored.'];
const BOTS: Record<BotId, string[]> = {
  pip: ['Ooh, did I do that right?', 'I picked that one with my eyes shut!', 'Keep up, keep up!', 'Beep! Your go, slowpoke.'],
  dot: ['Not bad, was it?', 'I had that ready ages ago.', 'Your turn. No pressure.', 'I could do this on low battery.'],
  max: ['Too easy.', 'I saw that one yesterday.', 'Try to keep up.', 'Calculated.', 'Were you going to help?'],
};
const last = new Map<string[], string>();
/** Never the same line twice in a row. */
function pick(lines: string[]): string {
  const fresh = lines.filter((l) => l !== last.get(lines));
  const line = fresh[Math.floor(Math.random() * fresh.length)]!;
  last.set(lines, line);
  return line;
}
export const teaseWrong = () => pick(WRONG);
export const teaseSlow = () => pick(SLOW);
export const teaseBot = (bot: BotId) => pick(BOTS[bot]);
