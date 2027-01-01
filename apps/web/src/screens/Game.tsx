import { canGoBack, currentWord, plural, swapLetter, type BotId } from '@rungle/shared';
import { SoundButton } from '../components/Switches';
import { fx } from '../game/fx';
import { useMusic } from '../game/music';
import { usePrefs } from '../game/prefs';
import { teaseBot, teaseSlow, teaseWrong } from '../game/teases';
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { FinishedPanel } from '../components/FinishedPanel';
import { BackIcon, ChatIcon, UndoIcon } from '../components/icons';
import { Keyboard } from '../components/Keyboard';
import { Ladder } from '../components/Ladder';
import { MeaningSheet } from '../components/MeaningSheet';
import { Badge, ConfirmSheet } from '../components/ui';
import { askDictionary, type Dict } from '../game/dict';
import { rejectText } from '../game/words';
import css from '../game/Game.module.css';
import type { GameActions, GameView } from '../game/types';
import { useNow } from '../game/useNow';

type Props = {
  view: GameView;
  actions: GameActions;
  dict: Dict;
  myFace: number;
  /** Talking to the other player. Online games only. */
  chat?: {
    unread: number; heard: string | null; open: boolean; toggle: (open: boolean) => void;
    draw: (line: string, back: string) => ReactNode;
  };
  bot?: BotId | null;
  /** Extra links under the result, such as "Add as a friend". */
  resultLinks?: ReactNode;
};

/** The picked letter belongs to one exact word on one ladder, so it vanishes when the ladder moves on. */
type Pick = { at: string; index: number; letter: string | null; hinted: 0 | 1 | 2 };
type Oops = { at: string; text: string };

export function GameScreen({ view, actions, dict, myFace, chat, bot, resultLinks }: Props) {
  const { ladder, me, other, finished, ladderStatus } = view;
  const word = currentWord(ladder);
  const at = `${view.id}:${ladder.moves.length}:${word}`;

  const [pickState, setPick] = useState<Pick | null>(null);
  const [oopsState, setOops] = useState<Oops | null>(null);
  const [shakes, setShakes] = useState(0);
  const [sheet, setSheet] = useState<string | null>(null);
  const [tease, setTease] = useState<Oops | null>(null);
  const teasing = usePrefs((s) => s.teasing);
  /** A word the live dictionary is being asked about. */
  const [checking, setChecking] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [showing, setShowing] = useState<'mine' | 'theirs'>('mine');
  const pick = pickState?.at === at ? pickState : null;
  const oops = oopsState?.at === at ? oopsState.text : null;

  const race = view.style === 'race';
  const solo = view.mode === 'solo';
  const online = view.mode === 'friend' || view.mode === 'anyone';
  const blocked = ladderStatus === 'stuck' || ladderStatus === 'noRoute';
  const myTurn = !finished && !view.waiting && !view.lostConnection && (view.turn === null || view.turn === me);
  const canMove = myTurn && !checking && ladderStatus !== 'stuck';
  // In Race you can line up your next letter while the last word is still on its way.
  const canPick = canMove || (race && !checking && view.waiting && !finished && !view.lostConnection && ladderStatus !== 'stuck');
  const draft = pick?.letter ? swapLetter(word, pick.index, pick.letter) : null;

  const now = useNow(!finished && (view.turnEndsAt !== null || !!other?.graceEndsAt));
  const seconds = view.turnEndsAt === null || finished ? null : Math.max(0, Math.ceil((view.turnEndsAt - now) / 1000));
  const away = online && !finished && !!other && !other.online && (other.left || (other.graceEndsAt ?? 0) <= now);
  const gone = away && !race;

  const fail = (text: string) => { fx('bad'); setOops({ at, text: teasing && text.includes("isn't in our word list") ? `${text} ${teaseWrong()}` : text }); setShakes((n) => n + 1); };
  const choose = (index: number) => {
    if (!canPick) return;
    fx('tap');
    chat?.toggle(false); // back to the keyboard
    setOops(null);
    setPick({ at, index, letter: null, hinted: 0 });
  };
  const type = (letter: string) => {
    if (!canPick) return;
    if (!pick) return setOops({ at, text: 'Tap a letter in the word first.' });
    fx('tap');
    setOops(null);
    setPick({ ...pick, letter });
  };
  const place = async () => {
    if (!draft || !canMove) return;
    if (!dict.all.has(draft)) setChecking(draft);
    const refused = await actions.play(draft);
    setChecking(null);
    if (!refused) {
      // Going back one returns to this same word, and must not bring the old letter with it.
      // A fast player may have picked their next letter already: keep that one.
      setPick((p) => (p?.at === at ? null : p));
      setOops((o) => (o?.at === at ? null : o));
      return;
    }
    setPick((p) => p && { ...p, letter: null });
    fail(refused);
  };
  const hint = async () => {
    if (!canMove) return;
    const level = pick?.hinted ? 2 : 1;
    const found = await actions.hint(level);
    if (!found) return;
    fx('hint');
    setOops(null);
    setPick({ at, index: found.index, letter: found.letter ?? null, hinted: level });
  };
  const meaning = async () => {
    if (checking) return;
    if (draft && !dict.all.has(draft)) {
      setChecking(draft);
      const found = await askDictionary(draft);
      setChecking(null);
      if (!found || found === 'unsure') return fail(rejectText(found ? 'CANT_CHECK' : 'NOT_A_WORD', draft, ladder));
    }
    setSheet(draft ?? word);
  };
  const leave = () => (finished ? actions.leave() : setLeaving(true));

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (finished || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const on = document.activeElement;
    if (on instanceof HTMLInputElement) return;
    if (/^[a-z]$/i.test(e.key)) type(e.key.toUpperCase());
    else if (/^[1-6]$/.test(e.key) && Number(e.key) <= word.length) choose(Number(e.key) - 1);
    else if (e.key === 'Escape') { setPick(null); }
    else if (e.key === 'Enter' && draft && (on === document.body || on?.hasAttribute('data-game-key'))) { e.preventDefault(); void place(); }
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKeyDown(e);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  // Sounds follow what changed on the ladder, whoever changed it. Nothing plays for a game already under way.
  const count = ladder.moves.length, by = ladder.moves[count - 1]!.by;
  const lost = view.endReason === 'idle' || (view.winner !== null && view.winner !== me);
  const before = useRef({ id: view.id, count, finished });
  useEffect(() => {
    const was = before.current;
    before.current = { id: view.id, count, finished };
    if (was.id !== view.id) return;
    if (finished !== was.finished) { if (finished) fx(lost ? 'lose' : 'win'); }
    else if (count !== was.count) fx(count < was.count ? 'undo' : by === me ? 'place' : 'theirs');
  }, [view.id, count, finished, by, me, lost]);
  useMusic(!finished, view.turn === me && seconds !== null && seconds > 0 && seconds <= 10);
  const hurry = view.turn === me && seconds !== null && seconds > 0 && seconds <= 5 ? seconds : null;
  useEffect(() => { if (hurry !== null) fx('tick'); }, [hurry]);
  const saidByThem = view.said && view.said.slot !== me ? view.said : null;
  useEffect(() => { if (saidByThem) fx('message'); }, [saidByThem]);

  // The bot has something to say after some of its moves. After a long think, so does the game.
  const botMoved = !!bot && by !== null && by !== me;
  const idle = myTurn && !blocked && !pick;
  useEffect(() => {
    if (!teasing || !idle) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const show = (line: () => string, after: number, long: number) => timers.push(
      setTimeout(() => setTease({ at, text: line() }), after), setTimeout(() => setTease(null), after + long));
    if (botMoved && Math.random() < 0.6) show(() => `${other?.name}: ${teaseBot(bot)}`, 500, 3000);
    show(teaseSlow, 20_000, 5000);
    return () => { timers.forEach(clearTimeout); setTease(null); };
  }, [teasing, idle, at, botMoved, bot, other?.name]);

  const name = other?.name ?? '';
  const guide = !pick
    ? `${solo ? '' : race ? 'Go! ' : 'Your turn. '}Tap the letter you want to change.`
    : draft ? 'Ready? Place it on the ladder.'
    : pick.hinted ? 'Try changing this letter.' : 'Now pick the new letter.';
  const undoAsk = view.undoAskedBy !== null && view.undoAskedBy !== me;
  const nextAsk = view.nextAskedBy !== null && view.nextAskedBy !== me;

  // What they say matters more than an old error, for its few seconds.
  const written = chat?.heard ? (chat.heard.length > 70 ? `${chat.heard.slice(0, 70)}...` : chat.heard) : null;
  const heard = view.lostConnection ? '' : written ? `${name}: ${written}` : saidByThem ? `${name} said: ${saidByThem.text}` : '';
  let say = heard || (oops ?? '');
  if (!say) {
    if (view.lostConnection) say = 'You lost connection. Your ladder is safe, reconnecting.';
    else if (checking) say = `Checking ${checking}.`;
    else if (gone) say = `${name} left. Finish with a bot?`;
    else if (away) say = `${name} left. You can still finish your ladder.`;
    else if (undoAsk) say = `${name} wants to go back one.`;
    else if (nextAsk) say = `${name} wants new words.`;
    else if (view.undoAskedBy === me) say = `Asking ${name} to go back one.`;
    else if (view.nextAskedBy === me) say = `Asking ${name} for new words.`;
    else if (view.said && !draft) say = `${view.said.slot === me ? 'You' : name} said: ${view.said.text}`;
    else if (ladderStatus === 'stuck') say = 'No new words fit here. What next?';
    else if (ladderStatus === 'noRoute') say = 'Every way up is used. What next?';
    else if (other && !other.online && online) say = `${name} lost connection. Giving them a moment.`;
    else if (tease?.at === at && idle) say = tease.text;
    else say = myTurn || view.waiting ? guide : `${name} is thinking`;
  }

  const label = finished ? (view.endReason === 'solved' ? 'Ladder complete' : 'Not this time')
    : blocked ? 'No way through from here'
    : view.bestRoute === 1 ? '1 swap away' : `Best route: ${plural(view.bestRoute ?? 0, 'swap')}`;
  const shown = showing === 'theirs' && view.otherLadder ? view.otherLadder : ladder;
  const shownDone = currentWord(shown) === shown.target;
  const goBackOk = canGoBack(ladder) && !finished && !gone && !view.lostConnection && !view.waiting && !checking && view.undoAskedBy === null;
  const timer = (on: boolean) => (on && seconds !== null ? `, ${seconds}s` : '');
  const last = ladder.moves[ladder.moves.length - 1]!;

  return (
    <div className={css.screen}>
      <header className={css.top}>
        <button type="button" className={css.icon} aria-label="Leave game" onClick={leave}><BackIcon /></button>
        <div className={css.pills}>
          <div className={css.pill} data-who="me" data-on={!finished && (view.turn === null || view.turn === me)}>
            <Avatar face={myFace} size={34} tint="me" /><span>You{timer(view.turn === me)}</span>
          </div>
          {other && (
            <div className={css.pill} data-who="them" data-on={!finished && view.turn !== null && view.turn !== me} data-off={!other.online}>
              <Avatar face={other.avatar} size={34} tint="them" />
              <span>{name}{race && !finished && view.toGo !== null ? `, ${view.toGo} to go` : timer(view.turn !== null && view.turn !== me)}</span>
            </div>
          )}
        </div>
        {online && chat
          ? <button type="button" className={css.icon} aria-label={chat.open ? 'Close chat' : `Chat with ${name}`} aria-expanded={chat.open} onClick={() => chat.toggle(!chat.open)}><ChatIcon /><Badge n={chat.unread} /></button>
          : <SoundButton className={css.icon} />}
      </header>
      <div className="sr" role="status">{last.by !== null && last.by !== me ? `${name} placed ${last.word}` : ''}</div>

      <Ladder ladder={shown} me={me} finished={finished} toGo={view.bestRoute}
        label={finished && !shownDone && view.endReason === 'solved' ? 'Still climbing' : label}
        pick={pick} shakes={oops ? shakes : 0} onPick={choose} onWord={setSheet} />

      {chat?.open ? chat.draw(finished ? 'This ladder is finished.' : say, finished ? 'Result' : 'Play') : finished ? (
        <FinishedPanel view={view} showing={showing} onShow={setShowing} onNext={actions.next}><div className={css.links}>{resultLinks}</div></FinishedPanel>
      ) : (
        <section className={css.panel} aria-label="Your move">
          <div className={css.say} data-bad={!!oops && !heard} role="status">{say}</div>
          {goBackOk && !blocked && <button type="button" className={css.undo} aria-label="Go back one" onClick={actions.undo}><UndoIcon /></button>}

          {gone ? (
            <div className={css.actions}><Button className={css.even} size="small" onClick={actions.finishWithBot}>Finish with a bot</Button></div>
          ) : undoAsk ? (
            <div className={css.actions}>
              <Button className={css.even} size="small" onClick={() => actions.answerUndo(true)}>Yes, go back</Button>
              <Button className={css.even} size="small" tone="sky" onClick={() => actions.answerUndo(false)}>No, keep it</Button>
            </div>
          ) : (blocked || nextAsk) && (
            <div className={css.actions}>
              {blocked && <Button className={css.even} size="small" disabled={!goBackOk} onClick={actions.undo}>Go back one</Button>}
              <Button className={css.even} size="small" tone="butter" disabled={view.nextAskedBy === me} onClick={actions.next}>New words</Button>
            </div>
          )}

          <div className={css.actions}>
            {!race && <Button size="small" tone="butter" className={css.hint} onClick={hint}>Hint</Button>}
            <Button size="small" tone="mint" className={css.meaning} onClick={meaning}>Meaning</Button>
            <Button size="small" className={css.place} disabled={!draft || !canMove} onClick={place}>{draft ? `Place ${draft}` : 'Place word'}</Button>
          </div>
          {ladderStatus !== 'stuck' && <Keyboard chosen={pick?.letter ?? null} onKey={type} />}
        </section>
      )}

      {sheet && <MeaningSheet word={sheet} dict={dict} onClose={() => setSheet(null)} />}
      {leaving && (
        <ConfirmSheet title="Leave this ladder?" yes="Leave" no="Keep climbing"
          text={!online ? "It won't be here when you come back." : view.mode === 'friend' ? 'You can come back with the same link for a day.' : `${name} will be offered a bot to finish with.`}
          onNo={() => setLeaving(false)} onYes={actions.leave} />
      )}
    </div>
  );
}

