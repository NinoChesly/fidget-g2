// What a session asks of the wearer's memory: his notes and name at the start, a pass over the lines heard since the last one, the
// notes that bear on a line, and the phone's forget, switch and name. In the server it is his memory object; in tests, a fake.

import type { Note } from '@fidget/shared';
import type { Heard, PassContext } from './notes';
import type { Prints } from './prints';

export interface Memory {
  state(): Promise<{ notes: Note[]; on: boolean; name: string | null }>;
  seed(zone: string, now: number): Promise<void>;   // the sample memory, on the sample inbox, for a memory that never held a note
  note(lines: Heard[], ctx: PassContext): Promise<Note[]>;
  recall(line: string, names: string[], now: number): Promise<Note[]>;
  about(names: string[], most: number): Promise<Note[]>;   // the newest notes about these people or naming them, however close
  forget(id?: string): Promise<void>;
  remember(on: boolean): Promise<void>;
  rename(name: string): Promise<void>;   // not `name`: a Durable Object's stub has a `name` of its own
  // The voices he knows, off until the wearer turns them on (a memory without them is one with them off).
  prints?(): Promise<Prints>;
  printsOn?(on: boolean): Promise<void>;
  heardVoice?(id: string, line: string, at: number, print: { print: Float32Array; secs: number }): Promise<void>;
  again?(id: string, line: string, at: number, print?: { print: Float32Array; secs: number } | null): Promise<void>;
  fold?(into: string, from: string, print: { print: Float32Array; secs: number }): Promise<void>;   // one voice taken into another
  // The wearer's own print: made from the clip he taught (by its hash), grown from his lines, forgotten with his voice.
  teachWearer?(hash: string, print: Float32Array, secs: number): Promise<void>;
  growWearer?(print: Float32Array, secs: number): Promise<void>;
  forgetWearer?(): Promise<void>;
  whois?(id: string, name: string, people: string[]): Promise<void>;
  unprint?(id?: string): Promise<void>;
  restate?(text: string, name: string): Promise<string | null>;   // a promise's words with the name of the voice that made it
}

/** The memory's name for a wearer on an account: his Chesly key, hashed, so one person has one memory on every device. */
export async function keyId(key: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`fidget-notes\n${key}`)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}
