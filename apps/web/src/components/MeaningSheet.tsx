import type { Dict } from '../game/dict';
import css from '../game/Game.module.css';
import { Button } from './Button';
import { Sheet } from './ui';

const KINDS: Record<string, string> = { noun: 'Noun', verb: 'Verb', adj: 'Adjective', adv: 'Adverb', other: 'Little word' };
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function MeaningSheet({ word, dict, onClose }: { word: string; dict: Dict; onClose: () => void }) {
  const [base, ...meanings] = dict.entries[word] ?? [''];
  return (
    <Sheet label={`Meaning of ${word}`} onClose={onClose}>
      <h2 className={css.word} data-n={word.length} aria-label={word}>{[...word].map((c, i) => <span key={i} aria-hidden="true">{c}</span>)}</h2>
      {base && <p className={css.form}>A form of {base}</p>}
      {meanings.length ? (
        <ol className={css.senses}>{meanings.slice(0, 3).map(([kind, text], i) => <li key={i}><b>{KINDS[kind] ?? sentence(kind)}</b>{sentence(text)}</li>)}</ol>
      ) : (
        <p>This is a real word, but we don't have its meaning yet.</p>
      )}
      <Button size="medium" onClick={onClose} autoFocus>Back to the ladder</Button>
    </Sheet>
  );
}
