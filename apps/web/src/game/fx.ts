import { usePrefs } from './prefs';

/** Short sounds made on the spot, so there is nothing to download, with a matching buzz. */
type Note = [hz: number, at: number, long: number, type?: OscillatorType, loud?: number, slideTo?: number];
const FX: Record<string, { notes: Note[]; buzz?: number | number[] }> = {
  tap: { notes: [[520, 0, 0.05, 'triangle', 0.35]], buzz: 6 },
  place: { notes: [[330, 0, 0.08, 'triangle'], [494, 0.06, 0.12, 'triangle']], buzz: 16 },
  theirs: { notes: [[392, 0, 0.08, 'sine'], [294, 0.07, 0.12, 'sine']], buzz: 10 },
  bad: { notes: [[196, 0, 0.1, 'square', 0.3], [147, 0.1, 0.16, 'square', 0.3]], buzz: [30, 40, 30] },
  hint: { notes: [[784, 0, 0.09, 'sine', 0.6], [1047, 0.08, 0.16, 'sine', 0.6]], buzz: 10 },
  undo: { notes: [[440, 0, 0.16, 'triangle', 0.8, 220]], buzz: 10 },
  win: { notes: [[523, 0, 0.12, 'triangle'], [659, 0.11, 0.12, 'triangle'], [784, 0.22, 0.12, 'triangle'], [1047, 0.33, 0.35, 'triangle']], buzz: [20, 50, 20, 50, 60] },
  lose: { notes: [[392, 0, 0.16, 'triangle'], [330, 0.16, 0.16, 'triangle'], [262, 0.32, 0.32, 'triangle']], buzz: [60, 60, 60] },
  message: { notes: [[880, 0, 0.07, 'sine', 0.7], [1175, 0.07, 0.12, 'sine', 0.7]], buzz: [12, 50, 12] },
  tick: { notes: [[1000, 0, 0.03, 'square', 0.25]], buzz: 8 },
};
export type Fx = 'tap' | 'place' | 'theirs' | 'bad' | 'hint' | 'undo' | 'win' | 'lose' | 'message' | 'tick';

export const canBuzz = typeof navigator !== 'undefined' && 'vibrate' in navigator;
let audio: AudioContext | null = null;

/** Phones only allow sound after a touch, so the first one wakes it up. */
function wake(): void {
  if (!usePrefs.getState().sound) return;
  try {
    audio ??= new AudioContext();
    if (audio.state !== 'running') void audio.resume().catch(() => {});
  } catch { /* no sound on this device */ }
}
for (const event of ['pointerdown', 'keydown']) window.addEventListener(event, wake, { capture: true, passive: true });

export function fx(name: Fx): void {
  const { sound, haptics } = usePrefs.getState();
  const { notes, buzz } = FX[name]!;
  if (haptics && buzz && canBuzz && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate(buzz);
  if (!sound || audio?.state !== 'running' || document.hidden) return;
  for (const [hz, at, long, type = 'sine', loud = 1, slideTo] of notes) {
    const from = audio.currentTime + at, tone = audio.createOscillator(), level = audio.createGain();
    tone.type = type;
    tone.frequency.setValueAtTime(hz, from);
    if (slideTo) tone.frequency.exponentialRampToValueAtTime(slideTo, from + long);
    level.gain.setValueAtTime(0.0001, from);
    level.gain.exponentialRampToValueAtTime(0.14 * loud, from + 0.008);
    level.gain.exponentialRampToValueAtTime(0.0001, from + long);
    tone.connect(level).connect(audio.destination);
    tone.start(from);
    tone.stop(from + long + 0.02);
  }
}
