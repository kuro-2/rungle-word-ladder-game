/**
 * Writes silly circus music, eight bars at a time. Nothing is stored and no two parts are the same:
 * a tuba goes oom, chords go pah, something daft plays a tune, and every part ends with a joke.
 */
export type Voice = 'tuba' | 'pah' | 'pluck' | 'kazoo' | 'whistle' | 'block' | 'boing' | 'trombone' | 'quack' | 'cymbal';
/** `at` and `long` are in half beats. `to` is the pitch it slides to. */
export type Note = { at: number; long: number; pitch: number; voice: Voice; loud: number; to?: number };
export const PART = 64;

const SCALE = [0, 2, 4, 5, 7, 9, 11];
const KEYS = [0, 5, -2, 3, 7];
// Chords as steps of the scale, one for each bar.
const CHORDS = [
  [0, 0, 4, 4, 4, 4, 0, 0], [0, 5, 1, 4, 0, 5, 4, 0], [0, 3, 0, 4, 0, 3, 4, 0], [0, 2, 3, 4, 5, 3, 4, 0], [5, 2, 3, 0, 5, 1, 4, 0],
];
// Where the notes of two bars fall, in half beats.
const RHYTHMS = [
  [0, 1, 2, 4, 6, 8, 9, 10, 12], [0, 2, 3, 4, 7, 8, 10, 11, 12], [0, 3, 4, 6, 8, 11, 12], [1, 2, 3, 4, 6, 9, 10, 11, 12], [0, 1, 2, 3, 4, 8, 10, 12, 13],
];
const STARTS = [0, 2, 4];
const TUNES: Voice[] = ['pluck', 'kazoo', 'whistle'];
const JOKES = ['boing', 'trombone', 'slide', 'quack', 'drums'] as const;

export function tunes(random: () => number = Math.random): () => Note[] {
  const last = new Map<readonly unknown[], unknown>();
  /** Anything but the one used last time. */
  const pick = <T>(from: readonly T[]): T => {
    const fresh = from.filter((x) => x !== last.get(from));
    const one = fresh[Math.floor(random() * fresh.length)]!;
    last.set(from, one);
    return one;
  };
  const steps = (rhythm: number[]) => {
    let now: number = pick(STARTS);
    return rhythm.map(() => {
      const here = now;
      now = Math.max(-2, Math.min(8, now + [-2, -1, -1, 1, 1, 2, 4][Math.floor(random() * 7)]!));
      return here;
    });
  };

  return () => {
    const key = 60 + pick(KEYS), chords = pick(CHORDS), voice = pick(TUNES), joke = pick(JOKES);
    const pitch = (step: number) => key + 12 * Math.floor(step / 7) + SCALE[((step % 7) + 7) % 7]!;
    const notes: Note[] = [];
    const add = (voice: Voice, at: number, long: number, pitch: number, loud = 1, to?: number) => notes.push({ at, long, pitch, voice, loud, ...(to !== undefined && { to }) });

    chords.forEach((chord, bar) => {
      const at = bar * 8;
      if (bar === 7) return; // left open for the joke
      add('tuba', at, 1.4, pitch(chord) - 12);
      add('tuba', at + 4, 1.4, pitch(chord + 4) - 24);
      if (random() < 0.35) add('tuba', at + 7, 0.8, pitch(chords[bar + 1]!) - 13, 0.8); // stumbles into the next bar
      for (const off of [2, 6]) for (const third of [0, 2, 4]) add('pah', at + off, 0.6, pitch(chord + third));
      for (const off of [2, 6]) add('block', at + off, 0.2, 88, 0.7);
      if (random() < 0.4) add('block', at + 7, 0.2, 93, 0.6);
    });

    // Two ideas, played idea, idea, other, idea, so it sticks in the head for one part and is then gone.
    const ideas = [pick(RHYTHMS), pick(RHYTHMS)].map((rhythm) => ({ rhythm, line: steps(rhythm) }));
    [0, 0, 1, 0].forEach((which, pair) => {
      const { rhythm, line } = ideas[which]!;
      rhythm.forEach((off, i) => {
        const at = pair * 16 + off;
        if (at >= 56) return;
        const next = rhythm[i + 1] ?? 16;
        const to = pitch(chords[Math.floor(at / 8)]! % 5 + line[i]!) + 12;
        const grace = voice !== 'pluck' && random() < 0.2;
        add(voice, at, Math.min(next - off, 2) * 0.85, grace ? to - 3 : to, off % 4 === 0 ? 1 : 0.8, grace ? to : undefined);
      });
    });

    const end = 56;
    switch (joke) {
      case 'trombone':
        [7, 6, 5].forEach((down, i) => add('trombone', end + i * 1.5, 1.2, key + down));
        add('trombone', end + 4.5, 3, key + 4, 1, key + 2);
        break;
      case 'boing':
        add('boing', end, 3, key - 5);
        add('boing', end + 4, 3, key + 2);
        break;
      case 'slide':
        add('whistle', end, 3, key + 7, 1, key + 26);
        add('whistle', end + 3.5, 2.5, key + 26, 1, key + 3);
        add('tuba', end + 6.5, 1.2, key - 12);
        break;
      case 'quack':
        [0, 1, 2, 4, 5].forEach((off) => add('quack', end + off, 0.8, key + (off > 3 ? -2 : 2)));
        break;
      case 'drums':
        add('block', end, 0.3, 64, 1.4);
        add('block', end + 1, 0.3, 57, 1.4);
        add('cymbal', end + 2, 3, 80);
        add('boing', end + 5, 2, key);
    }
    return notes.sort((a, b) => a.at - b.at);
  };
}
