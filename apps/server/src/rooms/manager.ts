import { checkPair, type PlayerSlot } from '@rungle/shared';
import type { ClientData, ErrorCode, ServerEvents } from '@rungle/shared/protocol';
import { randomInt } from 'node:crypto';
import { ROOM_LIFE_MS, type FinishedGame, type Queries } from '../db/queries';
import { isReal, newPuzzle, words } from '../dictionary';
import { log } from '../log';
import { Room } from './room';
import type { Person, RoomState } from './state';

const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SAVE_EVERY_MS = 5000;
const FORGET_MS = 10 * 60_000;
const CLEAN_EVERY_MS = 60 * 60_000;

export type RoomStore = Pick<Queries, 'saveRoom' | 'loadRoom' | 'deleteRoom' | 'cleanRooms'>;
export type Send = <E extends keyof ServerEvents>(socketId: string, event: E, ...data: Parameters<ServerEvents[E]>) => void;

type Live = {
  room: Room;
  sockets: [string | null, string | null];
  dirty: boolean;
  savedAt: number;
  saveTimer?: NodeJS.Timeout;
  forgetTimer?: NodeJS.Timeout;
  /** Saves of one room follow each other, never overlap. */
  saving: Promise<void>;
};
export type Seat = { room: Room; slot: PlayerSlot };

/** Keeps live rooms in memory and snapshots in the database. */
export class RoomManager {
  private live = new Map<string, Live>();
  private loading = new Map<string, Promise<RoomState | null>>();
  private cleanedAt = 0;

  constructor(
    private readonly store: RoomStore,
    private readonly send: Send,
    /** Tells friends when someone starts or stops playing. */
    private readonly statusChanged: (playerIds: string[]) => void = () => {},
  ) {}

  // ---- finding and making rooms

  async create(o: ClientData<'room:create'> & { kind?: RoomState['kind']; players: RoomState['players'] }): Promise<{ code: string } | { error: ErrorCode }> {
    const { all, everyday } = words[o.letters];
    let start = o.start, target = o.target;
    if (start === undefined || target === undefined) [start, target] = newPuzzle(o.players.flatMap((p) => (p ? [p.id] : [])), o.letters);
    else {
      if (start.length === o.letters && target.length === o.letters) await Promise.all([isReal(start), isReal(target)]);
      if (!checkPair(start, target, o.letters, everyday, all).ok) return { error: 'BAD_WORDS' };
    }

    let code: string;
    do code = Array.from({ length: 6 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
    while (this.live.has(code) || (await this.store.loadRoom(code)));

    const live = this.add(Room.fresh({
      code, kind: o.kind ?? 'friend', style: o.style, letters: o.letters, timer: o.style === 'race' ? 0 : o.timer, players: o.players, start, target,
    }));
    this.changed(live);
    this.clean();
    return { code };
  }

  private add(state: RoomState): Live {
    const live: Live = {
      sockets: [null, null], dirty: false, savedAt: 0, saving: Promise.resolve(),
      room: new Room(state, {
        emit: (slot, event, ...data) => { const id = live.sockets[slot]; if (id) this.send(id, event, ...data); },
        changed: (finished) => this.changed(live, finished),
        status: () => this.statusChanged(live.room.state.players.flatMap((p) => (p ? [p.id] : []))),
      }),
    };
    this.live.set(state.code, live);
    this.forgetSoon(live);
    return live;
  }

  private async find(code: string): Promise<Live | null> {
    if (!this.live.has(code)) {
      // Two players returning together after a restart must share one room.
      let load = this.loading.get(code);
      if (!load) {
        load = this.store.loadRoom(code).finally(() => this.loading.delete(code));
        this.loading.set(code, load);
      }
      const state = await load;
      if (state && !this.live.has(code)) this.add(state);
    }
    const live = this.live.get(code);
    if (!live) return null;
    if (live.room.state.lastMoveAt + ROOM_LIFE_MS < Date.now()) { this.remove(live); return null; }
    return live;
  }

  // ---- people

  async join(code: string, person: Person, socketId: string, blocked: ReadonlySet<string>): Promise<Seat | { error: ErrorCode }> {
    const live = await this.find(code);
    if (!live) return { error: 'NOT_FOUND' };
    const { room } = live;
    // Blocked people never meet, and the block stays silent.
    if (room.state.players.some((p) => p && p.id !== person.id && blocked.has(p.id))) return { error: 'NOT_FOUND' };
    const slot = room.seat(person);
    if (slot === null) return { error: 'ROOM_FULL' };
    const old = live.sockets[slot];
    if (old && old !== socketId) this.send(old, 'room:closed', { reason: 'replaced' });
    live.sockets[slot] = socketId;
    clearTimeout(live.forgetTimer);
    room.connect(slot);
    return { room, slot };
  }

  /** `left` means they chose to go. Otherwise it was only the connection. */
  detach(code: string, socketId: string, left: boolean): void {
    const live = this.live.get(code);
    const slot = live?.sockets.indexOf(socketId) ?? -1;
    if (!live || (slot !== 0 && slot !== 1)) return; // a newer socket has taken this seat
    live.sockets[slot] = null;
    live.room.disconnect(slot, left);
    this.forgetSoon(live);
  }
  /** The seat this socket holds right now, if any. */
  seat(code: string | undefined, socketId: string): Seat | null {
    const live = code ? this.live.get(code) : undefined;
    const slot = live?.sockets.indexOf(socketId) ?? -1;
    return live && (slot === 0 || slot === 1) ? { room: live.room, slot } : null;
  }
  isPlaying(playerId: string): boolean {
    for (const { room } of this.live.values()) {
      const slot = room.slotOf(playerId);
      if (slot !== null && room.online[slot] && room.state.status === 'playing') return true;
    }
    return false;
  }

  /** Two people with seats in the same open room, who have not chosen to leave it. They may chat. */
  together(a: string, b: string): boolean {
    for (const { room } of this.live.values()) {
      const x = room.slotOf(a), y = room.slotOf(b);
      if (x !== null && y !== null && !room.state.left[x] && !room.state.left[y]) return true;
    }
    return false;
  }

  // ---- endings

  /** A block: the blocker is gone for the other one, at once. */
  split(blocker: string, blocked: string): void {
    for (const live of this.live.values()) {
      const slot = live.room.slotOf(blocker);
      if (slot === null || live.room.slotOf(blocked) === null) continue;
      live.sockets[slot] = null;
      live.room.disconnect(slot, true);
      this.forgetSoon(live);
    }
  }
  /** A deleted or merged account: its rooms close for both. */
  dropPlayer(playerId: string): void {
    for (const live of [...this.live.values()]) {
      if (live.room.slotOf(playerId) === null) continue;
      for (const id of live.sockets) if (id) this.send(id, 'room:closed', { reason: 'gone' });
      this.remove(live);
    }
  }
  /** Someone found by the queue never came. Tells whoever did, and removes the room. */
  cancelMatch(code: string): boolean {
    const live = this.live.get(code);
    if (!live || live.room.state.status !== 'waiting') return false;
    for (const id of live.sockets) if (id) this.send(id, 'room:closed', { reason: 'noShow' });
    this.remove(live);
    return true;
  }

  private remove(live: Live): void {
    this.unload(live);
    live.dirty = false;
    live.saving = live.saving.then(() => this.store.deleteRoom(live.room.state.code)).catch((e: Error) => log.error({ err: e.message }, 'could not delete a room'));
  }
  private unload(live: Live): void {
    live.room.close();
    clearTimeout(live.saveTimer);
    clearTimeout(live.forgetTimer);
    this.live.delete(live.room.state.code);
  }
  /** An empty room leaves memory after a while. Its snapshot stays for the day. */
  private forgetSoon(live: Live): void {
    clearTimeout(live.forgetTimer);
    if (live.sockets[0] || live.sockets[1]) return;
    live.forgetTimer = setTimeout(() => void this.save(live).then(() => {
      if (!live.dirty && !live.sockets[0] && !live.sockets[1]) this.unload(live);
    }), FORGET_MS);
    live.forgetTimer.unref();
  }

  // ---- saving

  /** At most one write every 5 seconds per room, and none when nothing changed. */
  private changed(live: Live, finished?: FinishedGame): void {
    live.dirty = true;
    if (finished) return void this.save(live, finished);
    if (live.saveTimer) return;
    live.saveTimer = setTimeout(() => void this.save(live), Math.max(0, live.savedAt + SAVE_EVERY_MS - Date.now()));
  }
  private save(live: Live, finished?: FinishedGame): Promise<void> {
    clearTimeout(live.saveTimer);
    live.saveTimer = undefined;
    if (!live.dirty) return live.saving;
    live.dirty = false;
    live.savedAt = Date.now();
    const snapshot = structuredClone(live.room.state);
    live.saving = live.saving.then(() => this.store.saveRoom(snapshot, finished)).catch((e: Error) => {
      live.dirty = true;
      log.error({ err: e.message, code: snapshot.code }, 'could not save a room');
    });
    return live.saving;
  }
  private clean(): void {
    if (Date.now() - this.cleanedAt < CLEAN_EVERY_MS) return;
    this.cleanedAt = Date.now();
    this.store.cleanRooms().catch((e: Error) => log.warn({ err: e.message }, 'could not clean old rooms'));
  }
  /** Before a deploy or sleep: write everything that changed. */
  async saveAll(): Promise<void> {
    const all = [...this.live.values()];
    await Promise.all(all.map((live) => this.save(live)));
    for (const live of all) this.unload(live);
  }
}
