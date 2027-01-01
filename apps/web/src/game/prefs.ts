import type { BotId, WordLength } from '@rungle/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Small choices worth remembering between visits. */
type Prefs = { letters: WordLength; bot: BotId; sound: boolean; music: boolean; haptics: boolean; teasing: boolean; /** What to bring back after the mute button. */ unmute: { sound: boolean; music: boolean } };
export const usePrefs = create<Prefs>()(
  persist((): Prefs => ({ letters: 4, bot: 'pip', sound: true, music: true, haptics: true, teasing: true, unmute: { sound: true, music: true } }), { name: 'rungle.prefs', version: 1 }),
);
export const setLetters = (letters: WordLength) => usePrefs.setState({ letters });
