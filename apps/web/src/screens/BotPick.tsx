import { BOTS, pickPuzzle, type BotId } from '@rungle/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../components/Button';
import { LengthPicker, ScreenHeader } from '../components/ui';
import { loadDict } from '../game/dict';
import { makeGame, useLocalGames } from '../game/local';
import { setLetters, usePrefs } from '../game/prefs';
import css from './Forms.module.css';

const LOOKS: Record<BotId, { color: string; eye: number; mouth: string }> = {
  pip: { color: '#8FD3FF', eye: 4.6, mouth: 'M24 52c3 4 9 4 12 0' },
  dot: { color: '#FFCB2E', eye: 3.8, mouth: 'M23 53h14' },
  max: { color: '#FF7A2F', eye: 2.8, mouth: 'M23 54l14-4' },
};

function BotFace({ bot }: { bot: BotId }) {
  const { color, eye, mouth } = LOOKS[bot];
  return (
    <svg viewBox="0 0 60 66" width="78" height="86" aria-hidden="true">
      <path d="M30 14V6" stroke="#1D1B3A" strokeWidth="4" strokeLinecap="round" /><circle cx="30" cy="5" r="4.5" fill="#1D1B3A" />
      <rect x="5" y="14" width="50" height="48" rx="15" fill={color} /><rect x="12" y="23" width="36" height="20" rx="10" fill="#1D1B3A" />
      <circle cx="22" cy="33" r={eye} fill="#fff" /><circle cx="38" cy="33" r={eye} fill="#fff" />
      <path d={mouth} stroke="#1D1B3A" strokeWidth="3.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function BotPick() {
  const { letters, bot } = usePrefs();
  const [error, setError] = useState('');
  const go = useNavigate();
  const play = async () => {
    try {
      const dict = await loadDict(letters);
      const [a, b] = pickPuzzle(dict.puzzles);
      useLocalGames.getState().set('bot', makeGame(dict, letters, a, b, bot));
      void go('/bot', { replace: true });
    } catch {
      setError(`Go online once to load the ${letters}-letter words.`);
    }
  };
  return (
    <main className={`${css.page} ${css.mint}`}>
      <ScreenHeader title="Pick your bot" />
      <div className={css.bots} role="group" aria-label="Bots">
        {Object.values(BOTS).map((b) => (
          <button key={b.id} type="button" aria-pressed={b.id === bot} onClick={() => usePrefs.setState({ bot: b.id })}>
            <BotFace bot={b.id} /><span><b>{b.name}</b>{b.about}</span>
          </button>
        ))}
      </div>
      <section className={css.field}>
        <h2>Letters in each word</h2>
        <LengthPicker value={letters} onPick={setLetters} edge="var(--mint-edge)" inkOn />
      </section>
      {error && <p className={css.error} role="alert">{error}</p>}
      <Button className={css.bottom} onClick={play}>Play with {BOTS[bot].name}</Button>
    </main>
  );
}
