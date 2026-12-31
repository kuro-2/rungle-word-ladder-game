import type { WordLength } from '@rungle/shared';
import { MATCH_ANSWER_MS } from '@rungle/shared/protocol';
import { log } from '../log';
import type { RoomManager } from '../rooms/manager';
import type { Presence } from './presence';

const GONE_MS = 10_000;
/** A little longer than the phone's own countdown, so a last-second yes still counts. */
const ANSWER_MS = MATCH_ANSWER_MS + 3000;

type Waiting = { id: string; letters: WordLength };

/** One waiting list per word length, in memory. First come, first matched. */
export class Queue {
  private waiting: Waiting[] = [];
  private matches = new Map<string, { ids: [string, string]; timer: NodeJS.Timeout }>();
  private lastMet = new Map<string, string>();
  private leaving = new Map<string, NodeJS.Timeout>();

  constructor(private readonly presence: Presence, private readonly rooms: Pick<RoomManager, 'create' | 'cancelMatch'>) {}

  async join(id: string, letters: WordLength): Promise<void> {
    if (this.waiting.some((w) => w.id === id && w.letters === letters)) return;
    this.remove(id);
    const blocked = this.presence.blocked(id);
    const possible = this.waiting.filter((w) => w.letters === letters && this.presence.online(w.id) && !blocked.has(w.id));
    // Someone new when we can, the same person again only when nobody else is waiting.
    const found = possible.find((w) => this.lastMet.get(id) !== w.id && this.lastMet.get(w.id) !== id) ?? possible[0];
    if (!found) { this.waiting.push({ id, letters }); return; }

    this.remove(found.id);
    const [first, second] = [this.presence.person(found.id), this.presence.person(id)];
    if (!first || !second) { this.waiting.push({ id, letters }); return; }
    const made = await this.rooms.create({ kind: 'anyone', letters, style: 'together', timer: 60, players: [first, second] });
    if ('error' in made) throw new Error(made.error);
    const timer = setTimeout(() => this.cancel(made.code), ANSWER_MS);
    timer.unref();
    this.matches.set(made.code, { ids: [found.id, id], timer });
    this.lastMet.set(id, found.id);
    this.lastMet.set(found.id, id);
    log.info({ code: made.code }, 'matched two players');
    this.presence.emit(found.id, 'queue:matched', { code: made.code });
    this.presence.emit(id, 'queue:matched', { code: made.code });
  }

  /** Out of the line. Someone who was just matched says no this way. */
  leave(id: string): void {
    this.remove(id);
    for (const [code, m] of this.matches) if (m.ids.includes(id)) this.cancel(code);
  }
  /** Opening any room also ends the wait. */
  remove(id: string): void {
    this.waiting = this.waiting.filter((w) => w.id !== id);
  }
  private cancel(code: string): void {
    const match = this.matches.get(code);
    if (!match) return;
    clearTimeout(match.timer);
    this.matches.delete(code);
    this.rooms.cancelMatch(code); // does nothing once both are playing
  }

  gone(id: string): void {
    if (!this.waiting.some((w) => w.id === id)) return;
    const timer = setTimeout(() => { this.leaving.delete(id); this.remove(id); }, GONE_MS);
    timer.unref();
    this.leaving.set(id, timer);
  }
  back(id: string): void {
    clearTimeout(this.leaving.get(id));
    this.leaving.delete(id);
  }
}
