// One memory object per wearer, named by his secret id: his notes in its SQLite, the pass that writes them and the search that
// finds them, both on Workers AI. The id is never logged, and nothing here is.

import { DurableObject } from 'cloudflare:workers';
import type { Note } from '@fidget/shared';
import type { Env } from '../env';
import { recallNotes, restateNote, writeNotes, type Heard, type PassContext } from './notes';
import { seedNotes } from './seed';
import { NoteStore, wire, type Sql } from './store';
import { asKnownNow, learnVoice, printsOf, type Prints } from './prints';
import { VoiceStore } from './voices';

export const NOTES_SHOWN = 200;   // the newest notes the phone is given at a session's start

export class MemoryDO extends DurableObject<Env> {
  private readonly store: NoteStore;
  private readonly voices: VoiceStore;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = new NoteStore(ctx.storage.sql as unknown as Sql);
    this.voices = new VoiceStore(ctx.storage.sql as unknown as Sql);
  }

  state(): { notes: Note[]; on: boolean; name: string | null } {
    return { notes: this.store.list(NOTES_SHOWN).map(wire), on: this.store.on, name: this.store.name };
  }

  /** The sample memory, for a wearer on the sample inbox whose memory has never held a note. */
  async seed(zone: string, now: number): Promise<void> {
    await seedNotes(this.store, this.env.AI, now, zone, () => crypto.randomUUID());
  }

  note(lines: Heard[], ctx: PassContext): Promise<Note[]> {
    const printing = ctx.prints === true && this.voices.on;
    const learn = printing ? (id: string, name: string, clear: boolean) => learnVoice(this.store, this.voices, this.env.AI, id, name, clear, ctx.people, Date.now(), false) : undefined;
    return writeNotes(this.store, this.env.AI, printing ? asKnownNow(lines, this.voices, Date.now()) : lines, ctx, () => crypto.randomUUID(), learn);
  }

  // ---- the voices he knows

  prints(): Prints {
    return printsOf(this.voices, Date.now());
  }

  printsOn(on: boolean): void {
    this.voices.on = on;
  }

  /** A voice heard for the first time, held unnamed as its line's print; nothing while voices are off. */
  heardVoice(id: string, line: string, at: number, print: { print: Float32Array; secs: number }): void {
    if (this.voices.on) this.voices.heard(id, line, at, print);
  }

  /** A line said again in a voice kept; print: the voice's print with the line's in it, when the line was surely the voice. */
  again(id: string, line: string, at: number, print: { print: Float32Array; secs: number } | null = null): void {
    if (this.voices.on) this.voices.again(id, line, at, Date.now(), print);
  }

  /** A voice of a conversation taken into another, as one voice that was split: its print joins, and its notes become the other's. */
  fold(into: string, from: string, print: { print: Float32Array; secs: number }): void {
    if (!this.voices.on) return;
    this.voices.fold(into, from, print, Date.now());
    this.store.revoice(from, into, this.voices.get(into, Date.now())?.name ?? null);
  }

  /** The wearer's own print, made from the clip he taught (known by its hash), grown from his lines, or forgotten with his voice. */
  teachWearer(hash: string, print: Float32Array, secs: number): void {
    this.voices.teachWearer(hash, print, secs);
  }

  growWearer(print: Float32Array, secs: number): void {
    this.voices.growWearer(print, secs);
  }

  forgetWearer(): void {
    this.voices.forgetWearer();
  }

  /** The wearer's own name for a voice: it names it at once, and the notes said in it take the name. */
  async whois(id: string, name: string, people: string[]): Promise<void> {
    if (this.voices.on) await learnVoice(this.store, this.voices, this.env.AI, id, name, true, people, Date.now(), true);
  }

  /** A promise's words written again with the name of the voice that made it, by the note model; null when it gave none. */
  async restate(text: string, name: string): Promise<string | null> {
    return (await restateNote(this.env.AI, text, name).catch(() => null))?.text ?? null;
  }

  /** Forgets one voice, or every voice: its clip goes; notes said in it keep the name they have. */
  unprint(id?: string): void {
    this.store.unvoice(id);
    if (id === undefined) this.voices.forgetAll();
    else this.voices.forget(id);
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
