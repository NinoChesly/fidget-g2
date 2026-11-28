// The voices one wearer's memory knows, as a session and the phone are given them, and the naming of one: a voice named (by an
// introduction a model read, or by the wearer on the phone page) takes its name, and the notes said in it before it had one are
// written again with that name, by the note model. Nothing here is logged.

import type { HeardVoice, KnownVoice } from '@fidget/shared';
import { embed, restateNote, type AiLike, type Heard } from './notes';
import type { NoteStore } from './store';
import type { VoiceStore } from './voices';

/** One kept voice as a session matches lines against it: its print, and the seconds of sound it stands for. */
export interface KeptVoice { id: string; name: string | null; print: Float32Array; secs: number }

/** What a session is given of the voices: whether they are on, the phone's lists, and each voice to match lines against. */
export interface Prints {
  on: boolean;
  known: KnownVoice[];
  heard: HeardVoice[];
  kept: KeptVoice[];   // the latest heard first
  wearer?: { print: Float32Array; secs: number; hash: string } | null;   // the wearer's own print, when he taught his voice
}

export function printsOf(voices: VoiceStore, now: number): Prints {
  if (!voices.on) return { on: false, known: [], heard: [], kept: [] };
  const { known, heard } = voices.wire(now);
  return { on: true, known, heard, kept: voices.all(now).map((v) => ({ id: v.id, name: v.name, print: v.print, secs: v.secs })), wearer: voices.wearer };
}

/**
 * The lines of a pass with each voice as the memory knows it now. A line is matched to a kept voice while it is said and noted a
 * little later: a voice that got its name in between (it was being named while the line was said) gives the line that name, and a
 * voice forgotten in between gives it none, so the line is someone's.
 */
export function asKnownNow(lines: Heard[], voices: VoiceStore, now: number): Heard[] {
  const names = new Map(voices.all(now).map((v) => [v.id, v.name]));
  return lines.map((l) => {
    if (!l.voice) return l;
    if (!names.has(l.voice.id)) return { who: l.who, text: l.text, at: l.at };
    const name = names.get(l.voice.id) ?? null;
    return name === l.voice.name ? l : { ...l, voice: { id: l.voice.id, name } };
  });
}

/**
 * Names a voice (clear: at once; a hint counts towards it), and once it has its name, the notes said in it that did not have one are
 * written again with it. wearer: the wearer's own word, which also renames. Gives back the name when it named the voice.
 */
export async function learnVoice(store: NoteStore, voices: VoiceStore, ai: AiLike, id: string, name: string, clear: boolean, people: string[], now: number, wearer: boolean): Promise<string | null> {
  const named = voices.name(id, name, clear, people, now, wearer);
  if (named === null) return null;
  const about = voices.get(id, now)?.about ?? null;
  for (const n of store.byVoice(id)) {
    if (n.by && !wearer) continue;
    const again = n.by ? { about: n.about, text: n.text } : await restateNote(ai, n.text, named).catch(() => null);
    if (again === null) continue;
    const changed = again.text !== n.text;
    const [vec] = changed ? await embed(ai, [again.text]).catch(() => []) : [];
    store.restate(n.id, again.text, again.about === null ? n.about : about ?? again.about, named, vec ?? null);
  }
  return named;
}
