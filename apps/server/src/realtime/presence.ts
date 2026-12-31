import type { ServerEvents } from '@rungle/shared/protocol';
import type { Queries } from '../db/queries';
import type { Person } from '../rooms/state';

type Here = { person: Person; sockets: Set<string>; friends: Set<string>; blocked: Set<string> };

/** Who is connected right now, with their friends and blocks. Memory only. */
export class Presence {
  private here = new Map<string, Here>();
  constructor(
    private readonly db: Pick<Queries, 'friendRows' | 'blockedWith'>,
    private readonly send: <E extends keyof ServerEvents>(socketId: string, event: E, ...data: Parameters<ServerEvents[E]>) => void,
  ) {}

  async relations(id: string) {
    const here = this.here.get(id);
    if (here) return { friends: here.friends, blocked: here.blocked };
    const [friends, blocked] = await Promise.all([this.db.friendRows(id), this.db.blockedWith(id)]);
    return { friends: new Set(friends.filter((f) => f.status === 'accepted').map((f) => f.person.id)), blocked: new Set(blocked) };
  }
  arrive(person: Person, socketId: string, relations: { friends: Set<string>; blocked: Set<string> }): void {
    const here = this.here.get(person.id);
    if (here) { here.sockets.add(socketId); here.person = person; return; }
    this.here.set(person.id, { person, sockets: new Set([socketId]), ...relations });
    this.tellFriends(person.id);
  }
  /** True when that was their last connection. */
  depart(id: string, socketId: string): boolean {
    const here = this.here.get(id);
    if (!here) return false;
    here.sockets.delete(socketId);
    if (here.sockets.size) return false;
    this.here.delete(id);
    for (const f of here.friends) this.emit(f, 'friend:changed', {});
    return true;
  }

  online = (id: string): boolean => this.here.has(id);
  person = (id: string): Person | undefined => this.here.get(id)?.person;
  sockets = (id: string): string[] => [...(this.here.get(id)?.sockets ?? [])];
  areFriends = (a: string, b: string): boolean => !!this.here.get(a)?.friends.has(b);
  blocked = (id: string): ReadonlySet<string> => this.here.get(id)?.blocked ?? new Set();
  rename(person: Person): void { const here = this.here.get(person.id); if (here) here.person = person; this.tellFriends(person.id); }

  emit<E extends keyof ServerEvents>(id: string, event: E, ...data: Parameters<ServerEvents[E]>): void {
    for (const s of this.sockets(id)) this.send(s, event, ...data);
  }
  tellFriends(id: string): void {
    for (const f of this.here.get(id)?.friends ?? []) this.emit(f, 'friend:changed', {});
  }
  setFriends(a: string, b: string, yes: boolean): void {
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const friends = this.here.get(x)?.friends;
      if (yes) friends?.add(y); else friends?.delete(y);
      this.emit(x, 'friend:changed', {});
    }
  }
  setBlocked(a: string, b: string, yes: boolean): void {
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const blocked = this.here.get(x)?.blocked;
      if (yes) blocked?.add(y); else blocked?.delete(y);
    }
    if (yes) this.setFriends(a, b, false);
  }
}
