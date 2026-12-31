import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import css from './Button.module.css';

type Look = { size?: 'big' | 'medium' | 'small'; tone?: 'blue' | 'white' | 'sun' | 'butter' | 'mint' | 'sky' | 'ink' };
const look = ({ size = 'big', tone = 'blue' }: Look, extra?: string) =>
  [css.button, css[size], tone !== 'blue' && css[tone], extra].filter(Boolean).join(' ');

export function Button({ size, tone, className, ...rest }: Look & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={look({ size, tone }, className)} {...rest} />;
}
export function LinkButton({ size, tone, to, replace, className, style, children }: Look & { to: string; replace?: boolean; className?: string; style?: CSSProperties; children: ReactNode }) {
  return <Link to={to} replace={replace} className={look({ size, tone }, className)} style={style}>{children}</Link>;
}
export function TextButton({ className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={[css.link, className].filter(Boolean).join(' ')} {...rest} />;
}
