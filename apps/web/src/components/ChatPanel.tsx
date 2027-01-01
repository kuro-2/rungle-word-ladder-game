import { CHAT_MAX } from '@rungle/shared/reactions';
import { useEffect, useRef, useState } from 'react';
import { sendChat, useThread } from '../net/chat';
import { Button } from './Button';
import css from './Chat.module.css';

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const day = (at: number) => new Date(at).toDateString();
const dayName = (at: number) => (day(at) === new Date().toDateString() ? 'Today' : new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' }));

/** The messages with one person, and a box to write in. Same in a game and on the Friends side. */
export function ChatPanel({ person, hello }: { person: { id: string; name: string }; hello: string }) {
  const { messages, error } = useThread(person.id);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const list = useRef<HTMLOListElement>(null);
  const newest = messages?.at(-1)?.id;
  useEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; }, [newest]);

  const submit = async () => {
    const said = text.trim();
    if (!said || busy) return;
    setBusy(true);
    const refused = await sendChat(person.id, said);
    setBusy(false);
    setProblem(refused ?? '');
    if (!refused) setText((now) => (now.trim() === said ? '' : now));
  };
  return (
    <div className={css.chat}>
      <ol ref={list} className={css.list} role="log" aria-label={`Messages with ${person.name}`} tabIndex={0}>
        {messages?.length ? messages.map((m, i) => {
          const mine = m.to === person.id, before = messages[i - 1];
          return (
            <li key={m.id} data-mine={mine}>
              {(!before || day(before.at) !== day(m.at)) && <i>{dayName(m.at)}</i>}
              <p><span className="sr">{mine ? 'You' : person.name}: </span>{m.text}</p>
              <time dateTime={new Date(m.at).toISOString()}>{clock(m.at)}</time>
            </li>
          );
        }) : <li className={css.none}>{error || (messages ? hello : 'Getting your messages.')}</li>}
      </ol>
      {problem && <p className={css.problem} role="alert">{problem}</p>}
      <form className={css.write} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={CHAT_MAX} placeholder="Say something" aria-label={`Message ${person.name}`} enterKeyHint="send" autoComplete="off" />
        <Button type="submit" size="small" disabled={!text.trim() || busy}>Send</Button>
      </form>
    </div>
  );
}
