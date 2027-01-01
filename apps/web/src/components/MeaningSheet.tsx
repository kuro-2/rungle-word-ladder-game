import type { Found } from '@rungle/shared';
import { useEffect, useState } from 'react';
import { askDictionary, type Dict } from '../game/dict';
import css from '../game/Game.module.css';
import { Button } from './Button';
import { Sheet } from './ui';

const KINDS: Record<string, string> = { noun: 'Noun', verb: 'Verb', adj: 'Adjective', adv: 'Adverb', other: 'Little word' };
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function MeaningSheet({ word, dict, onClose }: { word: string; dict: Dict; onClose: () => void }) {
  const own = dict.meaning(word);
  const missing = !own || own.length === 1;
  // Words we carry without a meaning get one from the live dictionary.
  const [live, setLive] = useState<Found | undefined>();
  useEffect(() => {
    if (!missing) return;
    let here = true;
    void askDictionary(word).then((found) => here && setLive(found));
    return () => { here = false; };
  }, [word, missing]);
  const [base, ...meanings] = (missing && Array.isArray(live) ? live : own) ?? [''];
  return (
    <Sheet label={`Meaning of ${word}`} onClose={onClose}>
      <h2 className={css.word} data-n={word.length} aria-label={word}>{[...word].map((c, i) => <span key={i} aria-hidden="true">{c}</span>)}</h2>
      {base && <p className={css.form}>A form of {base}</p>}
      {meanings.length ? (
        <ol className={css.senses}>{meanings.slice(0, 3).map(([kind, text], i) => <li key={i}><b>{KINDS[kind] ?? sentence(kind)}</b>{sentence(text)}</li>)}</ol>
      ) : (
        <p role="status">{missing && live === undefined ? 'Looking it up.' : "This is a real word, but we don't have its meaning yet."}</p>
      )}
      <Button size="medium" onClick={onClose} autoFocus>Back to the ladder</Button>
    </Sheet>
  );
}
