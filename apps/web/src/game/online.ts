import { applyMove, bestSwaps, checkMove, status as ladderStatusOf, type PlayerSlot, type WordLength } from '@rungle/shared';
import { MATCH_ANSWER_MS, REACTIONS } from '@rungle/shared/reactions';
import type { ErrorCode, RoomView } from '@rungle/shared/protocol';
import { useMemo } from 'react';
import { create } from 'zustand';
import { send, socket, useNet } from '../net/online';
import type { Dict } from './dict';
import type { GameActions, GameView } from './types';
import { rejectText } from './words';

type Invite = { from: { id: string; name: string; avatar: number }; code: string };
type Online = {
  code: string | null;
  room: RoomView | null;
  error: ErrorCode | null;
  closed: 'noShow' | 'replaced' | 'gone' | null;
  /** Server clock minus this phone's clock. */
  skew: number;
  pending: string | null;
  said: { slot: PlayerSlot; id: number } | null;
  queue: { letters: WordLength; since: number } | null;
  match: { code: string; until: number } | null;
  invite: Invite | null;
  /** A ladder of ours that moved on while we were on another screen. */
  elsewhere: string | null;
  /** Goes up when friends or requests change, so open screens reload them. */
  friendsVersion: number;
};

const empty = { room: null, error: null, closed: null, pending: null, said: null };
export const useOnline = create<Online>(() => ({
  code: null, ...empty, skew: 0, queue: null, match: null, invite: null, elsewhere: null, friendsVersion: 0,
}));
const { getState: get, setState: set } = useOnline;

// ---- rooms

export async function joinRoom(code: string): Promise<void> {
  if (get().code !== code) set({ code, ...empty, queue: null });
  if (get().elsewhere === code) set({ elsewhere: null });
  const answer = await send('room:join', { code });
  if (get().code !== code) return;
  if (answer.ok) set({ room: answer.room, skew: answer.room.now - Date.now(), error: null, closed: null, pending: null });
  else if (answer.code === 'NOT_FOUND' || answer.code === 'ROOM_FULL') set({ error: answer.code, room: null });
  else if (!get().room) set({ error: answer.code });
}
const refresh = () => { const { code, closed } = get(); if (code && !closed) void joinRoom(code); };

export async function leaveRoom(): Promise<void> {
  set({ code: null, ...empty });
  await send('room:leave');
}
/** Leaves the screen but keeps the seat, for example to share the link from another app. */
export const forgetRoom = () => set({ code: null, ...empty });

const patch = (change: (room: RoomView) => Partial<RoomView>) =>
  set((s) => (s.room ? { room: { ...s.room, ...change(s.room) } } : {}));

socket.on('room:state', (room) => {
  if (room.code === get().code) set({ room, skew: room.now - Date.now(), error: null, pending: null });
  else if (room.status === 'playing') set({ elsewhere: room.code });
});
socket.on('move:played', (m) => {
  const { room } = get();
  if (!room) return;
  if (m.version !== room.version + 1) return refresh();
  set({
    pending: null,
    skew: m.now - Date.now(),
    room: {
      ...room, ladder: { ...room.ladder, moves: [...room.ladder.moves, m.move] }, version: m.version, turn: m.turn,
      turnEndsAt: m.turnEndsAt, bestRoute: m.bestRoute, ladderStatus: m.ladderStatus, undoAskedBy: null, nextAskedBy: null,
    },
  });
});
socket.on('race:progress', ({ slot, toGo }) => patch((r) => (slot === r.slot ? {} : { toGo })));
socket.on('game:over', ({ winner, ladders, bestRoute }) => patch((r) => ({
  status: 'finished', winner, startBest: bestRoute, endReason: 'solved', turn: null, turnEndsAt: null,
  ladder: (r.style === 'race' ? ladders[r.slot] : ladders[0]) ?? r.ladder,
  otherLadder: r.style === 'race' ? (ladders[r.slot === 0 ? 1 : 0] ?? null) : null,
})));
socket.on('undo:asked', ({ by }) => patch(() => ({ undoAskedBy: by })));
socket.on('player:presence', ({ slot, online, left, graceEndsAt }) => patch((r) => {
  const players: RoomView['players'] = [...r.players];
  const p = players[slot];
  if (p) players[slot] = { ...p, online, left, graceEndsAt };
  return { players };
}));
let quiet: ReturnType<typeof setTimeout>;
socket.on('reacted', (said) => {
  set({ said });
  clearTimeout(quiet);
  quiet = setTimeout(() => set({ said: null }), 5000);
});
socket.on('room:closed', ({ reason }) => {
  const { match, queue } = get();
  if (!match) return set({ closed: reason });
  // The other one said no before we answered. Back in line.
  set({ match: null });
  if (queue) void send('queue:join', { letters: queue.letters });
});

// ---- queue

export async function joinQueue(letters: WordLength): Promise<void> {
  const { queue } = get();
  if (queue?.letters !== letters) set({ queue: { letters, since: Date.now() } });
  await send('queue:join', { letters });
}
export async function leaveQueue(): Promise<void> {
  if (!get().queue && !get().match) return;
  set({ queue: null, match: null });
  await send('queue:leave');
}
export const takeMatch = () => set({ queue: null, match: null });
socket.on('queue:matched', ({ code }) => set({ match: { code, until: Date.now() + MATCH_ANSWER_MS } }));

// ---- friends

socket.on('friend:changed', () => set((s) => ({ friendsVersion: s.friendsVersion + 1 })));
socket.on('friend:invited', (invite) => set({ invite }));
export const dropInvite = () => set({ invite: null });

// ---- after a lost connection or a frozen tab, ask for everything again

socket.on('connect', () => {
  refresh();
  const { queue } = get();
  if (queue) void send('queue:join', { letters: queue.letters });
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && socket.connected) refresh(); });

// ---- the same shape as a local game

export function useOnlineGame(dict: Dict | null, leave: () => void, finishWithBot: () => void): { view: GameView; actions: GameActions } | null {
  const { room, pending, said, skew } = useOnline();
  const lost = useNet((s) => s.phase !== 'ready');

  // The placed word shows at once. The server still has the last word.
  const ladder = useMemo(() => (room && pending ? applyMove(room.ladder, pending, room.slot) : (room?.ladder ?? null)), [room, pending]);
  const facts = useMemo(
    () => ladder && dict && { best: bestSwaps(ladder, dict.everyday, dict.all), status: ladderStatusOf(ladder, dict.all) },
    [ladder, dict],
  );
  if (!room || !dict || !ladder || !facts || room.status === 'waiting') return null;
  const them = room.players[room.slot === 0 ? 1 : 0];
  const local = (t: number | null) => (t === null ? null : t - skew);
  const finished = room.status === 'finished';

  const view: GameView = {
    id: `${room.code}:${room.round}`, mode: room.kind, style: room.style, letters: room.letters, me: room.slot,
    other: them && { id: them.id, username: them.username, name: them.name, avatar: them.avatar, online: them.online, left: them.left, graceEndsAt: local(them.graceEndsAt) },
    ladder, otherLadder: room.otherLadder, ladderStatus: facts.status === 'won' ? 'playing' : facts.status,
    finished, endReason: room.endReason, winner: room.winner,
    turn: room.turn, turnEndsAt: local(room.turnEndsAt), bestRoute: facts.best, startBest: room.startBest,
    hints: room.hints, toGo: room.toGo, undoAskedBy: room.undoAskedBy, nextAskedBy: room.nextAskedBy,
    waiting: pending !== null, lostConnection: lost, said: said && { slot: said.slot, text: REACTIONS[said.id] ?? '' },
  };

  const actions: GameActions = {
    play: async (word) => {
      const check = checkMove(room.ladder, word, dict.all);
      // The server asks the live dictionary about words this phone doesn't know.
      const unknown = !check.ok && check.reason === 'NOT_A_WORD';
      if (!check.ok && !unknown) return rejectText(check.reason, word, room.ladder);
      if (!unknown) set({ pending: word });
      const answer = await send('move:play', { word, version: room.version });
      if (answer.ok) return null;
      set({ pending: null });
      if (answer.code === 'STALE' || answer.code === 'NOT_YOUR_TURN' || answer.code === 'SERVER_ERROR') refresh();
      return rejectText(answer.code, word, room.ladder);
    },
    hint: async (level) => {
      const answer = await send('move:hint', { level });
      if (!answer.ok) return null;
      patch(() => ({ hints: answer.hints }));
      return { index: answer.index, letter: answer.letter };
    },
    undo: () => void send('undo:ask'),
    answerUndo: (yes) => void send('undo:answer', { yes }),
    next: () => void send('round:next'),
    react: (id) => void send('react', { id }),
    leave,
    finishWithBot,
  };
  return { view, actions };
}

