import type { HttpError } from '@rungle/shared/protocol';
import { SERVER_URL } from './config';
import { useSession } from './session';

export class ApiError extends Error {
  constructor(readonly code: HttpError | 'NO_ANSWER') { super(code); }
}

export async function api<T = unknown>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const { token } = useSession.getState();
  let res: Response;
  try {
    res = await fetch(SERVER_URL + path, {
      method,
      headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body !== undefined && { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new ApiError('NO_ANSWER');
  }
  const data = (await res.json().catch(() => ({}))) as { error?: HttpError };
  if (!res.ok) throw new ApiError(data.error ?? 'SERVER_ERROR');
  return data as T;
}

export function errorText(e: unknown): string {
  switch (e instanceof ApiError ? e.code : 'SERVER_ERROR') {
    case 'RUDE_NAME': return "That name won't work here. Please pick another.";
    case 'BAD_REQUEST': return 'Names need 2 to 14 letters or numbers.';
    case 'TOO_FAST': return 'That was a lot at once. Wait a while, then try again.';
    case 'NOT_FOUND': return "We couldn't find that username.";
    case 'THAT_IS_YOU': return "That's you! Ask a friend for their username.";
    case 'GOOGLE_FAILED': return "Google sign-in didn't work. Try again.";
    case 'NO_ANSWER': return 'The game server is not answering. Try again in a minute.';
    default: return 'Something went wrong. Try again.';
  }
}
