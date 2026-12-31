import { BRAND } from '@rungle/shared';
import { useEffect } from 'react';
import { Link, Navigate } from 'react-router';
import { Avatar } from '../components/Avatar';
import { BotIcon, FriendsIcon, GlobeIcon, LadderIcon } from '../components/icons';
import { BottomNav } from '../components/ui';
import { loadDict } from '../game/dict';
import { useLocalGames } from '../game/local';
import { usePrefs } from '../game/prefs';
import { useSession } from '../net/session';
import css from './Home.module.css';

const ART: [word: string, painted: number, color: string][] = [['LOVE', 2, 'var(--them)'], ['LOSE', 0, 'var(--me)'], ['ROSE', -1, '']];
const box = (bg: string) => ({ '--bg': `var(--${bg})`, '--edge': `var(--${bg}-edge)` }) as object;

export function Home() {
  const { name, avatar } = useSession();
  const letters = usePrefs((s) => s.letters);
  const { solo, bot } = useLocalGames();
  // Once Home is up, fetch the usual word list, so Bot and Solo also start with no internet.
  useEffect(() => {
    const timer = setTimeout(() => void loadDict(letters).catch(() => {}), 2500);
    return () => clearTimeout(timer);
  }, [letters]);

  if (!name) return <Navigate to="/me?next=/" replace />;
  return (
    <div className={css.home}>
      <div className={css.top}>
        <div className={css.logo}>{BRAND.wordmark}</div>
        <Link to="/me" aria-label="Your profile"><Avatar face={avatar} size={48} /></Link>
      </div>
      <div className={css.art} aria-hidden="true">
        <div className={css.rail} style={{ left: 26 }} /><div className={css.rail} style={{ right: 26 }} />
        <div className={css.words}>
          {ART.map(([word, at, color]) => (
            <div key={word}>
              {[...word].map((c, i) => <span key={i} className={word === 'LOVE' && i === at ? css.hop : undefined} style={i === at ? { background: color, color: at === 0 ? '#fff' : undefined } : undefined}>{c}</span>)}
            </div>
          ))}
        </div>
      </div>
      <main className={css.panel}>
        <h1>Swap one letter.<br />Climb to the word.</h1>
        <Link to="/new" className={css.friend}><FriendsIcon /><span><b>Play with a friend</b><span>Send a link, take turns</span></span></Link>
        <div className={css.ways}>
          <Link to="/anyone" className={css.way} style={box('peach')}><GlobeIcon />Anyone</Link>
          <Link to={bot ? '/bot' : '/bot/new'} className={css.way} style={box('mint')}><BotIcon />Bot</Link>
          <Link to={solo ? '/solo' : '/solo/new'} className={css.way} style={box('sky')}><LadderIcon />Solo</Link>
        </div>
        <BottomNav />
      </main>
    </div>
  );
}
