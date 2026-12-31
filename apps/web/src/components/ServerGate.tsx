import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { goOnline, useNet } from '../net/online';
import { useSession } from '../net/session';
import { Button, LinkButton } from './Button';
import { Notice } from './ui';

/** Shows its children once the server is ready. Until then, says what is happening. */
export function ServerGate({ children, back = '/' }: { children: ReactNode; back?: string }) {
  const phase = useNet((s) => s.phase);
  const name = useSession((s) => s.name);
  const here = useLocation();
  const [wasReady, setWasReady] = useState(false);
  if (phase === 'ready' && !wasReady) setWasReady(true);
  useEffect(() => { if (name) void goOnline(); }, [name]);

  if (!name || phase === 'badName') return <Navigate to={`/me?next=${encodeURIComponent(here.pathname + here.search)}`} replace />;
  // A dropped connection never throws away what is on screen.
  if (phase === 'ready' || (wasReady && phase !== 'down' && phase !== 'noNet')) return children;

  const solo = <LinkButton tone="white" to="/solo">Climb solo</LinkButton>;
  if (phase === 'waking')
    return <Notice busy face={5} back={back} title="Waking up the game server" text="This can take a minute. Want to climb solo meanwhile?">{solo}</Notice>;
  if (phase === 'down')
    return <Notice face={2} back={back} title="The server is still asleep" text="We tried for a while and got no answer. Bots and solo ladders still work."><Button onClick={() => void goOnline()}>Try again</Button>{solo}</Notice>;
  if (phase === 'noNet')
    return <Notice face={2} back={back} title="No internet" text="You need a connection to play with people. Bots and solo ladders still work."><Button onClick={() => void goOnline()}>Try again</Button>{solo}</Notice>;
  return <Notice busy face={0} back={back} title="One moment" text="Getting your ladder ready." />;
}
