import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { Popups } from './components/Popups';
import { AddFriend } from './screens/AddFriend';
import { BotPick } from './screens/BotPick';
import { Chat } from './screens/Chat';
import { Finding } from './screens/Finding';
import { Friends } from './screens/Friends';
import { Home } from './screens/Home';
import { LocalGameScreen } from './screens/LocalGame';
import { MeScreen } from './screens/Me';
import { Privacy } from './screens/Privacy';
import { Room } from './screens/Room';
import { Setup } from './screens/Setup';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export const App = () => (
  <BrowserRouter>
    <ScrollToTop />
    <Popups />
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/me" element={<MeScreen />} />
      <Route path="/new" element={<Setup key="friend" mode="friend" />} />
      <Route path="/r/:code" element={<Room />} />
      <Route path="/anyone" element={<Finding />} />
      <Route path="/bot/new" element={<BotPick />} />
      <Route path="/bot" element={<LocalGameScreen key="bot" mode="bot" />} />
      <Route path="/solo/new" element={<Setup key="solo" mode="solo" />} />
      <Route path="/solo" element={<LocalGameScreen key="solo" mode="solo" />} />
      <Route path="/friends" element={<Friends />} />
      <Route path="/chat/:id" element={<Chat />} />
      <Route path="/add/:username" element={<AddFriend />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </BrowserRouter>
);
