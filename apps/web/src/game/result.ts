import { BRAND, plural, swaps } from '@rungle/shared';
import { share, type Shared } from '../net/share';
import type { GameView } from './types';

export function resultTitle(v: GameView): string {
  if (v.endReason === 'idle') return 'This ladder ran out of time';
  if (v.style === 'race') return v.winner === v.me ? 'You got there first!' : `${v.other?.name ?? 'They'} got there first`;
  return `You made it to ${v.ladder.target}!`;
}

export function resultText(v: GameView): string {
  if (v.endReason === 'idle') return 'Three turns went by without a word. Fancy another try?';
  const winning = v.style === 'race' && v.winner !== v.me && v.otherLadder ? v.otherLadder : v.ladder;
  const n = swaps(winning);
  const who = winning === v.ladder ? 'You' : (v.other?.name ?? 'They');
  const count = winning === v.ladder ? `${plural(n, 'swap')}.` : `${plural(n, 'swap')} for ${who}.`;
  const compare = n < v.startBest ? `${who} found a shorter way than we did!`
    : n === v.startBest ? `${who} matched the best route.`
    : `The best route takes ${v.startBest}.`;
  return [count, compare, v.hints ? `${plural(v.hints, 'hint')} used.` : ''].filter(Boolean).join(' ');
}

/** Text and a link to try the same words. The words in the middle stay secret. */
export function shareLadder(v: GameView): Promise<Shared> {
  const { start, target } = v.ladder;
  const n = swaps(v.style === 'race' && v.winner !== v.me && v.otherLadder ? v.otherLadder : v.ladder);
  const text = `${BRAND.name}: ${start} to ${target} in ${plural(n, 'swap')}. The best route takes ${v.startBest}. Can you climb it?`;
  return share(text, `${location.origin}/solo/new?from=${start}&to=${target}`);
}
