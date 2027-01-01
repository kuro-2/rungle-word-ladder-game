import { usePrefs } from './prefs';

/** The one sound output, shared by the short sounds and the music. */
let audio: AudioContext | null = null;
const watchers = new Set<() => void>();
export const onAudio = (changed: () => void) => void watchers.add(changed);
export const running = () => (audio?.state === 'running' && !document.hidden ? audio : null);

/** Phones only allow sound after a touch, so the first one wakes it up. */
export function wake(): void {
  const { sound, music } = usePrefs.getState();
  if (!sound && !music) return;
  try {
    if (!audio) {
      audio = new AudioContext();
      audio.addEventListener('statechange', () => watchers.forEach((changed) => changed()));
    }
    if (audio.state !== 'running') void audio.resume().catch(() => {});
  } catch { /* no sound on this device */ }
}
for (const event of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(event, wake, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => watchers.forEach((changed) => changed()));
