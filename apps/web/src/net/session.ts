import type { Me } from '@rungle/shared/protocol';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type Session = {
  /** Chosen on this phone. Works with the server off. */
  name: string | null;
  avatar: number;
  token: string | null;
  me: Me | null;
  setProfile: (name: string, avatar: number) => void;
  signIn: (token: string, me: Me) => void;
  setMe: (me: Me) => void;
  /** Drops the account but keeps the chosen name and face. */
  signOut: () => void;
  forget: () => void;
};

export const useSession = create<Session>()(
  persist(
    (set) => ({
      name: null, avatar: 0, token: null, me: null,
      setProfile: (name, avatar) => set({ name, avatar }),
      signIn: (token, me) => set({ token, me, name: me.name, avatar: me.avatar }),
      setMe: (me) => set({ me, name: me.name, avatar: me.avatar }),
      signOut: () => set({ token: null, me: null }),
      forget: () => set({ name: null, avatar: 0, token: null, me: null }),
    }),
    { name: 'rungle.session', version: 1 },
  ),
);
