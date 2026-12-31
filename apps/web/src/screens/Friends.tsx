import { BRAND } from '@rungle/shared';
import type { FriendView, PersonView } from '@rungle/shared/protocol';
import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Button, LinkButton, TextButton } from '../components/Button';
import { CloseIcon, MoreIcon } from '../components/icons';
import { SafetySheet } from '../components/SafetySheet';
import { ServerGate } from '../components/ServerGate';
import { BottomNav, Sheet } from '../components/ui';
import { api, errorText } from '../net/api';
import { useFriends, whereabouts } from '../net/friends';
import { useSession } from '../net/session';
import { share } from '../net/share';
import css from './Forms.module.css';

export const Friends = () => <ServerGate><FriendList /></ServerGate>;

function FriendList() {
  const me = useSession((s) => s.me);
  const { data, error, reload } = useFriends();
  const [username, setUsername] = useState('');
  const [said, setSaid] = useState<{ bad: boolean; text: string } | null>(null);
  const [open, setOpen] = useState<PersonView | null>(null);
  const [safety, setSafety] = useState<PersonView | null>(null);

  const run = (work: Promise<unknown>) => work.then(reload, (e) => setSaid({ bad: true, text: errorText(e) }));
  const add = async () => {
    const who = username.trim().replace(/^@/, '').toLowerCase();
    if (!who) return;
    try {
      const { status } = await api<{ status: string }>('POST', '/friends', { username: who });
      setSaid({ bad: false, text: status === 'accepted' ? `You and ${who} are friends now.` : `We asked ${who}.` });
      setUsername('');
      reload();
    } catch (e) {
      setSaid({ bad: true, text: errorText(e) });
    }
  };
  const shareLink = async () => {
    if (!me) return;
    if ((await share(`Add me on ${BRAND.name}, I'm ${me.username}.`, `${location.origin}/add/${me.username}`)) === 'copied') setSaid({ bad: false, text: 'Your link is copied.' });
  };

  const here = data?.friends.filter((f) => f.status !== 'away') ?? [];
  const away = data?.friends.filter((f) => f.status === 'away') ?? [];
  const row = (f: FriendView) => (
    <div key={f.id} className={css.person}>
      <Avatar face={f.avatar} size={54} tint={f.status === 'away' ? 'away' : undefined} />
      <span><b>{f.name}</b>{whereabouts(f)}</span>
      {f.status === 'online' && <LinkButton size="small" tone="sun" to={`/new?friend=${f.id}`}>Play</LinkButton>}
      {f.status === 'away' && <LinkButton size="small" tone="sky" to="/new">Send link</LinkButton>}
      <button type="button" className={css.square} aria-label={`More about ${f.name}`} onClick={() => setOpen(f)}><MoreIcon /></button>
    </div>
  );

  return (
    <div className={css.friends}>
      <div className={css.pink}>
        <h1>Friends</h1>
        <form className={css.add} onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <label>Add someone by username<input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="meera.42" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} maxLength={24} /></label>
          <Button type="submit" size="small" tone="ink">Add</Button>
        </form>
        {said && <p role="status" style={{ fontWeight: 700, color: said.bad ? '#7d1712' : undefined }}>{said.text}</p>}
        <div className={css.mine}>You are {me?.username}<TextButton style={{ fontSize: 16, padding: 0 }} onClick={shareLink}>Share my link</TextButton></div>
      </div>
      <main className={css.list}>
        {data?.asking.map((p) => (
          <div key={p.id} className={`${css.person} ${css.request}`}>
            <Avatar face={p.avatar} size={50} /><span><b>{p.name}</b>wants to be friends</span>
            <Button size="small" onClick={() => run(api('POST', `/friends/${p.id}/accept`))}>Accept</Button>
            <button type="button" className={css.square} aria-label={`Decline ${p.name}`} onClick={() => run(api('DELETE', `/friends/${p.id}`))}><CloseIcon /></button>
          </div>
        ))}
        {here.length > 0 && <><h2>Online now</h2>{here.map(row)}</>}
        {away.length > 0 && <><h2>Away</h2>{away.map(row)}</>}
        {!!data?.asked.length && <><h2>Waiting for an answer</h2>{data.asked.map((p) => <div key={p.id} className={css.person}><Avatar face={p.avatar} size={54} tint="away" /><span><b>{p.name}</b>{p.username}</span></div>)}</>}
        {data && data.friends.length + data.asking.length + data.asked.length === 0 && (
          <div className={css.stack} style={{ alignItems: 'center', textAlign: 'center', paddingTop: 30 }}>
            <Avatar face={5} size={110} block /><p>No friends here yet.<br />Share your link to add one.</p><Button size="medium" onClick={shareLink} style={{ padding: '4px 26px 0' }}>Share my link</Button>
          </div>
        )}
        {!data && <p role="status">{error || 'Looking for your friends.'}</p>}
        <BottomNav />
      </main>
      {open && (
        <Sheet label={open.name} onClose={() => setOpen(null)}>
          <h2>{open.name}</h2><p>{open.username}</p>
          <Button size="medium" tone="sky" onClick={() => { void run(api('DELETE', `/friends/${open.id}`)); setOpen(null); }}>Remove from friends</Button>
          <Button size="medium" tone="sky" onClick={() => { setSafety(open); setOpen(null); }}>Report or block</Button>
          <Button size="medium" onClick={() => setOpen(null)}>Close</Button>
        </Sheet>
      )}
      {safety && <SafetySheet person={safety} onClose={() => setSafety(null)} onBlocked={() => { setSafety(null); reload(); }} />}
    </div>
  );
}
