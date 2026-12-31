import { useState } from 'react';
import { useParams } from 'react-router';
import { Button, LinkButton } from '../components/Button';
import { ServerGate } from '../components/ServerGate';
import { Notice } from '../components/ui';
import { api, errorText } from '../net/api';

export function AddFriend() {
  const username = (useParams().username ?? '').toLowerCase();
  return <ServerGate><Ask username={username} /></ServerGate>;
}

/** Asks first, so opening a link never adds someone by accident. */
function Ask({ username }: { username: string }) {
  const [done, setDone] = useState<{ title: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    try {
      const { status } = await api<{ status: string }>('POST', '/friends', { username });
      setDone(status === 'accepted' ? { title: "You're friends now", text: `Start a ladder with ${username}.` } : { title: 'Request sent', text: `${username} will see it next time they play.` });
    } catch (e) {
      setDone({ title: "That didn't work", text: errorText(e) });
    }
  };
  if (done) return <Notice {...done} face={5}><LinkButton to="/friends" replace>See my friends</LinkButton></Notice>;
  return <Notice title={`Add ${username}?`} text="Friends can see when you're online and invite you to a ladder." face={0}><Button disabled={busy} onClick={add}>Add as a friend</Button><LinkButton tone="white" to="/" replace>Not now</LinkButton></Notice>;
}
