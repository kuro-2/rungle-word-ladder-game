import { REACTIONS } from '@rungle/shared/reactions';
import game from '../game/Game.module.css';
import { Button } from './Button';
import { ChatPanel } from './ChatPanel';
import css from './Chat.module.css';
import { MoreIcon } from './icons';
import { SoundButton } from './Switches';

/** Teasing first, it's more fun. Each line keeps its number, which is what gets sent. */
const LINES = REACTIONS.map((line, id) => ({ line, id })).sort((a, b) => Number(b.id > 3) - Number(a.id > 3));

/** Chat in place of the keyboard, so the ladder stays in view and keeps moving while people talk. */
export function GameChat({ person, stranger, line, back, onReact, onSafety, onClose }: {
  person: { id: string; name: string }; stranger: boolean;
  /** What is happening in the game right now. */
  line: string; back: string;
  onReact: (id: number) => void; onSafety: () => void; onClose: () => void;
}) {
  return (
    <section className={`${game.panel} ${css.inGame}`} aria-label={`Chat with ${person.name}`}>
      <div className={css.head}>
        <p role="status">{line}</p>
        <SoundButton />
        <button type="button" aria-label="Report or block" onClick={onSafety}><MoreIcon /></button>
        <Button size="small" tone="sun" className={css.back} onClick={onClose}>{back}</Button>
      </div>
      <div className={css.quick} role="group" aria-label="Quick lines">
        {LINES.map((l) => <button key={l.line} type="button" onClick={() => onReact(l.id)}>{l.line}</button>)}
      </div>
      <ChatPanel person={person} hello={stranger ? `You don't know ${person.name}. Keep your number and address to yourself.` : `Say hi to ${person.name}.`} />
    </section>
  );
}
