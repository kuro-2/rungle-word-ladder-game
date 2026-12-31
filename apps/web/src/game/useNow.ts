import { useEffect, useState } from 'react';

/** The time, ticking while something on screen is counting down. */
export function useNow(ticking: boolean): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!ticking) return;
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 250);
    const first = setTimeout(tick);
    return () => { clearInterval(timer); clearTimeout(first); };
  }, [ticking]);
  return now;
}
