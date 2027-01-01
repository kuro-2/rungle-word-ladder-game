import type { FriendsView, FriendView } from '@rungle/shared/protocol';
import { useCallback, useEffect, useState } from 'react';
import { useOnline } from '../game/online';
import { api, errorText } from './api';
import { useChat } from './chat';
import { useNet } from './online';

/** Friends, reloaded when the server says something changed. Only while a screen shows them. */
export function useFriends(wanted = true) {
  const version = useOnline((s) => s.friendsVersion);
  const ready = useNet((s) => s.phase === 'ready');
  const [data, setData] = useState<FriendsView | null>(null);
  const [error, setError] = useState('');
  const [again, setAgain] = useState(0);
  useEffect(() => {
    if (!ready || !wanted) return;
    let live = true;
    api<FriendsView>('GET', '/friends').then(
      (d) => {
        if (!live) return;
        setData(d);
        setError('');
        useChat.setState((s) => ({ unread: Object.fromEntries(d.friends.map((f) => [f.id, s.open === f.id ? 0 : f.unread])) }));
      },
      (e) => { if (live) setError(errorText(e)); },
    );
    return () => { live = false; };
  }, [ready, wanted, version, again]);
  return { data, error, reload: useCallback(() => setAgain((n) => n + 1), []) };
}

export function whereabouts(f: FriendView): string {
  if (f.status === 'online') return 'Free to play';
  if (f.status === 'playing') return 'In a game';
  if (!f.lastSeenAt) return 'Not here right now';
  const day = (d: Date) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000);
  const days = day(new Date()) - day(new Date(f.lastSeenAt));
  return days <= 0 ? 'Played today' : days === 1 ? 'Played yesterday' : `Played ${days} days ago`;
}
