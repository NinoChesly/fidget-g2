/// <reference types="node" />
// Test stand-ins for the memory: node's own SQLite as the object's storage, and a Workers AI binding whose embedding is a bag of
// words (so the same words are close and other words are far) and whose note model answers from a script.
import { DatabaseSync } from 'node:sqlite';
import { EMBED_MODEL, NOTE_MODEL, type AiLike } from '../src/memory/notes';
import type { Sql } from '../src/memory/store';

export function memorySql(): Sql {
  const db = new DatabaseSync(':memory:');
  return {
    exec(query, ...bindings) {
      const args = bindings.map((b) => (b instanceof ArrayBuffer ? new Uint8Array(b) : b)) as (string | number | null | Uint8Array)[];
      const st = db.prepare(query);
      if (/^\s*select/i.test(query)) {
        const rows = st.all(...args) as Record<string, unknown>[];
        return { toArray: () => rows };
      }
      st.run(...args);
      return { toArray: () => [] };
    },
  };
}

const DIMS = 64;

/** A bag of words: each word adds to one of 64 places; the vector's direction is which words a text has. */
export function bag(text: string): number[] {
  const v = new Array<number>(DIMS).fill(0);
  for (const w of text.toLowerCase().replace(/'s\b/g, '').split(/[^a-z0-9]+/).filter((x) => x.length > 2)) {
    let h = 0;
    for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) % 9973;
    v[h % DIMS] += 1;
  }
  return v;
}

export interface FakeAi extends AiLike {
  calls: { model: string; input: Record<string, unknown> }[];
  /** What the note model answers next, in order: its notes, or a shape a model might give. */
  notes: unknown[];
  fail?: boolean;
}

export function fakeAi(notes: unknown[] = []): FakeAi {
  const ai: FakeAi = {
    calls: [],
    notes,
    async run(model, input) {
      ai.calls.push({ model, input });
      if (ai.fail) throw new Error('3040: capacity');
      if (model === EMBED_MODEL) return { shape: [1, DIMS], data: (input.text as string[]).map(bag) };
      if (model === NOTE_MODEL) return { response: ai.notes.shift() ?? { notes: [] } };
      throw new Error(`no model ${model}`);
    },
  };
  return ai;
}
