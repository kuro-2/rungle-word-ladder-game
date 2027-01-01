import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { dropInvite, leaveQueue, takeMatch, useOnline } from '../game/online';
import { useNow } from '../game/useNow';
import { dropLatest, useChat } from '../net/chat';
import { Avatar } from './Avatar';
import { Button } from './Button';
import css from './Popups.module.css';

/** "Someone's here" while playing a bot, and invites from friends. */
export function Popups() {
  const match = useOnline((s) => s.match);
  const invite = useOnline((s) => s.invite);
  const elsewhere = useOnline((s) => s.elsewhere);
  const message = useChat((s) => (s.latest && s.latest.from !== s.playing && s.latest.from !== s.open ? s.latest : null));
  const go = useNavigate();
  const looking = useLocation().pathname === '/anyone';
  const now = useNow(!!match && !looking);
  const left = match ? Math.ceil((match.until - now) / 1000) : 0;

  useEffect(() => {
    if (match && looking) { takeMatch(); void go(`/r/${match.code}`, { replace: true }); }
  }, [match, looking, go]);
  useEffect(() => { if (match && !looking && left <= 0) void leaveQueue(); }, [match, looking, left]);

  if (match && !looking && left > 0)
    return (
      <div className={css.card} role="alertdialog" aria-label="Someone's here">
        <p><b>Someone's here. Join them?</b><br />You have {left} seconds.</p>
        <div><Button size="small" onClick={() => { takeMatch(); void go(`/r/${match.code}`); }}>Join them</Button><Button size="small" tone="sky" onClick={() => void leaveQueue()}>No thanks</Button></div>
      </div>
    );
  if (invite)
    return (
      <div className={css.card} role="alertdialog" aria-label={`${invite.from.name} invited you`}>
        <p className={css.from}><Avatar face={invite.from.avatar} size={44} /><b>{invite.from.name} wants to climb with you</b></p>
        <div><Button size="small" onClick={() => { dropInvite(); void go(`/r/${invite.code}`); }}>Join</Button><Button size="small" tone="sky" onClick={dropInvite}>Not now</Button></div>
      </div>
    );
  if (elsewhere) {
    const close = () => useOnline.setState({ elsewhere: null });
    return (
      <div className={css.card} role="alertdialog" aria-label="Your ladder is waiting">
        <p><b>Your ladder is on!</b><br />Your friend is there now.</p>
        <div><Button size="small" onClick={() => { close(); void go(`/r/${elsewhere}`); }}>Go to it</Button><Button size="small" tone="sky" onClick={close}>Not now</Button></div>
      </div>
    );
  }
  if (message)
    return (
      <div className={css.card} role="status" aria-label={`Message from ${message.name}`}>
        <p><b>{message.name}</b><br />{message.text.length > 90 ? `${message.text.slice(0, 90)}...` : message.text}</p>
        <div><Button size="small" onClick={() => { dropLatest(); void go(`/chat/${message.from}`); }}>Open chat</Button><Button size="small" tone="sky" onClick={dropLatest}>Not now</Button></div>
      </div>
    );
  return null;
}
