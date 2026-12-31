import { currentWord, type Ladder as LadderData, type PlayerSlot } from '@rungle/shared';
import { useEffect, useRef } from 'react';
import css from '../game/Game.module.css';
import { LetterButton, paint, Tile } from './Tile';

type Props = {
  ladder: LadderData;
  me: PlayerSlot;
  /** What to show in the gap between here and the target. */
  label: string;
  toGo: number | null;
  finished: boolean;
  pick: { index: number; letter: string | null } | null;
  shakes: number;
  onPick: (index: number) => void;
  onWord: (word: string) => void;
};

export function Ladder({ ladder, me, label, toGo, finished, pick, shakes, onPick, onWord }: Props) {
  const { moves, target } = ladder;
  const last = moves[moves.length - 1]!;
  const past = moves.slice(0, -1).reverse();
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.scrollTo({ top: 0 }); }, [moves.length]);

  return (
    <main className={[css.ladder, css[`n${target.length}`], finished && css.done, finished && last.word === target && css.reached].filter(Boolean).join(' ')}>
      <div className={css.rail} /><div className={css.rail} />
      <div className={`${css.row} ${css.target}`} role="img" aria-label={`Word to reach: ${target}`}>
        <div className={css.bar} />
        {[...target].map((c, i) => <Tile key={i} letter={c} size="goal" />)}
      </div>

      <div className={css.gap}>
        {!finished && Array.from({ length: Math.min(2, Math.max(0, (toGo ?? 1) - 1)) }, (_, i) => <div key={i} className={css.ghost} />)}
        <div className={css.togo}>{label}</div>
      </div>

      <div key={`${ladder.start}-${moves.length}-${last.word}`} className={`${css.row} ${css.current} ${moves.length > 1 ? css.drop : ''}`}>
        <div className={css.bar} />
        <div key={shakes} className={shakes ? css.shake : undefined} style={{ display: 'flex', gap: 'inherit' }} role="group" aria-label={`Current word: ${currentWord(ladder)}`}>
          {[...last.word].map((c, i) => {
            const by = paint(last, i, me);
            const chosen = !finished && pick?.index === i;
            return finished
              ? <Tile key={i} letter={c} size="big" by={by} />
              : <LetterButton key={i} index={i} letter={(chosen && pick.letter) || c} by={by} flip={by === 'them'} chosen={chosen} onPick={() => onPick(i)} />;
          })}
        </div>
      </div>

      {/* Past words, newest first. Only this part scrolls. */}
      <div ref={list} className={css.past}>
        {past.map((move, k) => (
          <button key={move.word} type="button" onClick={() => onWord(move.word)} aria-label={`Meaning of ${move.word}`}
            className={[css.rung, finished ? css.lit : k === 0 && css.settle].filter(Boolean).join(' ')}
            style={finished ? ({ '--wait': `${(past.length - 1 - k) * 60}ms` } as object) : undefined}>
            <span className={css.bar} />
            {[...move.word].map((c, i) => <Tile key={i} letter={c} size="small" by={paint(move, i, me)} />)}
          </button>
        ))}
      </div>
    </main>
  );
}
