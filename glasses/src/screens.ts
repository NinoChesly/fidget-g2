// Every card as a screen: its exact words, their brightness, and how Fidget moves on it.

import { READ_TEXT, type Bubble, type Does, type Person, type Source } from '@fidget/shared';
import { MENU } from './types';
import type { Card, Chat, ChatCard, ErrorKind, Level, Line, Mark, Motion, PoseName, Screen, Used } from './types';
import { calledBy, clock, dueWhen, firstName, networkName, when } from './words';

export interface At { now: Date; zone: string; listen: 'always' | 'hold'; record: boolean }   // record: off the record

const MARK_ROOM = '      ';   // six spaces are as wide as a 20 px mark and its two spaces
const CORNER = '└  ';
const DOT = '  ·  ';
const TYPED = 22;   // ms a letter, for what Fidget writes
const BRIGHT_BORDER = 15;   // the source message's card
const DIM_BORDER = 3;       // the other cards: grey 157 on the simulator, the owner's cards at rest, under their own level 2 and level 1 words
const SOURCE_LINES = 3;
const GIST_LINES = 2;   // a long message's card, under its gist
const NOTHING_TO_SHOW = 'Nothing to show right now.';
// A waiting draft: a tap, or the wearer telling him to send it in any words, starts its two seconds. It fits the hint's box by the lens's measure (321 of 356 px).
const SEND_HINT = 'tap or tell me to send  ·  swipe: drop it';
// The same with another chat on offer, where up goes to it and only down drops the draft (319 of 356 px).
const SEND_HINT_OTHERS = 'tap or tell me to send  ·  down: drop it';
const SUGGESTED_FROM = 'My suggestion.';
const SUGGESTED = `${SUGGESTED_FROM} Not sent yet.`;
// The wearer said something about the waiting draft that may mean send as well as drop: the lens asks, and a tap or a swipe answers.
const UNSURE = 'Send it, or drop it?';
const UNSURE_HINT = `tap: send${DOT}swipe: drop it`;
// A line that may not be the wearer's: the lens asks, and only a tap says yes. Over a draft, the hint says what a yes lets happen.
const WHOSE = 'Was that you?';
const WHOSE_HINT: Record<Does, string> = {
  write: `tap: yes${DOT}swipe: no`,
  change: `tap: yes, change it${DOT}swipe: no`,
  send: `tap: yes, send it${DOT}swipe: no`,
  drop: `tap: yes, drop it${DOT}swipe: no`,
  stop: `tap: yes${DOT}swipe: no`,
};
// On a card of its own, under the line heard: what only the wearer may have done. A corner line, so with no full stop.
const ONLY_FOR_YOU: Record<Does, string> = {
  write: 'I only write for you',
  change: 'I only change it for you',
  send: 'I only send for you',
  drop: 'I only drop it for you',
  stop: 'I only stop listening for you',
};
const ABOVE_LEVEL: Level = 2;   // their message above a draft: a card at rest, as the chat look's other cards
const FROM_ROOM = 360;          // the line that says where a draft's facts came from never reaches Fidget's corner (x 376)
const WROTE_FLASH = 2000;       // the line naming who wrote while a draft waits draws the eye once, this long, when it comes
const TALL = 3;                 // the lines a new message's card gives its message, which a reply typed under it keeps
const HUSHED = 'quiet for five minutes';                 // a whisper swiped away
const KEEP_HINT = 'tap: keep it';                        // a tap keeps the card up for its time to read again
const FORGOTTEN = 'forgotten';                           // a promise swiped away

/** What a card says, before it is laid out as lines. Lines left out are empty. */
interface Copy {
  title: string;
  titleLevel?: Level;
  mark: Mark;
  markLevel?: Level;
  right?: Line;
  words: string;
  wordsLevel: Level;
  pace: number;   // what Fidget writes is typed letter by letter; everything else shows whole
  under?: Line;
  step?: Line;
  hint?: string;
  chat?: Chat;
  lead?: Line;
  bars?: boolean;
  above?: AboveCopy;   // the messages of theirs the words answer
  stamp?: Line;        // a new message's time, right under its card while the words are empty
  whole?: true;        // it comes whole with a page of its own
  read?: number;       // the reading for his voice: the characters of the words read so far
}

/** The messages of theirs a card's words answer: the newest, the earlier ones oldest first, and how it is lit. */
interface AboveCopy { message: Bubble; more?: Bubble[]; tall?: true; level?: Level; border?: number }

const ERRORS: Record<ErrorKind, [title: string, words: string, under: string]> = {
  chesly_key: ['Not set up', "I can't read your messages.", 'Open Fidget on your phone.'],
  chesly_plan: ['Not set up', 'Your Chesly account needs an API plan.', 'Open Fidget on your phone.'],
  chesly_down: ['No answer', "Chesly isn't answering.", 'Say it again in a moment.'],
  send_limit: ['Too many', 'That account sent a lot this hour.', 'Try again later.'],
  speech: ["Can't hear", 'Hearing is down for a moment.', 'Say it again in a moment.'],
  engine: ['Sorry', 'That one got away from me.', 'Say it again.'],
  off: ['Paused', 'The sample inbox is resting.', 'Try again later.'],
  busy: ['Busy', 'Too many people here are trying Fidget.', 'It tries again by itself.'],
  resting: ['Paused', 'Fidget is resting.', 'It tries again in a few minutes.'],
  offline: ['No connection', 'Waiting for the network.', 'It comes back by itself.'],
};
/** The line under an error that came before any session started: nothing was asked, and the app tries again by itself. */
const STARTING_UNDER = 'Trying again.';

/** `{ above }` for a card that shows the messages its words answer (the newest, and earlier ones oldest first), or nothing. */
function answering(message: Bubble | undefined, more?: Bubble[], tall?: true): { above?: AboveCopy } {
  if (message === undefined) return {};
  return { above: { message, ...(more !== undefined && more.length > 0 ? { more } : {}), ...(tall === true ? { tall } : {}) } };
}

/** Whose messages he is looking in, as the line under a catch or a new message says it: `looking in Leo's messages…`. */
function lookingIn(name: string): string {
  const first = firstName(name);
  return `${CORNER}${first === '' ? 'looking in your other chats…' : `looking in ${first}'s messages…`}`;
}

/** A list as it is said: 'Leo', 'Leo and Sophia', 'Leo, Sophia and Mia'. */
function both(items: string[]): string {
  return items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/**
 * Where a draft's facts came from, as one corner line in the lens's grammar: `└  from Leo, Discord` for one person (with
 * each network their messages were on), `└  from Leo and Sophia` for more, whose networks would crowd Fidget's corner.
 */
function fromLine(uses: Used[] | undefined): Line {
  const people = new Map<string, string[]>();
  for (const u of uses ?? []) {
    const name = firstName(u.from);
    const nets = people.get(name) ?? [];
    const net = networkName(u.network);
    if (!nets.includes(net)) nets.push(net);
    people.set(name, nets);
  }
  if (people.size === 0) return line('', 0);
  const [[name, nets]] = [...people];
  const named = people.size === 1 ? `${name}, ${both(nets)}` : both([...people.keys()]);
  return { ...line(`${CORNER}from ${named}`, 1), room: FROM_ROOM };
}

/**
 * Who wrote while a draft waits, on its corner row: `└  Leo wrote`, `└  Leo and Sophia wrote`. With the line that says where its
 * facts came from, after it, `└  from Sophia, Telegram  ·  Leo wrote`, or alone when both do not fit by the lens's measure.
 * Cut at its start when it runs long, so who wrote stays.
 */
function wroteLine(uses: Used[] | undefined, wrote: Person[]): Line {
  const who = `${CORNER}${both(wrote.map((p) => firstName(p.name)))} wrote`;
  const from = fromLine(uses).text;
  const alone = { ...line(who, 2, WROTE_FLASH), room: FROM_ROOM, keep: CORNER.length };
  return from === '' ? alone : { ...alone, text: `${from}${DOT}${who.slice(CORNER.length)}`, or: who };
}

function line(text: string, level: Level, flash?: number): Line {
  const shown = text === '' ? { text, level: 0 as Level } : { text, level };
  return flash === undefined ? shown : { ...shown, flash };
}

/** Text from an inbox or a speech service, on one line of single spaces. */
function plain(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function net(person: Person): Line {
  return line(networkName(person.network), 1);
}

function from(source: Source, person: Person): string {
  return firstName(source.from) || firstName(person.name);
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function catchCopy(card: Extract<Card, { k: 'catch' }>): Copy {
  // A question about the world: Fidget answers it himself, so the card already wears his answer's title. A question
  // that has not said yet where it looks (no person, no step) stays Listening: it may turn out to be about the world.
  // Asked while his own card is up, it keeps his title and the bulb until it says where it looks.
  const thinking = card.kind === 'ask' && card.person === null && card.step === 'thinking';
  const world = thinking || (card.asked === true && card.kind !== 'tell' && card.person === null && card.step === null);
  const looking = card.kind === 'ask' && (card.person !== null || card.step !== null);
  const [title, mark]: [string, Mark] =
    world ? ['Fidget', 'bulb'] : card.kind === 'tell' ? ['Message', 'bubble'] : looking ? ['Looking', 'bulb'] : ['Listening', null];
  const p = card.person;
  let under = line('', 0);
  let step = line('', 0);
  if (world) {
    if (thinking) under = line(`${CORNER}thinking…`, 2);
  } else if (p === null) {
    if (card.step === 'finding') under = line(`${CORNER}finding them…`, 2);
    else if (card.step === 'looking') under = line(lookingIn(card.looking ?? ''), 2);
    else if (card.kind === 'ask' && card.step !== null) under = line(`${CORNER}looking through your chats…`, 2);
    if (card.step === 'writing') step = line(`${CORNER}writing it…`, 2);
  } else {
    under = line(`${CORNER}${calledBy(p)}, on ${networkName(p.network)}`, 1);
    if (card.step === 'looking') step = line(lookingIn(card.looking ?? ''), 2);
    // The title's row and the line above already name the network: this line says only what he does there.
    else if (card.step === 'reading') step = line(`${CORNER}reading the chat…`, 2);
    else if (card.step === 'further') step = line(`${CORNER}looking further back…`, 2);
    else if (card.step === 'writing') step = line(`${CORNER}writing it…`, 2);
  }
  const right = p === null ? '' : networkName(p.network);
  return { title, mark, right: line(right, 1, 300), words: card.heard, wordsLevel: 4, pace: 0, under, step, ...answering(card.reply?.message, card.reply?.more, card.reply?.tall) };
}

/**
 * The chat a message came from, as cards. When they do not all fit, the cards furthest from the
 * source message give way first, and of two as far, the one after it.
 */
function chatFor(s: Source, at: At): Chat {
  const held = s.hit >= 0 && s.hit < s.thread.length;
  const thread = held ? s.thread : [{ from: s.from, mine: s.mine, at: s.at, text: s.text }];
  const hit = held ? s.hit : 0;
  const away = (i: number) => Math.abs(i - hit) * 2 + (i > hit ? 1 : 0);
  const order = thread.map((_, i) => i).filter((i) => i !== hit).sort((a, b) => away(b) - away(a));
  const cards = thread.map((b, i): ChatCard => {
    const source = i === hit;
    return {
      text: plain(b.text), mine: b.mine, level: source ? 4 : 2, border: source ? BRIGHT_BORDER : DIM_BORDER,
      lines: source ? SOURCE_LINES : 1, keep: source ? thread.length : order.indexOf(i) + 1,
    };
  });
  // On a line of its own the time needs no 'on': 'Friday at 09:12', '3 November'.
  const said = when(s.at, at.now, at.zone).replace(/^on /u, '');
  return { cards, source: hit, time: line(capital(said), 1) };
}

function homeCopy(card: Extract<Card, { k: 'home' }>, at: At): Copy {
  const lead = at.record ? 'Off the record.' : at.listen === 'hold' ? 'Hold to talk.' : 'Listening.';
  // As on every card, the tap comes first; the widest fits the hint's box by the lens's measure (242 of 356 px).
  const hint = `tap: ${at.record ? 'listen again' : 'close'}${DOT}up: today`;
  const base = { title: 'Fidget', mark: null, lead: line(lead, 2), hint };
  switch (card.state) {
    case 'waiting':
      return { ...base, words: '', wordsLevel: 0, pace: 0, bars: true };
    case 'none':
      return { ...base, words: NOTHING_TO_SHOW, wordsLevel: 2, pace: 0 };
    default:
      return { ...base, words: card.text, wordsLevel: 4, pace: TYPED };
  }
}

/**
 * A new message as a card in the chat look: bright on three lines, or dim on two under its gist. A short one that a reply
 * he suggests may come under is laid out as the reply look's card (bright, on up to three lines, its time under it), so
 * the reply turns it into the reply look with text writes alone: no page, no blink.
 */
function incomingCopy(card: Extract<Card, { k: 'incoming' }>, at: At): Copy {
  const gist = card.gist === null ? '' : plain(card.gist);
  const lit = gist === '';
  const hint = `${at.listen === 'hold' ? 'hold to answer' : 'say your answer'}${DOT}swipe: later`;
  if (lit && card.suggest === true) {
    return {
      title: calledBy(card.person), mark: 'bubble', right: net(card.person), words: '', wordsLevel: 0, pace: 0, hint,
      above: { message: card.message, tall: true, level: 4, border: DIM_BORDER }, stamp: line(clock(card.message.at, at.zone), 1), whole: true,
      ...(card.looking === undefined ? {} : { under: line(lookingIn(card.looking), 2) }),
    };
  }
  const chat: Chat = {
    cards: [{ text: plain(card.message.text), mine: false, level: lit ? 4 : 2, border: lit ? BRIGHT_BORDER : DIM_BORDER, lines: lit ? SOURCE_LINES : GIST_LINES, keep: 1 }],
    source: 0,
    time: line(clock(card.message.at, at.zone), 1),
  };
  return {
    title: calledBy(card.person), mark: 'bubble', right: net(card.person), words: gist, wordsLevel: lit ? 0 : 4, pace: 0,
    // Only a held line is heard in hold to talk only. Off the record no new message comes (the server keeps it until then).
    hint, chat,
  };
}

/**
 * Where each swipe goes from the i-th of today's n exchanges: up to an older one, where there is one; down to a newer one,
 * or from the newest back to the home card. The tap comes first, as on every card. The widest fits the hint's box by the
 * lens's measure (316 of 356 px).
 */
function todayHint(i: number, n: number): string {
  const up = i > 1 ? `${DOT}up: older` : '';
  return `tap: close${up}${DOT}down: ${i < n ? 'newer' : 'back'}`;
}

/**
 * One exchange of today's trail as chat cards: what the wearer said on the right and dim, what came back on the left and
 * bright. The line a whisper answered, or a promise caught in the talk, may be a friend's: it stands above the card, dim,
 * in no one's bubble.
 */
function todayCopy(card: Extract<Card, { k: 'today' }>, at: At): Copy {
  const e = card.entry;
  if (e === null) return { title: 'Today', mark: null, words: 'Nothing yet today.', wordsLevel: 2, pace: 0, hint: 'tap: close' };
  const said = plain(e.said);
  const anyones = e.kind === 'whisper' || e.kind === 'pledge';
  const cards: ChatCard[] = [
    ...(said === '' || anyones ? [] : [{ text: said, mine: true, level: 2 as Level, border: DIM_BORDER, lines: 1, keep: 1 }]),
    { text: plain(e.text), mine: false, level: 4, border: BRIGHT_BORDER, lines: SOURCE_LINES, keep: 2 },
  ];
  return {
    title: 'Today', mark: null, right: line(`${card.i} of ${card.n}`, 1), words: anyones ? said : '', wordsLevel: anyones ? 2 : 0, pace: 0,
    hint: todayHint(card.i, card.n),
    chat: { cards, source: cards.length - 1, time: line(clock(e.at, at.zone), 1) },
  };
}

/** Their messages above a draft: the ones it answers, oldest first, then those that came after it was written, the newest last. */
function draftAbove(card: Extract<Card, { k: 'draft' }>): { above?: AboveCopy } {
  const all = [...(card.more ?? []), ...(card.answers === undefined ? [] : [card.answers]), ...(card.newer ?? [])];
  return answering(all.at(-1), all.slice(0, -1), card.tall);
}

function draftCopy(card: Extract<Card, { k: 'draft' }>): Copy {
  const others = card.person.others > 0;
  // Where its facts came from stands on the row under the line under its words, so that line stays where it is on every draft.
  const base = {
    title: `To ${calledBy(card.person)}`, mark: 'bubble' as const, right: net(card.person), words: card.text, wordsLevel: 4 as const, pace: TYPED,
    ...draftAbove(card), step: fromLine(card.uses),
  };
  // Words he suggested say so; the wearer's own say only that they are not sent yet.
  const mine = card.suggested === true ? SUGGESTED : 'Not sent yet.';
  switch (card.state) {
    case 'writing':
      // While he looks in someone else's chat for it, the line under the words says whose.
      return card.looking === undefined ? base : { ...base, under: line(lookingIn(card.looking), 2) };
    case 'waiting': {
      // Who wrote while it waits stands on its corner row; their messages come once it has gone.
      const waiting = card.wrote !== undefined && card.wrote.length > 0 ? { ...base, step: wroteLine(card.uses, card.wrote) } : base;
      if (card.whose !== undefined) return { ...waiting, under: line(WHOSE, 4), hint: WHOSE_HINT[card.whose.does] };
      if (card.unsure === true) return { ...waiting, under: line(UNSURE, 4), hint: UNSURE_HINT };
      return others
        ? { ...waiting, under: line(`${card.suggested === true ? SUGGESTED_FROM : 'Not sent yet.'} Swipe up for another chat.`, 2), hint: SEND_HINT_OTHERS }
        : { ...waiting, under: line(mine, 2), hint: SEND_HINT };
    }
    case 'window':
      return { ...base, under: line('Sending. Swipe to stop.', 4) };
    case 'stopped':
      return { ...base, under: line('Stopped. Not sent.', 4) };
    case 'sending':
      return { ...base, under: line('Sending…', 2) };
  }
}

/** An answer nobody asked him for: his name, dim, the words as they come, and what was asked under them, or that he is quiet. */
function whisperCopy(card: Extract<Card, { k: 'whisper' }>): Copy {
  const asked = plain(card.asked);
  // A long heard line keeps its end, where the question is: it is cut at its start.
  const under = card.state === 'hushed' ? line(`${CORNER}${HUSHED}`, 2) : asked === '' ? line('', 0) : { ...line(`${CORNER}${asked}`, 1), keep: CORNER.length };
  return { title: 'Fidget', titleLevel: 1, mark: null, words: card.text, wordsLevel: 4, pace: TYPED, under };
}

/** A promise he heard: his name, dim and with no mark unless he was asked to remember it, the promise as it is written, and when it comes back. */
function pledgeCopy(card: Extract<Card, { k: 'pledge' }>, at: At): Copy {
  const base = card.asked ? { title: 'Fidget', mark: 'bulb' as const } : { title: 'Fidget', titleLevel: 1 as Level, mark: null };
  const words = { ...base, words: card.text, wordsLevel: 4 as Level, pace: TYPED };
  if (card.state === 'writing') return words;
  if (card.state === 'forgotten') return { ...words, under: line(`${CORNER}${FORGOTTEN}`, 2) };
  const back = card.due === null ? '' : dueWhen(card.due, at.now, at.zone);
  return {
    ...words,
    under: line(back === '' ? `${CORNER}I'll keep it for you` : `${CORNER}I'll remind you ${back}`, 1),
    hint: card.asked ? 'swipe: forget it' : 'swipe: not a promise',
  };
}

/** Whose promise a due one is, as its title says it. */
function dueTitle(card: Extract<Card, { k: 'due' }>): string {
  const p = card.pledge;
  const name = p.name === null ? null : firstName(p.name);
  if (card.asked && p.name === null) return 'Remember';
  if (p.mine) return name === null ? 'You promised' : `You promised ${name}`;
  return name === null ? 'Promised to you' : `${name} promised you`;
}

/** Where and when a due promise was made: said aloud, in the wearer's message, or in theirs. Empty when the time cannot be read. */
function dueMade(p: Extract<Card, { k: 'due' }>['pledge'], at: At): string {
  const said = when(p.at, at.now, at.zone);
  if (said === '') return '';
  if (p.from === 'talk') return `${CORNER}said ${said}`;
  if (p.from === 'sent') return `${CORNER}in your message, ${said}`;
  const who = p.name !== null ? firstName(p.name) : p.person !== null ? firstName(p.person.name) : null;
  return `${CORNER}in ${who === null ? 'their' : `${who}'s`} message, ${said}`;
}

/** A promise that is due: who promised whom, with the bulb, the promise, where it was made, and what a tap does. */
function dueCopy(card: Extract<Card, { k: 'due' }>, at: At): Copy {
  const p = card.pledge;
  const base = { title: dueTitle(card), mark: 'bulb' as const, right: p.person === null ? line('', 0) : net(p.person), words: p.text, wordsLevel: 4 as Level, pace: 0 };
  if (card.state === 'done') return { ...base, under: line(`${CORNER}done`, 2) };
  if (card.state === 'later') return { ...base, under: line(`${CORNER}later`, 2) };
  // A nudge asks the person for what they promised: only for a promise owed to the wearer by someone the inbox has.
  const nudge = !p.mine && p.person !== null ? `nudge ${firstName(p.name ?? p.person.name)}` : 'done';
  return { ...base, under: line(dueMade(p, at), 1), hint: `tap: ${nudge}${DOT}swipe: later` };
}

function goneCopy(card: Extract<Card, { k: 'gone' }>): Copy {
  if (card.why === 'lapsed') {
    // A draft put away whose time ran out while something else stood in its place: who it was not sent to, in one line.
    const to = card.person === null ? '' : ` to ${firstName(card.person.name)}`;
    return { title: 'Dropped', mark: 'bubble', markLevel: 1, right: card.person === null ? line('', 0) : net(card.person), words: `Not sent${to}.`, wordsLevel: 4, pace: 0 };
  }
  const base = { words: card.text, wordsLevel: 2 as const, pace: 0, right: card.person === null ? line('', 0) : net(card.person), ...answering(card.answers, card.more, card.tall), step: fromLine(card.uses) };
  switch (card.why) {
    case 'scratched':
      return { ...base, title: 'Scratched', mark: 'bubble', markLevel: 1, under: line('Gone. Nothing was sent.', 4) };
    case 'dropped':
      return { ...base, title: 'Dropped', mark: 'bubble', markLevel: 1, under: line('Gone. Nothing was sent.', 4) };
    case 'expired':
      return { ...base, title: 'Dropped', mark: 'bubble', markLevel: 1, under: line('It waited a minute. Nothing was sent.', 4) };
    case 'declined':
      return { ...base, title: "Can't write that", mark: 'bubble', markLevel: 1, under: line('Say it another way.', 4) };
  }
}

function copyFor(card: Exclude<Card, { k: 'dark' }>, at: At): Copy {
  switch (card.k) {
    case 'home':
      return homeCopy(card, at);
    case 'catch':
      return catchCopy(card);
    case 'draft':
      return draftCopy(card);
    case 'sent': {
      const time = clock(card.at, at.zone);
      const tally = `That makes ${card.count} sent today.`;
      const under = card.sample ? 'Sample inbox. No real message was sent.' : time === '' ? tally : `${time}. ${tally}`;
      return {
        title: `Sent to ${firstName(card.person.name)}`, mark: 'sent', right: net(card.person),
        words: card.text, wordsLevel: 2, pace: 0, under: line(under, 2, 2000), ...answering(card.answers, card.more, card.tall), step: fromLine(card.uses),
      };
    }
    case 'failed':
      return {
        title: card.certain ? 'Not sent' : 'Not sure', mark: 'bubble', right: net(card.person), words: card.text, wordsLevel: 2, pace: 0,
        under: line(card.certain ? 'It did not go. Say it again.' : 'It may have gone. Check the chat.', 4), hint: 'swipe: close', ...answering(card.answers, card.more, card.tall), step: fromLine(card.uses),
      };
    case 'answer': {
      const found = { title: 'Found it', mark: 'bulb' as const, words: card.text, wordsLevel: 4 as const, pace: TYPED };
      // With no message a tap could open, a tap keeps it: the hint says so from the moment the answer is whole.
      const base = card.source === null && card.done === true ? { ...found, hint: KEEP_HINT } : found;
      // From a note he kept: no network, since it was found in no chat; when it was heard stands under it, as a message's sender
      // and time do.
      if (card.heard !== undefined) {
        const said = when(card.heard, at.now, at.zone);
        // Who said it, when he knew the voice: someone by name, or the wearer himself; else only that he heard it.
        const who = card.by !== undefined ? `${firstName(card.by)} said it` : card.yours === true ? 'you said it' : 'you heard it';
        const under = line(said === '' ? `${CORNER}from what you heard` : `${CORNER}${who} ${said}`, 2);
        return card.person === null ? { ...base, title: 'Fidget', under } : { ...base, under };
      }
      // Not about one chat (or its person is not known yet): Fidget's own words, with no network and nothing to open.
      if (card.person === null) return { ...base, title: 'Fidget' };
      if (card.source === null) return { ...base, right: net(card.person) };
      const said = when(card.source.at, at.now, at.zone);
      const name = from(card.source, card.person);
      return {
        ...base,
        right: net(card.person),
        under: line(said === '' ? `${name}.` : `${name}, ${said}.`, 2),
        hint: card.person.others > 0 ? `tap: the message${DOT}up: another chat` : 'tap: the message',
      };
    }
    case 'incoming':
      return incomingCopy(card, at);
    case 'today':
      return todayCopy(card, at);
    case 'whisper':
      return whisperCopy(card);
    case 'pledge':
      return pledgeCopy(card, at);
    case 'due':
      return dueCopy(card, at);
    case 'source':
      return {
        title: calledBy(card.person), mark: 'bulb', right: net(card.person), words: '', wordsLevel: 0, pace: 0,
        hint: 'tap: back', chat: chatFor(card.source, at),
      };
    case 'notfound':
      return card.person === null
        ? { title: 'Not found', mark: null, words: card.heard, wordsLevel: 2, pace: 0, under: line(card.name === undefined ? "I didn't catch who." : `No ${card.name} in your chats.`, 4) }
        : {
          title: 'Not found', mark: 'bulb', right: net(card.person), words: card.heard, wordsLevel: 2, pace: 0,
          under: line(`Nothing about that from ${firstName(card.person.name)}.`, 4),
        };
    case 'gone':
      return goneCopy(card);
    case 'whose':
      return { title: WHOSE, mark: null, words: card.heard, wordsLevel: 4, pace: 0, under: line(`${CORNER}${ONLY_FOR_YOU[card.does]}`, 2), hint: WHOSE_HINT.write };
    case 'offrecord':
      return { title: 'Off the record', mark: null, words: 'Not listening.', wordsLevel: 4, pace: 0, hint: 'tap: listen again' };
    case 'error': {
      const [title, words, later] = ERRORS[card.kind];
      const under = card.starting === true ? STARTING_UNDER
        : card.kind === 'send_limit' && card.retryIn !== undefined ? `Try again in ${Math.max(1, Math.ceil(card.retryIn / 60))} min.`
        : later;
      return { title, mark: null, words, wordsLevel: 4, pace: 0, under: line(under, 2) };
    }
    case 'tour':
      return {
        title: card.title, titleLevel: card.titleLevel, mark: null, words: card.words, wordsLevel: card.wordsLevel, pace: 0, hint: card.hint,
        ...(card.lead === undefined ? {} : { lead: line(card.lead, 2) }),
      };
    case 'reading':
      return readingCopy(card);
  }
}

// The reading for his voice: the text, dim, its words brightening as he reads them; then that it was heard, or not.
export const READING = {
  title: 'Read it out loud',
  done: 'Got it. I know your voice.',
  missed: 'I missed that. Once more?',
  // With no try left a tap does nothing, so it asks nothing: it says where the reading can be tried again.
  missedLast: 'I missed that. Try again later, on the phone.',
  skip: 'swipe: skip',
  stop: 'swipe: stop',
  again: `tap: once more${DOT}swipe: close`,
  againTour: `tap: once more${DOT}swipe: skip`,
} as const;
const OUTCOME_TITLE = 'Your voice';

/** The characters of the ready text up to and with its nth word, as the words box holds it. */
export function readChars(words: number): number {
  return READ_TEXT.split(' ').slice(0, Math.max(0, words)).join(' ').length;
}

function readingCopy(card: Extract<Card, { k: 'reading' }>): Copy {
  if (card.state === 'done') return { title: OUTCOME_TITLE, titleLevel: 2, mark: null, words: READING.done, wordsLevel: 4, pace: 0 };
  if (card.state === 'missed') {
    const hint = card.again !== true ? (card.skip === true ? READING.skip : '') : card.skip === true ? READING.againTour : READING.again;
    return { title: OUTCOME_TITLE, titleLevel: 2, mark: null, words: card.again === true ? READING.missed : READING.missedLast, wordsLevel: 4, pace: 0, hint };
  }
  return { title: READING.title, titleLevel: 2, mark: null, words: READ_TEXT, wordsLevel: 2, pace: 0, read: readChars(card.read), hint: card.skip === true ? READING.skip : READING.stop };
}

function menuFor(at: Pick<At, 'listen' | 'record'>): Screen['menu'] {
  return [
    { id: MENU.record, name: at.record ? 'Listen again' : 'Off the record' },
    { id: MENU.listen, name: at.listen === 'hold' ? 'Always listen' : 'Hold to talk only' },
  ];
}

function darkFor(at: Pick<At, 'listen' | 'record'>): Screen {
  return {
    title: { text: '', level: 0, mark: null, markLevel: 0 },
    right: line('', 0),
    words: { text: '', level: 0, full: '', pace: 0 },
    under: line('', 0),
    step: line('', 0),
    hint: '',
    fidget: null,
    menu: menuFor(at),
    dark: true,
  };
}

/** The dark lens: every line empty, no Fidget, and the menu of an always-listening wearer who is on the record. */
export const DARK: Screen = darkFor({ listen: 'always', record: false });

/** Their messages above the words as the lens lays them: the newest, the earlier ones, and the most lines one message takes. */
function aboveOf(a: AboveCopy): NonNullable<Screen['above']> {
  const more = (a.more ?? []).map((b) => plain(b.text)).filter((t) => t !== '');
  return {
    text: plain(a.message.text), level: a.level ?? ABOVE_LEVEL, border: a.border ?? DIM_BORDER,
    ...(more.length > 0 ? { more } : {}), ...(a.tall === true ? { most: TALL } : {}),
  };
}

/** One level dimmer, but never below 1: level 0 may vanish on glasses. */
const dimmer = (level: Level): Level => Math.max(1, level - 1) as Level;

/** A card whose time to read is nearly over: every line one level dimmer, Fidget one step dimmer, and a tap keeps it. Borders and the mark stay. */
function leaving(s: Screen): Screen {
  const down = <L extends Line>(l: L): L => (l.text === '' ? l : { ...l, level: dimmer(l.level) });
  const chat = s.chat && {
    ...s.chat,
    cards: s.chat.cards.map((c) => ({ ...c, level: dimmer(c.level) })),
    time: down(s.chat.time),
  };
  return {
    ...s,
    title: down(s.title),
    right: down(s.right),
    words: down(s.words),
    under: down(s.under),
    step: down(s.step),
    hint: KEEP_HINT,
    fidget: s.fidget && { ...s.fidget, dim: 1 },
    ...(chat === undefined ? {} : { chat }),
    ...(s.lead === undefined ? {} : { lead: down(s.lead) }),
    ...(s.above === undefined ? {} : { above: { ...s.above, level: dimmer(s.above.level) } }),
    ...(s.stamp === undefined ? {} : { stamp: down(s.stamp) }),
    leaving: true,
  };
}

/** Whether more of a card's words are still being written: a draft, an answer, and the home card's answer. */
function streaming(card: Card): boolean {
  if (card.k === 'draft' || card.k === 'home' || card.k === 'whisper' || card.k === 'pledge') return card.state === 'writing';
  return card.k === 'answer' && card.source === null && card.done !== true;
}

/** A card as it looks once everything on it is shown. The stage reveals it from here. */
export function screenFor(card: Card, at: At): Screen {
  if (card.k === 'dark') return darkFor(at);
  const c = copyFor(card, at);
  const words = plain(c.words);
  const motion = motionFor(card) as Motion;
  const screen: Screen = {
    title: { text: c.mark === null ? c.title : MARK_ROOM + c.title, level: c.titleLevel ?? 4, mark: c.mark, markLevel: c.markLevel ?? 4 },
    right: c.right ?? line('', 0),
    words: { ...line(words, c.wordsLevel), full: words, pace: c.pace },
    under: c.under ?? line('', 0),
    step: c.step ?? line('', 0),
    hint: c.hint ?? '',
    fidget: { pose: motion.pose, frame: motion.frames[0] ?? 0, dim: 0 },
    menu: menuFor(at),
    ...(c.chat === undefined ? {} : { chat: c.chat }),
    ...(c.lead === undefined ? {} : { lead: c.lead }),
    ...(c.bars === true ? { bars: [1, 1, 1] as [Level, Level, Level] } : {}),
    ...(c.above === undefined ? {} : { above: aboveOf(c.above) }),
    ...(c.stamp === undefined ? {} : { stamp: c.stamp }),
    ...(c.whole === true ? { whole: true as const } : {}),
    ...(c.read === undefined ? {} : { read: c.read }),
    ...(card.k === 'failed' ? { pulse: true as const } : {}),
    ...(streaming(card) ? { streaming: true as const } : {}),
    ...(card.k === 'whisper' || (card.k === 'pledge' && !card.asked) ? { quiet: true as const } : {}),
  };
  return 'leaving' in card && card.leaving === true ? leaving(screen) : screen;
}

function move(pose: PoseName, frames: number[], ms: number, loop: boolean, arrive?: PoseName): Motion {
  return arrive === undefined ? { pose, frames, ms, loop } : { pose, frames, ms, loop, arrive };
}

/** How Fidget moves on a card; null on a dark lens. */
export function motionFor(card: Card): Motion | null {
  switch (card.k) {
    case 'dark':
      return null;
    case 'home':
      // Still while the bars and the words come: the lane carries one thing that moves at a time.
      if (card.state === 'done') return move('now', [0, 1, 0, 1, 0], 430, false);
      if (card.state === 'waiting' || card.state === 'writing') return move('now', [0], 430, false);
      return move('idle', [0], 430, false);
    case 'catch':
      if (card.step === null) return move('catch', [0, 1, 2], 190, false, 'hears');
      if (card.step === 'writing' || card.step === 'thinking') return move('read', [0, 1], 320, true, 'hears');
      return move('dig', [0, 1], 250, true, 'hears');
    case 'draft':
      if (card.state === 'writing') return move('read', [0, 1], 320, true);
      if (card.state === 'window' || card.state === 'sending') return move('done', [0], 430, false);
      return move('read', [0, 1, 0, 1, 0], 430, false);
    case 'sent':
      return move('done', [1, 2], 330, false);
    case 'answer':
      if (card.source !== null) return move('back', [0, 1, 0, 1, 0, 1, 0], 450, false);
      return card.done === true ? move('idea', [0, 1, 0, 1, 0], 430, false) : move('read', [0, 1], 320, true);
    case 'source':
      return move('read', [0, 1, 0, 1, 0], 430, false);
    case 'incoming':
    case 'today':
      // One still picture: each of these cards is a page of its own, and words are what the wearer reads there.
      return card.k === 'today' && card.entry === null ? move('idle', [0], 430, false) : move('read', [0], 430, false);
    case 'gone':
      if (card.why === 'scratched' || card.why === 'dropped') return move('toss', [0, 1], 360, false);
      if (card.why === 'expired' || card.why === 'lapsed') return move('sleep', [0, 1], 430, false);
      return move('lost', [0, 1], 430, false);
    case 'notfound':
    case 'failed':
    case 'error':
      return move('lost', [0, 1], 430, false);
    case 'offrecord':
      return move('pause', [0], 430, false, 'idle');
    case 'whose':
      return move('hears', [0], 430, false);
    case 'whisper':
      return move('idea', [0, 1], 430, false);
    case 'pledge':
      // He writes it down, once; a promise swiped away he tosses, as a dropped draft.
      return card.state === 'forgotten' ? move('toss', [0, 1], 360, false) : move('todo', [0, 1], 430, false);
    case 'due':
      if (card.state === 'done') return move('done', [1, 2], 330, false);
      if (card.state === 'later') return move('todo', [0], 430, false);
      return move('todo', [0, 1, 0, 1, 0], 430, false);
    case 'tour':
      // The tour moves him itself, in its yard.
      return move('idle', [0], 430, false);
    case 'reading':
      // He listens while the words are read, is pleased once they all are, and lost when they were not heard.
      if (card.state === 'done') return move('done', [1, 2], 330, false);
      if (card.state === 'missed') return move('lost', [0, 1], 430, false);
      return move('hears', [0, 1, 2, 1], 190, false);
  }
}
