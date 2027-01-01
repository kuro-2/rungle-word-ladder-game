import { applyMove, bestRoute, legalMoves, status } from '../engine/engine';
import { UNSAID } from '../words/unsaid';
import type { Ladder, PlayerSlot, WordSet } from '../engine/types';

export type BotId = 'pip' | 'dot' | 'max';
export type Bot = { id: BotId; name: string; about: string; bestStep: number };

/** `bestStep` is the chance of taking the best step instead of a random one. */
export const BOTS: Record<BotId, Bot> = {
  pip: { id: 'pip', name: 'Pip', about: 'Easy. Wanders about, sometimes goes the wrong way.', bestStep: 0.5 },
  dot: { id: 'dot', name: 'Dot', about: 'Medium. Usually finds a good step.', bestStep: 0.85 },
  max: { id: 'max', name: 'Max', about: 'Hard. Always takes the shortest way.', bestStep: 1 },
};

/** The bot's next word, or null when it has no move at all. */
export function botMove(
  bot: BotId,
  ladder: Ladder,
  by: PlayerSlot,
  everyday: WordSet,
  all: WordSet,
  random: () => number = Math.random,
): string | null {
  const best = bestRoute(ladder, everyday, all)?.[1] ?? null;
  if (best && random() < BOTS[bot].bestStep) return best;

  const common = legalMoves(ladder, everyday);
  const any = common.length ? common : legalMoves(ladder, all), polite = any.filter((w) => !UNSAID.has(w));
  let options = polite.length ? polite : any;
  // Pip never leaves the ladder with no way on.
  if (bot === 'pip')
    options = options.filter((w) => {
      const after = status(applyMove(ladder, w, by), all);
      return after === 'playing' || after === 'won';
    });
  return options[Math.floor(random() * options.length)] ?? best;
}

/** Bots wait 1 to 2 seconds, so a move feels like a person's. */
export const botDelay = (random: () => number = Math.random): number => 1000 + random() * 1000;
