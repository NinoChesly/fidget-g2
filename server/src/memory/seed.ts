// The sample memory, as the sample inbox is a sample: a wearer on the sample inbox whose memory has never held a note starts with a
// few invented notes from this week, about the sample's own people, each heard some days back at a time of day in his zone, counted
// from when they are seeded. They stay true whatever day they are read (no weekday names), say nothing the sample inbox's messages
// contradict, and are ordinary notes: shown, found and forgotten as any. Forgetting them never brings them back.

import { embed, type AiLike } from './notes';
import type { NoteStore } from './store';

/** by: whose voice it was heard in, by their first name, for the line under an answer that comes from it. */
export interface SeedNote { days: number; time: string; about: string | null; mine: boolean; text: string; by?: string }

export const SEED: readonly SeedNote[] = [
  { days: 2, time: '19:20', about: 'Leo Salminen', mine: false, text: "Leo's birthday is on 14 December.", by: 'Leo' },
  { days: 2, time: '19:21', about: null, mine: true, text: 'You plan to get Leo a board game.' },
  { days: 1, time: '12:40', about: 'Anna Virtanen', mine: false, text: 'Anna is allergic to nuts.' },
  { days: 3, time: '18:05', about: 'Sophia Lind', mine: false, text: 'Sophia is moving to Tampere in January.' },
  { days: 4, time: '08:50', about: 'Jonas Berg', mine: false, text: 'Jonas is training for the Helsinki half marathon in May.' },
  { days: 1, time: '20:10', about: 'Mia Korhonen', mine: false, text: "Mia's favourite flowers are tulips." },
];

/** How far the zone's clock is ahead of UTC at this moment, in ms; 0 for a zone that cannot be read. */
function offsetMs(at: number, zone: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(at);
    const n = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    return Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) - Math.floor(at / 1000) * 1000;
  } catch {
    return 0;
  }
}

/** The moment a seed note was heard: that many days before now, at that time of day on the zone's clock. */
export function seededAt(days: number, time: string, now: number, zone: string): number {
  const local = new Date(now + offsetMs(now, zone));
  const [h, m] = time.split(':').map(Number);
  const wall = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - days, h, m);
  return wall - offsetMs(wall - offsetMs(now, zone), zone);
}

/**
 * Seeds the sample memory when this memory has never held a note: its notes with their embeddings, all or none. false when it was
 * seeded or held notes before, or when the embeddings did not come (it is tried again at the next session).
 */
export async function seedNotes(store: NoteStore, ai: AiLike, now: number, zone: string, newId: () => string): Promise<boolean> {
  if (store.held) return false;
  const vecs = await embed(ai, SEED.map((s) => s.text));
  if (vecs.length !== SEED.length || store.held) return false;
  SEED.forEach((s, i) => store.add({ id: newId(), at: seededAt(s.days, s.time, now, zone), about: s.about, mine: s.mine, text: s.text, vec: vecs[i], ...(s.by ? { by: s.by } : {}) }));
  return true;
}
