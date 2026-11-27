// One memory object per wearer, named by his secret id: his notes in its SQLite, the pass that writes them and the search that
// finds them, both on Workers AI. The id is never logged, and nothing here is.

import { DurableObject } from 'cloudflare:workers';
import type { Note } from '@fidget/shared';
import type { Env } from '../env';
import { recallNotes, writeNotes, type Heard, type PassContext } from './notes';
import { seedNotes } from './seed';
import { NoteStore, wire, type Sql } from './store';

export const NOTES_SHOWN = 200;   // the newest notes the phone is given at a session's start

export class MemoryDO extends DurableObject<Env> {
  private readonly store: NoteStore;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = new NoteStore(ctx.storage.sql as unknown as Sql);
  }

  state(): { notes: Note[]; on: boolean; name: string | null } {
    return { notes: this.store.list(NOTES_SHOWN).map(wire), on: this.store.on, name: this.store.name };
  }

  /** The sample memory, for a wearer on the sample inbox whose memory has never held a note. */
  async seed(zone: string, now: number): Promise<void> {
    await seedNotes(this.store, this.env.AI, now, zone, () => crypto.randomUUID());
  }

  note(lines: Heard[], ctx: PassContext): Promise<Note[]> {
    return writeNotes(this.store, this.env.AI, lines, ctx, () => crypto.randomUUID());
  }

  recall(line: string, names: string[], now: number): Promise<Note[]> {
    return recallNotes(this.store, this.env.AI, line, names, now);
  }

  about(names: string[], most: number): Note[] {
    return this.store.about(names, most).map(wire);
  }

  forget(id?: string): void {
    if (id === undefined) this.store.forgetAll();
    else this.store.forget(id);
  }

  remember(on: boolean): void {
    this.store.on = on;
  }

  rename(name: string): void {
    this.store.name = name;
  }
}
