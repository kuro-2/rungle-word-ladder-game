import type { ReactNode } from 'react';

const Line = ({ size = 26, width = 3, box = 24, children }: { size?: number; width?: number; box?: number; children: ReactNode }) => (
  <svg viewBox={`0 0 ${box} ${box}`} width={size} height={size} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const BackIcon = () => <Line><path d="M15 5l-7 7 7 7" /></Line>;
export const CloseIcon = () => <Line size={24}><path d="M6 6l12 12M18 6L6 18" /></Line>;
export const ChatIcon = () => <Line size={28} width={2.4}><path d="M4 5h16v11h-8l-5 4v-4H4z" /><path d="M9 10v.5M15 10v.5" /></Line>;
export const UndoIcon = () => <Line size={24} width={2.6}><path d="M8 5L4 9l4 4" /><path d="M4 9h10a5.5 5.5 0 010 11h-4" /></Line>;
export const MoreIcon = () => <Line size={24} width={3.4}><path d="M5 12h.01M12 12h.01M19 12h.01" /></Line>;
export const SoundIcon = ({ on }: { on: boolean }) => <Line size={26} width={2.4}><path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.5z" />{on ? <path d="M15.500 9a4.200 4.200 0 010 6M18 6.500a8 8 0 010 11" /> : <path d="M16 9.500l5 5M21 9.500l-5 5" />}</Line>;
export const GlobeIcon = () => <Line size={34} width={2.6} box={32}><circle cx="16" cy="16" r="12" /><path d="M4 16h24M16 4c5 4 5 20 0 24M16 4c-5 4-5 20 0 24" /></Line>;
export const BotIcon = () => <Line size={34} width={2.6} box={32}><rect x="5" y="10" width="22" height="17" rx="6" /><path d="M16 10V5M12 17v2M20 17v2" /></Line>;
export const LadderIcon = () => <Line size={34} width={2.6} box={32}><path d="M10 4v24M22 4v24M10 10h12M10 17h12M10 24h12" /></Line>;
export const FriendsIcon = () => (
  <svg viewBox="0 0 64 44" width="64" height="44" aria-hidden="true">
    <rect y="6" width="36" height="36" rx="11" fill="#fff" />
    <rect x="27" y="2" width="36" height="36" rx="11" fill="var(--them)" />
    <g fill="var(--ink)"><circle cx="11" cy="21" r="2.8" /><circle cx="21" cy="21" r="2.8" /><circle cx="40" cy="17" r="2.8" /><circle cx="51" cy="17" r="2.8" /></g>
    <path d="M10 28c3 4 9 4 12 0M40 24c3 4 9 4 12 0" stroke="var(--ink)" strokeWidth="2.8" strokeLinecap="round" fill="none" />
  </svg>
);
