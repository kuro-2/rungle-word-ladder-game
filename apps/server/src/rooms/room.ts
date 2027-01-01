import {
  applyMove, bestSwaps, canGoBack, checkMove, goBack, hint as findHint, newLadder, otherSlot, status,
  type Ladder, type LadderStatus, type PlayerSlot,
} from '@rungle/shared';
import { GRACE_MS, type Ack, type AckData, type ErrorCode, type RoomView, type ServerEvents } from '@rungle/shared/protocol';
import { randomUUID } from 'node:crypto';
import type { FinishedGame } from '../db/queries';
import { newPuzzle, played, words } from '../dictionary';
import type { Person, RoomState } from './state';

export type RoomLinks = {
  emit: <E extends keyof ServerEvents>(slot: PlayerSlot, event: E, ...data: Parameters<ServerEvents[E]>) => void;
  /** Something worth saving changed. */
  changed: (finished?: FinishedGame) => void;
  /** Playing started or stopped, so friends see "In a game". */
  status?: () => void;
};

const SLOTS = [0, 1] as const;
const no = (code: ErrorCode): { ok: false; code: ErrorCode } => ({ ok: false, code });
const REACT_EVERY_MS = 2000;
const MAX_MISSED = 3;

/**
 * One live room. Every method runs start to finish without waiting, so a room's messages are
 * always handled one at a time and in order. All rules come from the shared engine.
 */
export class Room {
  online: [boolean, boolean] = [false, false];
  private graceEndsAt: [number | null, number | null] = [null, null];
  private turnEndsAt: number | null = null;
  private turnTimer: NodeJS.Timeout | undefined;
  private lastReaction: [number, number] = [0, 0];
  private hinted = { at: '', level: 0 };

  constructor(readonly state: RoomState, private readonly links: RoomLinks) {
    // After a restart nobody is connected yet. Give both the usual time to come back.
    if (state.status !== 'waiting') this.graceEndsAt = [Date.now() + GRACE_MS, Date.now() + GRACE_MS];
  }

  static fresh(o: Pick<RoomState, 'code' | 'kind' | 'style' | 'letters' | 'timer' | 'players'> & { start: string; target: string }): RoomState {
    const { start, target, ...rest } = o;
    return { ...rest, status: 'waiting', left: [false, false], ...Room.board(rest.style, rest.letters, start, target), firstTurn: 0, turn: null, round: 1, lastMoveAt: Date.now() };
  }
  private static board(style: RoomState['style'], letters: RoomState['letters'], start: string, target: string) {
    const ladder = newLadder(start, target);
    const { everyday, all } = words[letters];
    return {
      ladders: style === 'race' ? [ladder, newLadder(start, target)] : [ladder],
      versions: style === 'race' ? [0, 0] : [0],
      missed: [0, 0] as [number, number], hints: 0, startBest: bestSwaps(ladder, everyday, all) ?? 0,
      winner: null, endReason: null, undoAskedBy: null, nextAskedBy: null,
    };
  }

  // ---- looking

  private get words() { return words[this.state.letters]; }
  private get playerIds() { return this.state.players.flatMap((p) => (p ? [p.id] : [])); }
  private get race() { return this.state.style === 'race'; }
  private board(slot: PlayerSlot) { return this.race ? slot : 0; }
  private ladder(slot: PlayerSlot): Ladder { return this.state.ladders[this.board(slot)]!; }
  /** Ladders are replaced, never changed, so each one is worked out only once. */
  private facts = new WeakMap<Ladder, { best: number | null; status: LadderStatus }>();
  private about(ladder: Ladder) {
    let f = this.facts.get(ladder);
    if (!f) this.facts.set(ladder, (f = { best: bestSwaps(ladder, this.words.everyday, this.words.all), status: status(ladder, this.words.all) }));
    return f;
  }
  private best(ladder: Ladder) { return this.about(ladder).best; }
  slotOf(playerId: string): PlayerSlot | null {
    const i = this.state.players.findIndex((p) => p?.id === playerId);
    return i === 0 || i === 1 ? i : null;
  }

  view(slot: PlayerSlot): RoomView {
    const s = this.state;
    const ladder = this.ladder(slot);
    const theirs = this.race ? this.ladder(otherSlot(slot)) : null;
    const over = s.status === 'finished';
    const seat = (i: PlayerSlot) => {
      const p = s.players[i];
      return p && { ...p, online: this.online[i], left: s.left[i], graceEndsAt: this.graceEndsAt[i] };
    };
    return {
      code: s.code, kind: s.kind, style: s.style, letters: s.letters, timer: s.timer, status: s.status, slot,
      players: [seat(0), seat(1)], ladder, otherLadder: over ? theirs : null,
      ladderStatus: this.about(ladder).status, version: s.versions[this.board(slot)]!,
      turn: s.turn, turnEndsAt: this.turnEndsAt, bestRoute: this.best(ladder), startBest: s.startBest,
      toGo: theirs ? this.best(theirs) : null, winner: s.winner, endReason: s.endReason, hints: s.hints,
      undoAskedBy: s.undoAskedBy, nextAskedBy: s.nextAskedBy, round: s.round, now: Date.now(),
    };
  }
  /** Sends everyone their own full view. */
  sync(): void {
    for (const slot of SLOTS) if (this.online[slot]) this.links.emit(slot, 'room:state', this.view(slot));
  }

  // ---- people coming and going

  /** Gives this player their seat back, or a free one. */
  seat(person: Person): PlayerSlot | null {
    const { players, kind } = this.state;
    const had = this.slotOf(person.id);
    if (had !== null) { players[had] = person; return had; }
    if (kind !== 'friend' || this.state.status !== 'waiting') return null;
    const free = SLOTS.find((i) => !players[i]);
    if (free === undefined) return null;
    players[free] = person;
    return free;
  }
  connect(slot: PlayerSlot): void {
    const nobody = !this.online[0] && !this.online[1];
    this.online[slot] = true;
    this.graceEndsAt[slot] = null;
    this.state.left[slot] = false;
    const { players, kind } = this.state;
    const ready = players[0] && players[1] && (kind === 'friend' || (this.online[0] && this.online[1]));
    if (this.state.status === 'waiting' && ready) return this.start();
    if (nobody) this.startTimer();
    this.presence(slot);
  }
  disconnect(slot: PlayerSlot, left = false): void {
    this.online[slot] = false;
    this.state.left[slot] = left;
    this.graceEndsAt[slot] = left ? null : Date.now() + GRACE_MS;
    // With nobody here the clock stops, and starts again in full when someone returns.
    if (!this.online[0] && !this.online[1]) this.stopTimer();
    this.presence(slot);
  }
  private presence(slot: PlayerSlot): void {
    this.links.emit(otherSlot(slot), 'player:presence', { slot, online: this.online[slot], left: this.state.left[slot], graceEndsAt: this.graceEndsAt[slot], now: Date.now() });
  }

  private start(): void {
    const s = this.state;
    s.status = 'playing';
    s.turn = this.race ? null : s.firstTurn;
    s.lastMoveAt = Date.now();
    const { start, target } = s.ladders[0]!;
    played(this.playerIds, s.letters, start, target);
    this.startTimer();
    this.sync();
    this.links.changed();
    this.links.status?.();
  }

  // ---- the turn clock

  private startTimer(): void {
    this.stopTimer();
    const { timer, turn, status: now } = this.state;
    if (!timer || turn === null || now !== 'playing' || (!this.online[0] && !this.online[1])) return;
    if (this.about(this.ladder(turn)).status !== 'playing') return; // they are choosing what to do, not a word
    this.turnEndsAt = Date.now() + timer * 1000;
    this.turnTimer = setTimeout(() => this.timeUp(), timer * 1000);
  }
  private stopTimer(): void {
    clearTimeout(this.turnTimer);
    this.turnTimer = undefined;
    this.turnEndsAt = null;
  }
  private timeUp(): void {
    const s = this.state;
    if (s.turn === null) return;
    s.missed[s.turn]++;
    if (s.kind === 'anyone' && s.missed[s.turn] >= MAX_MISSED) {
      this.end(null, 'idle');
      this.links.changed();
    } else {
      s.turn = otherSlot(s.turn);
      s.undoAskedBy = null;
      this.startTimer(); // not saved: an idle room must let the database sleep
    }
    this.sync();
  }

  // ---- playing

  play(slot: PlayerSlot, word: string, version: number): Ack<AckData['move:play']> {
    const s = this.state;
    const board = this.board(slot);
    if (s.status !== 'playing') return no('NOT_PLAYING');
    if (version !== s.versions[board]) return no('STALE');
    if (s.turn !== null && s.turn !== slot) return no('NOT_YOUR_TURN');
    const check = checkMove(this.ladder(slot), word, this.words.all);
    if (!check.ok) return no(check.reason);

    const ladder = applyMove(this.ladder(slot), word, slot);
    s.ladders[board] = ladder;
    const now = ++s.versions[board]!;
    s.lastMoveAt = Date.now();
    s.missed[slot] = 0;
    s.undoAskedBy = null;
    s.nextAskedBy = null;
    const won = word === ladder.target;
    if (!this.race) s.turn = otherSlot(slot);
    if (won) this.stopTimer(); else if (!this.race) this.startTimer();

    const news = {
      move: ladder.moves[ladder.moves.length - 1]!, version: now, turn: s.turn, turnEndsAt: this.turnEndsAt,
      bestRoute: this.best(ladder), ladderStatus: this.about(ladder).status, now: Date.now(),
    };
    this.links.emit(slot, 'move:played', news);
    if (this.race) this.links.emit(otherSlot(slot), 'race:progress', { slot, toGo: news.bestRoute });
    else this.links.emit(otherSlot(slot), 'move:played', news);

    if (won) {
      this.end(this.race ? slot : null, 'solved');
      for (const i of SLOTS) this.links.emit(i, 'game:over', { winner: s.winner, ladders: s.ladders, bestRoute: s.startBest });
      this.sync();
      this.links.changed(this.record());
    } else {
      this.links.changed();
    }
    return { ok: true, version: now };
  }
  private end(winner: PlayerSlot | null, reason: 'solved' | 'idle'): void {
    this.stopTimer();
    Object.assign(this.state, { status: 'finished', winner, endReason: reason, turn: null, undoAskedBy: null, nextAskedBy: null });
    this.links.status?.();
  }
  private record(): FinishedGame {
    const s = this.state;
    const { start, target } = s.ladders[0]!;
    return {
      id: randomUUID(), style: s.style, letters: s.letters, startWord: start, targetWord: target, bestRoute: s.startBest,
      player1: s.players[0]?.id ?? null, player2: s.players[1]?.id ?? null,
      winner: s.winner === null ? null : (s.players[s.winner]?.id ?? null), ladders: s.ladders, hints: s.hints,
    };
  }

  hint(slot: PlayerSlot, level: 1 | 2): Ack<AckData['move:hint']> {
    const s = this.state;
    if (s.status !== 'playing') return no('NOT_PLAYING');
    if (this.race) return no('NOT_ALLOWED');
    if (s.turn !== slot) return no('NOT_YOUR_TURN');
    const found = findHint(this.ladder(slot), level, this.words.everyday, this.words.all);
    if (!found) return no('NOT_ALLOWED');
    const at = `${s.round}:${s.versions[0]}`;
    if (this.hinted.at !== at) this.hinted = { at, level: 0 };
    if (level > this.hinted.level) { this.hinted.level = level; s.hints++; }
    return { ok: true, ...found, hints: s.hints };
  }

  askUndo(slot: PlayerSlot): Ack {
    const s = this.state;
    if (s.status !== 'playing') return no('NOT_PLAYING');
    if (!canGoBack(this.ladder(slot))) return no('NOT_ALLOWED');
    // In Race the ladder is only yours, so nobody has to agree.
    if (this.race || s.undoAskedBy === otherSlot(slot)) { this.undo(slot); return { ok: true }; }
    s.undoAskedBy = slot;
    this.links.emit(otherSlot(slot), 'undo:asked', { by: slot });
    this.links.emit(slot, 'undo:asked', { by: slot });
    return { ok: true };
  }
  answerUndo(slot: PlayerSlot, yes: boolean): Ack {
    if (this.state.undoAskedBy !== otherSlot(slot)) return no('NOT_ALLOWED');
    if (yes) this.undo(slot);
    else { this.state.undoAskedBy = null; this.sync(); }
    return { ok: true };
  }
  private undo(slot: PlayerSlot): void {
    const s = this.state;
    const board = this.board(slot);
    const removed = this.ladder(slot).moves.at(-1)!;
    s.ladders[board] = goBack(this.ladder(slot));
    const version = ++s.versions[board]!;
    s.undoAskedBy = null;
    s.lastMoveAt = Date.now();
    if (!this.race) { s.turn = removed.by; this.startTimer(); } // whoever placed it goes again
    for (const i of this.race ? [slot] : SLOTS) this.links.emit(i, 'undo:done', { version });
    this.sync();
    this.links.changed();
  }

  /** "New words" starts once both have asked. */
  askNext(slot: PlayerSlot, random: () => number = Math.random): Ack {
    const s = this.state;
    if (s.status === 'waiting') return no('NOT_PLAYING');
    if (s.nextAskedBy === otherSlot(slot)) {
      const [start, target] = newPuzzle(this.playerIds, s.letters, random);
      s.firstTurn = otherSlot(s.firstTurn);
      s.round++;
      Object.assign(s, Room.board(s.style, s.letters, start, target));
      this.start();
      return { ok: true };
    }
    s.nextAskedBy = slot;
    this.sync();
    return { ok: true };
  }

  react(slot: PlayerSlot, id: number): Ack {
    const now = Date.now();
    if (now - this.lastReaction[slot] < REACT_EVERY_MS) return no('TOO_FAST');
    this.lastReaction[slot] = now;
    for (const i of SLOTS) this.links.emit(i, 'reacted', { slot, id });
    return { ok: true };
  }

  close(): void { this.stopTimer(); }
}
