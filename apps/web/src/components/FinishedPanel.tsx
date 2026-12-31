import { swaps } from '@rungle/shared';
import { useState, type ReactNode } from 'react';
import css from '../game/Game.module.css';
import { resultText, resultTitle, shareLadder } from '../game/result';
import type { GameView } from '../game/types';
import { Button } from './Button';

type Props = { view: GameView; showing: 'mine' | 'theirs'; onShow: (which: 'mine' | 'theirs') => void; onNext: () => void; children?: ReactNode };

export function FinishedPanel({ view, showing, onShow, onNext, children }: Props) {
  const [shared, setShared] = useState('Share ladder');
  const asked = view.nextAskedBy;
  const wait = `${Math.min(8, swaps(view.ladder)) * 60}ms`;
  return (
    <section className={css.end} aria-label="Result">
      <div className={`${css.pop} ${css.popA}`} style={{ '--wait': wait } as object} />
      <div className={`${css.pop} ${css.popB}`} style={{ '--wait': wait } as object} />
      <div role="status" style={{ display: 'contents' }}>
        <h1>{resultTitle(view)}</h1>
        <p>{resultText(view)}</p>
      </div>
      {view.otherLadder && view.other && (
        <div className={css.which} role="group" aria-label="Which ladder to show">
          <button type="button" aria-pressed={showing === 'mine'} onClick={() => onShow('mine')}>Your ladder</button>
          <button type="button" aria-pressed={showing === 'theirs'} onClick={() => onShow('theirs')}>{view.other.name}</button>
        </div>
      )}
      {asked !== null && <p>{asked === view.me ? `Waiting for ${view.other?.name} to say yes.` : `${view.other?.name} wants another ladder.`}</p>}
      <div className={css.two}>
        <Button size="medium" onClick={onNext} disabled={asked === view.me}>New words</Button>
        <Button size="medium" tone="white" style={{ '--edge': 'var(--sun-edge)' } as object}
          onClick={async () => { const done = await shareLadder(view); if (done === 'copied') setShared('Copied'); if (done === 'failed') setShared("Couldn't share"); }}>
          {shared}
        </Button>
      </div>
      {children}
    </section>
  );
}
