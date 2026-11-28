// The cards the page shows, in the gallery's shapes, with the sample inbox's invented people. Each is a short run of
// beats: what the lens shows first, and where it comes to rest.

import type { Bubble, Person, Source } from '@fidget/shared';
import type { Card } from '../../glasses/src/types';
import type { Beat } from './lens';

/** The moment the cards are read against: today at 14:05 where the visitor is, so every time on them reads the same. */
export function pageNow(today = new Date()): Date {
  const at = new Date(today);
  at.setHours(14, 5, 0, 0);
  return at;
}

const MIN = 60_000;
const REST = 4200;   // a whole card stays this long in the hero's loop
const DARK = 1400;   // and the lens is dark this long before the next

export function cardsAt(now: Date): Record<'hero' | 'moon' | 'ready' | 'find' | 'remember' | 'promise' | 'send', Beat[]> & { loop: Beat[] } {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * MIN).toISOString();
  const theirs = (from: string, minutes: number, text: string): Bubble => ({ from, mine: false, at: ago(minutes), text });

  const mia: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 'site-mia', others: 0 };
  const jonas: Person = { name: 'Jonas Berg', network: 'telegram', chat: 'site-jonas', others: 0 };

  // A friend's question, answered quietly in the corner.
  const MOON_ASKED = 'How far away is the moon, actually?';
  const MOON = 'About 384,400 km on average.';
  const moon: Beat[] = [
    { card: { k: 'whisper', asked: MOON_ASKED, text: 'About 384,400 km', state: 'writing' }, ms: 900 },
    { card: { k: 'whisper', asked: MOON_ASKED, text: MOON, state: 'writing' }, ms: 2400 },
    { card: { k: 'whisper', asked: MOON_ASKED, text: MOON, state: 'whole' }, ms: 0 },
  ];

  // Mia writes, and the reply he has ready turns her card into the reply, under her message.
  const table = theirs('Mia Korhonen', 0, 'I got us the table by the window.');
  const READY = 'Stuck in traffic, twenty minutes at least.';
  const arrived = { answers: table, tall: true as const, suggested: true as const, arrived: true as const };
  const draft = (text: string, state: 'writing' | 'waiting'): Card => ({ k: 'draft', id: state === 'writing' ? null : 'site-ready', person: mia, text, state, ...arrived });
  const ready: Beat[] = [
    { card: { k: 'incoming', person: mia, message: table, gist: null, suggest: true }, ms: 2200 },
    { card: draft('', 'writing'), ms: 500 },
    { card: draft(READY, 'writing'), ms: 22 * READY.length + 1800 },
    { card: draft(READY, 'waiting'), ms: 0 },
  ];

  // A question about a chat: he reads Jonas's chat on Telegram and answers from the message that says it, as the sample
  // inbox has it (settled the evening before).
  const yesterday = (h: number, m: number): string => {
    const at = new Date(now);
    at.setDate(at.getDate() - 1);
    at.setHours(h, m, 0, 0);
    return at.toISOString();
  };
  const thread: Bubble[] = [
    { from: '', mine: true, at: yesterday(20, 50), text: 'Where should we meet before the match?' },
    { from: 'Jonas Berg', mine: false, at: yesterday(21, 14), text: 'Meet by the station clock at 17:40' },
    { from: '', mine: true, at: yesterday(21, 15), text: 'See you there' },
  ];
  const source: Source = { from: 'Jonas Berg', network: 'telegram', at: thread[1].at, text: thread[1].text, mine: false, thread, hit: 1 };
  const find: Beat[] = [
    { card: { k: 'catch', kind: 'ask', heard: 'Where did Jonas say to meet?', person: jonas, step: 'reading' }, ms: 2000 },
    { card: { k: 'answer', person: jonas, text: 'By the station clock, at 17:40.', source }, ms: 0 },
  ];

  // Something Leo said at a table two evenings ago, in a voice he knows, kept as a note: asked now, he answers from it and says
  // who said it and when (the film's last card). The answer comes whole, as the app sends it, so Fidget rests on it.
  const leo: Person = { name: 'Leo Salminen', network: 'discord', chat: 'site-leo', others: 0 };
  const heardAt = new Date(now);
  heardAt.setDate(heardAt.getDate() - 2);
  heardAt.setHours(19, 20, 0, 0);
  const remember: Beat[] = [
    { card: { k: 'catch', kind: 'ask', heard: "When's Leo's birthday again?", person: leo, step: 'reading' }, ms: 2000 },
    { card: { k: 'answer', person: leo, text: 'Monday, 14 December.', source: null, heard: heardAt.toISOString(), by: 'Leo', done: true }, ms: 0 },
  ];

  // A promise heard in the talk, written down, and when it comes back.
  const SAID = "I'll send you the photos tonight.";
  const PHOTOS = 'Send the photos tonight.';
  const due = new Date(now);
  due.setHours(21, 0, 0, 0);
  const promise: Beat[] = [
    { card: { k: 'pledge', id: null, said: SAID, text: 'Send the photos', asked: false, due: null, state: 'writing' }, ms: 700 },
    { card: { k: 'pledge', id: null, said: SAID, text: PHOTOS, asked: false, due: null, state: 'writing' }, ms: 1400 },
    { card: { k: 'pledge', id: 'site-photos', said: SAID, text: PHOTOS, asked: false, due: due.toISOString(), state: 'whole' }, ms: 0 },
  ];

  // The wearer's own message to Mia: written, waiting for a tap, then the two seconds to stop it.
  const LATE = 'Running ten minutes late, sorry!';
  const send: Beat[] = [
    { card: { k: 'draft', id: null, person: mia, text: LATE, state: 'writing' }, ms: 22 * LATE.length + 1200 },
    { card: { k: 'draft', id: 'site-late', person: mia, text: LATE, state: 'waiting' }, ms: 2600 },
    { card: { k: 'draft', id: 'site-late', person: mia, text: LATE, state: 'window' }, ms: 0 },
  ];

  // The hero's slow loop: each card typed as the lens types it, read for about four seconds, then the lens goes dark.
  const rest = (beats: Beat[]): Beat[] => [...beats.slice(0, -1), { ...beats[beats.length - 1], ms: REST }, { card: { k: 'dark' }, ms: DARK }];
  const loop = [...rest(moon), ...rest(ready), ...rest(remember), ...rest(promise)];

  return { hero: moon, loop, moon, ready, find, remember, promise, send };
}
