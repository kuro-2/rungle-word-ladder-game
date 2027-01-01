import {
  applyMove, bestSwaps, botDelay, botMove, BOTS, checkMove, goBack, hint as findHint, newLadder, status,
  type BotId, type Ladder, type PlayerSlot, type WordLength,
} from '@rungle/shared';
import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { askDictionary, newPuzzle, played, type Dict } from './dict';
import type { GameActions, GameView } from './types';
import { rejectText } from './words';

export type LocalGame = {
  id: string;
  letters: WordLength;
  bot: BotId | null;
  ladder: Ladder;
  firstTurn: PlayerSlot;
  turn: PlayerSlot;
  hints: number;
  /** Highest hint already shown for the current word, so a repeat tap isn't counted. */
  hintLevel: 0 | 1 | 2;
  startBest: number;
};

type Mode = 'solo' | 'bot';
type Store = { solo: LocalGame | null; bot: LocalGame | null; set: (mode: Mode, game: LocalGame | null) => void };

/** Kept on the phone, so a refresh never loses a ladder. */
export const useLocalGames = create<Store>()(
  persist((set) => ({ solo: null, bot: null, set: (mode, game) => set({ [mode]: game }) }), { name: 'rungle.local', version: 1 }),
);

export function makeGame(dict: Dict, letters: WordLength, start: string, target: string, bot: BotId | null, firstTurn: PlayerSlot = 0): LocalGame {
  const ladder = newLadder(start, target);
  played(letters, start, target);
  return {
    id: crypto.randomUUID?.() ?? String(Math.random()),
    letters, bot, ladder, firstTurn, turn: firstTurn, hints: 0, hintLevel: 0,
    startBest: bestSwaps(ladder, dict.everyday, dict.all) ?? 0,
  };
}

const ME: PlayerSlot = 0;
const BOT: PlayerSlot = 1;

/** Bot and Solo. Runs entirely on the phone with the shared rules. */
export function useLocalGame(mode: Mode, dict: Dict | null, onLeave: () => void): { view: GameView; actions: GameActions } | null {
  const game = useLocalGames((s) => s[mode]);
  const set = useLocalGames((s) => s.set);

  const facts = useMemo(
    () => game && dict && { status: status(game.ladder, dict.all), best: bestSwaps(game.ladder, dict.everyday, dict.all) },
    [game, dict],
  );

  const place = (g: LocalGame, word: string, by: PlayerSlot) =>
    set(mode, { ...g, ladder: applyMove(g.ladder, word, by), turn: g.bot && by === ME ? BOT : ME, hintLevel: 0 });

  const botThinks = !!game?.bot && game.turn === BOT && facts?.status === 'playing';
  useEffect(() => {
    if (!botThinks || !game?.bot || !dict) return;
    const timer = setTimeout(() => {
      const word = botMove(game.bot!, game.ladder, BOT, dict.everyday, dict.all);
      if (word) place(game, word, BOT);
    }, botDelay());
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one timer per bot turn
  }, [botThinks, game, dict]);

  if (!game || !dict || !facts) return null;
  const won = facts.status === 'won';

  const view: GameView = {
    id: game.id, mode, style: 'together', letters: game.letters, me: ME,
    other: game.bot ? { id: null, username: null, name: BOTS[game.bot].name, avatar: 1, online: true, left: false, graceEndsAt: null } : null,
    ladder: game.ladder, otherLadder: null, ladderStatus: facts.status,
    finished: won, endReason: won ? 'solved' : null, winner: null,
    turn: game.turn, turnEndsAt: null, bestRoute: facts.best, startBest: game.startBest, hints: game.hints,
    toGo: null, undoAskedBy: null, nextAskedBy: null, waiting: false, lostConnection: false, said: null,
  };

  const actions: GameActions = {
    play: async (word) => {
      let check = checkMove(game.ladder, word, dict.all);
      if (!check.ok && check.reason === 'NOT_A_WORD') {
        const found = await askDictionary(word);
        if (found === 'unsure') return rejectText('CANT_CHECK', word, game.ladder);
        if (useLocalGames.getState()[mode] !== game) return null; // the ladder changed while we asked
        check = checkMove(game.ladder, word, dict.all);
      }
      if (!check.ok) return rejectText(check.reason, word, game.ladder);
      place(game, word, ME);
      return null;
    },
    hint: async (level) => {
      const found = findHint(game.ladder, level, dict.everyday, dict.all);
      if (found && level > game.hintLevel) set(mode, { ...game, hints: game.hints + 1, hintLevel: level });
      return found;
    },
    // Straight away here, and it is always your go next, so you can choose the step yourself.
    undo: () => set(mode, { ...game, ladder: goBack(game.ladder), turn: ME, hintLevel: 0 }),
    next: () => {
      const [a, b] = newPuzzle(dict, game.letters);
      set(mode, makeGame(dict, game.letters, a, b, game.bot, game.bot && game.firstTurn === ME ? BOT : ME));
    },
    leave: () => { set(mode, null); onLeave(); },
    answerUndo: () => {}, react: () => {}, finishWithBot: () => {},
  };
  return { view, actions };
}
