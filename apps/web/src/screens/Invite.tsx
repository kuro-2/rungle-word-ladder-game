import type { RoomView } from '@rungle/shared/protocol';
import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { BackLink } from '../components/ui';
import { useFriends } from '../net/friends';
import { send } from '../net/online';
import { copy, share } from '../net/share';
import { useSession } from '../net/session';
import css from './Forms.module.css';

export function Invite({ room }: { room: RoomView }) {
  const face = useSession((s) => s.avatar);
  const { data } = useFriends();
  const [copied, setCopied] = useState('Copy link');
  const [asked, setAsked] = useState<Record<string, string>>({});
  const link = `${location.origin}/r/${room.code}`;
  const text = `Climb a word ladder with me: ${room.ladder.start} to ${room.ladder.target}.`;
  const online = data?.friends.filter((f) => f.status !== 'away') ?? [];
  const invite = async (id: string) => {
    const answer = await send('friend:invite', { playerId: id, code: room.code });
    setAsked((a) => ({ ...a, [id]: answer.ok ? 'Asked' : 'Try again' }));
  };
  return (
    <div className={css.invite}>
      <div className={css.inviteTop}>
        <div style={{ marginLeft: -14 }}><BackLink /></div>
        <h1>Your ladder<br />needs a friend</h1>
        <div className={css.field}>
          <span style={{ fontWeight: 600 }}>Room code</span>
          <div className={css.code} role="img" aria-label={`Room code ${[...room.code].join(' ')}`}>{[...room.code].map((c, i) => <span key={i}>{c}</span>)}</div>
        </div>
        <div className={css.waitRow}>
          <Avatar face={face} size={48} style={{ background: '#fff', borderRadius: 17 }} />
          <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" className={css.blink}><rect x="4" y="4" width="40" height="40" rx="13" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="7 6" /><path d="M24 17v14M17 24h14" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" /></svg>
          <span role="status">The game starts as soon as they open the link.</span>
        </div>
      </div>
      <main className={css.whitePanel}>
        <Button className={css.whatsapp} onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}`, '_blank', 'noopener')}>Send on WhatsApp</Button>
        <div className={css.half}>
          <Button size="small" tone="sky" onClick={async () => setCopied((await copy(link)) ? 'Link copied' : 'Copy failed')}>{copied}</Button>
          <Button size="small" tone="sky" onClick={async () => { if ((await share(text, link)) === 'copied') setCopied('Link copied'); }}>More ways</Button>
        </div>
        {online.length > 0 && <h2 style={{ fontSize: 17, marginTop: 8 }}>Or ask a friend who's online</h2>}
        {online.map((f) => (
          <div key={f.id} className={css.person}>
            <Avatar face={f.avatar} size={50} /><span><b>{f.name}</b></span>
            <Button size="small" tone="sun" disabled={asked[f.id] === 'Asked'} onClick={() => invite(f.id)}>{asked[f.id] ?? 'Invite'}</Button>
          </div>
        ))}
      </main>
    </div>
  );
}
