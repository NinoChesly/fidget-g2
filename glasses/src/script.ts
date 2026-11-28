// Script mode: the app plays sentences to itself, as a wearer would, so a run in the simulator
// can be watched and filmed without anyone talking. Only the script's own input acts in this
// mode, and only a tap written into a script ever starts a send.

import { READ_TEXT, READ_WORDS, type Bubble, type Person, type Pledge, type Source } from '@fidget/shared';
import { LINES, type Line } from '../../bench/lines';
import type { Clock } from './clock';
import { FOR_ME } from './tour-copy';
import type { Arrive, Card, Input, TrailEntry, Used } from './types';

export type Step =
  | { say: string; heard?: true; who?: 'self' | 'other' }   // a typed line; heard: as if heard in that voice, the wearer's or another's
  // until: fails after 30 s, or after ms; speak: a recording, in the wearer's voice or with who another's; says: its words and whose
  // voice it is, for a host that shows what a script plays
  // untagged: as a browser's or the simulator's microphone gives it, with no voice tag at all
  | { speak: string; who?: 'self' | 'other' | 'untagged'; says?: Said } | { until: Card['k']; ms?: number } | { rest: number } | { show: Card }
  | { teach: string; says?: Said }                                         // his voice taught from a recording of him reading, as the phone page teaches it
  | { dark: number }                                                       // the lens stays dark this long, or the script fails
  | { tap: true } | { swipe: true } | { up: true } | { hold: boolean }   // input as the script; a swipe is a swipe down
  | { menu: number }                                                       // a menu item chosen, by its id
  | { pick: string[] | 'all' }                                             // whose new messages may reach the lens
  | { step: string }                                                       // the tour has reached this step, on the lens (G1 to G14, off) or on the phone (P0 to P5)
  | { phone: 'act' | 'second' | 'end' }                                    // a button of the tour's phone screens: the yellow one, the text one under it, Skip or End tour
  | { later: number }                                                      // the clock moves on this many ms, as if that time had passed (play it on a dark lens)
  | { travel: { day: Weekday; time: string } }                             // the clock, the server's too, moves on to the next such day and time in the wearer's zone
  // The lens stays dark until he has learned this from the talk, or the script fails (after 45 s, or after ms): knows, a voice by
  // this name; noted, this many notes kept; held, this many voices he heard and holds unnamed.
  | { knows: string; ms?: number } | { noted: number; ms?: number } | { held: number; ms?: number }
  | { read: true };                                                        // a reading for his voice begins, as from the phone's button

/** A recording's words, and whose voice it is as someone watching can tell (never a name nobody said yet). */
export interface Said { who: string; words: string }
/** What a script says of what it plays, for a host that shows it: the day and time it moved the clock to, or a recording's words. */
export type Caption = { when: string } | Said | { failed: true };   // failed: the script did not play through

/** What a script drives: the controller, the stage's settled() and the ears. */
export interface ScriptHost {
  show?(card: Card): void;             // puts a card on the stage directly; only the gallery, which has no controller, can
  pick?(picked: string[] | 'all'): void;   // who may reach the lens, as the phone page picks; only a script with a controller can
  say(text: string, who?: 'self' | 'other'): void;   // with who, a line heard in that voice; without, typed to him
  input(i: Input, from: 'script'): void;
  card(): Card;
  settled(): boolean;
  speak(id: string, who?: 'self' | 'other' | 'untagged'): Promise<void>;   // a fixture from bench/fixtures, played to the ears in the wearer's voice, another's, or untagged
  teach?(id: string): Promise<void>;   // his voice taught from a fixture, as the phone page teaches it from the microphone
  travel?(ms: number): void;           // the clock moves on, the server's too; only a script with a session can
  caption?(c: Caption): void;          // what the script plays now, where the host can show it (the browser demo, under the lens)
  voices?(): string[];                 // the names of the voices he knows, as the phone page has them
  notes?(): number;                    // how many notes he keeps, as the phone page has them
  held?(): number;                     // how many voices he heard and holds unnamed, as the phone page has them
  tour?(): { lens: string; phone: string | null };   // where the tour is; only a script with a tour can wait for its steps
  press?(button: 'act' | 'second' | 'end'): void;   // a button of the tour's phone screens, pressed
  later?(ms: number): void;            // the clock moves on; only a script with a controller can
  read?(): boolean;                    // a reading for his voice begins, as from the phone's button; only a script with the voice can
}

/** What a run of several scripts also needs: whether the server is ready, and the record. */
export interface ScriptsHost extends ScriptHost {
  ready(): boolean;
  record(): boolean;                   // true when off the record
  setRecord(off: boolean): void;
  fresh?(): Promise<void>;             // the tour from its first screen again, for a tour script after the first in one page
}

export type Weekday = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
const WEEKDAYS: readonly Weekday[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** How far the zone's clock is ahead of UTC at a moment, in ms; 0 for a zone that cannot be read. */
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

/** The ms from now to the next such weekday and time (HH:MM) on the zone's clock, always ahead, at most a week. */
export function untilNext(now: number, zone: string, day: Weekday, time: string): number {
  const [h, m] = time.split(':').map(Number);
  const local = new Date(now + offsetMs(now, zone));
  for (let d = 0; d <= 7; d += 1) {
    const wall = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + d, h, m);
    const at = wall - offsetMs(wall - offsetMs(now, zone), zone);
    const weekday = WEEKDAYS[(new Date(wall).getUTCDay() + 6) % 7];
    if (weekday === day && at > now) return at - now;
  }
  return 7 * 86_400_000;
}

export const UNTIL_MS = 30_000;        // an until that has not come by then fails the script
export const LEARNED_MS = 45_000;      // what he learns from the talk (a voice's name, a note) that has not come by then fails the script
export const GAP_MS = 2000;            // the lens is dark this long before each script
const DARK_MS = 90_000;                // the longest wait for the lens to go dark between scripts
const POLL_MS = 50;

export const SPEAK_FRAME_BYTES = 3200; // 100 ms of 16 kHz, 16-bit, mono
export const SPEAK_FRAME_MS = 100;
export const SPEAK_TAIL_MS = 1500;     // silence after the sentence, so speech to text hears it end
const WAV_HEADER = 44;

// ---- the scripts

const expected = (line: Line): Step => ({ until: line.kind === 'tell' ? 'draft' : 'answer' });

/** The bench's lines as they are in bench/lines.ts, with the last tell moved to the end so "Scratch that." follows a draft; the last two cards are left up a while. */
function twenty(): Step[] {
  const tell = [...LINES].reverse().find((line) => line.kind === 'tell');
  const lines = tell === undefined ? LINES : [...LINES.filter((line) => line !== tell), tell];
  return [
    ...lines.flatMap((line): Step[] => [{ say: line.say }, expected(line)]),
    { say: 'Scratch that.' }, { until: 'gone' }, { rest: 3000 },
    { say: 'Off the record.' }, { until: 'offrecord' }, { rest: 4000 },
  ];
}

// Mia's new message comes twenty seconds after the session is ready, once, so this script must be the first one played.
const incoming: Step[] = [
  { pick: ['s_mia'] }, { until: 'incoming' }, { rest: 3000 },
  { say: "Tell her we're five minutes away." }, { until: 'draft' }, { rest: 2000 }, { tap: true }, { until: 'sent' },
  { until: 'incoming' }, { rest: 4000 }, { swipe: true }, { pick: [] },
];

// The walk needs three exchanges in today's trail: play it after scripts that leave them.
const today: Step[] = [
  { tap: true }, { until: 'home' }, { rest: 3000 },
  { up: true }, { until: 'today' }, { rest: 2500 }, { up: true }, { rest: 2500 }, { up: true }, { rest: 2500 },
  { swipe: true }, { rest: 2500 }, { swipe: true }, { rest: 2500 }, { swipe: true }, { until: 'home' }, { rest: 2500 },
  { tap: true }, { until: 'dark' },
];

const anything: Step[] = [
  { hold: true }, { speak: 'world-tower' }, { hold: false }, { until: 'answer' }, { rest: 3000 },
  { speak: 'named-moon' }, { until: 'answer' }, { rest: 3000 },
  { say: "Fidget, what's the capital of Canada?" }, { until: 'answer' }, { rest: 3000 },
  { say: 'Hey Fidget' }, { until: 'home' }, { rest: 3000 },
];

// A scene of two voices, typed: the wearer and a friend at a table, on the sample inbox. Fidget whispers what he knows,
// whoever asked it, and stays dark for the rest; the friend can never write a message. A tap keeps one whisper, and a
// swipe hushes him, last, since he then stays quiet for five minutes.
const me = (say: string): Step => ({ say, heard: true, who: 'self' });
const friend = (say: string): Step => ({ say, heard: true, who: 'other' });
const TALK_MS = 3000;   // a line that should light nothing: the lens stays dark this long after it
const whisperThen = (...then: Step[]): Step[] => [{ until: 'whisper' }, ...then];
// He remembers: a line of the wearer's, heard, becomes a note on the phone page once the talk pauses; asked of him later, the answer
// comes from that note, with when it was heard under it. The run gets an id of its own, kept nowhere, so it starts with no notes.
const remembers: Step[] = [
  { say: "Leo's birthday is on Saturday, I should get him a board game.", heard: true, who: 'self' }, { rest: 26_000 },
  { say: "When is Leo's birthday?" }, { until: 'answer' }, { rest: 4000 },
  { say: "Tell Mia what I'm getting Leo." }, { until: 'draft' }, { rest: 3000 }, { swipe: true }, { until: 'gone' }, { rest: 1500 },
];

// He knows who is talking: Monday at dinner a new voice says who it is, and that voice is Leo from then on; on Wednesday the same
// voice, with no name said, tells his birthday, and the note keeps that Leo said it; two days later the wearer asks, and the answer
// says whose words it was. Three recorded voices: the wearer, Leo, and one more at the table. Nothing lights until the question,
// which the wearer asks with no name and no hold: nobody else has spoken for two days.
// The run gets an id of its own, kept nowhere, with the voices he knows on and no sample notes. When the clock moves on, the server
// notes what was said until then at the time it was said: so each day's talk is noted as the next day begins, and the script waits,
// the lens dark, until he knows Leo's voice before Wednesday's line, and until the note is kept before the question. A host that
// shows what a script plays is given each line's words, and whose voice it is as someone at the table could tell.
const HEARD_MS = 4000;   // after a day's last line: its turn is over and its voice told, before the clock moves on
const knows: Step[] = [
  { travel: { day: 'Monday', time: '19:05' } }, { rest: 2000 },
  { speak: 'knows-come-in', says: { who: 'You', words: "Come in, come in, dinner's almost ready." } }, { dark: 1500 },
  { speak: 'knows-leo-hi', who: 'other', says: { who: 'A new voice', words: "Hi, I'm Leo. It's so nice to finally meet you." } }, { dark: 1500 },
  { speak: 'knows-table-smells', who: 'other', says: { who: 'Another new voice', words: 'This smells amazing, what are we having?' } }, { dark: 1500 },
  { speak: 'knows-lasagne', says: { who: 'You', words: "Lasagne, it's my mum's recipe." } }, { dark: HEARD_MS },
  { travel: { day: 'Wednesday', time: '19:20' } }, { knows: 'Leo' }, { dark: 1500 },
  { speak: 'knows-leo-birthday', who: 'other', says: { who: 'The voice from Monday', words: "Don't forget, my birthday's the fourteenth of December." } }, { dark: HEARD_MS },
  { travel: { day: 'Friday', time: '12:30' } }, { noted: 1 }, { dark: 1500 },
  { speak: 'knows-when', says: { who: 'You', words: "When's Leo's birthday again?" } }, { until: 'answer' }, { rest: 6000 },
];

// Where nothing tags a voice (a browser, the simulator), he still tells another voice from the wearer's once he knows the wearer's:
// his voice taught from a recording of him reading the phone page's text, then Monday at dinner from `knows`, every line untagged in
// the one stream, as a microphone gives it. Leo's introduction and the table's line are clearly not his, so they are learned as other
// voices: Leo by name under Voices he knows, the table's line under Who said it?. Nothing lights, and what the lines do is as ever.
const table: Step[] = [
  { teach: 'table-wearer-read', says: { who: 'You, teaching him your voice', words: READ_TEXT } }, { rest: 3000 },
  { speak: 'knows-come-in', who: 'untagged', says: { who: 'You', words: "Come in, come in, dinner's almost ready." } }, { dark: 1500 },
  { speak: 'knows-leo-hi', who: 'untagged', says: { who: 'A new voice', words: "Hi, I'm Leo. It's so nice to finally meet you." } }, { dark: 1500 },
  { speak: 'knows-table-smells', who: 'untagged', says: { who: 'Another new voice', words: 'This smells amazing, what are we having?' } }, { dark: 1500 },
  { speak: 'knows-lasagne', who: 'untagged', says: { who: 'You', words: "Lasagne, it's my mum's recipe." } }, { dark: HEARD_MS },
  { knows: 'Leo' }, { held: 1 }, { rest: 3000 },
];

const voices: Step[] = [
  me('I finally booked the flights for March.'), { dark: TALK_MS },
  friend('Oh nice, where are you flying into?'), { dark: TALK_MS },
  // the wearer asks the friend something Fidget knows
  me('Lisbon, and then the train up to Porto.'), { dark: TALK_MS },
  me('What currency do they use in Portugal again?'), ...whisperThen({ rest: 1500 }, { until: 'dark' }),
  // the friend asks one
  friend("My nephew keeps asking me science questions I can't answer."), { dark: TALK_MS },
  me('Like what?'), { dark: TALK_MS },
  friend('Like why is the sky blue?'), ...whisperThen({ rest: 1500 }, { until: 'dark' }),
  // the friend asks where someone in the inbox said to meet: the whisper comes from that message
  me('Are you coming to the match with Jonas later?'), { dark: TALK_MS },
  friend('Yes! Where did Jonas say to meet before the match?'), ...whisperThen({ rest: 1500 }, { until: 'dark' }),
  // the friend asks to tell someone something: nothing happens
  friend("Tell Mia I'm running late, would you?"), { dark: 6000 },
  // small talk: nothing happens (the wearer agrees to nothing: "Sure, in a minute" would be a promise, and he would keep it)
  me('Ha, nice try. This coffee is really good.'), { dark: TALK_MS },
  friend('They roast it here, I think.'), { dark: TALK_MS },
  // a tap keeps a whisper
  me('I read that octopuses can open jars.'), { dark: TALK_MS },
  friend('How many hearts does an octopus have?'), ...whisperThen({ rest: 1500 }, { tap: true }, { until: 'answer' }, { rest: 3000 }, { until: 'dark' }),
  // a swipe hushes him
  me("I'm reading a book about the Romans at the moment."), { dark: TALK_MS },
  friend('When did the Western Roman Empire fall?'), ...whisperThen({ rest: 1500 }, { swipe: true }, { until: 'dark' }),
];

function voice(): Step[] {
  const tell = LINES.find((line) => line.kind === 'tell');
  const ask = LINES.find((line) => line.kind === 'ask');
  return [tell, ask].flatMap((line): Step[] => (line === undefined ? [] : [{ speak: line.id }, expected(line)]));
}

// Promises, heard for real: a scene of two voices, typed, on the sample inbox. The wearer promises a friend something in an
// hour; a line that only sounds like a promise stays dark; the wearer tells of what Leo promised; a promise the wearer would
// rather not have kept is swiped away. Then the clock moves on: the first falls due and a tap ticks it off, Leo's falls due
// and a tap nudges him, up to the draft, which a swipe drops. Nothing is sent. Both times are said as a time from now, so the
// scene plays the same at any hour of the day.
const HOUR = 3_600_000;
const DARK_REST = 2500;   // the lens rests dark between the moments, so each comes to a dark lens, and the clock moves on only then
const promises: Step[] = [
  // the wearer promises a friend something, with a time
  friend('Can you send me the photos from Saturday?'), { dark: TALK_MS },
  me("Sure, I'll send them to you in an hour."), { until: 'pledge' }, { rest: 2500 }, { until: 'dark' }, { rest: DARK_REST },
  // done now, and nobody is owed: no promise
  me("I'll have the soup, please."), { dark: TALK_MS },
  // the wearer tells of a promise made to them, by someone the inbox has
  me("Leo said he'd send me the tickets in two hours."), { until: 'pledge' }, { rest: 2500 }, { until: 'dark' }, { rest: DARK_REST },
  // one the wearer would rather not have kept: a swipe forgets it
  friend("I'm around on Sunday, by the way."), { dark: TALK_MS },
  me("Great, I'll call you on Sunday."), { until: 'pledge' }, { rest: 1500 }, { swipe: true }, { until: 'dark' }, { rest: DARK_REST },
  // an hour on, the photos are due: a tap ticks them off
  { later: HOUR + 60_000 }, { until: 'due' }, { rest: 3500 }, { tap: true }, { until: 'dark' }, { rest: DARK_REST },
  // another hour, and the tickets are due: a tap nudges Leo, the draft to him comes, and a swipe drops it
  { later: HOUR }, { until: 'due' }, { rest: 3500 }, { tap: true }, { until: 'draft' }, { rest: 3000 },
  { swipe: true }, { until: 'dark' }, { rest: DARK_REST },
];

// Replies in context, heard for real on the sample inbox: a scene of two voices, typed. A friend asks if the wearer is still
// coming and the wearer says why not yet; "Reply to Mia." brings his suggestion from that, with her messages it answers
// above it; the wearer adds to it, and "Send it." sends it on the sample inbox with no tap. Then "Tell Anna six works." shows
// her "Are we still on for 6 tonight?" above the draft, and "Drop it." drops it. Last, "Tell Mia when Sophia's train gets
// in." looks in Sophia's messages (the lens says so) and the draft says where its time came from; "Drop it." drops it.
const reply: Step[] = [
  friend('Are you still coming tonight?'), { dark: TALK_MS },
  me("I'm stuck in traffic, twenty minutes at least."), { dark: TALK_MS },
  me('Reply to Mia.'), { until: 'draft' }, { rest: 3000 },
  me('Add that she should order for me.'), { until: 'draft' }, { rest: 3000 },
  me('Send it.'), { until: 'sent' }, { rest: 2500 }, { until: 'dark' }, { rest: DARK_REST },
  me('Tell Anna six works.'), { until: 'draft' }, { rest: 3000 },
  me('Drop it.'), { until: 'gone' }, { rest: 1500 }, { until: 'dark' }, { rest: DARK_REST },
  me("Tell Mia when Sophia's train gets in."), { until: 'draft' }, { rest: 3500 },
  me('Drop it.'), { until: 'gone' }, { rest: 1500 }, { until: 'dark' },
];

// A new message comes with its reply ready, heard for real on the sample inbox: a scene of two voices, typed. A friend asks
// whether the wearer is still coming, and the wearer says they are stuck in traffic (both stay dark). Mia's own new message
// comes (the sample's, 20 s after ready) and his reply is ready under it, from what was said: a tap sends it. Her answer to
// it comes as a new message, and a swipe leaves it for later. Then Leo writes (the one more new message this script asks
// for in its hello, 60 s after ready), and his reply is ready under it, looked up in Jonas's chat, with where it came from:
// "Send it." sends it, with no tap. Leo's answer is swiped for later. Its new messages come by the clock from ready, so it
// must be the first script of a run. Two sends, both on the sample inbox; nothing else is sent.
const ARRIVES_LEO = 'Where are you meeting Jonas before the match?';
const arrives: Step[] = [
  { pick: ['s_mia', 's_leo'] },
  friend('Are you still coming tonight?'), { dark: TALK_MS },
  me("I'm stuck in traffic, twenty minutes at least."), { dark: TALK_MS },
  { until: 'incoming' }, { until: 'draft' }, { rest: 3000 }, { tap: true }, { until: 'sent' }, { rest: 2500 },
  { until: 'incoming' }, { rest: 3000 }, { swipe: true }, { until: 'dark' },
  { until: 'incoming', ms: 60_000 }, { until: 'draft' }, { rest: 3500 },
  me('Send it.'), { until: 'sent' }, { rest: 2500 },
  { until: 'incoming' }, { rest: 2500 }, { swipe: true }, { until: 'dark' }, { pick: [] },
];

// Drafts put away, heard for real on the sample inbox. Anna's draft waits, and "Ask Mia if she can feed the cat tonight." puts
// Mia's in its place; a tap sends Mia's, and once its sent card has stood, Anna's comes back as it was, for the rest of its
// minute: a tap sends it too. Then a draft to Leo waits most of its minute and a question takes its place: once the answer has
// had its time, Leo's draft could come back for only a moment, so the lens says in one line that it was not sent. Two sends,
// both on the sample inbox.
const away: Step[] = [
  me("Tell Anna I'm at the pharmacy."), { until: 'draft' }, { rest: 3000 },
  me('Ask Mia if she can feed the cat tonight.'), { until: 'draft' }, { rest: 3000 },
  { tap: true }, { until: 'sent' }, { until: 'draft' }, { rest: 3000 },
  { tap: true }, { until: 'sent' }, { rest: 2500 }, { until: 'dark' }, { rest: DARK_REST },
  me('Tell Leo I found his scarf.'), { until: 'draft' }, { rest: 45_000 },
  me('What time did Jonas say to meet?'), { until: 'answer' }, { until: 'gone' }, { rest: 1500 }, { until: 'dark' },
];

/** The one more new message a script's scene needs on the sample inbox, asked for in its hello. */
export const ARRIVALS: Record<string, Arrive> = {
  arrives: { chat: 's_leo', text: ARRIVES_LEO, afterMs: 60_000 },
};

// The gallery: cards put up one after another with no server// The gallery: cards put up one after another with no server, to look at the lens. Invented people, as in the sample inbox.
const ago = (minutes: number): string => new Date(Date.now() - minutes * 60_000).toISOString();
const jonas: Person = { name: 'Jonas Berg', network: 'telegram', chat: 'gallery-jonas', others: 0 };
const mia: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 'gallery-mia', others: 0 };
const sophia: Person = { name: 'Sophia Lind', network: 'telegram', chat: 'gallery-sophia', others: 0 };
// One of the sample inbox's people on each network the gallery has not shown yet, to look at the right label: eight
// networks and six people, so two of them stand on two.
const NETWORKS: Person[] = [
  ['Leo Salminen', 'whatsapp'], ['Anna Virtanen', 'linkedin'], ['Sofia Marin', 'instagram'], ['Jonas Berg', 'signal'],
  ['Mia Korhonen', 'line'], ['Sophia Lind', 'tiktok'], ['Mia Korhonen', 'messenger'], ['Jonas Berg', 'googlechat'],
].map(([name, network]) => ({ name, network, chat: `gallery-${network}`, others: 0 }));
const ahead = (minutes: number): string => new Date(Date.now() + minutes * 60_000).toISOString();
// Today at 08:40, as the sample inbox has Sophia's train message, or a minute ago while it is earlier than that.
const thisMorning = (): string => {
  const at = new Date();
  at.setHours(8, 40, 0, 0);
  return new Date(Math.min(at.getTime(), Date.now() - 60_000)).toISOString();
};
const theirs = (from: string, minutes: number, text: string): Bubble => ({ from, mine: false, at: ago(minutes), text });
const mine = (minutes: number, text: string): Bubble => ({ from: '', mine: true, at: ago(minutes), text });

function sourceOf(thread: Bubble[], hit: number, network: string): Source {
  const b = thread[hit];
  return { from: b.from, network, at: b.at, text: b.text, mine: b.mine, thread, hit };
}

const kept = (minutes: number, kind: TrailEntry['kind'], said: string, text: string, who: Person | null): TrailEntry =>
  ({ at: ago(minutes), said, who: who?.name ?? null, net: who?.network ?? null, text, kind });

const VENUE_CALLED = 'The venue called back. They can do Saturday after all, but only if we confirm the headcount by noon tomorrow and pay the deposit this week, otherwise it goes to the wedding party that asked after us.';
const LONG_DRAFT = "Running about twenty minutes late, the train stopped outside the station and nobody knows for how long. Start without me and order me the soup, I'll be there as soon as it moves again, and if it takes longer I will call you from the platform before eight.";
const SKY = 'Like why is the sky blue?';
const SKY_SAID = 'Sunlight scatters off the air, and blue scatters most.';
const MEET_ASKED = 'Where did Jonas say we should all meet before the match tonight, and should we bring anything for after?';
const DECK_SAID = "I'll send you the deck by Friday, promise.";
const DECK = 'Send Leo the deck by Friday.';
const heard = (text: string, state: 'writing' | 'whole' | 'forgotten', due: string | null, asked = false, said = DECK_SAID): Card =>
  ({ k: 'pledge', id: state === 'writing' ? null : 'gallery-pledge', said, text, due, asked, state });
const owed = (over: Partial<Pledge>): Pledge => ({ id: 'gallery-due', text: DECK, mine: true, name: 'Leo', person: null, due: ahead(0), at: ago(26 * 60), from: 'talk', ...over });
// A reply: the message it answers, a suggestion, the wearer's change of it, and a draft as long as the lens takes under a long message.
const ON_YOUR_WAY = 'Are you on your way?';
const SUGGESTION = "Stuck in traffic, I'll be there in twenty minutes at least.";
const CHANGED = "Stuck in traffic, twenty minutes at least. Can you order for me?";
const HEADCOUNT = "Yes, noon works for me. I'll call the venue first thing in the morning, confirm the headcount and pay the deposit today, so Saturday stays ours. Thursday after lunch is fine for the florist too, see you all there, and I'll bring the cake.";
const NOON = "Yes, noon works. I'll pay the deposit today.";
const WHO_WAITS = 'Mia wants to know if you are still coming at six. Jonas asked where to meet on Saturday, and Sophia needs the plan for the coat room by Friday.';

function gallery(): Step[] {
  const meet = sourceOf([
    theirs('Jonas Berg', 52, 'Are we still on for Saturday?'),
    mine(50, 'Yes! Where should we meet?'),
    theirs('Jonas Berg', 47, 'By the north gate of the park at ten. Bring a warm coat, it gets cold by the lake.'),
    theirs('Jonas Berg', 46, 'I will bring the tea.'),
  ], 2, 'discord');
  const answer: Card = { k: 'answer', person: jonas, text: 'At the north gate of the park, at ten. Bring a warm coat.', source: meet };
  const view: Card = { k: 'source', person: jonas, text: answer.text, source: meet };
  const landing = sourceOf([mine(95, 'I land at 18:40, so dinner at eight works for me.')], 0, 'telegram');
  const venue = sourceOf([
    mine(130, 'How did the venue visit go?'),
    theirs('Sophia Lind', 121, 'Long story. They loved the hall but want the stage moved to the east wall, the chairs in rows of ten, and a written plan for the coat room by Friday. The caterer can do the late slot if we confirm by noon tomorrow, and the florist wants to see the room first, so I said we would all go over on Thursday after lunch.'),
  ], 1, 'telegram');
  const busy = sourceOf([
    mine(140, 'How did the venue visit go?'),
    theirs('Sophia Lind', 131, 'Long story. They loved the hall but want the stage moved to the east wall, the chairs in rows of ten, and a written plan for the coat room by Friday.'),
    theirs('Sophia Lind', 130, 'The caterer can do the late slot.'),
    mine(128, 'Great, I will call them.'),
  ], 1, 'telegram');
  const four = sourceOf([
    theirs('Jonas Berg', 52, 'Are we still on?'),
    mine(50, 'Yes! Where?'),
    { ...theirs('Jonas Berg', 47, 'By the north gate at ten.'), at: '' },
    theirs('Jonas Berg', 46, 'I will bring tea.'),
  ], 2, 'discord');
  return [
    { show: answer }, { rest: 5000 },
    { show: view }, { rest: 4000 },
    { show: { k: 'source', person: mia, text: 'You said dinner at eight works.', source: landing } }, { rest: 4000 },
    { show: { k: 'source', person: sophia, text: 'They want a plan for the coat room by Friday.', source: venue } }, { rest: 4000 },
    { show: { ...view, leaving: true } }, { rest: 4000 },
    { show: { k: 'catch', kind: 'ask', heard: "What's in my inbox?", person: null, step: 'reading' } }, { rest: 4000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // New messages that come to the lens: short, long and cut, long with its gist, and leaving.
    { show: { k: 'incoming', person: mia, message: theirs('Mia Korhonen', 0, 'I got us the table by the window.'), gist: null } }, { rest: 4000 },
    { show: { k: 'incoming', person: sophia, message: theirs('Sophia Lind', 0, VENUE_CALLED), gist: null } }, { rest: 4000 },
    { show: { k: 'incoming', person: sophia, message: theirs('Sophia Lind', 0, VENUE_CALLED), gist: 'She needs the headcount by noon tomorrow to keep Saturday.' } }, { rest: 4000 },
    { show: { k: 'incoming', person: mia, message: theirs('Mia Korhonen', 0, 'I got us the table by the window.'), gist: null, leaving: true } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // An answer about the whole inbox, typed while it is written, before it is about any one chat.
    { show: { k: 'answer', person: null, text: WHO_WAITS, source: null } }, { rest: 5000 },
    { show: { k: 'answer', person: null, text: WHO_WAITS, source: null, done: true } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // Answers that are not about one chat: short, as long as they get, the one that needs something live, and leaving.
    { show: { k: 'answer', person: null, text: 'Water boils at 100 degrees at sea level.', source: null, done: true } }, { rest: 4000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'answer', person: null, text: 'A marathon is 42.195 kilometres, a distance fixed for the 1908 London Olympics so the race could finish in front of the royal box.', source: null, done: true } }, { rest: 7000 },
    { show: { k: 'answer', person: null, text: "I can't see live weather, so I don't know if it will rain tonight.", source: null, done: true } }, { rest: 5000 },
    { show: { k: 'answer', person: null, text: 'Water boils at 100 degrees at sea level.', source: null, done: true, leaving: true } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // A tap on the dark lens: the home card, its bars, then who is waiting, short and long.
    { show: { k: 'home', text: '', state: 'waiting' } }, { rest: 3000 },
    { show: { k: 'home', text: 'Nobody is waiting on you.', state: 'done' } }, { rest: 4000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'home', text: '', state: 'waiting' } }, { rest: 2000 },
    { show: { k: 'home', text: WHO_WAITS, state: 'done' } }, { rest: 8000 },
    { show: { k: 'home', text: WHO_WAITS, state: 'done', leaving: true } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // Today's trail, walked from the newest: a send, a long answer, a new message, a drop, a not found, and an empty day.
    { show: { k: 'today', entry: kept(2, 'sent', "Tell Mia I'm ten minutes late.", 'Sent to Mia: Running ten minutes late, sorry!', mia), i: 5, n: 5 } }, { rest: 4000 },
    { show: { k: 'today', entry: kept(9, 'answer', 'What did Sophia say about the venue, the stage, the chairs and the plan for the coat room?', 'They loved the hall but want the stage moved to the east wall, the chairs in rows of ten, and a plan for the coat room by Friday.', sophia), i: 4, n: 5 } }, { rest: 4000 },
    { show: { k: 'today', entry: kept(15, 'incoming', '', 'Mia: I got us the table by the window.', mia), i: 3, n: 5 } }, { rest: 4000 },
    { show: { k: 'today', entry: kept(31, 'dropped', "Tell Jonas I'll bring the tea.", "Not sent to Jonas: I'll bring the tea!", jonas), i: 2, n: 5 } }, { rest: 4000 },
    { show: { k: 'today', entry: kept(48, 'notfound', 'What did Sophia say about the boat?', 'Nothing about that from Sophia.', sophia), i: 1, n: 5, leaving: true } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'today', entry: null, i: 0, n: 0 } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // The shared page: a hold, a tell from its catch to sent, a long question and a draft as long as the lens takes,
    // a send that may not have gone, a scratched draft, not found, an error and off the record.
    { show: { k: 'catch', kind: null, heard: '', person: null, step: null } }, { rest: 2000 },
    { show: { k: 'catch', kind: 'tell', heard: "Tell Mia I'm ten minutes late.", person: null, step: null } }, { rest: 1500 },
    { show: { k: 'catch', kind: 'tell', heard: "Tell Mia I'm ten minutes late.", person: mia, step: 'writing' } }, { rest: 2500 },
    { show: { k: 'draft', id: null, person: mia, text: 'Running ten minutes late, sorry!', state: 'writing' } }, { rest: 2000 },
    { show: { k: 'draft', id: 'gallery-draft', person: mia, text: 'Running ten minutes late, sorry!', state: 'waiting' } }, { rest: 3000 },
    { show: { k: 'draft', id: 'gallery-draft', person: mia, text: 'Running ten minutes late, sorry!', state: 'window' } }, { rest: 2000 },
    { show: { k: 'draft', id: 'gallery-draft', person: mia, text: 'Running ten minutes late, sorry!', state: 'sending' } }, { rest: 1500 },
    { show: { k: 'sent', person: mia, text: 'Running ten minutes late, sorry!', at: ago(0), sample: true, count: 0 } }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'catch', kind: 'ask', heard: 'What did Sophia say about the venue, the caterer and whether the florist can come over on Thursday after lunch?', person: sophia, step: 'reading' } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // typed out first, so the run's stills of the waiting draft show it whole, with its line and hint
    { show: { k: 'draft', id: null, person: mia, text: LONG_DRAFT, state: 'writing' } }, { rest: 9000 },
    { show: { k: 'draft', id: 'gallery-long', person: mia, text: LONG_DRAFT, state: 'waiting' } }, { rest: 4000 },
    { show: { k: 'failed', person: mia, text: LONG_DRAFT, certain: false } }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'gone', text: "I'll be there at seven.", why: 'scratched', person: mia } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'notfound', person: sophia, heard: 'What did Sophia say about the boat?' } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'error', kind: 'chesly_down' } }, { rest: 3000 },
    { show: { k: 'error', kind: 'chesly_down', starting: true } }, { rest: 3000 },
    { show: { k: 'offrecord' } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // What the first round left unfilmed. A hold over a new message, which answers it, then a drop.
    { show: { k: 'incoming', person: mia, message: theirs('Mia Korhonen', 0, 'I got us the table by the window.'), gist: null } }, { rest: 3000 },
    { hold: true },
    { show: { k: 'catch', kind: null, heard: '', person: mia, step: null, guess: true } }, { rest: 1200 },
    { show: { k: 'catch', kind: null, heard: "Tell her we're five minutes away, and that I'll bring the wine.", person: mia, step: null, guess: true } }, { rest: 1500 },
    { hold: false },
    { show: { k: 'catch', kind: 'tell', heard: "Tell her we're five minutes away, and that I'll bring the wine.", person: mia, step: 'writing' } }, { rest: 2000 },
    { show: { k: 'draft', id: 'gallery-five', person: mia, text: "We're five minutes away, I'll bring the wine.", state: 'waiting' } }, { rest: 3000 },
    { show: { k: 'gone', text: "We're five minutes away, I'll bring the wine.", why: 'dropped', person: mia } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // A question about the world, its answer, and the home card after it, which has no mark.
    { show: { k: 'catch', kind: 'ask', heard: 'Fidget, how far away is the moon?', person: null, step: 'thinking' } }, { rest: 2000 },
    { show: { k: 'answer', person: null, text: 'About 384,000 kilometres, on average.', source: null, done: true } }, { rest: 3500 },
    { show: { k: 'home', text: '', state: 'none' } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // The right label on every other network, on one page.
    ...NETWORKS.flatMap((p): Step[] => [
      { show: { k: 'catch', kind: 'ask', heard: `What did ${p.name.split(' ')[0]} say about Friday?`, person: p, step: 'reading' } }, { rest: 1500 },
    ]),
    { show: { k: 'dark' } }, { rest: 1500 },
    // How a tell can end: not sent for certain (with its pulse), can't write that, and a draft that waited too long.
    { show: { k: 'failed', person: mia, text: 'Running ten minutes late, sorry!', certain: true } }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'gone', text: 'Tell Jonas his band is the worst thing I have ever heard.', why: 'declined', person: jonas } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'gone', text: "I'll be there at seven.", why: 'expired', person: mia } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // A draft put away for a question, whose time ran out before the answer had had its own.
    { show: { k: 'gone', text: "I'll be there at seven.", why: 'lapsed', person: mia } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // A long message with its gist, leaving.
    { show: { k: 'incoming', person: sophia, message: theirs('Sophia Lind', 0, VENUE_CALLED), gist: 'She needs the headcount by noon tomorrow to keep Saturday.', leaving: true } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // The home card with nothing coming, hold to talk only, then off the record, and the menu back as it was.
    { menu: 2 },
    { show: { k: 'home', text: '', state: 'none' } }, { rest: 3000 },
    { menu: 1 }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { menu: 1 }, { menu: 2 }, { rest: 1500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // What the second round left unfilmed. A send stopped in its window, over its draft already shown, as in use.
    { show: { k: 'draft', id: 'gallery-stop', person: mia, text: 'Running ten minutes late, sorry!', state: 'waiting' } }, { rest: 3000 },
    { show: { k: 'draft', id: 'gallery-stop', person: mia, text: 'Running ten minutes late, sorry!', state: 'window' } }, { rest: 1500 },
    { show: { k: 'draft', id: 'gallery-stop', person: mia, text: 'Running ten minutes late, sorry!', state: 'stopped' } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // A thread of four around a long message, which keeps what fits above y 212, and four short ones whose time cannot be read, which all fit.
    { show: { k: 'source', person: sophia, text: 'They want the stage on the east wall.', source: busy } }, { rest: 4000 },
    { show: { k: 'source', person: jonas, text: 'By the north gate at ten.', source: four } }, { rest: 4000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // Can't write that, straight from its catch.
    { show: { k: 'catch', kind: 'tell', heard: 'Tell Jonas his band is the worst thing I have ever heard.', person: jonas, step: 'writing' } }, { rest: 2000 },
    { show: { k: 'gone', text: 'Tell Jonas his band is the worst thing I have ever heard.', why: 'declined', person: jonas } }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // A whisper: typed as its words come, whole, and kept with a tap; then one about a message, whose question is cut to
    // its line, hushed with a swipe.
    { show: { k: 'whisper', asked: SKY, text: 'Sunlight scatters', state: 'writing' } }, { rest: 1200 },
    { show: { k: 'whisper', asked: SKY, text: SKY_SAID, state: 'writing' } }, { rest: 2500 },
    { show: { k: 'whisper', asked: SKY, text: SKY_SAID, state: 'whole' } }, { rest: 3500 },
    { show: { k: 'answer', person: null, source: null, done: true, text: SKY_SAID } }, { rest: 4000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'whisper', asked: MEET_ASKED, text: 'By the station clock, at 17:40.', state: 'whole' } }, { rest: 3500 },
    { show: { k: 'whisper', asked: MEET_ASKED, text: 'By the station clock, at 17:40.', state: 'hushed' } }, { rest: 1500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // A promise heard: typed as it is written, whole with when it comes back, and forgotten with a swipe; one with no time,
    // one an hour away, the longest he writes, and one he was asked to remember.
    { show: heard('Send Leo', 'writing', null) }, { rest: 600 },
    { show: heard('Send Leo the deck', 'writing', null) }, { rest: 800 },
    { show: heard(DECK, 'writing', null) }, { rest: 1500 },
    { show: heard(DECK, 'whole', ahead(24 * 60)) }, { rest: 4000 },
    { show: heard(DECK, 'forgotten', ahead(24 * 60)) }, { rest: 1500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: heard('Jonas pays you back.', 'whole', null, false, "I'll pay you back, don't worry.") }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: heard('Call Leo back.', 'whole', ahead(60), false, "Let me check and I'll call you back in an hour.") }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: heard('Send Sophia the signed contract and the floor plan.', 'whole', ahead(20 * 24 * 60), false, "I'll get you the signed contract and the floor plan, promise.") }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: heard('Call mum', 'writing', null, true, 'Fidget, remind me to call mum on Saturday.') }, { rest: 800 },
    { show: heard('Call mum.', 'whole', ahead(3 * 24 * 60), true, 'Fidget, remind me to call mum on Saturday.') }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // A promise that is due, under each title: the wearer's, ticked off; a friend's in a message, with a nudge, leaving;
    // the wearer's in a message to nobody named, put off; one owed by nobody named; and one to remember.
    { show: { k: 'due', pledge: owed({}), asked: false, state: 'up' } }, { rest: 4000 },
    { show: { k: 'due', pledge: owed({}), asked: false, state: 'done' } }, { rest: 1500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'due', pledge: owed({ text: 'Leo pays you back the 20 € today.', mine: false, person: NETWORKS[0], from: 'message', at: ago(5 * 60) }), asked: false, state: 'up' } }, { rest: 4000 },
    { show: { k: 'due', pledge: owed({ text: 'Leo pays you back the 20 € today.', mine: false, person: NETWORKS[0], from: 'message', at: ago(5 * 60) }), asked: false, state: 'up', leaving: true } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'due', pledge: owed({ text: 'Send the photos tonight.', name: null, from: 'sent', at: ago(3 * 60) }), asked: false, state: 'up' } }, { rest: 3500 },
    { show: { k: 'due', pledge: owed({ text: 'Send the photos tonight.', name: null, from: 'sent', at: ago(3 * 60) }), asked: false, state: 'later' } }, { rest: 1500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'due', pledge: owed({ text: 'They send you the address.', mine: false, name: null, at: ago(50) }), asked: false, state: 'up' } }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'due', pledge: owed({ text: 'Call mum.', name: null, at: ago(3 * 24 * 60) }), asked: true, state: 'up' } }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    ...replies(),
    ...reads(),
  ];
}

/**
 * A draft that answers a message: "Reply to Mia." caught, her message coming above it when the server says which one it
 * answers (the one page), his suggestion typed under it, waiting, changed by the wearer, in its window, sending and sent;
 * then a long message of Sophia's under which a short reply leaves her card two lines and one as long as the lens takes
 * leaves it one; and a reply dropped.
 */
function replies(): Step[] {
  const onWay = theirs('Mia Korhonen', 4, ON_YOUR_WAY);
  const reply = { chat: mia.chat, message: onWay };
  const venue = theirs('Sophia Lind', 12, VENUE_CALLED);
  const draft = (text: string, state: Extract<Card, { k: 'draft' }>['state'], over: Partial<Extract<Card, { k: 'draft' }>> = {}): Card =>
    ({ k: 'draft', id: state === 'writing' ? null : 'gallery-reply', person: mia, text, state, answers: onWay, ...over });
  const typed = (text: string) => 22 * text.length + 3000;   // its letters at 22 ms each, its line and its hint
  return [
    { show: { k: 'catch', kind: 'tell', heard: 'Reply to Mia.', person: mia, step: null } }, { rest: 1500 },
    { show: { k: 'catch', kind: 'tell', heard: 'Reply to Mia.', person: mia, step: 'writing', reply } }, { rest: 2500 },
    { show: draft('Stuck in traffic,', 'writing') }, { rest: 600 },
    { show: draft(SUGGESTION, 'writing') }, { rest: typed(SUGGESTION) },
    { show: draft(SUGGESTION, 'waiting', { suggested: true }) }, { rest: 4000 },
    // "Add that she should order for me.": the catch keeps her message, and the changed draft is the wearer's own
    { show: { k: 'catch', kind: 'tell', heard: 'Add that she should order for me.', person: mia, step: 'writing', reply } }, { rest: 2000 },
    { show: draft(CHANGED, 'writing') }, { rest: typed(CHANGED) },
    { show: draft(CHANGED, 'waiting') }, { rest: 4000 },
    { show: draft(CHANGED, 'window') }, { rest: 2000 },
    { show: draft(CHANGED, 'sending') }, { rest: 1500 },
    { show: { k: 'sent', person: mia, text: CHANGED, at: ago(0), sample: true, count: 0, answers: onWay } }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'catch', kind: 'tell', heard: 'Reply to Sophia.', person: sophia, step: 'writing', reply: { chat: sophia.chat, message: venue } } }, { rest: 2500 },
    { show: draft(NOON, 'writing', { person: sophia, answers: venue }) }, { rest: typed(NOON) },
    { show: draft(NOON, 'waiting', { person: sophia, answers: venue, suggested: true }) }, { rest: 4000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'catch', kind: 'tell', heard: 'Tell her yes to all of it.', person: sophia, step: 'writing', reply: { chat: sophia.chat, message: venue } } }, { rest: 2500 },
    { show: draft(HEADCOUNT, 'writing', { person: sophia, answers: venue }) }, { rest: typed(HEADCOUNT) },
    { show: draft(HEADCOUNT, 'waiting', { person: sophia, answers: venue }) }, { rest: 4000 },
    { show: { k: 'gone', text: HEADCOUNT, why: 'dropped', person: sophia, answers: venue } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
  ];
}

/**
 * Fidget reads the conversation: a reply asked for under two of her messages, and under three; a message he looks up in
 * someone else's chat, with where it came from, to sent; a question he looks up for; a draft that asks whether to send it or
 * drop it; a new message whose reply he has ready, turning into the reply look on its own card, to sent; one he looks up,
 * with where it came from, asking; a new message laid out for a reply, leaving; one of three lines, which its reply keeps;
 * and a draft whose facts came from two people.
 */
function reads(): Step[] {
  const leo: Person = { name: 'Leo Salminen', network: 'discord', chat: 'gallery-leo', others: 0 };
  const coat = theirs('Mia Korhonen', 60, "I'm wearing the yellow coat, you can't miss me");
  const buns = theirs('Mia Korhonen', 40, 'They have cinnamon buns today');
  const onWay = theirs('Mia Korhonen', 12, ON_YOUR_WAY);
  const table = theirs('Mia Korhonen', 0, 'I got us the table by the window.');
  const leoAsks = theirs('Leo Salminen', 0, 'Where are you meeting Jonas before the match?');
  const harbour = theirs('Mia Korhonen', 0, 'I got us the table by the window, the one that looks out over the harbour, and they are holding it for us until seven.');
  const train: Used = { from: 'Sophia Lind', network: 'telegram', at: thisMorning(), text: 'My train gets in tomorrow at 16:42, platform 3' };
  const clock: Used = { from: 'Jonas Berg', network: 'telegram', at: ago(18 * 60), text: 'Meet by the station clock at 17:40' };
  const game: Used = { from: 'Leo Salminen', network: 'discord', at: ago(4 * 24 * 60), text: 'Game night moved to Sunday, my place at six' };
  const typed = (text: string) => 22 * text.length + 3000;
  const draft = (person: Person, text: string, state: Extract<Card, { k: 'draft' }>['state'], over: Partial<Extract<Card, { k: 'draft' }>> = {}): Card =>
    ({ k: 'draft', id: state === 'writing' ? null : 'gallery-reads', person, text, state, ...over });
  const READY = "Stuck in traffic, twenty minutes at least. Order for me?";
  const BOTH = 'On my way, twenty minutes. Save me a cinnamon bun!';
  const SOPHIA = "Sophia's train gets in tomorrow at 16:42, platform 3.";
  const CLOCK = 'By the station clock at 17:40.';
  const GAME = "Game night is Sunday at six at Leo's, and Sophia gets in tomorrow at 16:42.";
  const arrived = { answers: table, tall: true as const, suggested: true as const, arrived: true as const };
  const asked = { answers: leoAsks, tall: true as const, suggested: true as const, arrived: true as const };
  return [
    // a reply asked for, under two of her messages, then under three (the newest three, one line each)
    { show: { k: 'catch', kind: 'tell', heard: 'Reply to Mia.', person: mia, step: 'writing', reply: { chat: mia.chat, message: table, more: [onWay] } } }, { rest: 2000 },
    { show: draft(mia, READY, 'writing', { answers: table, more: [onWay] }) }, { rest: typed(READY) },
    { show: draft(mia, READY, 'waiting', { answers: table, more: [onWay], suggested: true }) }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: draft(mia, BOTH, 'writing', { answers: onWay, more: [coat, buns] }) }, { rest: typed(BOTH) },
    { show: draft(mia, BOTH, 'waiting', { answers: onWay, more: [coat, buns], suggested: true }) }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // a message he looks up in Sophia's chat: the catch says so, and the draft says where its time came from, to sent
    { show: { k: 'catch', kind: 'tell', heard: "Tell Mia when Sophia's train gets in.", person: mia, step: 'looking', looking: 'Sophia Lind' } }, { rest: 2500 },
    { show: draft(mia, SOPHIA, 'writing') }, { rest: typed(SOPHIA) },
    { show: draft(mia, SOPHIA, 'waiting', { uses: [train] }) }, { rest: 3500 },
    { show: draft(mia, SOPHIA, 'window', { uses: [train] }) }, { rest: 2000 },
    { show: { k: 'sent', person: mia, text: SOPHIA, at: ago(0), sample: true, count: 0, uses: [train] } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // a question he looks up in Leo's chat, before he knows whose it is
    { show: { k: 'catch', kind: 'ask', heard: "Is game night at Leo's still on for Sunday?", person: null, step: 'looking', looking: 'Leo Salminen' } }, { rest: 2500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // a line that may mean send as well as drop: the draft asks
    { show: draft(mia, 'Running ten minutes late, sorry!', 'waiting') }, { rest: 2500 },
    { show: draft(mia, 'Running ten minutes late, sorry!', 'waiting', { unsure: true }) }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // a new message with its reply ready: its card turns into the reply look with no page, and a tap sends it
    { show: { k: 'incoming', person: mia, message: table, gist: null, suggest: true } }, { rest: 2500 },
    { show: draft(mia, '', 'writing', arrived) }, { rest: 500 },
    { show: draft(mia, READY, 'writing', arrived) }, { rest: typed(READY) },
    { show: draft(mia, READY, 'waiting', arrived) }, { rest: 4000 },
    { show: draft(mia, READY, 'window', arrived) }, { rest: 2000 },
    { show: draft(mia, READY, 'sending', arrived) }, { rest: 1200 },
    { show: { k: 'sent', person: mia, text: READY, at: ago(0), sample: true, count: 0, answers: table, tall: true } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // a new message whose reply he looks up in Jonas's chat: whose chat, then his words, where they came from, and a question
    { show: { k: 'incoming', person: leo, message: leoAsks, gist: null, suggest: true } }, { rest: 2000 },
    { show: { k: 'incoming', person: leo, message: leoAsks, gist: null, suggest: true, looking: 'Jonas Berg' } }, { rest: 2500 },
    { show: draft(leo, '', 'writing', { ...asked, looking: 'Jonas Berg' }) }, { rest: 1800 },
    { show: draft(leo, CLOCK, 'writing', asked) }, { rest: typed(CLOCK) },
    { show: draft(leo, CLOCK, 'waiting', { ...asked, uses: [clock] }) }, { rest: 4000 },
    { show: draft(leo, CLOCK, 'waiting', { ...asked, uses: [clock], unsure: true }) }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // a new message laid out for a reply, leaving; and one of three lines, which the reply under it keeps
    { show: { k: 'incoming', person: mia, message: table, gist: null, suggest: true, leaving: true } }, { rest: 2500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'incoming', person: mia, message: harbour, gist: null, suggest: true } }, { rest: 2500 },
    { show: draft(mia, 'Perfect, twenty minutes!', 'writing', { ...arrived, answers: harbour }) }, { rest: typed('Perfect, twenty minutes!') },
    { show: draft(mia, 'Perfect, twenty minutes!', 'waiting', { ...arrived, answers: harbour }) }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    // a draft whose facts came from two people
    { show: draft(jonas, GAME, 'writing') }, { rest: typed(GAME) },
    { show: draft(jonas, GAME, 'waiting', { uses: [game, train] }) }, { rest: 4000 },
    { show: { k: 'dark' } }, { rest: 1500 },
  ];
}

/**
 * "Was that you?": over a message written from a line that did not sound like the wearer, over his draft for a send, a drop and a
 * change by voice, and on a card of its own, as a tap on the dark lens brings it up, for a line in another voice that sounds like his,
 * for a drop and for going off the record.
 */
function whose(): Step[] {
  const LATE = 'Running ten minutes late, sorry!';
  const draft = (over: Partial<Extract<Card, { k: 'draft' }>> = {}): Card =>
    ({ k: 'draft', id: 'gallery-whose', person: mia, text: LATE, state: 'waiting', ...over });
  const own = (heard: string, does: Extract<Card, { k: 'whose' }>['does']): Card => ({ k: 'whose', id: 'gallery-q', heard, does, under: { k: 'dark' } });
  return [
    { show: draft() }, { rest: 2000 },
    ...(['write', 'send', 'drop', 'change'] as const).flatMap((does): Step[] => [{ show: draft({ whose: { id: `gallery-${does}`, does } }) }, { rest: 3500 }]),
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: own("Tell Mia I'm ten minutes late.", 'write') }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: own('Scratch that.', 'drop') }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: own('Go off the record.', 'stop') }, { rest: 3500 },
    { show: { k: 'dark' } }, { rest: 1500 },
  ];
}

/** The reading for his voice: the text with its words brightening as they are read, in the tour and from the phone; then heard, and not. */
function teaching(): Step[] {
  const reading = (read: number, skip = false): Card => ({ k: 'reading', read, state: 'reading', ...(skip ? { skip: true as const } : {}) });
  return [
    ...[0, 3, 7, 9, 13, 16, 18, 22].flatMap((read): Step[] => [{ show: reading(read, true) }, { rest: 900 }]),
    { show: { k: 'reading', read: READ_WORDS.length, state: 'done' } }, { rest: 3000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: reading(0) }, { rest: 2000 }, { show: reading(9) }, { rest: 2000 },
    { show: { k: 'reading', read: 0, state: 'missed', again: true } }, { rest: 3500 },
    { show: { k: 'reading', read: 0, state: 'missed' } }, { rest: 2500 },
    { show: { k: 'dark' } }, { rest: 1500 },
  ];
}

/** He remembers: an answer from a note he kept, about someone and about nobody, with when it was heard under it. */
function remembering(): Step[] {
  const leo: Person = { name: 'Leo Salminen', network: 'discord', chat: 'gallery-leo', others: 0 };
  return [
    { show: { k: 'answer', person: leo, text: 'Tomorrow, Saturday 28 November.', source: null, done: true, heard: ago(26 * 60) } }, { rest: 4000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'answer', person: null, text: 'A board game, for Leo.', source: null, done: true, heard: ago(24 * 60 + 5) } }, { rest: 4000 },
    { show: { k: 'dark' } }, { rest: 1500 },
  ];
}

/** He knows who is talking: answers from notes said by someone he knows by voice, by the wearer himself, and by a voice he did not know. */
function knowing(): Step[] {
  const leo: Person = { name: 'Leo Salminen', network: 'discord', chat: 'gallery-leo', others: 0 };
  return [
    { show: { k: 'answer', person: leo, text: 'Monday, 14 December.', source: null, done: true, heard: ago(2 * 24 * 60 - 20), by: 'Leo' } }, { rest: 4000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'answer', person: null, text: 'A board game, for Leo.', source: null, done: true, heard: ago(24 * 60 + 5), yours: true } }, { rest: 4000 },
    { show: { k: 'dark' } }, { rest: 1500 },
    { show: { k: 'answer', person: null, text: 'Someone at dinner is allergic to nuts.', source: null, done: true, heard: ago(26 * 60) } }, { rest: 4000 },
    { show: { k: 'dark' } }, { rest: 1500 },
  ];
}

/** Parts of the gallery played alone (?gallery=<name>), to look at one build's cards without the rest. */
export const GALLERY_PARTS: Record<string, () => Step[]> = { reads, whose, remembers: remembering, knows: knowing, teach: teaching };

// The tour, from the first phone screen to the dark lens. The phone part can only be walked with the phone's buttons;
// on the glasses `tour` does every step as a wearer would, by gesture and typed line (the last one overheard, so it is
// whispered), `tour-phone` only with the phone's buttons, and `tour-idle` does nothing at all once the glasses part has
// begun, so the help of each step carries it to the end. Both of those wait in G12 for its whisper, so a pass proves
// that the step which teaches it whispers for a judge with no microphone.
const at = (step: string): Step => ({ step });
const press = (button: 'act' | 'second' | 'end' = 'act'): Step => ({ phone: button });
const READ_MS = 1800;   // a phone screen, read before its button
const phonePart: Step[] = ['P0', 'P1', 'P1b', 'P2', 'P3', 'P3b', 'P4'].flatMap((p): Step[] => [at(p), { rest: READ_MS }, press()]);
// G4b, the reading for his voice, needs a voice: `tour` swipes it away and `tour-phone` presses Skip; `tour-idle` lets its help skip it.
const tourWalk: Step[] = [
  ...phonePart, at('P5'), { rest: READ_MS },
  at('G1'), { rest: 1500 }, { tap: true }, at('G2'), at('G3'), { rest: 5000 }, { tap: true }, at('G4'), at('G4b'), { rest: 2500 }, { swipe: true },
  at('G5'), { rest: 2500 },
  { say: "Tell Mia I'm ten minutes late." }, at('G6'), { until: 'draft' }, { rest: 2500 }, { tap: true }, { until: 'sent' }, at('G7'),
  at('G8'), { rest: 3000 }, { say: FOR_ME.G8 }, at('G8b'), { until: 'draft' }, { rest: 2000 }, { tap: true }, { until: 'sent' },
  at('G9'), { rest: 2500 }, { say: 'What did Sophia say about the venue?' }, at('G10'), { rest: 3000 }, { tap: true }, at('G11'), { rest: 3000 }, { tap: true },
  at('G12'), { rest: 2500 }, { say: 'How far away is the moon?', heard: true, who: 'self' }, { until: 'whisper' }, at('G14'), at('off'),
];
const tourPhone: Step[] = [
  ...phonePart, at('P5'), at('G1'), { rest: READ_MS }, press(),
  at('G2'), at('G3'), { rest: 5000 }, press(), at('G4'), at('G4b'), { rest: 2500 }, press(), at('G5'), { rest: 2500 }, press(), at('G6'), { rest: 3000 }, press(), at('G7'),
  at('G8'), { rest: 3000 }, press(), at('G8b'), { rest: 3000 }, press(), at('G9'), { rest: 2500 }, press(), at('G10'), { rest: 3000 }, press(),
  at('G11'), at('G12'), { rest: 2500 }, press(), { until: 'whisper' }, at('G14'), at('off'), { rest: 1500 }, press(),
];
const tourIdle: Step[] = [
  ...phonePart, at('P5'), at('G1'), { rest: READ_MS }, press(),
  ...['G2', 'G3', 'G4', 'G4b', 'G5', 'G6', 'G7', 'G8', 'G8b', 'G9', 'G10', 'G11', 'G12'].map(at), { until: 'whisper' }, at('G14'), at('off'),
];

// He reads the ready text from the phone's button, in the wearer's voice, and the lens says it knows his voice.
const teach: Step[] = [
  { read: true }, { rest: 1000 }, { speak: 'teach-read', says: { who: 'You', words: READ_TEXT } }, { until: 'reading', ms: 15_000 }, { rest: 3000 },
];

export const SCRIPTS: Record<string, Step[]> = {
  tour: tourWalk,
  'tour-phone': tourPhone,
  'tour-idle': tourIdle,
  // The sample inbox, and the owner's shot list.
  shots: [
    { say: "Tell Mia I'm ten minutes late." }, { until: 'draft' }, { rest: 2500 }, { tap: true }, { until: 'sent' }, { rest: 3500 },
    { say: 'What did Sophia say about the venue?' }, { until: 'answer' }, { rest: 3000 },
    { say: "Tell her I'll be there at seven." }, { until: 'draft' }, { rest: 2000 }, { swipe: true }, { until: 'gone' }, { rest: 3000 },
    { say: 'Where did Jonas say to meet?' }, { until: 'answer' }, { rest: 2500 }, { tap: true }, { until: 'source' }, { rest: 3000 },
  ],
  twenty: twenty(),
  voice: voice(),
  incoming,
  today,
  anything,
  voices,
  promises,
  reply,
  arrives,
  away,
  remembers,
  knows,
  table,
  teach,
  gallery: gallery(),
};

// ---- waiting by the clock

function pause(clock: Clock, ms: number): Promise<void> {
  return new Promise((resolve) => clock.after(ms, resolve));
}

/** Resolves true once `ok()` holds, or false when `ms` have passed without it. */
function waitFor(clock: Clock, ok: () => boolean, ms: number): Promise<boolean> {
  const end = clock.now() + ms;
  return new Promise((resolve) => {
    const check = (): void => {
      if (ok()) resolve(true);
      else if (clock.now() >= end) resolve(false);
      else clock.after(Math.min(POLL_MS, end - clock.now()), check);
    };
    check();
  });
}

/**
 * Whether the card an until waits for is up: a new card of that kind, and a draft, an answer or the home card only once it is
 * complete (an answer with its source, or done with none; the home card with its answer, or with none coming) and shown.
 */
function counts(k: Card['k'], c: ScriptHost, before: Card): boolean {
  const card = c.card();
  if (card === before || card.k !== k) return false;
  if (card.k === 'draft') return card.state === 'waiting' && c.settled();
  if (card.k === 'answer') return (card.source !== null || card.done === true) && c.settled();
  if (card.k === 'home') return (card.state === 'done' || card.state === 'none') && c.settled();
  if (card.k === 'whisper' || card.k === 'pledge') return card.state === 'whole' && c.settled();
  if (card.k === 'due') return card.state === 'up' && c.settled();
  if (card.k === 'reading') return card.state === 'done' && c.settled();   // the reading heard to the end
  return true;
}

/** Resolves true when the lens stays dark for `ms`, or false at the first moment it is not. */
function staysDark(clock: Clock, c: ScriptHost, ms: number): Promise<boolean> {
  return waitFor(clock, () => c.card().k !== 'dark', ms).then((lit) => !lit);
}

/** Resolves true once `ok` holds while the lens stayed dark; false at the first moment the lens is not dark, or when `ms` is over. */
function darkUntil(clock: Clock, c: ScriptHost, ok: () => boolean, ms: number): Promise<boolean> {
  let lit = false;
  return waitFor(clock, () => {
    lit = c.card().k !== 'dark';
    return lit || ok();
  }, ms).then((done) => done && !lit);
}

/** The input a step gives as the script, or null for a step that is not input. */
function inputOf(step: Step): Input | null {
  if ('tap' in step) return { t: 'tap' };
  if ('swipe' in step) return { t: 'down' };
  if ('up' in step) return { t: 'up' };
  if ('hold' in step) return { t: 'hold', on: step.hold };
  if ('menu' in step) return { t: 'menu', id: step.menu };
  return null;
}

// ---- playing

/** Plays one script. Logs `fidget:script done <name>`, or `fidget:script failed <name> <step>` with the step counted from 1. */
export async function runScript(steps: Step[], c: ScriptHost, clock: Clock, log: (line: string) => void, name = '', zone?: string): Promise<boolean> {
  const named = (what: string, ...rest: (string | number)[]) => ['fidget:script', what, ...(name ? [name] : []), ...rest].join(' ');
  const untils = steps.flatMap((s) => ('until' in s ? [s.until] : []));
  log(named('start', untils.length > 0 ? untils.join(',') : '-'));

  let before = c.card();   // the card that was up when the latest sentence began or the latest input went in; an until never counts it
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const input = inputOf(step);
    let ok = true;
    if (input !== null) {
      before = c.card();
      c.input(input, 'script');
    } else if ('say' in step) {
      before = c.card();
      if (step.heard === true) {
        c.say(step.say, step.who ?? 'self');
        log(named('heard', i + 1, step.who ?? 'self'));
      } else {
        c.say(step.say);
      }
    } else if ('dark' in step) {
      ok = await staysDark(clock, c, step.dark);
    } else if ('speak' in step) {
      before = c.card();
      if (step.says !== undefined) c.caption?.(step.says);
      ok = await c.speak(step.speak, step.who).then(() => true, () => false);
    } else if ('until' in step) {
      const mark = before;
      ok = await waitFor(clock, () => counts(step.until, c, mark), step.ms ?? UNTIL_MS);
    } else if ('show' in step) {
      if (c.show === undefined) ok = false;
      else c.show(step.show);
    } else if ('pick' in step) {
      if (c.pick === undefined) ok = false;
      else c.pick(step.pick);
    } else if ('step' in step) {
      const where = c.tour;
      if (where === undefined) ok = false;
      else ok = await waitFor(clock, () => {
        const t = where();
        return t.lens === step.step || t.phone === step.step;
      }, UNTIL_MS);
    } else if ('phone' in step) {
      if (c.press === undefined) ok = false;
      else c.press(step.phone);
    } else if ('later' in step) {
      if (c.later === undefined) ok = false;
      else c.later(step.later);
    } else if ('travel' in step) {
      if (c.travel === undefined || zone === undefined) ok = false;
      else {
        c.travel(untilNext(clock.now(), zone, step.travel.day, step.travel.time));
        c.caption?.({ when: `${step.travel.day}, ${step.travel.time}` });
      }
    } else if ('knows' in step) {
      const voices = c.voices;
      if (voices === undefined) ok = false;
      else ok = await darkUntil(clock, c, () => voices().includes(step.knows), step.ms ?? LEARNED_MS);
    } else if ('teach' in step) {
      if (c.teach === undefined) ok = false;
      else {
        if (step.says) c.caption?.(step.says);
        ok = await c.teach(step.teach).then(() => true, () => false);
      }
    } else if ('held' in step) {
      const held = c.held;
      if (held === undefined) ok = false;
      else ok = await darkUntil(clock, c, () => held() >= step.held, step.ms ?? LEARNED_MS);
    } else if ('noted' in step) {
      const notes = c.notes;
      if (notes === undefined) ok = false;
      else ok = await darkUntil(clock, c, () => notes() >= step.noted, step.ms ?? LEARNED_MS);
    } else if ('read' in step) {
      ok = c.read?.() ?? false;
    } else if ('rest' in step) {
      await pause(clock, step.rest);
    }
    if (!ok) {
      log(named('failed', i + 1));
      c.caption?.({ failed: true });
      return false;
    }
  }
  log(named('done'));
  return true;
}

/** Plays scripts one after another, once the server is ready, each after 2 seconds of a dark lens on the record. */
export async function playScripts(names: string[], c: ScriptsHost, clock: Clock, log: (line: string) => void, scripts: Record<string, Step[]> = SCRIPTS, zone?: string): Promise<void> {
  const ready = await waitFor(clock, () => c.ready(), UNTIL_MS);
  let toured = false;   // the page starts the tour for the first tour script; each one after it starts it again
  for (const name of names) {
    const steps = Object.hasOwn(scripts, name) ? scripts[name] : undefined;
    if (!ready || steps === undefined) {
      log(`fidget:script failed ${name} 0`);
      c.caption?.({ failed: true });
      continue;
    }
    if (c.record()) c.setRecord(false);
    // The tour's own card is the tour waiting: the lens is free for a script, as when it is dark. Under the splash the card
    // is dark too, but the lens is the splash's and a hold would not be taken, so the splash must be over first.
    await waitFor(clock, () => (c.card().k === 'dark' || c.card().k === 'tour') && c.tour?.().lens !== 'G0', DARK_MS);
    await pause(clock, GAP_MS);
    if (name.startsWith('tour')) {
      if (toured) await c.fresh?.();
      toured = true;
    }
    await runScript(steps, c, clock, log, name, zone);
  }
  log('fidget:scripts over');
}

// ---- a spoken sentence

/** The samples of a WAV: its data chunk, found by walking the chunks (macOS's say writes JUNK and FLLR ones); otherwise all after a 44-byte header. */
const CLIP_BYTES = 8 * 32_000;   // a teach step's clip: eight seconds of 16 kHz 16-bit mono at most

/** A recording's sound as the clip a teach step gives the session: its first eight seconds at most, as base64. */
export function clipOf(pcm: Uint8Array): string {
  const kept = pcm.subarray(0, Math.min(pcm.length, CLIP_BYTES) & ~1);
  let raw = '';
  for (let i = 0; i < kept.length; i += 0x8000) raw += String.fromCharCode(...kept.subarray(i, i + 0x8000));
  return btoa(raw);
}

export function pcmOf(wav: Uint8Array): Uint8Array {
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  const id = (at: number) => String.fromCharCode(...wav.subarray(at, at + 4));
  if (wav.length >= 12 && id(0) === 'RIFF' && id(8) === 'WAVE') {
    for (let at = 12; at + 8 <= wav.length; ) {
      const size = view.getUint32(at + 4, true);
      const body = at + 8;
      if (id(at) === 'data') return wav.subarray(body, Math.min(body + size, wav.length));
      at = body + size + (size % 2);
    }
  }
  return wav.subarray(Math.min(WAV_HEADER, wav.length));
}

/** Feeds the samples as frames of 3,200 bytes every 100 ms, then 1.5 seconds of silence. Each frame is due by the clock, so a late timer catches up. */
export async function speak(pcm: Uint8Array, feed: (frame: Uint8Array) => void, clock: Clock): Promise<void> {
  const frames: Uint8Array[] = [];
  for (let at = 0; at < pcm.length; at += SPEAK_FRAME_BYTES) frames.push(pcm.slice(at, at + SPEAK_FRAME_BYTES));
  for (let ms = 0; ms < SPEAK_TAIL_MS; ms += SPEAK_FRAME_MS) frames.push(new Uint8Array(SPEAK_FRAME_BYTES));
  const start = clock.now();
  for (let i = 0; i < frames.length; i++) {
    const wait = start + i * SPEAK_FRAME_MS - clock.now();
    if (wait > 0) await pause(clock, wait);
    feed(frames[i]);
  }
}
