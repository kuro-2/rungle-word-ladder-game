import { BRAND, otherSlot } from '@rungle/shared';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Button, LinkButton, TextButton } from '../components/Button';
import { GameChat } from '../components/GameChat';
import { SafetySheet } from '../components/SafetySheet';
import { ServerGate } from '../components/ServerGate';
import { Notice } from '../components/ui';
import { useDict } from '../game/dict';
import { useLocalGames } from '../game/local';
import { forgetRoom, joinRoom, leaveRoom, useOnline, useOnlineGame } from '../game/online';
import { api, errorText } from '../net/api';
import { useChat } from '../net/chat';
import { useFriends } from '../net/friends';
import { useSession } from '../net/session';
import { Matched } from './Finding';
import { GameScreen } from './Game';
import { Invite } from './Invite';

export function Room() {
  const code = (useParams().code ?? '').toUpperCase();
  return <ServerGate key={code}><RoomInside code={code} /></ServerGate>;
}

function RoomInside({ code }: { code: string }) {
  const go = useNavigate();
  const { room, error, closed } = useOnline();
  const face = useSession((s) => s.avatar);
  const { dict, failed, retry } = useDict(room?.letters);
  const [safety, setSafety] = useState(false);
  const [chatting, setChatting] = useState(false);
  const otherId = room?.players[otherSlot(room.slot)]?.id ?? null;
  const unread = useChat((s) => (otherId ? (s.unread[otherId] ?? 0) : 0));
  const heard = useChat((s) => (s.latest && s.latest.from === otherId ? s.latest.text : null));
  useEffect(() => { useChat.setState({ playing: otherId }); return () => useChat.setState({ playing: null }); }, [otherId]);
  const stranger = room?.kind === 'anyone';
  // Once the game is over and gone, a stranger's messages can't be opened, so don't count them.
  useEffect(() => () => { if (stranger && otherId) useChat.setState((s) => ({ latest: null, unread: { ...s.unread, [otherId]: 0 } })); }, [stranger, otherId]);

  useEffect(() => { void joinRoom(code); return forgetRoom; }, [code]);
  useEffect(() => { if (closed === 'noShow') void go('/anyone', { replace: true }); }, [closed, go]);

  const home = () => { void leaveRoom(); void go('/', { replace: true }); };
  /** Carry the ladder over to a bot, colours and all. */
  const finishWithBot = () => {
    if (!room) return;
    const mine = room.slot;
    useLocalGames.getState().set('bot', {
      id: `${room.code}:${room.round}`, letters: room.letters, bot: 'dot', firstTurn: 0, turn: room.turn === mine ? 0 : 1,
      ladder: { ...room.ladder, moves: room.ladder.moves.map((m) => ({ ...m, by: m.by === null ? null : m.by === mine ? 0 : 1 })) },
      hints: room.hints, hintLevel: 0, startBest: room.startBest,
    });
    void leaveRoom();
    void go('/bot', { replace: true });
  };
  const game = useOnlineGame(dict, home, finishWithBot);
  const finished = room?.status === 'finished';

  if (closed === 'replaced')
    return <Notice title="You're playing somewhere else" text="This ladder is open in another tab or phone."><Button onClick={() => { useOnline.setState({ closed: null }); void joinRoom(code); }}>Play here instead</Button></Notice>;
  if (closed === 'gone') return <Notice title="This game has ended" text="The other player isn't here any more."><LinkButton to="/new">Start your own</LinkButton></Notice>;
  if (error === 'ROOM_FULL') return <Notice title="This ladder already has two climbers" text="Start your own and send the link to a friend." face={3}><LinkButton to="/new">Start your own</LinkButton></Notice>;
  if (error === 'NOT_FOUND' || error === 'BAD_MESSAGE') return <Notice title="This ladder is gone" text="Ladders last a day after the last move. Check the link, or start a new one." face={2}><LinkButton to="/new">Start your own</LinkButton></Notice>;
  if (error) return <Notice title="That didn't work" text="We couldn't open this ladder." face={2}><Button onClick={() => void joinRoom(code)}>Try again</Button></Notice>;
  if (failed) return <Notice title="No internet" text="We couldn't load the words. Your ladder is safe." face={2}><Button onClick={retry}>Try again</Button></Notice>;
  if (!room) return <Notice title="One moment" text={`Opening your ${BRAND.name} ladder.`} busy face={face} />;
  const other = room.players[otherSlot(room.slot)];
  if (room.status === 'waiting') return room.kind === 'friend' ? <Invite room={room} /> : <Matched name={other?.name ?? null} />;
  if (!game || !dict) return <Notice title="One moment" text="Getting your words ready." busy face={face} />;

  return (
    <>
      <GameScreen {...game} dict={dict} myFace={face} chat={other ? {
        unread, heard, open: chatting, toggle: setChatting,
        draw: (line, back) => <GameChat person={other} stranger={room.kind === 'anyone'} line={line} back={back} onClose={() => setChatting(false)} onReact={game.actions.react} onSafety={() => setSafety(true)} />,
      } : undefined}
        resultLinks={finished && other && <><AddLink key={other.id} person={other} /><TextButton onClick={() => setSafety(true)}>Report or block</TextButton></>} />
      {safety && other && <SafetySheet person={other} roomCode={room.code} onClose={() => setSafety(false)} onBlocked={home} />}
    </>
  );
}

function AddLink({ person }: { person: { id: string; name: string; username: string } }) {
  const { data } = useFriends();
  const [said, setSaid] = useState('');
  if (!data || data.friends.some((f) => f.id === person.id)) return said ? <TextButton disabled>{said}</TextButton> : null;
  const asked = data.asked.some((f) => f.id === person.id);
  const add = () => api<{ status: string }>('POST', '/friends', { username: person.username })
    .then((r) => setSaid(r.status === 'accepted' ? `You and ${person.name} are friends` : 'Friend request sent'), (e) => setSaid(errorText(e)));
  return <TextButton disabled={asked || !!said} onClick={add}>{said || (asked ? 'Friend request sent' : `Add ${person.name} as a friend`)}</TextButton>;
}
