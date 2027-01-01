import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Avatar } from '../components/Avatar';
import { Button, LinkButton } from '../components/Button';
import { ChatPanel } from '../components/ChatPanel';
import css from '../components/Chat.module.css';
import { MoreIcon } from '../components/icons';
import { SafetySheet } from '../components/SafetySheet';
import { ServerGate } from '../components/ServerGate';
import { BackLink, Notice, Sheet } from '../components/ui';
import { api, errorText } from '../net/api';
import { useFriends, whereabouts } from '../net/friends';

export function Chat() {
  const id = useParams().id ?? '';
  return <ServerGate key={id} back="/friends"><ChatInside id={id} /></ServerGate>;
}

function ChatInside({ id }: { id: string }) {
  const go = useNavigate();
  const { data, error } = useFriends();
  const [sheet, setSheet] = useState<'more' | 'safety' | null>(null);
  const [problem, setProblem] = useState('');
  const friend = data?.friends.find((f) => f.id === id);
  const back = () => void go('/friends', { replace: true });
  if (!data) return <Notice title="One moment" text={error || 'Opening your chat.'} back="/friends" busy={!error} face={5} />;
  if (!friend) return <Notice title="You're not friends right now" text="You can chat with people on your friends list." back="/friends" face={2}><LinkButton to="/friends">See my friends</LinkButton></Notice>;
  return (
    <div className={css.page}>
      <header className={css.bar}>
        <BackLink to="/friends" />
        <Avatar face={friend.avatar} size={44} />
        <span><h1>{friend.name}</h1>{whereabouts(friend)}</span>
        {friend.status === 'online' && <LinkButton size="small" tone="sun" to={`/new?friend=${friend.id}`}>Play</LinkButton>}
        <button type="button" aria-label={`More about ${friend.name}`} onClick={() => setSheet('more')}><MoreIcon /></button>
      </header>
      <main className={css.body}><ChatPanel person={friend} hello={`No messages yet. Say hi to ${friend.name}.`} /></main>
      {sheet === 'more' && (
        <Sheet label={friend.name} onClose={() => setSheet(null)}>
          <h2>{friend.name}</h2><p>{friend.username}</p>
          {problem && <p role="alert" style={{ color: 'var(--bad)' }}>{problem}</p>}
          <Button size="medium" tone="sky" onClick={() => void api('DELETE', `/friends/${friend.id}`).then(back, (e) => setProblem(errorText(e)))}>Remove from friends</Button>
          <Button size="medium" tone="sky" onClick={() => setSheet('safety')}>Report or block</Button>
          <Button size="medium" onClick={() => setSheet(null)}>Close</Button>
        </Sheet>
      )}
      {sheet === 'safety' && <SafetySheet person={friend} onClose={() => setSheet(null)} onBlocked={back} />}
    </div>
  );
}
