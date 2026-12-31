/** Counts events per key in a sliding window. In memory, like the rest of the live state. */
export class Limiter {
  private hits = new Map<string, number[]>();
  constructor(private readonly max: number, private readonly windowMs: number) {}

  /** Counts one event. False when it is one too many. */
  allow(key: string, now = Date.now()): boolean {
    const recent = this.recent(key, now);
    if (recent.length >= this.max) return false;
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 5000) for (const k of this.hits.keys()) if (!this.recent(k, now).length) this.hits.delete(k);
    return true;
  }
  /** Looks without counting. */
  full(key: string, now = Date.now()): boolean {
    return this.recent(key, now).length >= this.max;
  }
  private recent(key: string, now: number) {
    return (this.hits.get(key) ?? []).filter((t) => t > now - this.windowMs);
  }
}
