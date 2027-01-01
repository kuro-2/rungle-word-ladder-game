import { canBuzz, fx } from '../game/fx';
import { usePrefs } from '../game/prefs';
import { SoundIcon } from './icons';
import css from './ui.module.css';

type Key = 'sound' | 'haptics' | 'teasing';
const flip = (key: Key) => {
  const on = !usePrefs.getState()[key];
  usePrefs.setState({ [key]: on });
  if (on && key !== 'teasing') setTimeout(() => fx('place'), 60); // let them hear and feel it
};

export function Switches() {
  const prefs = usePrefs();
  const rows: [Key, string][] = [['sound', 'Sounds'], ...(canBuzz ? [['haptics', 'Vibration'] as [Key, string]] : []), ['teasing', 'Teasing lines']];
  return (
    <div className={css.switches} role="group" aria-label="Sounds and fun">
      {rows.map(([key, label]) => <button key={key} type="button" role="switch" aria-checked={prefs[key]} onClick={() => flip(key)}>{label}<span /></button>)}
    </div>
  );
}

export function SoundButton({ className }: { className?: string }) {
  const on = usePrefs((s) => s.sound);
  return <button type="button" className={className} aria-label={on ? 'Turn sounds off' : 'Turn sounds on'} onClick={() => flip('sound')}><SoundIcon on={on} /></button>;
}
