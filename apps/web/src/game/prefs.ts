import type { BotId, WordLength } from '@rungle/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Small choices worth remembering between visits. */
type Prefs = { letters: WordLength; bot: BotId; sound: boolean; haptics: boolean; teasing: boolean };
export const usePrefs = create<Prefs>()(
  persist((): Prefs => ({ letters: 4, bot: 'pip', sound: true, haptics: true, teasing: true }), { name: 'rungle.prefs', version: 1 }),
);
export const setLetters = (letters: WordLength) => usePrefs.setState({ letters });
