import type { Move, PlayerSlot } from '@rungle/shared';
import css from '../game/Game.module.css';

/** The letter a move changed keeps the colour of whoever changed it, always seen from this phone. */
export const paint = (move: Move, index: number, me: PlayerSlot): 'me' | 'them' | undefined =>
  move.by === null || move.index !== index ? undefined : move.by === me ? 'me' : 'them';

type Props = { letter: string; size: 'big' | 'goal' | 'small'; by?: 'me' | 'them'; flip?: boolean };

export const Tile = ({ letter, size, by, flip }: Props) => (
  <span className={[css.tile, css[size], flip && css.flip].filter(Boolean).join(' ')} data-by={by}>{letter}</span>
);

export function LetterButton({ letter, by, flip, index, chosen, onPick }: { letter: string; by?: 'me' | 'them'; flip?: boolean; index: number; chosen: boolean; onPick: () => void }) {
  return (
    <button type="button" data-game-key data-by={by} data-sel={chosen} aria-pressed={chosen} onClick={onPick}
      aria-label={`Change letter ${index + 1}, ${letter}`}
      className={[css.tile, css.big, flip && css.flip].filter(Boolean).join(' ')}>
      {letter}
    </button>
  );
}
