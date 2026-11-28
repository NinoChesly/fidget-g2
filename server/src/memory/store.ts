// One wearer's notes, in the SQLite of his memory object: what he is called, whether notes are written, and each note with the
// embedding it is found by. Search is the note's embedding against the line's, with a lean to newer notes and to notes about a
// person the line names. Nothing here is ever logged.

import type { Note } from '@fidget/shared';

/** The part of a Durable Object's SQL storage the store uses (a test hands in node's own SQLite). */
export interface Sql {
  exec(query: string, ...bindings: unknown[]): { toArray(): Record<string, unknown>[] };
}

export const NOTES_MAX = 2_000;          // notes kept per wearer: past it the oldest go
export const NOTE_CHARS = 200;           // a note is cut to this many characters
export const ABOUT_CHARS = 60;
export const RECALL_BAR = 0.56;          // a note bears on a line when its embedding is this close or closer (cosine)
export const SAME_BAR = 0.9;             // a note this close to one kept says the same thing
const NAMED_LEAN = 0.04;                 // the lean to a note about a person the line names
const NEW_LEAN = 0.03;                   // the most a note gains for being new, fading over about a month
const NEW_DAYS = 30;

/** A note as kept: the wire's note with the time as ms and its embedding. */
export interface Kept {
  id: string; at: number; about: string | null; mine: boolean; text: string; vec: Float32Array | null;
  voice?: string | null;   // the voice that said it, by its id, while he knows voices
  by?: string | null;      // that voice's name
  yours?: boolean;         // the wearer said it
}

export function cosine(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  let x = 0;
  let y = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    dot += a[i] * b[i];
    x += a[i] * a[i];
    y += b[i] * b[i];
  }
  return x === 0 || y === 0 ? 0 : dot / Math.sqrt(x * y);
}

function vecOf(blob: unknown): Float32Array | null {
  if (blob instanceof ArrayBuffer) return new Float32Array(blob.slice(0));
  if (ArrayBuffer.isView(blob)) return new Float32Array(blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.byteLength));
  return null;
}

function blobOf(vec: Float32Array | null): ArrayBuffer | null {
  return vec === null ? null : vec.buffer.slice(vec.byteOffset, vec.byteOffset + vec.byteLength) as ArrayBuffer;
}

export function wire(k: Kept): Note {
  return {
    id: k.id, at: new Date(k.at).toISOString(), about: k.about, mine: k.mine, text: k.text,
    ...(k.by ? { by: k.by } : {}), ...(k.yours === true ? { yours: true as const } : {}),
  };
}

/** Whether a note is about one of these first names (lower case), or names one of them in its words. */
function naming(k: Kept, firsts: string[]): boolean {
  return firsts.some((n) => (k.about !== null && first(k.about) === n) || new RegExp(`(^|[^\\p{L}])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}]|$)`, 'iu').test(k.text));
}

/** The first name of a name, lower case, to tell whom a note is about from a name a line says. */
function first(name: string): string {
  return name.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
}

export class NoteStore {
  constructor(private readonly sql: Sql) {
    sql.exec('CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, at INTEGER NOT NULL, about TEXT, mine INTEGER NOT NULL, text TEXT NOT NULL, vec BLOB)');
    sql.exec('CREATE INDEX IF NOT EXISTS notes_at ON notes (at)');
    sql.exec('CREATE TABLE IF NOT EXISTS facts (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    // Who said a note, kept only while he knows voices: the voice's id, the name it had, or the wearer.
    let columns = new Set<string>();
    try {
      columns = new Set(sql.exec('SELECT name FROM pragma_table_info(?)', 'notes').toArray().map((r) => String(r.name)));
    } catch {
      // a store that cannot say its columns adds each one, and one it has already refuses
    }
    for (const [name, type] of [['voice', 'TEXT'], ['by', 'TEXT'], ['yours', 'INTEGER']]) {
      if (columns.has(name)) continue;
      try {
        sql.exec(`ALTER TABLE notes ADD COLUMN ${name} ${type}`);
      } catch {
        // already there
      }
    }
  }

  private fact(key: string): string | null {
    const row = this.sql.exec('SELECT value FROM facts WHERE key = ?', key).toArray()[0];
    return typeof row?.value === 'string' ? row.value : null;
  }

  private setFact(key: string, value: string | null): void {
    if (value === null) this.sql.exec('DELETE FROM facts WHERE key = ?', key);
    else this.sql.exec('INSERT INTO facts (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, value);
  }

  /** What the wearer is called, as he last said; null when he never did. */
  get name(): string | null {
    return this.fact('name');
  }

  set name(name: string | null) {
    this.setFact('name', name === null || name.trim() === '' ? null : name.trim());
  }

  /** Whether notes are written: on until he turns it off. */
  get on(): boolean {
    return this.fact('on') !== '0';
  }

  set on(on: boolean) {
    this.setFact('on', on ? null : '0');
  }

  /** Whether this memory has ever held a note, the sample's included: forgetting them all leaves it so. */
  get held(): boolean {
    return this.fact('held') === '1';
  }

  get count(): number {
    return Number(this.sql.exec('SELECT COUNT(*) AS n FROM notes').toArray()[0]?.n ?? 0);
  }

  /** The notes, newest first, at most this many. */
  list(limit = NOTES_MAX): Kept[] {
    return this.sql.exec('SELECT id, at, about, mine, text, vec, voice, by, yours FROM notes ORDER BY at DESC, id DESC LIMIT ?', limit).toArray().map((r) => ({
      id: String(r.id), at: Number(r.at), about: typeof r.about === 'string' ? r.about : null, mine: Number(r.mine) === 1, text: String(r.text), vec: vecOf(r.vec),
      ...(typeof r.voice === 'string' ? { voice: r.voice } : {}), ...(typeof r.by === 'string' ? { by: r.by } : {}), ...(Number(r.yours) === 1 ? { yours: true } : {}),
    }));
  }

  /** Keeps a note, cut to its bounds; past NOTES_MAX the oldest go. */
  add(note: Kept): Kept {
    const kept: Kept = {
      ...note,
      text: note.text.replace(/\s+/g, ' ').trim().slice(0, NOTE_CHARS),
      about: note.about === null ? null : note.about.replace(/\s+/g, ' ').trim().slice(0, ABOUT_CHARS) || null,
    };
    this.sql.exec('INSERT OR REPLACE INTO notes (id, at, about, mine, text, vec, voice, by, yours) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', kept.id, kept.at, kept.about, kept.mine ? 1 : 0, kept.text, blobOf(kept.vec), kept.voice ?? null, kept.by ?? null, kept.yours === true ? 1 : null);
    this.setFact('held', '1');
    const over = this.count - NOTES_MAX;
    if (over > 0) this.sql.exec('DELETE FROM notes WHERE id IN (SELECT id FROM notes ORDER BY at ASC, id ASC LIMIT ?)', over);
    return kept;
  }

  forget(id: string): void {
    this.sql.exec('DELETE FROM notes WHERE id = ?', id);
  }

  /** The notes said in this voice. */
  byVoice(voice: string): Kept[] {
    return this.list().filter((k) => k.voice === voice);
  }

  /** A note said in a voice that got its name: its words, and the name, as the voice is known now. */
  restate(id: string, text: string, about: string | null, by: string, vec: Float32Array | null): void {
    this.sql.exec('UPDATE notes SET text = ?, about = ?, by = ?, vec = COALESCE(?, vec) WHERE id = ?', text.replace(/\s+/g, ' ').trim().slice(0, NOTE_CHARS), about, by, blobOf(vec), id);
  }

  /** The notes said in one voice are another's: one voice that was split. They take its name, when it has one. */
  revoice(from: string, into: string, name: string | null): void {
    this.sql.exec('UPDATE notes SET voice = ?, by = COALESCE(?, by) WHERE voice = ?', into, name, from);
  }

  /** The voice that said these notes is forgotten: they keep the name they have, and no longer point at it. */
  unvoice(voice?: string): void {
    if (voice === undefined) this.sql.exec('UPDATE notes SET voice = NULL');
    else this.sql.exec('UPDATE notes SET voice = NULL WHERE voice = ?', voice);
  }

  forgetAll(): void {
    this.sql.exec('DELETE FROM notes');
  }

  /** The newest notes about any of these people, or that name them in their words, at most `most`, whatever their closeness to a line. */
  about(names: string[], most: number): Kept[] {
    const named = [...new Set(names.map(first).filter((n) => n !== ''))];
    if (named.length === 0) return [];
    return this.list().filter((k) => naming(k, named)).slice(0, most);
  }

  /** Whether a note kept already says what this embedding says. */
  says(vec: Float32Array): boolean {
    return this.list().some((k) => k.vec !== null && cosine(k.vec, vec) >= SAME_BAR);
  }

  /**
   * The notes that bear on a line, best first, at most `most`: those at RECALL_BAR or closer, ranked with a lean to a note about a
   * person the line names, or that names them in its words, and to newer notes. A note under the bar never comes, named or not: on
   * the measured queries, those that name the person but score under it were nearly all about something else.
   */
  search(vec: Float32Array, names: string[], now: number, most = 4): Kept[] {
    const named = [...new Set(names.map(first).filter((n) => n !== ''))];
    const says = (k: Kept) => naming(k, named);
    return this.list()
      .flatMap((k) => {
        if (k.vec === null) return [];
        const close = cosine(k.vec, vec);
        if (close < RECALL_BAR) return [];
        const about = says(k) ? NAMED_LEAN : 0;
        const age = Math.max(0, now - k.at) / 86_400_000;
        return [{ k, score: close + about + NEW_LEAN * Math.exp(-age / NEW_DAYS) }];
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, most)
      .map((s) => s.k);
  }
}
