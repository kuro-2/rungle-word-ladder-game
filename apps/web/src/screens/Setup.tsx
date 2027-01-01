import { checkPair, plural, type Puzzle, type WordLength } from '@rungle/shared';
import type { Style, Timer } from '@rungle/shared/protocol';
import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { Button } from '../components/Button';
import { ServerGate } from '../components/ServerGate';
import { LengthPicker, ScreenHeader } from '../components/ui';
import { askDictionary, loadDict, newPuzzle, played, useDict } from '../game/dict';
import { makeGame, useLocalGames } from '../game/local';
import { setLetters, usePrefs } from '../game/prefs';
import { goOnline, send, useNet } from '../net/online';
import { useSession } from '../net/session';
import css from './Forms.module.css';

const clean = (s: string) => s.replace(/[^a-z]/gi, '').toUpperCase().slice(0, 6);
const asLength = (n: number): WordLength | null => (n === 3 || n === 4 || n === 5 || n === 6 ? n : null);

const Blocks = ({ word, dark }: { word: string; dark?: boolean }) => (
  <div className={`${css.blocks} ${dark ? css.dark : ''}`} data-n={word.length} role="img" aria-label={`${dark ? 'Word to reach' : 'Start word'}: ${word}`}>
    {[...word].map((c, i) => <span key={i}>{c}</span>)}
  </div>
);

export function Setup({ mode }: { mode: 'friend' | 'solo' }) {
  const [query] = useSearchParams();
  const from = clean(query.get('from') ?? ''), to = clean(query.get('to') ?? '');
  const friend = query.get('friend');
  const go = useNavigate();
  const name = useSession((s) => s.name);
  const usual = usePrefs((s) => s.letters);

  const [letters, setLength] = useState<WordLength>((from && asLength(from.length)) || usual);
  const [own, setOwn] = useState(!!from && !!to);
  const [a, setA] = useState(from);
  const [b, setB] = useState(to);
  const [picked, setPicked] = useState<Partial<Record<WordLength, Puzzle>>>({});
  const [style, setStyle] = useState<Style>('together');
  const [timer, setTimer] = useState<Timer>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const phase = useNet((s) => s.phase);

  const { dict, failed, retry } = useDict(letters);
  const first = useMemo(() => dict && newPuzzle(dict, letters), [dict, letters]);
  const puzzle = picked[letters] ?? first;
  const typed = a !== '' || b !== '';
  // Words we don't carry are checked with the live dictionary, once typing pauses.
  const [asked, setAsked] = useState<Record<string, 'no' | 'unsure' | 'yes'>>({});
  const unknown = own && dict ? [a, b].filter((w) => w.length === letters && !dict.all.has(w)).join(' ') : '';
  useEffect(() => {
    if (!unknown) return;
    const timer = setTimeout(() => {
      for (const w of unknown.split(' ')) void askDictionary(w).then((found) => setAsked((s) => ({ ...s, [w]: found === 'unsure' ? 'unsure' : found ? 'yes' : 'no' })));
    }, 350);
    return () => clearTimeout(timer);
  }, [unknown]);
  const check = useMemo(() => {
    if (!dict) return null;
    const result = checkPair(a, b, letters, dict.everyday, dict.all);
    if (result.ok || result.problem !== 'UNKNOWN_WORD') return result;
    const word = dict.all.has(a) ? b : a;
    if (asked[word] === 'no') return { ...result, message: `${word} isn't in our word list.` };
    return { ...result, message: asked[word] === 'unsure' ? `We couldn't check ${word} just now.` : `Checking ${word}.` };
  }, [dict, a, b, letters, asked]);
  const ready = own ? !!check?.ok : !!puzzle;

  if (!name && mode === 'friend') return <Navigate to={`/me?next=${encodeURIComponent('/new' + (friend ? `?friend=${friend}` : ''))}`} replace />;

  const start = async () => {
    if (!dict || !puzzle || !ready || busy) return;
    const [x, y] = own ? [a, b] : puzzle;
    if (mode === 'solo') {
      useLocalGames.getState().set('solo', makeGame(dict, letters, x, y, null));
      return void go('/solo', { replace: true });
    }
    setBusy(true);
    setError('');
    await goOnline();
    const answer = await send('room:create', { letters, style, timer: style === 'race' ? 0 : timer, start: x, target: y });
    if (!answer.ok) {
      setBusy(false);
      return setError(answer.code === 'TOO_FAST' ? 'That was a lot of ladders. Wait a minute, then try again.' : "We couldn't make your ladder. Try again.");
    }
    played(letters, x, y);
    if (friend) void send('friend:invite', { playerId: friend, code: answer.code });
    void go(`/r/${answer.code}`, { replace: true });
  };

  if (busy && phase !== 'ready' && phase !== 'checking') return <ServerGate back="/new">{null}</ServerGate>;

  return (
    <main className={css.page}>
      <ScreenHeader title="Set up your ladder" />
      <section className={css.field}>
        <h2>Letters in each word</h2>
        <LengthPicker value={letters} onPick={(n) => { setLength(n); setLetters(n); void loadDict(n).catch(() => {}); }} />
      </section>

      <section className={css.card} aria-label="Words">
        <div className={css.tabs}>
          <button type="button" aria-pressed={!own} onClick={() => setOwn(false)}>Suggest words</button>
          <button type="button" aria-pressed={own} onClick={() => setOwn(true)}>{mode === 'solo' ? 'Pick my own' : 'Pick our own'}</button>
        </div>
        {failed ? (
          <div className={css.pair}><p>Go online once to load the {letters}-letter words.</p><Button size="small" tone="butter" onClick={retry}>Try again</Button></div>
        ) : own ? (
          <div className={css.own}>
            <label>Start word<input value={a} onChange={(e) => setA(clean(e.target.value))} maxLength={6} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} /></label>
            <label>Word to reach<input value={b} onChange={(e) => setB(clean(e.target.value))} maxLength={6} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} /></label>
            <div className={css.check} data-ok={!!check?.ok} role="status" style={typed ? undefined : { color: 'inherit' }}>{check?.message ?? 'Loading words'}</div>
          </div>
        ) : (
          <div className={css.pair}>
            {puzzle && <>
              <Blocks word={puzzle[1]} dark />
              <b>Best route: {plural(puzzle[2], 'swap')}</b>
              <Blocks word={puzzle[0]} />
              <Button size="small" tone="butter" className={css.another} onClick={() => {
                if (!dict) return;
                played(letters, puzzle[0], puzzle[1]);
                setPicked((p) => ({ ...p, [letters]: newPuzzle(dict, letters) }));
              }}>Show another pair</Button>
            </>}
          </div>
        )}
      </section>

      {mode === 'friend' && <>
        <section className={css.styles} role="group" aria-label="Game style">
          <button type="button" aria-pressed={style === 'together'} onClick={() => setStyle('together')}><b>Together</b>One ladder, take turns</button>
          <button type="button" aria-pressed={style === 'race'} onClick={() => setStyle('race')}><b>Race</b>Own ladders, first there wins</button>
        </section>
        {style === 'together' && (
          <section className={css.timer}>
            <h2 id="timer">Turn timer</h2>
            <div role="group" aria-labelledby="timer">
              {([0, 30, 60] as const).map((t) => <button key={t} type="button" aria-pressed={timer === t} onClick={() => setTimer(t)}>{t ? `${t}s` : 'Off'}</button>)}
            </div>
          </section>
        )}
      </>}
      {error && <p className={css.error} role="alert">{error}</p>}
      <Button className={css.bottom} disabled={!ready || busy} onClick={start}>{mode === 'solo' ? 'Start climbing' : friend ? 'Make it and invite' : 'Get the invite link'}</Button>
    </main>
  );
}
