import type { CSSProperties } from 'react';

type Face = { bg: string; fg: string; mouth: string; label: string };
export const FACES: Face[] = [
  { bg: '#2B50E8', fg: '#fff', mouth: 'M16 29c4 5 12 5 16 0', label: 'Blue, smiling' },
  { bg: '#FF7A2F', fg: '#1D1B3A', mouth: 'M17 30h14', label: 'Orange, calm' },
  { bg: '#1D8F5F', fg: '#fff', mouth: 'M16 31c4-5 12-5 16 0', label: 'Green, worried' },
  { bg: '#F7A6C4', fg: '#1D1B3A', mouth: 'M20 29a4 4 0 1 0 8 0a4 4 0 1 0-8 0', label: 'Pink, surprised' },
  { bg: '#7B3FE4', fg: '#fff', mouth: 'M16 29l5 3 5-3 5 3', label: 'Purple, wobbly' },
  { bg: '#8FD3FF', fg: '#1D1B3A', mouth: 'M16 28c4 7 12 7 16 0z', label: 'Sky, laughing' },
  { bg: '#1D1B3A', fg: '#FFCB2E', mouth: 'M18 31l12-4', label: 'Navy, smirking' },
  { bg: '#C6E35B', fg: '#1D1B3A', mouth: 'M16 29c2 3 6 3 8 0c2 3 6 3 8 0', label: 'Lime, cat smile' },
];

type Props = {
  face: number;
  size: number;
  /** Inside a game, players take blue and orange. Away friends go grey. */
  tint?: 'me' | 'them' | 'away';
  /** The big block look, with a solid edge under it. */
  block?: boolean;
  className?: string;
  style?: CSSProperties;
};

export function Avatar({ face, size, tint, block, className, style }: Props) {
  const f = FACES[face] ?? FACES[0]!;
  const bg = tint === 'me' ? '#2B50E8' : tint === 'them' ? '#FF7A2F' : tint === 'away' ? '#D5D8E6' : f.bg;
  const fg = tint === 'me' ? '#fff' : tint ? '#1D1B3A' : f.fg;
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" className={className} style={style}>
      {block && <rect x="3" y="6" width="42" height="42" rx="13" fill="#1D1B3A" />}
      {block ? <rect x="3" y="2" width="42" height="42" rx="13" fill={bg} /> : <rect x="2" y="2" width="44" height="44" rx="14" fill={bg} />}
      <circle cx="17" cy="20" r="3.4" fill={fg} />
      <circle cx="31" cy="20" r="3.4" fill={fg} />
      <path d={f.mouth} stroke={fg} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}
