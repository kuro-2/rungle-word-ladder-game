import { Navigate, useNavigate } from 'react-router';
import { Button } from '../components/Button';
import { Notice } from '../components/ui';
import { useDict } from '../game/dict';
import { useLocalGame, useLocalGames } from '../game/local';
import { useSession } from '../net/session';
import { GameScreen } from './Game';

export function LocalGameScreen({ mode }: { mode: 'solo' | 'bot' }) {
  const go = useNavigate();
  const saved = useLocalGames((s) => s[mode]);
  const face = useSession((s) => s.avatar);
  const { dict, failed, retry } = useDict(saved?.letters);
  const game = useLocalGame(mode, dict, () => void go('/', { replace: true }));
  if (!saved) return <Navigate to={`/${mode}/new`} replace />;
  if (failed) return <Notice title="No internet" text={`Go online once to load the ${saved.letters}-letter words. Your ladder is safe.`} face={2}><Button onClick={retry}>Try again</Button></Notice>;
  if (!game || !dict) return <Notice title="One moment" text="Getting your ladder ready." busy face={face} />;
  return <GameScreen {...game} dict={dict} myFace={face} bot={saved.bot} />;
}
