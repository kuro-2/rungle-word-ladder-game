import type { ChatMessage, ErrorCode } from '@rungle/shared/protocol';
import { useEffect } from 'react';
import { create } from 'zustand';
import { fx } from '../game/fx';
import { api, errorText } from './api';
import { send, socket, useNet } from './online';
import { useSession } from './session';

type Chat = {
  threads: Record<string, ChatMessage[]>;
  unread: Record<string, number>;
  /** The chat on screen now. */
  open: string | null;
  /** The person in the game on screen, whose messages show there instead of on top. */
  playing: string | null;
  /** The newest message from someone else, for a few seconds. */
  latest: { from: string; name: string; text: string } | null;
  error: string;
};
export const useChat = create<Chat>(() => ({ threads: {}, unread: {}, open: null, playing: null, latest: null, error: '' }));
const { getState: get, setState: set } = useChat;

const merge = (a: ChatMessage[] = [], b: ChatMessage[]) =>
  [...new Map([...a, ...b].map((m) => [m.id, m])).values()].sort((x, y) => x.at - y.at).slice(-200);
const add = (who: string, ...messages: ChatMessage[]) => set((s) => ({ threads: { ...s.threads, [who]: merge(s.threads[who], messages) } }));

let fade: ReturnType<typeof setTimeout>;
export const dropLatest = () => set({ latest: null });
socket.on('chat:message', ({ message: m, name }) => {
  const mine = m.from === useSession.getState().me?.id;
  add(mine ? m.to : m.from, m);
  if (mine) return;
  fx('message');
  if (get().open === m.from && !document.hidden) return void send('chat:seen', { playerId: m.from });
  set((s) => ({ unread: { ...s.unread, [m.from]: (s.unread[m.from] ?? 0) + 1 }, latest: { from: m.from, name, text: m.text } }));
  clearTimeout(fade);
  fade = setTimeout(dropLatest, 6000);
});

async function load(who: string): Promise<void> {
  try {
    const { messages } = await api<{ messages: ChatMessage[] }>('GET', `/chats/${who}`);
    add(who, ...messages);
    set((s) => ({ unread: { ...s.unread, [who]: 0 }, error: '' }));
  } catch (e) {
    set({ error: errorText(e) });
  }
}
/** Keeps one chat loaded and read while it is on screen. */
export function useThread(who: string): { messages: ChatMessage[] | undefined; error: string } {
  const ready = useNet((s) => s.phase === 'ready');
  useEffect(() => {
    set((s) => ({ open: who, latest: s.latest?.from === who ? null : s.latest, error: '' }));
    return () => set({ open: null });
  }, [who]);
  useEffect(() => {
    if (!ready) return;
    void load(who);
    const back = () => { if (!document.hidden) void load(who); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [who, ready]);
  return { messages: useChat((s) => s.threads[who]), error: useChat((s) => s.error) };
}

const WHY: Partial<Record<ErrorCode, string>> = {
  TOO_FAST: 'Slow down a little, then try again.',
  NOT_ALLOWED: "You can't message them right now.",
};
/** Resolves to a problem in words, or null when sent. */
export async function sendChat(who: string, text: string): Promise<string | null> {
  const answer = await send('chat:send', { playerId: who, text });
  if (!answer.ok) return WHY[answer.code] ?? "That didn't send. Try again.";
  add(who, answer.message);
  return null;
}
