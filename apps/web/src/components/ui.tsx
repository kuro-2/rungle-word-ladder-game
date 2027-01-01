import { LENGTHS, type WordLength } from '@rungle/shared';
import { useEffect, useRef, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { useChat } from '../net/chat';
import { Avatar } from './Avatar';
import { Button } from './Button';
import { BackIcon } from './icons';
import chat from './Chat.module.css';
import css from './ui.module.css';

export function BackLink({ to = '/', label = 'Back' }: { to?: string; label?: string }) {
  return <Link to={to} aria-label={label} className={css.back}><BackIcon /></Link>;
}

export function ScreenHeader({ title, back }: { title: string; back?: string }) {
  return <header className={css.header}><BackLink to={back} /><h1>{title}</h1></header>;
}

export function LengthPicker({ value, onPick, edge, inkOn, compact }: { value: WordLength; onPick: (n: WordLength) => void; edge?: string; inkOn?: boolean; compact?: boolean }) {
  return (
    <div role="group" aria-label="Letters in each word" className={[css.lengths, inkOn && css.inkOn, compact && css.compact].filter(Boolean).join(' ')} style={edge ? ({ '--edge': edge } as object) : undefined}>
      {LENGTHS.map((n) => (
        <button key={n} type="button" aria-pressed={n === value} aria-label={`${n} letters`} onClick={() => onPick(n)}>{n}</button>
      ))}
    </div>
  );
}

export const Badge = ({ n }: { n: number }) => (n > 0 ? <span className={chat.badge} aria-label={`${n} new`}>{n > 9 ? '9+' : n}</span> : null);

export function BottomNav() {
  const unread = useChat((s) => Object.values(s.unread).reduce((a, b) => a + b, 0));
  return (
    <nav className={css.nav} aria-label="Main">
      <NavLink to="/" end>Play</NavLink>
      <NavLink to="/friends">Friends<Badge n={unread} /></NavLink>
      <NavLink to="/me">Me</NavLink>
    </nav>
  );
}

/** A panel that slides up. The browser's own dialog keeps focus inside and closes on Escape. */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog ref={ref} className={css.sheet} aria-label={label} onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget && e.clientY < e.currentTarget.getBoundingClientRect().top) onClose(); }}>
      {children}
    </dialog>
  );
}

export function ConfirmSheet({ title, text, yes, no, onYes, onNo }: { title: string; text: string; yes: string; no: string; onYes: () => void; onNo: () => void }) {
  return (
    <Sheet label={title} onClose={onNo}>
      <h2>{title}</h2>
      <p>{text}</p>
      <Button size="medium" onClick={onNo} autoFocus>{no}</Button>
      <Button size="medium" tone="sky" onClick={onYes}>{yes}</Button>
    </Sheet>
  );
}

/** A whole screen that says what happened and what to do next. */
export function Notice({ title, text, face = 1, back = '/', busy, children }: { title: string; text: string; face?: number; back?: string; busy?: boolean; children?: ReactNode }) {
  return (
    <main className={css.notice}>
      <div style={{ marginLeft: -10 }}><BackLink to={back} /></div>
      <h1>{title}</h1>
      <p role="status">{text}</p>
      <div className={css.noticeArt}><Avatar face={face} size={150} block className={busy ? css.bob : undefined} /></div>
      {children}
    </main>
  );
}
