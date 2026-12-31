import { GOOGLE_CLIENT_ID } from './config';

type Gsi = {
  initialize(o: { client_id: string; callback: (r: { credential: string }) => void }): void;
  renderButton(el: HTMLElement, o: Record<string, string | number>): void;
};
declare global { interface Window { google?: { accounts: { id: Gsi } } } }

let script: Promise<Gsi> | null = null;
const load = () => (script ??= new Promise((done, fail) => {
  const el = document.createElement('script');
  el.src = 'https://accounts.google.com/gsi/client';
  el.async = true;
  el.onload = () => (window.google ? done(window.google.accounts.id) : fail(new Error('google')));
  el.onerror = () => { script = null; fail(new Error('google')); };
  document.head.append(el);
}));

/** Google only gives an ID token through its own button, so theirs is shown in place of ours. */
export function googleButton(box: HTMLElement, onToken: (idToken: string) => void): () => void {
  let live = true;
  load().then((gsi) => {
    if (!live) return;
    gsi.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r) => onToken(r.credential) });
    gsi.renderButton(box, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', width: Math.min(350, box.clientWidth) });
  }, () => {});
  return () => { live = false; box.replaceChildren(); };
}
