import type { BotId, WordLength } from '@rungle/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Small choices worth remembering between visits. */
export const usePrefs = create<{ letters: WordLength; bot: BotId }>()(
  persist(() => ({ letters: 4 as WordLength, bot: 'pip' as BotId }), { name: 'rungle.prefs', version: 1 }),
);
export const setLetters = (letters: WordLength) => usePrefs.setState({ letters });
