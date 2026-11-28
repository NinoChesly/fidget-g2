// The voices one wearer's memory knows, in the SQLite of his memory object, beside his notes: on until he turns them off. Each voice
// is kept as numbers only, never as sound: its print (the average speaker embedding of the lines it was surely known by, 192 numbers,
// and how many seconds of sound it stands for), with its name, the person in his chats it is linked to, and when it was learned. A
// voice he heard but cannot name is held UNNAMED_MS at most, as its print and the last few lines it said, for him to name on the
// phone page; then it goes. Nothing here is ever logged.

import type { HeardVoice, KnownVoice } from '@fidget/shared';
import type { Sql } from './store';

export const UNNAMED_MS = 3 * 86_400_000;   // an unnamed voice is held this long after it was first heard, then dropped
export const VOICES_MAX = 40;               // named voices kept per wearer: past it the one heard longest ago goes
export const UNNAMED_MAX = 12;              // unnamed voices held at once: past it the oldest goes
const LINES_KEPT = 3;                       // the lines an unnamed voice keeps, for the wearer to tell who it was
const LINE_CHARS = 200;
export const HINTS_TO_NAME = 2;             // two hints that agree name a voice; one clear introduction does on its own

/** A voice as kept. */
export interface Voice {
  id: string;
  name: string | null;           // null: not named yet
  about: string | null;          // the person in the chats this voice is linked to
  print: Float32Array;           // the average print of its lines, length 1
  secs: number;                  // the seconds of sound the print stands for
  at: number;                    // first heard
  named: number | null;          // when it got its name
  seen: number;                  // last heard
  hints: Record<string, number>; // names hinted for it, and how often
  lines: { text: string; at: number }[];
}

function printOf(blob: unknown): Float32Array | null {
  const bytes = blob instanceof ArrayBuffer ? new Uint8Array(blob.slice(0)) : ArrayBuffer.isView(blob) ? new Uint8Array(blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.byteLength)) : null;
  return bytes === null || bytes.length === 0 || bytes.length % 4 !== 0 ? null : new Float32Array(bytes.buffer, 0, bytes.length / 4);
}

function blobOf(print: Float32Array): ArrayBuffer {
  return print.buffer.slice(print.byteOffset, print.byteOffset + print.byteLength) as ArrayBuffer;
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
    // A table from before prints kept each voice's sound: it goes, and its voices with it (no note loses the name it has).
    let columns = new Set<string>();
    try {
      columns = new Set(sql.exec('SELECT name FROM pragma_table_info(?)', 'voices').toArray().map((r) => String(r.name)));
    } catch {
      // a store that cannot say its columns keeps its table
    }
    if (columns.has('clip')) sql.exec('DROP TABLE voices');
    sql.exec('CREATE TABLE IF NOT EXISTS voices (id TEXT PRIMARY KEY, name TEXT, about TEXT, print BLOB NOT NULL, secs REAL NOT NULL, at INTEGER NOT NULL, named INTEGER, seen INTEGER NOT NULL, hints TEXT NOT NULL, lines TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS facts (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    // The wearer's own print: from the voice he taught (its clip known only by a hash of it, never kept), grown from his lines.
    sql.exec('CREATE TABLE IF NOT EXISTS wearer (k INTEGER PRIMARY KEY CHECK (k = 1), print BLOB NOT NULL, secs REAL NOT NULL, clip TEXT NOT NULL)');
  }

  /** The wearer's own print, its seconds of sound, and the hash of the clip it was first made from; null when he taught none. */
  get wearer(): { print: Float32Array; secs: number; hash: string } | null {
    const r = this.sql.exec('SELECT print, secs, clip FROM wearer WHERE k = 1').toArray()[0];
    const print = r === undefined ? null : printOf(r.print);
    return print === null ? null : { print, secs: Number(r.secs) || 0, hash: String(r.clip) };
  }

  /** The wearer's print made from the clip he taught (by its hash), in place of any he had. */
  teachWearer(hash: string, print: Float32Array, secs: number): void {
    this.sql.exec('INSERT INTO wearer (k, print, secs, clip) VALUES (1, ?, ?, ?) ON CONFLICT (k) DO UPDATE SET print = excluded.print, secs = excluded.secs, clip = excluded.clip', blobOf(print), secs, hash);
  }

  /** The wearer's print with a line of his in it, as the session made it. */
  growWearer(print: Float32Array, secs: number): void {
    this.sql.exec('UPDATE wearer SET print = ?, secs = ? WHERE k = 1', blobOf(print), secs);
  }

  forgetWearer(): void {
    this.sql.exec('DELETE FROM wearer');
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
    return this.sql.exec('SELECT id, name, about, print, secs, at, named, seen, hints, lines FROM voices ORDER BY seen DESC, id DESC').toArray().flatMap((r) => {
      const print = printOf(r.print);
      if (print === null) return [];
      return [{
        id: String(r.id),
        name: typeof r.name === 'string' ? r.name : null,
        about: typeof r.about === 'string' ? r.about : null,
        print,
        secs: Number(r.secs) || 0,
        at: Number(r.at),
        named: r.named === null || r.named === undefined ? null : Number(r.named),
        seen: Number(r.seen),
        hints: json<Record<string, number>>(r.hints, {}),
        lines: json<{ text: string; at: number }[]>(r.lines, []),
      }];
    });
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

  /** A voice heard for the first time, held unnamed with the line it said and that line's print. */
  heard(id: string, line: string, at: number, print: { print: Float32Array; secs: number }): void {
    const lines = JSON.stringify([{ text: line.slice(0, LINE_CHARS), at }]);
    this.sql.exec(
      'INSERT INTO voices (id, name, about, print, secs, at, named, seen, hints, lines) VALUES (?, NULL, NULL, ?, ?, ?, NULL, ?, ?, ?)',
      id, blobOf(print.print), print.secs, at, at, '{}', lines,
    );
    const over = this.sql.exec('SELECT id FROM voices WHERE name IS NULL ORDER BY at DESC, id DESC').toArray().slice(UNNAMED_MAX);
    for (const r of over) this.sql.exec('DELETE FROM voices WHERE id = ?', r.id);
  }

  /**
   * A line said again in a voice kept: when it was heard, the line (an unnamed voice keeps its last few), and print: the voice's print
   * with that line's in it, as the session made it, when the line was surely the voice.
   */
  again(id: string, line: string, at: number, now: number, print: { print: Float32Array; secs: number } | null = null): void {
    const v = this.get(id, now);
    if (v === null) return;
    const lines = v.name === null ? [...v.lines, { text: line.slice(0, LINE_CHARS), at }].slice(-LINES_KEPT) : [];
    this.sql.exec('UPDATE voices SET seen = ?, lines = ? WHERE id = ?', Math.max(v.seen, at), JSON.stringify(lines), id);
    if (print !== null) this.sql.exec('UPDATE voices SET print = ?, secs = ? WHERE id = ?', blobOf(print.print), print.secs, id);
  }

  /** One voice taken into another, as one voice that was split: the second's lines join the first's, and the second goes. */
  fold(into: string, from: string, print: { print: Float32Array; secs: number }, now: number): void {
    const a = this.get(into, now);
    const b = this.get(from, now);
    if (a === null || b === null || into === from || b.name !== null) return;
    const lines = a.name === null ? [...a.lines, ...b.lines].sort((x, y) => x.at - y.at).slice(-LINES_KEPT) : a.lines;
    this.sql.exec('UPDATE voices SET print = ?, secs = ?, lines = ?, seen = ?, at = ? WHERE id = ?', blobOf(print.print), print.secs, JSON.stringify(lines), Math.max(a.seen, b.seen), Math.min(a.at, b.at), into);
    this.sql.exec('DELETE FROM voices WHERE id = ?', from);
  }

  /**
   * A name for a voice: clear names it at once (an introduction, or the wearer's own word); a hint counts, and HINTS_TO_NAME hints
   * of the same first name name it. A voice that has a name keeps it unless the wearer gives another (clear from the phone); one that
   * clearly gives another own name loses it. Returns
   * the name when this named the voice, else null.
   */
  name(id: string, name: string, clear: boolean, people: string[], now: number, wearer = false): string | null {
    const v = this.get(id, now);
    const said = name.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (v === null || said === '') return null;
    if (v.name !== null && !wearer) {
      // A voice known by one name that clearly gives another is two people heard as one: it is nobody until the wearer names it,
      // and goes when unnamed voices go.
      if (clear && firstOf(said) !== firstOf(v.name)) this.sql.exec("UPDATE voices SET name = NULL, about = NULL, named = NULL, hints = '{}' WHERE id = ?", id);
      return null;
    }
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
