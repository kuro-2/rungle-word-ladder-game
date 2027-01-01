import { BRAND } from '@rungle/shared';
import { NAME_MAX } from '@rungle/shared/reactions';
import type { Me, SignedIn } from '@rungle/shared/protocol';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Avatar, FACES } from '../components/Avatar';
import { Button, TextButton } from '../components/Button';
import { Switches } from '../components/Switches';
import { BottomNav, ConfirmSheet } from '../components/ui';
import { useLocalGames } from '../game/local';
import { api, ApiError, errorText } from '../net/api';
import { GOOGLE_CLIENT_ID } from '../net/config';
import { googleButton } from '../net/google';
import { ensureAccount, goOffline, useNet } from '../net/online';
import { useSession } from '../net/session';
import css from './Forms.module.css';

const safeNext = (s: string | null) => (s && /^\/(?![/\\])/.test(s) ? s : null);

export function MeScreen() {
  const session = useSession();
  const [query] = useSearchParams();
  const next = safeNext(query.get('next'));
  const go = useNavigate();
  const refused = useNet((s) => (s.phase === 'badName' ? s.nameError : ''));
  const [name, setName] = useState(session.name ?? '');
  const [face, setFace] = useState(session.avatar);
  const [error, setError] = useState(refused);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const newcomer = !session.name || !!next;

  const save = async () => {
    const tidy = name.normalize('NFC').replace(/\s+/g, ' ').trim();
    if (tidy.length < 2 || tidy.length > NAME_MAX) return setError(`Your name needs 2 to ${NAME_MAX} letters.`);
    setBusy(true);
    setError('');
    const before = { name: session.name, avatar: session.avatar };
    session.setProfile(tidy, face);
    if (refused) useNet.setState({ phase: 'off', nameError: '' });
    try {
      // The server may be asleep. Then the name is saved here, and checked when someone plays online.
      const work = session.token
        ? api<Me>('PATCH', '/me', { name: tidy, avatar: face }).then(session.setMe)
        : ensureAccount();
      await Promise.race([work, new Promise((r) => setTimeout(r, 2500))]);
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'RUDE_NAME' || e.code === 'BAD_REQUEST')) {
        useSession.setState(before);
        setBusy(false);
        return setError(errorText(e));
      }
      if (e instanceof ApiError && e.code === 'NOT_SIGNED_IN') session.signOut();
    }
    setBusy(false);
    if (newcomer) void go(next ?? '/', { replace: true });
    else setSaved(true);
  };

  const remove = async () => {
    setDeleting(false);
    try {
      if (session.token) await api('DELETE', '/me');
    } catch (e) {
      if (!(e instanceof ApiError && e.code === 'NOT_SIGNED_IN')) return setError(errorText(e));
    }
    goOffline();
    useLocalGames.setState({ solo: null, bot: null });
    session.forget();
    setName('');
    setFace(0);
    void go('/me?next=/', { replace: true });
  };

  return (
    <div className={css.me}>
      <div className={css.meTop}>
        <Avatar face={face} size={168} block style={{ transform: 'rotate(-5deg)' }} />
        <h1>Who's climbing?</h1>
      </div>
      <main className={css.mePanel}>
        <form style={{ display: 'contents' }} onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <label className={css.nameField}>Your name in the game
            <input value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} maxLength={NAME_MAX} autoComplete="nickname" placeholder="Type a name" aria-invalid={!!error} aria-describedby="name-error" />
          </label>
          <div id="name-error" className={css.error} role="alert" style={error ? undefined : { display: 'none' }}>{error}</div>
          <div role="group" aria-label="Choose a face" className={css.faces}>
            {FACES.map((f, i) => <button key={f.label} type="button" aria-label={f.label} aria-pressed={i === face} onClick={() => { setFace(i); setSaved(false); }}><Avatar face={i} size={58} /></button>)}
          </div>
          <div className={`${css.stack} ${css.bottom}`}>
            <Button type="submit" disabled={busy}>{newcomer ? 'Start playing' : saved ? 'Saved' : 'Save'}</Button>
            {GOOGLE_CLIENT_ID && (session.me?.google
              ? <p className={css.note} style={{ fontSize: 15 }}>You're signed in with Google. Your friends are safe.</p>
              : <GoogleSignIn name={name} face={face} onError={setError} onDone={() => void go(next ?? '/', { replace: true })} />)}
          </div>
        </form>
        {!newcomer && <Switches />}
        {!newcomer && (
          <div style={{ textAlign: 'center' }}>
            {session.me && <p className={css.note}>Your username is <b>{session.me.username}</b></p>}
            <Link to="/privacy" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 10px', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 4 }}>Privacy</Link>
            <TextButton style={{ fontSize: 16 }} onClick={() => setDeleting(true)}>Delete my account</TextButton>
          </div>
        )}
        {newcomer ? <p className={css.note} style={{ paddingBottom: 20 }}>No email needed. <Link to="/privacy" style={{ textDecoration: 'underline' }}>See what we store</Link>.</p> : <BottomNav />}
      </main>
      {deleting && <ConfirmSheet title="Delete your account?" text={`Your name, friends and ${BRAND.name} history go for good. We can't bring them back.`} yes="Delete it all" no="Keep my account" onYes={() => void remove()} onNo={() => setDeleting(false)} />}
    </div>
  );
}

function GoogleSignIn({ name, face, onError, onDone }: { name: string; face: number; onError: (s: string) => void; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef({ name, face, onError, onDone });
  useEffect(() => { latest.current = { name, face, onError, onDone }; });
  useEffect(() => {
    if (!box.current) return;
    return googleButton(box.current, async (idToken) => {
      const now = latest.current;
      try {
        const made = await api<SignedIn>('POST', '/auth/google', { idToken, name: now.name.trim() || undefined, avatar: now.face });
        goOffline();
        useSession.getState().signIn(made.token, made.me);
        now.onDone();
      } catch (e) {
        now.onError(errorText(e));
      }
    });
  }, []);
  return <><div ref={box} className={css.google} /><p className={css.note} style={{ fontSize: 15, lineHeight: '21px', fontWeight: 500 }}>Sign in only if you want to keep your friends when you change phones.</p></>;
}
