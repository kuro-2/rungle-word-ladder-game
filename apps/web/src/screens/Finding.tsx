import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { Avatar } from '../components/Avatar';
import { Button, LinkButton, TextButton } from '../components/Button';
import { ServerGate } from '../components/ServerGate';
import { BackLink, LengthPicker } from '../components/ui';
import { joinQueue, leaveQueue, useOnline } from '../game/online';
import { setLetters, usePrefs } from '../game/prefs';
import { useNow } from '../game/useNow';
import css from './Forms.module.css';

const BOT_AFTER_MS = 20_000;

export const Finding = () => <ServerGate><Looking /></ServerGate>;

function Looking() {
  const letters = usePrefs((s) => s.letters);
  const queue = useOnline((s) => s.queue);
  const go = useNavigate();
  const now = useNow(true);
  useEffect(() => { void joinQueue(letters); }, [letters]);
  const longWait = !!queue && now - queue.since > BOT_AFTER_MS;
  const stop = () => { void leaveQueue(); void go('/'); };

  return (
    <main className={`${css.page} ${css.orange}`}>
      <div style={{ marginLeft: -10 }} onClickCapture={() => void leaveQueue()}><BackLink /></div>
      <h1>Looking for<br />someone to<br />climb with</h1>
      <div className={css.globe} aria-hidden="true">
        <svg viewBox="0 0 350 330" width="350" height="330" style={{ maxWidth: '100%', maxHeight: '100%' }}><circle cx="175" cy="165" r="128" fill="#FF9A5F" /><g fill="none" stroke="#1D1B3A" strokeWidth="5" strokeLinecap="round"><circle cx="175" cy="165" r="128" /><path d="M47 165h256M175 37c56 60 56 196 0 256M175 37c-56 60-56 196 0 256M66 100c60 24 158 24 218 0M66 230c60-24 158-24 218 0" /></g></svg>
        <Avatar face={0} size={104} block className={css.bob} />
        <Avatar face={3} size={62} style={{ left: 14, top: 34, transform: 'rotate(-10deg)' }} />
        <Avatar face={7} size={70} style={{ right: 10, top: 70, transform: 'rotate(9deg)' }} />
        <Avatar face={5} size={58} style={{ left: 54, bottom: 26, transform: 'rotate(7deg)' }} />
      </div>
      <div className={css.stack}>
        <p role="status">{longWait ? "Nobody's free just yet. Play a bot and we'll keep your place." : `${letters}-letter words, building one ladder together. You can add each other as friends after the game.`}</p>
        <LengthPicker value={letters} onPick={setLetters} edge="var(--ink)" inkOn compact />
        {/* The place in the queue is kept while they play. */}
        <LinkButton tone="white" to="/bot/new" style={{ minHeight: 60, fontSize: 21, '--edge': 'var(--ink)' } as object}>Play a bot while I wait</LinkButton>
        <TextButton onClick={stop}>Stop looking</TextButton>
      </div>
    </main>
  );
}

export const Matched = ({ name }: { name: string | null }) => (
  <main className={`${css.page} ${css.orange}`}>
    <div style={{ marginLeft: -10 }}><BackLink /></div>
    <h1>Found<br />someone!</h1>
    <div className={css.globe}><Avatar face={5} size={140} block className={css.bob} /></div>
    <div className={css.stack}><p role="status">Waiting for {name ?? 'them'} to say yes. This takes a few seconds.</p><Button tone="white" disabled>Almost there</Button></div>
  </main>
);
