import type { AckFor, ClientData, ClientEvent, ServerEvents, SignedIn } from '@rungle/shared/protocol';
import { io, type Socket } from 'socket.io-client';
import { create } from 'zustand';
import { api, ApiError, errorText } from './api';
import { SERVER_URL } from './config';
import { useSession } from './session';

/**
 * off      nobody has needed the server yet
 * checking asking whether it is awake (quick, so nothing is shown)
 * waking   Render put it to sleep, it needs about a minute
 * down     no answer after 90 seconds
 * noNet    the phone is offline
 * badName  the server refused the chosen name
 * lost     was connected, reconnecting by itself
 */
export type Phase = 'off' | 'checking' | 'waking' | 'down' | 'noNet' | 'badName' | 'ready' | 'lost';
export const useNet = create<{ phase: Phase; nameError: string }>(() => ({ phase: 'off', nameError: '' }));
const go = (phase: Phase) => useNet.setState({ phase });

export const socket: Socket<ServerEvents> = io(SERVER_URL, {
  autoConnect: false,
  auth: (done) => done({ token: useSession.getState().token }),
  transports: ['websocket', 'polling'],
  reconnectionDelayMax: 4000,
});

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let awake = false;

async function ping(timeout: number): Promise<boolean> {
  try {
    awake = (await fetch(`${SERVER_URL}/healthz`, { signal: AbortSignal.timeout(timeout), cache: 'no-store' })).ok;
  } catch {
    awake = false;
  }
  return awake;
}

/** Called once when the app opens, so the server starts waking before anyone needs it. */
export const nudgeServer = () => void ping(60_000);

async function untilAwake(): Promise<boolean> {
  if (awake || (await ping(2000))) return true;
  if (!navigator.onLine) { go('noNet'); return false; }
  go('waking');
  const giveUp = Date.now() + 90_000;
  while (Date.now() < giveUp) {
    await wait(3000);
    if (await ping(10_000)) return true;
  }
  go(navigator.onLine ? 'down' : 'noNet');
  return false;
}

/** Makes the guest account the first time an online feature needs it. */
export async function ensureAccount(): Promise<void> {
  const { token, name, avatar, signIn } = useSession.getState();
  if (token || !name) return;
  const made = await api<SignedIn>('POST', '/auth/guest', { name, avatar });
  signIn(made.token, made.me);
}

let running: Promise<void> | null = null;

/** Wakes the server, signs in and connects. Safe to call again and again. */
export function goOnline(): Promise<void> {
  if (socket.connected) { go('ready'); return Promise.resolve(); }
  running ??= connect().finally(() => { running = null; });
  return running;
}

async function connect(): Promise<void> {
  if (useNet.getState().phase !== 'lost') go('checking');
  if (!(await untilAwake())) return;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await ensureAccount();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      if (code === 'RUDE_NAME' || code === 'BAD_REQUEST') useNet.setState({ phase: 'badName', nameError: errorText(e) });
      else go('down');
      awake = false;
      return;
    }
    const result = await new Promise<'ok' | 'signedOut' | 'failed'>((done) => {
      const timer = setTimeout(() => end('failed'), 15_000);
      const ok = () => end('ok');
      const bad = (e: Error) => { if (e.message === 'NOT_SIGNED_IN') end('signedOut'); };
      const end = (r: 'ok' | 'signedOut' | 'failed') => {
        clearTimeout(timer);
        socket.off('connect', ok).off('connect_error', bad);
        done(r);
      };
      socket.on('connect', ok).on('connect_error', bad);
      socket.connect();
    });
    if (result === 'ok') return;
    socket.disconnect();
    if (result === 'failed') break;
    // The account is gone (deleted, or 180 days without playing). Start a new one with the same name.
    useSession.getState().signOut();
  }
  awake = false;
  go('down');
}

export function goOffline(): void {
  socket.disconnect();
  go('off');
}

socket.on('connect', () => { awake = true; go('ready'); });
socket.on('disconnect', (reason) => {
  if (reason === 'io client disconnect') return;
  awake = false;
  go('lost');
  if (reason === 'io server disconnect') void goOnline();
});
socket.on('connect_error', (e) => {
  if (e.message === 'NOT_SIGNED_IN' && !running) { socket.disconnect(); void goOnline(); }
});
// Phones freeze background tabs. Don't wait for the retry timer when someone comes back.
const nudge = () => { if (useNet.getState().phase === 'lost' && !socket.connected) socket.connect(); };
window.addEventListener('online', () => { nudge(); if (useNet.getState().phase === 'noNet') void goOnline(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) nudge(); });

export async function send<E extends ClientEvent>(event: E, data?: ClientData<E>): Promise<AckFor<E>> {
  const failed = { ok: false, code: 'SERVER_ERROR' } as AckFor<E>;
  if (!socket.connected) return failed;
  try {
    // The event names and data are typed by `send` itself; the server checks them again with Zod.
    const raw = socket.timeout(8000) as unknown as { emitWithAck(e: string, d: unknown): Promise<AckFor<E>> };
    return await raw.emitWithAck(event, data ?? {});
  } catch {
    return failed;
  }
}
