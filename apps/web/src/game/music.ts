import { useEffect } from 'react';
import { onAudio, running } from './audio';
import { usePrefs } from './prefs';
import { PART, tunes, type Note } from './tune';

const HALF_BEAT = 60 / 138 / 2;
const AHEAD = 0.35;
const LEVEL = 0.5;
const hz = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

let hiss: AudioBuffer | null = null;
function noise(audio: BaseAudioContext): AudioBuffer {
  if (hiss?.sampleRate === audio.sampleRate) return hiss;
  hiss = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
  const data = hiss.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return hiss;
}

/** Plays one note on its daft instrument. */
export function play(audio: BaseAudioContext, out: AudioNode, note: Note, from: number, long: number): void {
  const level = audio.createGain();
  const shape = (peak: number, attack: number) => {
    level.gain.setValueAtTime(0.0001, from);
    level.gain.exponentialRampToValueAtTime(peak * note.loud, from + attack);
    level.gain.exponentialRampToValueAtTime(0.0001, from + long);
  };
  const hold = (peak: number) => { // for blown instruments: stays up, then lets go
    level.gain.setValueAtTime(0.0001, from);
    level.gain.linearRampToValueAtTime(peak * note.loud, from + 0.025);
    level.gain.setValueAtTime(peak * note.loud, from + Math.max(0.03, long - 0.05));
    level.gain.linearRampToValueAtTime(0.0001, from + long);
  };
  const filter = (type: BiquadFilterType, at: number, q = 1) => {
    const f = audio.createBiquadFilter();
    f.type = type; f.frequency.value = at; f.Q.value = q;
    return f;
  };
  const begin = (source: AudioScheduledSourceNode, through: AudioNode = level) => {
    source.connect(through);
    source.start(from);
    source.stop(from + long + 0.03);
  };
  const tone = (type: OscillatorType, pitch = note.pitch) => {
    const o = audio.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(hz(pitch), from);
    return o;
  };
  const wobble = (o: OscillatorNode, speed: number, cents: number) => {
    const w = audio.createOscillator(), depth = audio.createGain();
    w.frequency.value = speed; depth.gain.value = cents;
    w.connect(depth).connect(o.detune);
    w.start(from); w.stop(from + long + 0.03);
  };
  const slide = (o: OscillatorNode, over = long) => { if (note.to !== undefined) o.frequency.exponentialRampToValueAtTime(hz(note.to), from + over); };
  level.connect(out);

  switch (note.voice) {
    case 'tuba': {
      const o = tone('triangle', note.pitch + 5), buzz = filter('lowpass', 700);
      o.frequency.exponentialRampToValueAtTime(hz(note.pitch), from + 0.05);
      shape(0.19, 0.015); buzz.connect(level); begin(o, buzz);
      return;
    }
    case 'pah': { const soft = filter('lowpass', 1500); shape(0.035, 0.008); soft.connect(level); begin(tone('square'), soft); return; }
    case 'pluck': shape(0.14, 0.006); begin(tone('triangle')); return;
    case 'kazoo': {
      const o = tone('sawtooth', note.pitch - 12), nose = filter('bandpass', 1100, 1.6);
      if (note.to !== undefined) o.frequency.exponentialRampToValueAtTime(hz(note.to - 12), from + 0.08);
      wobble(o, 7, 28); hold(0.22); nose.connect(level); begin(o, nose);
      return;
    }
    case 'whistle': { const o = tone('sine'); slide(o, Math.abs((note.to ?? note.pitch) - note.pitch) > 5 ? long : 0.08); wobble(o, 6, 22); hold(0.11); begin(o); return; }
    case 'block': { const o = tone('sine'); o.frequency.exponentialRampToValueAtTime(hz(note.pitch - 7), from + 0.05); shape(0.06, 0.003); begin(o); return; }
    case 'boing': {
      const o = tone('triangle'), w = audio.createOscillator(), depth = audio.createGain();
      o.frequency.exponentialRampToValueAtTime(hz(note.pitch + 12), from + long);
      w.frequency.setValueAtTime(9, from); w.frequency.linearRampToValueAtTime(26, from + long);
      depth.gain.setValueAtTime(600, from); depth.gain.linearRampToValueAtTime(40, from + long);
      w.connect(depth).connect(o.detune); w.start(from); w.stop(from + long + 0.03);
      shape(0.17, 0.008); begin(o);
      return;
    }
    case 'trombone': {
      const o = tone('sawtooth', note.pitch), mute = filter('lowpass', 350, 4);
      mute.frequency.setValueAtTime(350, from); mute.frequency.linearRampToValueAtTime(1500, from + long * 0.35); mute.frequency.linearRampToValueAtTime(350, from + long);
      slide(o); wobble(o, 6, note.to === undefined ? 10 : 45); hold(0.1); mute.connect(level); begin(o, mute);
      return;
    }
    case 'quack': {
      const o = tone('sawtooth', note.pitch), beak = filter('bandpass', 1300, 3);
      o.frequency.exponentialRampToValueAtTime(hz(note.pitch - 5), from + long);
      beak.frequency.setValueAtTime(1500, from); beak.frequency.exponentialRampToValueAtTime(700, from + long);
      shape(0.26, 0.012); beak.connect(level); begin(o, beak);
      return;
    }
    case 'cymbal': { const n = audio.createBufferSource(), high = filter('highpass', 6000); n.buffer = noise(audio); shape(0.07, 0.003); high.connect(level); begin(n, high); }
  }
}

/** Every second half beat comes a little late, which makes it bounce. */
export const swing = (at: number) => at + (Math.floor(at) % 2 === 1 ? 0.22 : 0);

let wanted = false, hurry = false;
let stop: (() => void) | null = null;

function start(audio: AudioContext): () => void {
  const out = audio.createGain(), write = tunes();
  out.gain.setValueAtTime(0, audio.currentTime);
  out.gain.linearRampToValueAtTime(LEVEL, audio.currentTime + 0.6);
  out.connect(audio.destination);
  let part = write(), next = 0, at = 0, clock = audio.currentTime + 0.15;
  const fill = () => {
    if (clock < audio.currentTime) clock = audio.currentTime + 0.05; // the phone was busy, carry on from here
    while (clock < audio.currentTime + AHEAD) {
      const half = hurry ? HALF_BEAT / 1.35 : HALF_BEAT;
      for (; next < part.length && part[next]!.at < at + 1; next++) {
        const n = part[next]!;
        play(audio, out, n, clock + (swing(n.at) - at) * half, n.long * half);
      }
      clock += half;
      if (++at === PART) { part = write(); next = 0; at = 0; }
    }
  };
  fill();
  const timer = setInterval(fill, 100);
  return () => {
    clearInterval(timer);
    out.gain.cancelScheduledValues(audio.currentTime);
    out.gain.setTargetAtTime(0, audio.currentTime, 0.08);
    setTimeout(() => out.disconnect(), 600);
  };
}
function sync(): void {
  const audio = wanted && usePrefs.getState().music ? running() : null;
  if (audio && !stop) stop = start(audio);
  else if (!audio && stop) { stop(); stop = null; }
}
onAudio(sync);
usePrefs.subscribe(sync);

/** Music while a game is being played. It panics when your time is nearly up. */
export function useMusic(playing: boolean, nearlyUp: boolean): void {
  useEffect(() => {
    wanted = playing;
    sync();
    return () => { wanted = false; sync(); };
  }, [playing]);
  useEffect(() => { hurry = nearlyUp; return () => { hurry = false; }; }, [nearlyUp]);
}
