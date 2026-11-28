// The voices one wearer's memory knows, in the SQLite of his memory object, beside his notes: on until he turns them off. Each voice
// is kept as its print (the average speaker embedding of the lines it was known by, 192 numbers, and how many seconds of sound it
// stands for), never as a recording: only a voice heard while the embedder could not be reached keeps a short clip of its sound, for
// the speech service to compare by ear, until it has a print. With its name, the person in his chats it is linked to, and when it
// was learned. A voice he heard but
// cannot name is held UNNAMED_MS at most, with the few lines it said, for him to name on the phone page; then it goes. Nothing here
// is ever logged.

import type { HeardVoice, KnownVoice } from '@fidget/shared';
import type { Sql } from './store';

export const UNNAMED_MS = 3 * 86_400_000;   // an unnamed voice is held this long after it was first heard, then dropped
export const VOICES_MAX = 40;               // named voices kept per wearer: past it the one heard longest ago goes
export const UNNAMED_MAX = 12;              // unnamed voices held at once: past it the oldest goes
export const CLIP_MAX_BYTES = 8 * 32_000;   // a voice's clip grows from its confirmed lines up to its last eight seconds
const LINES_KEPT = 3;                       // the lines an unnamed voice keeps, for the wearer to tell who it was
const LINE_CHARS = 200;
export const HINTS_TO_NAME = 2;             // two hints that agree name a voice; one clear introduction does on its own

/** A voice as kept. */
export interface Voice {
  id: string;
  name: string | null;           // null: not named yet
  about: string | null;          // the person in the chats this voice is linked to
  clip: Uint8Array;
  print: Float32Array | null;    // the average print of its lines, length 1
  secs: number;                  // the seconds of sound the print stands for
  at: number;                    // first heard
  named: number | null;          // when it got its name
  seen: number;                  // last heard
  hints: Record<string, number>; // names hinted for it, and how often
  lines: { text: string; at: number }[];
}

function bytesOf(blob: unknown): Uint8Array {
  if (blob instanceof ArrayBuffer) return new Uint8Array(blob.slice(0));
  if (ArrayBuffer.isView(blob)) return new Uint8Array(blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.byteLength));
  return new Uint8Array(0);
}

function blobOf(pcm: Uint8Array | Float32Array): ArrayBuffer {
  return pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength) as ArrayBuffer;
}

function printOf(blob: unknown): Float32Array | null {
  const bytes = bytesOf(blob);
  return bytes.length === 0 || bytes.length % 4 !== 0 ? null : new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
}

function json<T>(text: unknown, empty: T): T {
  if (typeof text !== 'string') return empty;
  try {
    return JSON.parse(text) as T;
  } catch {
    return empty;
  }
}

/** The first name of a name, lower case. */
export function firstOf(name: string): string {
  return name.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
}

/** The one person in the chats with this first name, or null when none or more than one has it. */
export function linkOf(name: string, people: string[]): string | null {
  const first = firstOf(name);
  const same = people.filter((p) => firstOf(p) === first);
  return same.length === 1 ? same[0] : null;
}

export class VoiceStore {
  constructor(private readonly sql: Sql) {
    sql.exec('CREATE TABLE IF NOT EXISTS voices (id TEXT PRIMARY KEY, name TEXT, about TEXT, clip BLOB NOT NULL, at INTEGER NOT NULL, named INTEGER, seen INTEGER NOT NULL, hints TEXT NOT NULL, lines TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS facts (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    let columns = new Set<string>();
    try {
      columns = new Set(sql.exec('SELECT name FROM pragma_table_info(?)', 'voices').toArray().map((r) => String(r.name)));
    } catch {
      // a store that cannot say its columns adds each one, and one it has already refuses
    }
    for (const [name, type] of [['print', 'BLOB'], ['secs', 'REAL']]) {
      if (columns.has(name)) continue;
      try {
        sql.exec(`ALTER TABLE voices ADD COLUMN ${name} ${type}`);
      } catch {
        // already there
      }
    }
  }

  /** Whether he learns and knows voices: on until the wearer turns it off. */
  get on(): boolean {
    return this.sql.exec("SELECT value FROM facts WHERE key = 'prints'").toArray()[0]?.value !== '0';
  }

  set on(on: boolean) {
    this.sql.exec("INSERT INTO facts (key, value) VALUES ('prints', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", on ? '1' : '0');
  }

  /** Every voice kept, newest heard first, once the unnamed ones past their time are dropped. */
  all(now: number): Voice[] {
    this.sql.exec('DELETE FROM voices WHERE name IS NULL AND at < ?', now - UNNAMED_MS);
    return this.sql.exec('SELECT id, name, about, clip, print, secs, at, named, seen, hints, lines FROM voices ORDER BY seen DESC, id DESC').toArray().map((r) => ({
      id: String(r.id),
      name: typeof r.name === 'string' ? r.name : null,
      about: typeof r.about === 'string' ? r.about : null,
      clip: bytesOf(r.clip),
      print: printOf(r.print),
      secs: typeof r.secs === 'number' ? r.secs : 0,
      at: Number(r.at),
      named: r.named === null || r.named === undefined ? null : Number(r.named),
      seen: Number(r.seen),
      hints: json<Record<string, number>>(r.hints, {}),
      lines: json<{ text: string; at: number }[]>(r.lines, []),
    }));
  }

  get(id: string, now: number): Voice | null {
    return this.all(now).find((v) => v.id === id) ?? null;
  }

  /** What the phone shows: the voices he knows, and those held unnamed with one line each. */
  wire(now: number): { known: KnownVoice[]; heard: HeardVoice[] } {
    const all = this.all(now);
    return {
      known: all.filter((v) => v.name !== null).map((v) => ({ id: v.id, name: v.name!, about: v.about, at: new Date(v.named ?? v.at).toISOString() })),
      heard: all.filter((v) => v.name === null && v.lines.length > 0).map((v) => ({ id: v.id, line: v.lines[v.lines.length - 1].text, at: new Date(v.at).toISOString() })),
    };
  }

  /** A voice heard for the first time, held unnamed with its clip, the line it said, and that line's print when there is one. */
  heard(id: string, clip: Uint8Array, line: string, at: number, print: { print: Float32Array; secs: number } | null = null): void {
    const lines = JSON.stringify([{ text: line.slice(0, LINE_CHARS), at }]);
    this.sql.exec(
      'INSERT INTO voices (id, name, about, clip, print, secs, at, named, seen, hints, lines) VALUES (?, NULL, NULL, ?, ?, ?, ?, NULL, ?, ?, ?)',
      id, blobOf(print === null ? clip.subarray(Math.max(0, clip.length - CLIP_MAX_BYTES)) : new Uint8Array(0)), print === null ? null : blobOf(print.print), print?.secs ?? 0, at, at, '{}', lines,
    );
    const over = this.sql.exec('SELECT id FROM voices WHERE name IS NULL ORDER BY at DESC, id DESC').toArray().slice(UNNAMED_MAX);
    for (const r of over) this.sql.exec('DELETE FROM voices WHERE id = ?', r.id);
  }

  /**
   * A line said again in a voice kept: when it was heard, the line (an unnamed voice keeps its last few), its sound added to the clip,
   * and print: the voice's print with that line's in it, as the session made it.
   */
  again(id: string, line: string, at: number, sound: Uint8Array | null, now: number, print: { print: Float32Array; secs: number } | null = null): void {
    const v = this.get(id, now);
    if (v === null) return;
    const lines = v.name === null ? [...v.lines, { text: line.slice(0, LINE_CHARS), at }].slice(-LINES_KEPT) : [];
    let clip = v.clip;
    // A voice with a print keeps no recording of itself.
    if (print !== null || v.print !== null) clip = new Uint8Array(0);
    else if (sound !== null && sound.length > 0) {
      const grown = new Uint8Array(v.clip.length + sound.length);
      grown.set(v.clip, 0);
      grown.set(sound, v.clip.length);
      clip = grown.subarray(Math.max(0, grown.length - CLIP_MAX_BYTES) & ~1);
    }
    this.sql.exec('UPDATE voices SET seen = ?, lines = ?, clip = ? WHERE id = ?', Math.max(v.seen, at), JSON.stringify(lines), blobOf(clip), id);
    if (print !== null) this.sql.exec('UPDATE voices SET print = ?, secs = ? WHERE id = ?', blobOf(print.print), print.secs, id);
  }

  /**
   * A name for a voice: clear names it at once (an introduction, or the wearer's own word); a hint counts, and HINTS_TO_NAME hints
   * of the same first name name it. A voice that has a name keeps it unless the wearer gives another (clear from the phone). Returns
   * the name when this named the voice, else null.
   */
  name(id: string, name: string, clear: boolean, people: string[], now: number, wearer = false): string | null {
    const v = this.get(id, now);
    const said = name.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (v === null || said === '' || (v.name !== null && !wearer)) return null;
    const first = firstOf(said);
    const hints = { ...v.hints, [first]: (v.hints[first] ?? 0) + (clear ? HINTS_TO_NAME : 1) };
    if (!clear && hints[first] < HINTS_TO_NAME) {
      this.sql.exec('UPDATE voices SET hints = ? WHERE id = ?', JSON.stringify(hints), id);
      return null;
    }
    const about = linkOf(said, people);
    this.sql.exec('UPDATE voices SET name = ?, about = ?, named = ?, hints = ?, lines = ? WHERE id = ?', said, about, now, '{}', '[]', id);
    // Two voices may share a first name, as two people may: each keeps its own. Past VOICES_MAX the one heard longest ago goes.
    const over = this.sql.exec('SELECT id FROM voices WHERE name IS NOT NULL ORDER BY seen DESC, id DESC').toArray().slice(VOICES_MAX);
    for (const r of over) this.sql.exec('DELETE FROM voices WHERE id = ?', r.id);
    return said;
  }

  forget(id: string): void {
    this.sql.exec('DELETE FROM voices WHERE id = ?', id);
  }

  forgetAll(): void {
    this.sql.exec('DELETE FROM voices');
  }
}
