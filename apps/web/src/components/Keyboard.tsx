import css from '../game/Game.module.css';

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

export function Keyboard({ chosen, onKey }: { chosen: string | null; onKey: (letter: string) => void }) {
  return (
    <div className={css.keys} role="group" aria-label="Keyboard">
      {ROWS.map((row) => (
        <div key={row}>
          {[...row].map((k) => (
            <button key={k} type="button" data-game-key className={css.key} aria-pressed={k === chosen} onClick={() => onKey(k)}>{k}</button>
          ))}
        </div>
      ))}
    </div>
  );
}
