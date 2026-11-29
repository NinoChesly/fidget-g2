import { describe, expect, it } from 'vitest';
import { readMs, whisperMs, type ClientMessage, type Person, type Pledge, type ServerEvent, type Source } from '@fidget/shared';
import { createController, HOLD_END_MS, WINDOW_MS } from '../src/controller';
import type { Hearing } from '../src/ears';
import type { PhoneState } from '../src/phone';
import { MENU, type Arrive, type Card, type Input, type TrailEntry, type Used } from '../src/types';
import { fakeClock } from './fake-clock';

// Invented people and messages, as in the sample inbox.
const mia: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 'c-mia', others: 0 };
const anna: Person = { name: 'Anna Berg', network: 'telegram', chat: 'c-anna', others: 1 };
const source: Source = {
  from: 'Sophia Lind', network: 'telegram', at: '2026-11-23T19:14:00Z', text: 'By the station clock, at 17:40.', mine: false,
  thread: [{ from: 'Sophia Lind', mine: false, at: '2026-11-23T19:14:00Z', text: 'By the station clock, at 17:40.' }], hit: 0,
};
const DRAFT = 'Running ten minutes late, sorry!';
const ANSWER = 'By the station clock, at 17:40.';
const TODAY = '2026-11-24';
const READY: ServerEvent = { t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' };
const NOBODY = 'Nobody is waiting on you.';
const TABLE = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:28:00Z', text: 'I got us the table by the window.' };
const INCOMING: ServerEvent = { t: 'incoming', person: mia, message: TABLE, gist: null };
const CHATS: ServerEvent = { t: 'chats', people: [mia, { ...anna, others: 0 }], picked: ['c-mia'] };
const WAITING = 'Mia wants to know if you are still coming at six.';

function harness(opts: { scripted?: boolean; stored?: Record<string, string>; fits?: (text: string) => boolean; onLens?: (card: Extract<Card, { k: 'source' }>) => string[]; stays?: (card: Card) => boolean; now?: number; free?: () => boolean; arrive?: Arrive } = {}) {
  // The fake clock, counting the timers that are set and not yet run or cancelled.
  const raw = fakeClock(opts.now ?? 0);
  let live = 0;
  const clock: typeof raw = {
    ...raw,
    after(ms, fn) {
      let over = false;
      const end = () => {
        if (!over) live--;
        over = true;
      };
      live++;
      const cancel = raw.after(ms, () => {
        end();
        fn();
      });
      return () => {
        end();
        cancel();
      };
    },
  };
  const cards: Card[] = [];
  const written: ClientMessage[] = [];
  const hearing: Hearing[] = [];
  const phones: PhoneState[] = [];
  const store = new Map(Object.entries(opts.stored ?? {}));
  const h = {
    clock,
    cards,
    written,
    hearing,
    phones,
    store,
    settled: true,
    windowLands: true,
    writable: true,
    redraws: 0,
    restyles: 0,
    holds: [] as string[],
    reconnects: 0,
    exits: 0,
    c: null as unknown as ReturnType<typeof createController>,
    sends: () => written.filter((m) => m.t === 'send'),
    card: () => h.c.card(),
    phone: () => phones.at(-1)!,
    timers: () => live,
    ears: () => hearing.at(-1)!,
  };
  h.c = createController({
    set: (card) => {
      cards.push(card);
      h.holds.push(`card ${card.k}`);
      // The lens shows a window's line at once, unless a test holds it back.
      if (card.k === 'draft' && card.state === 'window' && h.windowLands) h.c.shown();
    },
    settled: () => h.settled,
    redraw: () => h.redraws++,
    restyle: () => h.restyles++,
    hold: (on) => h.holds.push(`hold ${on}`),
    session: {
      send: (m) => {
        if (!h.writable) return false;
        written.push(m);
        return true;
      },
      reconnect: () => h.reconnects++,
    },
    hear: (s) => hearing.push({ ...s }),
    store: {
      get: async (k) => store.get(k) ?? '',
      set: async (k, v) => {
        store.set(k, v);
      },
    },
    clock,
    today: () => TODAY,
    zone: 'Europe/Helsinki',
    exit: () => h.exits++,
    phone: (s) => phones.push({ ...s }),
    scripted: opts.scripted ?? false,
    ...(opts.fits ? { fits: opts.fits } : {}),
    ...(opts.onLens ? { onLens: opts.onLens } : {}),
    ...(opts.stays ? { stays: opts.stays } : {}),
    ...(opts.free ? { free: opts.free } : {}),
    ...(opts.arrive ? { arrive: opts.arrive } : {}),
  });
  return h;
}
type H = ReturnType<typeof harness>;

/** Started, the link up and the server ready, the lens dark (the splash is the tour's). */
async function boot(h: H): Promise<void> {
  await h.c.start();
  h.c.link(true);
  h.c.event(READY);
}

/** Started, ready, and a moment later: a dark lens. */
async function ready(opts: Parameters<typeof harness>[0] = {}): Promise<H> {
  const h = harness(opts);
  await boot(h);
  h.clock.advance(1500);
  return h;
}

function tellCatch(h: H, person: Person = mia): void {
  h.c.event({ t: 'catch', kind: 'tell' });
  h.c.event({ t: 'heard', text: 'Tell Mia I am ten minutes late.', final: true });
  h.c.event({ t: 'person', person });
}

function waiting(h: H, person: Person = mia, id = 'd1'): void {
  tellCatch(h, person);
  h.c.event({ t: 'draft', id, person, text: DRAFT });
}

const ARE_YOU = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:20:00Z', text: 'Are you on your way?' };
const SUGGESTION = "Stuck in traffic, I'll be there in twenty minutes at least.";

/** "Reply to Mia.": the catch, and the server saying which message of hers the draft answers. */
function replyCatch(h: H): void {
  h.c.event({ t: 'catch', kind: 'tell' });
  h.c.event({ t: 'heard', text: 'Reply to Mia.', final: true });
  h.c.event({ t: 'person', person: mia });
  h.c.event({ t: 'replying', person: mia, message: ARE_YOU });
}

/** A reply he suggested, written and waiting, with the message it answers. */
function replyWaiting(h: H, id = 'd1'): void {
  replyCatch(h);
  h.c.event({ t: 'words', text: 'Stuck in traffic' });
  h.c.event({ t: 'draft', id, person: mia, text: SUGGESTION, answers: ARE_YOU, suggested: true });
}

const LEO_MSG = { from: 'Leo Salminen', mine: false, at: '2026-11-24T14:25:00Z', text: 'Where are you meeting Jonas before the match?' };
const leo: Person = { name: 'Leo Salminen', network: 'discord', chat: 'c-leo', others: 0 };
const CLOCK_USED: Used = { from: 'Jonas Berg', network: 'telegram', at: '2026-11-23T19:14:00Z', text: 'Meet by the station clock at 17:40' };
const MEET = 'By the station clock at 17:40.';

/** A new message, and the reply he suggests for it typed under it on its card, written and waiting: nobody asked. */
function arrivalWaiting(h: H, id = 'd1'): void {
  h.c.event(INCOMING);
  h.c.event({ t: 'replying', person: mia, message: TABLE, more: [ARE_YOU] });
  h.c.event({ t: 'words', text: 'Stuck in traffic' });
  h.c.event({ t: 'draft', id, person: mia, text: SUGGESTION, answers: TABLE, more: [ARE_YOU], suggested: true, arrived: true });
}

/** A waiting draft the wearer said something about that may mean send or drop: the lens asks. */
function unsureWaiting(h: H): void {
  waiting(h);
  h.c.event({ t: 'unsure', id: 'd1' });
}

/** A waiting draft, tapped, and its two seconds run out: the send is written. */
function sending(h: H): void {
  waiting(h);
  h.c.input({ t: 'tap' });
  h.clock.advance(WINDOW_MS);
}

function answer(h: H, person: Person = mia): void {
  h.c.event({ t: 'catch', kind: 'ask' });
  h.c.event({ t: 'heard', text: 'Where did Mia say to meet?', final: true });
  h.c.event({ t: 'person', person });
  h.c.event({ t: 'answer', text: ANSWER, person, source });
}

function state(h: H): string {
  const c = h.card();
  return c.k === 'draft' ? `draft ${c.state}` : c.k;
}

/** The card is up until `ms` have passed, then the lens goes dark. */
function lasts(h: H, ms: number, k: Card['k']): void {
  h.clock.advance(ms - 1);
  expect(h.card().k).toBe(k);
  h.clock.advance(1);
  expect(h.card().k).toBe('dark');
}

describe('the two seconds before a send', () => {
  it('writes nothing for 1,999 ms after a tap on a settled waiting draft, and exactly one send at 2,000 ms', async () => {
    const h = await ready();
    waiting(h);
    h.c.input({ t: 'tap' });
    expect(state(h)).toBe('draft window');
    h.clock.advance(1999);
    expect(h.sends()).toEqual([]);
    h.clock.advance(1);
    expect(h.sends()).toEqual([{ t: 'send', draft: 'd1' }]);
    expect(state(h)).toBe('draft sending');
    h.clock.advance(60_000);
    expect(h.sends()).toHaveLength(1);
  });

  it('runs the two seconds from when the lens shows the window, not from the tap', async () => {
    const h = await ready();
    h.windowLands = false;
    waiting(h);
    h.c.input({ t: 'tap' });
    expect(state(h)).toBe('draft window');
    h.clock.advance(1500);
    h.c.shown();
    h.clock.advance(1999);
    expect(h.sends()).toEqual([]);
    h.c.shown();   // told again: the two seconds do not start over
    h.clock.advance(1);
    expect(h.sends()).toEqual([{ t: 'send', draft: 'd1' }]);
  });

  it('never sends while the lens has not shown the window, and lets the draft go at its end of life', async () => {
    const h = await ready();
    h.windowLands = false;
    waiting(h);
    h.c.input({ t: 'tap' });
    h.clock.advance(54_999);
    expect(state(h)).toBe('draft window');
    h.clock.advance(1);
    expect(h.card().k).toBe('gone');
    expect(h.sends()).toEqual([]);
  });

  it('writes nothing, then or later, for a tap while the words are still appearing', async () => {
    const h = await ready();
    waiting(h);
    h.settled = false;
    h.c.input({ t: 'tap' });
    expect(state(h)).toBe('draft waiting');
    h.clock.advance(WINDOW_MS);
    h.settled = true;
    h.clock.advance(10_000);
    expect(h.sends()).toEqual([]);
    expect(state(h)).toBe('draft waiting');
  });

  for (const swipe of ['up', 'down'] as const) {
    it(`stops at a swipe ${swipe} at 1,500 ms: no send ever, the card reads stopped, then waiting`, async () => {
      const h = await ready();
      waiting(h);
      h.c.input({ t: 'tap' });
      h.clock.advance(1500);
      h.c.input({ t: swipe });
      expect(state(h)).toBe('draft stopped');
      h.clock.advance(1499);
      expect(state(h)).toBe('draft stopped');
      h.clock.advance(1);
      expect(state(h)).toBe('draft waiting');
      h.clock.advance(60_000);
      expect(h.sends()).toEqual([]);
    });
  }

  it('does not start a second timer or a second send for a second tap in the window', async () => {
    const h = await ready();
    waiting(h);
    h.c.input({ t: 'tap' });
    h.clock.advance(1000);
    h.c.input({ t: 'tap' });
    h.clock.advance(999);
    expect(h.sends()).toEqual([]);
    h.clock.advance(1);
    expect(h.sends()).toEqual([{ t: 'send', draft: 'd1' }]);
    h.clock.advance(10_000);
    expect(h.sends()).toHaveLength(1);
  });

  const cancels: [string, (h: H) => void][] = [
    ['a catch', (h) => h.c.event({ t: 'catch', kind: null })],
    ['a draft with another id', (h) => h.c.event({ t: 'draft', id: 'd2', person: mia, text: 'On my way.' })],
    ['a dismiss scratched', (h) => h.c.event({ t: 'dismiss', why: 'scratched' })],
    ['the link going down', (h) => h.c.link(false)],
  ];
  for (const [name, cancel] of cancels) {
    it(`is cancelled by ${name}: no send is written`, async () => {
      const h = await ready();
      waiting(h);
      h.c.input({ t: 'tap' });
      h.clock.advance(1000);
      cancel(h);
      h.clock.advance(60_000);
      expect(h.sends()).toEqual([]);
    });
  }

  it('goes back to waiting when the send cannot be written', async () => {
    const h = await ready();
    waiting(h);
    h.c.input({ t: 'tap' });
    h.writable = false;
    h.clock.advance(WINDOW_MS);
    expect(state(h)).toBe('draft waiting');
    expect(h.sends()).toEqual([]);
  });
});

// What may start the window on a settled waiting draft with the id d1: a tap from anywhere, and the wearer's send it.
const SENDS = ['tap', 'tap from the script', 'tap from the tour', 'sendit d1', 'sendit d1 twice'];

describe('only a tap or send it on a settled waiting draft sends', () => {
  const ev = (e: unknown) => (h: H) => h.c.event(e as ServerEvent);
  const inp = (i: Input, from?: 'glasses' | 'script' | 'tour') => (h: H) => h.c.input(i, from);

  const EVENTS: [string, (h: H) => void][] = [
    ['ready', ev(READY)],
    ['ready hold', ev({ t: 'ready', v: 1, mode: 'account', listen: 'hold', voices: 'all' })],
    ['heard partial', ev({ t: 'heard', text: 'Tell', final: false })],
    ['heard final', ev({ t: 'heard', text: 'Tell Mia yes.', final: true })],
    ['catch null', ev({ t: 'catch', kind: null })],
    ['catch tell', ev({ t: 'catch', kind: 'tell' })],
    ['catch ask', ev({ t: 'catch', kind: 'ask' })],
    ['person', ev({ t: 'person', person: mia })],
    ['person with others', ev({ t: 'person', person: anna })],
    ['step finding', ev({ t: 'step', step: 'finding' })],
    ['step reading', ev({ t: 'step', step: 'reading' })],
    ['step further', ev({ t: 'step', step: 'further' })],
    ['step writing', ev({ t: 'step', step: 'writing' })],
    ['words', ev({ t: 'words', text: 'Running ten' })],
    ['words not found', ev({ t: 'words', text: 'Not fou' })],
    ['draft d1', ev({ t: 'draft', id: 'd1', person: mia, text: DRAFT })],
    ['draft d2', ev({ t: 'draft', id: 'd2', person: anna, text: 'On my way.' })],
    ['answer', ev({ t: 'answer', text: ANSWER, person: mia, source })],
    ['answer about nobody', ev({ t: 'answer', text: NOBODY, person: null, source: null })],
    ['answer with a person and no source', ev({ t: 'answer', text: ANSWER, person: anna, source: null })],
    ['notfound', ev({ t: 'notfound', person: mia })],
    ['notfound nobody', ev({ t: 'notfound', person: null })],
    ['sending d1', ev({ t: 'sending', id: 'd1' })],
    ['sent d1', ev({ t: 'sent', id: 'd1', at: '2026-11-24T12:00:00Z', sample: false })],
    ['sent d9', ev({ t: 'sent', id: 'd9', at: '2026-11-24T12:00:00Z', sample: true })],
    ['failed d1', ev({ t: 'failed', id: 'd1', certain: true })],
    ['failed d9', ev({ t: 'failed', id: 'd9', certain: false })],
    ['dismiss not_for_fidget', ev({ t: 'dismiss', why: 'not_for_fidget' })],
    ['dismiss scratched', ev({ t: 'dismiss', why: 'scratched' })],
    ['dismiss dropped', ev({ t: 'dismiss', why: 'dropped' })],
    ['dismiss declined', ev({ t: 'dismiss', why: 'declined' })],
    ['offrecord on', ev({ t: 'offrecord', off: true })],
    ['offrecord off', ev({ t: 'offrecord', off: false })],
    ...(['chesly_key', 'chesly_plan', 'chesly_down', 'send_limit', 'speech', 'engine', 'off'] as const).map(
      (kind): [string, (h: H) => void] => [`error ${kind}`, ev({ t: 'error', kind, retryIn: 40 })],
    ),
    ['incoming', ev(INCOMING)],
    ['incoming, asked', ev({ ...INCOMING, asked: true })],
    ['replying', ev({ t: 'replying', person: mia, message: ARE_YOU })],
    ['replying for another person', ev({ t: 'replying', person: anna, message: TABLE })],
    ['replying to several', ev({ t: 'replying', person: mia, message: TABLE, more: [ARE_YOU] })],
    ['replying to a new message', ev({ t: 'replying', person: mia, message: TABLE })],
    ['step looking', ev({ t: 'step', step: 'looking', name: 'Jonas Berg' })],
    ['step looking, nobody named', ev({ t: 'step', step: 'looking' })],
    ['draft d1 for a new message, looked up', ev({ t: 'draft', id: 'd1', person: mia, text: DRAFT, answers: TABLE, more: [ARE_YOU], suggested: true, arrived: true, uses: [CLOCK_USED] })],
    ['draft d2 for a new message', ev({ t: 'draft', id: 'd2', person: leo, text: MEET, answers: LEO_MSG, suggested: true, arrived: true })],
    ['draft d1 looked up', ev({ t: 'draft', id: 'd1', person: mia, text: DRAFT, uses: [CLOCK_USED] })],
    ['unsure d1', ev({ t: 'unsure', id: 'd1' })],
    ['unsure d2', ev({ t: 'unsure', id: 'd2' })],
    ['unsure d1, then sendit d2', (h) => {
      h.c.event({ t: 'unsure', id: 'd1' });
      h.c.event({ t: 'sendit', id: 'd2' });
    }],
    ['draft d1 answering, suggested', ev({ t: 'draft', id: 'd1', person: mia, text: DRAFT, answers: ARE_YOU, suggested: true })],
    ['sendit d1', ev({ t: 'sendit', id: 'd1' })],
    ['sendit d2', ev({ t: 'sendit', id: 'd2' })],
    ['sendit d1 twice', (h) => {
      h.c.event({ t: 'sendit', id: 'd1' });
      h.c.event({ t: 'sendit', id: 'd1' });
    }],
    ['incoming with a gist', ev({ t: 'incoming', person: anna, message: TABLE, gist: 'She has a table.' })],
    ['chats', ev(CHATS)],
    ['chats, everyone', ev({ ...CHATS, picked: 'all' })],
    ['renew', ev({ t: 'renew' })],
    ['new_thing', ev({ t: 'new_thing' })],
    ['whisper', ev({ t: 'whisper', asked: 'How far away is the moon?' })],
    ['whisper and its words', (h) => {
      h.c.event({ t: 'whisper', asked: 'Where did Mia say to meet?' });
      h.c.event({ t: 'words', text: 'By the station' });
    }],
    ['pledging', ev({ t: 'pledging', said: "I'll send you the deck." })],
    ['pledge', ev({ t: 'pledge', pledge: { id: 'p1', text: 'Send Leo the deck.', mine: true, name: 'Leo', person: null, due: null, at: '2026-11-24T12:00:00Z', from: 'talk' }, quiet: true })],
    ['a promise owed by someone in the inbox, due', ev({ t: 'pledge', pledge: { id: 'p2', text: 'Mia sends the photos.', mine: false, name: 'Mia', person: mia, due: '1970-01-01T00:00:00Z', at: '1970-01-01T00:00:00Z', from: 'message' }, quiet: true })],
    ['a whole promise, asked for', (h) => {
      h.c.event({ t: 'pledging', said: 'Remind me to call mum.' });
      h.c.event({ t: 'words', text: 'Call mum.' });
      h.c.event({ t: 'pledge', pledge: { id: 'p3', text: 'Call mum.', mine: true, name: null, person: null, due: null, at: '2026-11-24T12:00:00Z', from: 'talk' }, quiet: false });
    }],
    ['answer quiet', ev({ t: 'answer', text: 'About 384,000 km.', person: null, source: null, quiet: true })],
    ['answer quiet about a message', ev({ t: 'answer', text: ANSWER, person: mia, source, quiet: true })],
    ['a whole whisper about a message', (h) => {
      h.c.event({ t: 'whisper', asked: 'Where did Mia say to meet?' });
      h.c.event({ t: 'words', text: ANSWER });
      h.c.event({ t: 'answer', text: ANSWER, person: mia, source, quiet: true });
    }],
  ];

  const INPUTS: [string, (h: H) => void][] = [
    ['tap', inp({ t: 'tap' })],
    ['double', inp({ t: 'double' })],
    ['up', inp({ t: 'up' })],
    ['down', inp({ t: 'down' })],
    ['hold on', inp({ t: 'hold', on: true })],
    ['hold on and off', (h) => {
      h.c.input({ t: 'hold', on: true });
      h.c.input({ t: 'hold', on: false });
    }],
    ['front off', inp({ t: 'front', on: false })],
    ['front off and on', (h) => {
      h.c.input({ t: 'front', on: false });
      h.c.input({ t: 'front', on: true });
    }],
    ['worn off', inp({ t: 'worn', on: false })],
    ['worn off and on', (h) => {
      h.c.input({ t: 'worn', on: false });
      h.c.input({ t: 'worn', on: true });
    }],
    ['menu record', inp({ t: 'menu', id: MENU.record })],
    ['menu listen', inp({ t: 'menu', id: MENU.listen })],
    ['menu unknown', inp({ t: 'menu', id: 99 })],
    ['tap from the script', inp({ t: 'tap' }, 'script')],
    ['tap from the tour', inp({ t: 'tap' }, 'tour')],
    ['the tour begins', (h) => h.c.tour(true)],
    ['the tour ends', (h) => {
      h.c.tour(true);
      h.c.tour(false);
    }],
    ['link down', (h) => h.c.link(false)],
    ['link down and up', (h) => {
      h.c.link(false);
      h.c.link(true);
    }],
    ['mic refused', (h) => h.c.micOk(false)],
    ['say', (h) => h.c.say('Tell Mia yes.')],
    ['say, heard in another voice', (h) => h.c.say('Tell Mia yes.', 'other')],
    ['say, heard in the wearer\'s voice', (h) => h.c.say('Tell Mia yes.', 'self')],
    ['record off', (h) => h.c.setRecord(true)],
    ['record on', (h) => h.c.setRecord(false)],
    ['listen hold', (h) => void h.c.setListen('hold')],
    ['key', (h) => void h.c.setKey('ck_live_0123456789abcdef')],
    ['picked', (h) => h.c.setPicked(['c-mia'])],
    ['picked everyone', (h) => h.c.setPicked('all')],
    ['clear today', (h) => h.c.clearTrail()],
  ];

  // Each brings a freshly booted controller to one card kind (or one state of a draft).
  const after = (fn: (h: H) => void) => (h: H) => {
    h.clock.advance(1500);
    fn(h);
  };
  const CARDS: [string, (h: H) => void][] = [
    ['dark', after(() => {})],
    ['dark off the record', after((h) => {
      h.c.event({ t: 'offrecord', off: true });
      h.clock.advance(4000);
    })],
    ['catch null', after((h) => h.c.event({ t: 'catch', kind: null }))],
    ['catch tell', after((h) => tellCatch(h))],
    ['catch ask', after((h) => h.c.event({ t: 'catch', kind: 'ask' }))],
    ['draft writing', after((h) => {
      tellCatch(h);
      h.c.event({ t: 'words', text: 'Running ten' });
    })],
    ['draft waiting, words appearing', after((h) => {
      waiting(h, anna);
      h.settled = false;
    })],
    ['draft waiting, settled', after((h) => waiting(h, anna))],
    ['draft answering, writing', after((h) => {
      replyCatch(h);
      h.c.event({ t: 'words', text: 'Stuck in' });
    })],
    ['draft answering, waiting, settled', after((h) => replyWaiting(h))],
    ['catch answering a new message', after((h) => {
      h.c.event(INCOMING);
      h.c.event({ t: 'catch', kind: 'tell' });
    })],
    ['incoming, asked', after((h) => h.c.event({ ...INCOMING, asked: true }))],
    ['incoming, looking', after((h) => {
      h.c.event(INCOMING);
      h.c.event({ t: 'step', step: 'looking', name: 'Jonas Berg' });
    })],
    ['draft for a new message, writing', after((h) => {
      h.c.event(INCOMING);
      h.c.event({ t: 'replying', person: mia, message: TABLE });
      h.c.event({ t: 'words', text: 'Stuck in' });
    })],
    ['draft for a new message, waiting, settled', after((h) => arrivalWaiting(h))],
    ['draft unsure, waiting, settled', after((h) => unsureWaiting(h))],
    ['catch looking', after((h) => {
      tellCatch(h);
      h.c.event({ t: 'step', step: 'looking', name: 'Sophia Lind' });
    })],
    ['draft stopped', after((h) => {
      waiting(h);
      h.c.input({ t: 'tap' });
      h.clock.advance(500);
      h.c.input({ t: 'up' });
    })],
    ['draft sending', after((h) => sending(h))],
    ['sent', after((h) => {
      sending(h);
      h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T12:00:00Z', sample: false });
    })],
    ['failed', after((h) => {
      sending(h);
      h.c.event({ t: 'failed', id: 'd1', certain: true });
    })],
    ['answer writing', after((h) => {
      h.c.event({ t: 'catch', kind: 'ask' });
      h.c.event({ t: 'person', person: mia });
      h.c.event({ t: 'words', text: 'By the' });
    })],
    ['answer', after((h) => answer(h, anna))],
    ['answer with no person, writing', after((h) => {
      h.c.event({ t: 'catch', kind: 'ask' });
      h.c.event({ t: 'words', text: 'Water boils' });
    })],
    ['answer with no person', after((h) => {
      h.c.event({ t: 'catch', kind: 'ask' });
      h.c.event({ t: 'answer', text: 'Water boils at 100 degrees.', person: null, source: null });
    })],
    ['answer with no person, leaving', after((h) => {
      h.c.event({ t: 'catch', kind: 'ask' });
      h.c.event({ t: 'answer', text: 'Water boils at 100 degrees.', person: null, source: null });
      h.c.shown();
      h.clock.advance(6000);
    })],
    ['source', after((h) => {
      answer(h, anna);
      h.c.input({ t: 'tap' });
    })],
    ['notfound', after((h) => h.c.event({ t: 'notfound', person: mia }))],
    ['gone scratched', after((h) => {
      waiting(h);
      h.c.event({ t: 'dismiss', why: 'scratched' });
    })],
    ['gone dropped', after((h) => {
      waiting(h);
      h.c.input({ t: 'down' });
    })],
    ['gone declined', after((h) => h.c.event({ t: 'dismiss', why: 'declined' }))],
    ['gone expired', after((h) => {
      waiting(h);
      h.clock.advance(55_000);
    })],
    ['offrecord', after((h) => h.c.event({ t: 'offrecord', off: true }))],
    ['incoming', after((h) => h.c.event(INCOMING))],
    ['incoming leaving', after((h) => {
      h.c.event(INCOMING);
      h.c.shown();
      h.clock.advance(6000);
    })],
    ['today, empty', after((h) => {
      h.c.input({ t: 'tap' });
      h.c.input({ t: 'up' });
    })],
    ['today, a send among others', after((h) => {
      sending(h);
      h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T12:00:00Z', sample: true });
      h.c.event({ t: 'notfound', person: mia });
      h.c.input({ t: 'down' });
      h.c.input({ t: 'tap' });
      h.c.input({ t: 'up' });
      h.c.input({ t: 'up' });
    })],
    ['today, leaving', after((h) => {
      h.c.event({ t: 'notfound', person: null });
      h.c.input({ t: 'down' });
      h.c.input({ t: 'tap' });
      h.c.input({ t: 'up' });
      h.c.shown();
      h.clock.advance(6000);
    })],
    ['home waiting', after((h) => h.c.input({ t: 'tap' }))],
    ['home writing', after((h) => {
      h.c.input({ t: 'tap' });
      h.c.event({ t: 'words', text: 'Mia wants' });
    })],
    ['home done', after((h) => {
      h.c.input({ t: 'tap' });
      h.c.event({ t: 'answer', text: WAITING, person: mia, source });
    })],
    ['home leaving', after((h) => {
      h.c.input({ t: 'tap' });
      h.c.event({ t: 'answer', text: NOBODY, person: null, source: null });
      h.c.shown();
      h.clock.advance(6000);
    })],
    ['whisper writing', after((h) => {
      h.c.event({ t: 'whisper', asked: 'How far away is the moon?' });
      h.c.event({ t: 'words', text: 'About' });
    })],
    ['whisper whole', after((h) => {
      h.c.event({ t: 'whisper', asked: 'Where did Mia say to meet?' });
      h.c.event({ t: 'words', text: ANSWER });
      h.c.event({ t: 'answer', text: ANSWER, person: mia, source, quiet: true });
    })],
    ['whisper hushed', after((h) => {
      h.c.event({ t: 'whisper', asked: 'How far away is the moon?' });
      h.c.input({ t: 'down' });
    })],
    ['whisper kept while written', after((h) => {
      h.c.event({ t: 'whisper', asked: 'How far away is the moon?' });
      h.c.event({ t: 'words', text: 'About' });
      h.c.input({ t: 'tap' });
    })],
    ['pledge writing', after((h) => {
      h.c.event({ t: 'pledging', said: "I'll send you the deck." });
      h.c.event({ t: 'words', text: 'Send Leo' });
    })],
    ['pledge whole', after((h) => {
      h.c.event({ t: 'pledging', said: "I'll send you the deck." });
      h.c.event({ t: 'pledge', pledge: { id: 'p1', text: 'Send Leo the deck.', mine: true, name: 'Leo', person: null, due: null, at: '2026-11-24T12:00:00Z', from: 'talk' }, quiet: true });
    })],
    ['due', (h) => {
      h.c.event({ t: 'pledge', pledge: { id: 'p2', text: 'Mia sends the photos.', mine: false, name: 'Mia', person: mia, due: '1970-01-01T00:00:00Z', at: '1970-01-01T00:00:00Z', from: 'message' }, quiet: true });
      h.clock.advance(5000);
    }],
    ['due, nudged', (h) => {
      h.c.event({ t: 'pledge', pledge: { id: 'p2', text: 'Mia sends the photos.', mine: false, name: 'Mia', person: mia, due: '1970-01-01T00:00:00Z', at: '1970-01-01T00:00:00Z', from: 'message' }, quiet: true });
      h.clock.advance(5000);
      h.c.input({ t: 'tap' });
      h.c.event({ t: 'words', text: 'Hey Mia, any chance' });
    }],
    ['pledge forgotten', after((h) => {
      h.c.event({ t: 'pledging', said: "I'll send you the deck." });
      h.c.input({ t: 'down' });
    })],
    ['error', after((h) => h.c.event({ t: 'error', kind: 'engine' }))],
    ['error offline', after((h) => {
      h.c.link(false);
      h.clock.advance(3000);
    })],
    ['tour', after((h) => h.c.put({ k: 'tour', title: 'Say it', titleLevel: 2, words: 'How far away is the moon?', wordsLevel: 2, hint: '', whispers: true }))],
  ];

  // The settled waiting drafts with the id d1, on which a tap or send it starts the window.
  const SETTLED = ['draft waiting, settled', 'draft answering, waiting, settled', 'draft for a new message, waiting, settled', 'draft unsure, waiting, settled'];

  it('writes no send for any event or input on any card, except a tap or send it on a settled waiting draft', async () => {
    const extra: string[] = [];
    const seen = new Set<string>();
    let cases = 0;
    for (const [cardName, reach] of CARDS) {
      for (const [actionName, act] of [...EVENTS, ...INPUTS]) {
        const settled = SETTLED.includes(cardName);
        if (settled && SENDS.includes(actionName)) continue;
        const h = harness();
        await boot(h);
        reach(h);
        seen.add(state(h));
        const before = h.sends().length;
        act(h);
        h.clock.advance(70_000);
        cases++;
        if (h.sends().length !== before) extra.push(`${cardName} + ${actionName}: ${h.sends().length - before}`);
      }
    }
    expect(extra).toEqual([]);
    expect(cases).toBe(CARDS.length * (EVENTS.length + INPUTS.length) - SETTLED.length * SENDS.length);
    // Every card kind was reached (a draft in each state but the window, which has its own tests).
    expect([...seen].sort()).toEqual(
      ['answer', 'catch', 'dark', 'draft sending', 'draft stopped', 'draft waiting', 'draft writing', 'error', 'failed', 'gone', 'home', 'incoming', 'notfound', 'due', 'offrecord', 'pledge', 'sent', 'source', 'today', 'tour', 'whisper'].sort(),
    );
  }, 60_000);   // about 8,000 cases, each a fresh controller and 70 s of its clock: seconds on a busy machine

  it('writes exactly one send for a tap on a settled waiting draft, from the glasses or the script, or for send it', async () => {
    const drafts: [string, (h: H) => void][] = [
      ['draft waiting, settled', (h) => waiting(h)], ['draft answering, waiting, settled', (h) => replyWaiting(h)],
      ['draft for a new message, waiting, settled', (h) => arrivalWaiting(h)], ['draft unsure, waiting, settled', unsureWaiting],
    ];
    expect(drafts.map(([name]) => name)).toEqual(SETTLED);
    for (const [cardName, reach] of drafts) {
      for (const action of SENDS) {
        const h = await ready();
        reach(h);
        [...EVENTS, ...INPUTS].find(([name]) => name === action)![1](h);
        h.clock.advance(70_000);
        expect([cardName, action, h.sends()]).toEqual([cardName, action, [{ t: 'send', draft: 'd1' }]]);
      }
    }
  });
});

describe('send it, by voice', () => {
  it('starts the window as a tap does: nothing for 1,999 ms, then exactly one send', async () => {
    const h = await ready();
    waiting(h);
    h.c.event({ t: 'sendit', id: 'd1' });
    expect(state(h)).toBe('draft window');
    h.clock.advance(1999);
    expect(h.sends()).toEqual([]);
    h.clock.advance(1);
    expect(h.sends()).toEqual([{ t: 'send', draft: 'd1' }]);
    expect(state(h)).toBe('draft sending');
    h.clock.advance(60_000);
    expect(h.sends()).toHaveLength(1);
  });

  it('does nothing for another id', async () => {
    const h = await ready();
    waiting(h);
    h.c.event({ t: 'sendit', id: 'd2' });
    expect(state(h)).toBe('draft waiting');
    h.clock.advance(70_000);
    expect(h.sends()).toEqual([]);
  });

  it('does nothing, then or later, while the words are still appearing', async () => {
    const h = await ready();
    waiting(h);
    h.settled = false;
    h.c.event({ t: 'sendit', id: 'd1' });
    expect(state(h)).toBe('draft waiting');
    h.settled = true;
    h.clock.advance(70_000);
    expect(h.sends()).toEqual([]);
  });

  it('does nothing while the draft is still written, though its id comes before its words are whole', async () => {
    const h = await ready();
    tellCatch(h);
    h.c.event({ t: 'words', text: 'Running ten' });
    h.c.event({ t: 'sendit', id: 'd1' });
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: DRAFT });
    h.clock.advance(70_000);
    expect(h.sends()).toEqual([]);
  });

  for (const swipe of ['up', 'down'] as const) {
    it(`stops at a swipe ${swipe} at 1,500 ms, as after a tap: no send ever`, async () => {
      const h = await ready();
      waiting(h);
      h.c.event({ t: 'sendit', id: 'd1' });
      h.clock.advance(1500);
      h.c.input({ t: swipe });
      expect(state(h)).toBe('draft stopped');
      h.clock.advance(1500);
      expect(state(h)).toBe('draft waiting');
      h.clock.advance(60_000);
      expect(h.sends()).toEqual([]);
    });
  }

  it('a second send it or a tap in the window starts no second timer and no second send', async () => {
    const h = await ready();
    waiting(h);
    h.c.event({ t: 'sendit', id: 'd1' });
    h.clock.advance(800);
    h.c.event({ t: 'sendit', id: 'd1' });
    h.clock.advance(400);
    h.c.input({ t: 'tap' });
    h.clock.advance(799);
    expect(h.sends()).toEqual([]);
    h.clock.advance(1);
    expect(h.sends()).toEqual([{ t: 'send', draft: 'd1' }]);
    h.clock.advance(10_000);
    expect(h.sends()).toHaveLength(1);
  });

  it('does nothing over a stopped draft; once it waits again, send it starts the window', async () => {
    const h = await ready();
    waiting(h);
    h.c.input({ t: 'tap' });
    h.clock.advance(500);
    h.c.input({ t: 'down' });
    h.c.event({ t: 'sendit', id: 'd1' });
    expect(state(h)).toBe('draft stopped');
    h.clock.advance(1500);
    expect(state(h)).toBe('draft waiting');
    expect(h.sends()).toEqual([]);
    h.c.event({ t: 'sendit', id: 'd1' });
    h.clock.advance(WINDOW_MS);
    expect(h.sends()).toEqual([{ t: 'send', draft: 'd1' }]);
  });

  it('never sends while the lens has not shown the window, as after a tap', async () => {
    const h = await ready();
    h.windowLands = false;
    waiting(h);
    h.c.event({ t: 'sendit', id: 'd1' });
    h.clock.advance(54_999);
    expect(state(h)).toBe('draft window');
    h.clock.advance(1);
    expect(h.card().k).toBe('gone');
    expect(h.sends()).toEqual([]);
  });

  it('while a script plays, it sends on the sample inbox whatever key is stored', async () => {
    const h = await ready({ scripted: true, stored: { 'fidget.key': 'ck_live_0123456789abcdef' } });
    expect(h.c.hello()).toMatchObject({ mode: 'sample' });
    waiting(h);
    h.c.event({ t: 'sendit', id: 'd1' });
    h.clock.advance(WINDOW_MS);
    expect(h.sends()).toEqual([{ t: 'send', draft: 'd1' }]);
    expect(h.c.hello()).toMatchObject({ mode: 'sample' });
    expect(h.c.hello()).not.toHaveProperty('cheslyKey');
  });
});

describe('a draft that answers a message', () => {
  const answering = (h: H) => {
    const c = h.card();
    return c.k === 'draft' || c.k === 'sent' || c.k === 'failed' || c.k === 'gone' ? c.answers : c.k === 'catch' ? c.reply?.message : undefined;
  };

  it('replying puts their message on the catch, and the draft keeps it while it is written and waits', async () => {
    const h = await ready();
    replyCatch(h);
    expect(h.card()).toMatchObject({ k: 'catch', kind: 'tell', person: mia, reply: { chat: 'c-mia', message: ARE_YOU } });
    h.c.event({ t: 'words', text: 'Stuck in traffic' });
    expect(h.card()).toMatchObject({ k: 'draft', state: 'writing', text: 'Stuck in traffic', answers: ARE_YOU });
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: SUGGESTION, answers: ARE_YOU, suggested: true });
    expect(h.card()).toEqual({ k: 'draft', id: 'd1', person: mia, text: SUGGESTION, state: 'waiting', answers: ARE_YOU, suggested: true });
  });

  it('keeps their message in the window, stopped, sending, sent and not sent', async () => {
    const h = await ready();
    replyWaiting(h);
    h.c.input({ t: 'tap' });
    expect([state(h), answering(h)]).toEqual(['draft window', ARE_YOU]);
    h.clock.advance(500);
    h.c.input({ t: 'up' });
    expect([state(h), answering(h)]).toEqual(['draft stopped', ARE_YOU]);
    h.clock.advance(1500);
    h.c.event({ t: 'sendit', id: 'd1' });
    h.clock.advance(WINDOW_MS);
    expect([state(h), answering(h)]).toEqual(['draft sending', ARE_YOU]);
    h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T12:00:00Z', sample: true });
    expect(h.card()).toMatchObject({ k: 'sent', text: SUGGESTION, answers: ARE_YOU });
    for (const certain of [true, false]) {
      const k = await ready();
      replyWaiting(k);
      k.c.input({ t: 'tap' });
      k.clock.advance(WINDOW_MS);
      k.c.event({ t: 'failed', id: 'd1', certain });
      expect(k.card()).toMatchObject({ k: 'failed', certain, answers: ARE_YOU });
    }
  });

  const ends: [string, Card['k'], (h: H) => void][] = [
    ['a swipe drops it', 'gone', (h) => h.c.input({ t: 'down' })],
    ['scratched', 'gone', (h) => h.c.event({ t: 'dismiss', why: 'scratched' })],
    ['it waits too long', 'gone', (h) => h.clock.advance(55_000)],
    ['the link goes down', 'gone', (h) => h.c.link(false)],
  ];
  for (const [name, k, end] of ends) {
    it(`keeps their message when ${name}`, async () => {
      const h = await ready();
      replyWaiting(h);
      end(h);
      expect([h.card().k, answering(h)]).toEqual([k, ARE_YOU]);
    });
  }

  it('shows it for a draft that comes with it and no replying before', async () => {
    const h = await ready();
    tellCatch(h);
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: DRAFT, answers: ARE_YOU });
    expect(h.card()).toEqual({ k: 'draft', id: 'd1', person: mia, text: DRAFT, state: 'waiting', answers: ARE_YOU });
  });

  it('a plain tell with no replying and no answers shows none', async () => {
    const h = await ready();
    waiting(h);
    expect(h.card()).toEqual({ k: 'draft', id: 'd1', person: mia, text: DRAFT, state: 'waiting' });
  });

  it('replying changes nothing over a dark lens, an answer, a question, a waiting draft, or a catch about someone else', async () => {
    const replying: ServerEvent = { t: 'replying', person: mia, message: ARE_YOU };
    const h = await ready();
    h.c.event(replying);
    expect(h.card()).toEqual({ k: 'dark' });
    answer(h);
    const was = h.card();
    h.c.event(replying);
    expect(h.card()).toBe(was);
    const q = await ready();
    q.c.event({ t: 'catch', kind: 'ask' });
    q.c.event(replying);
    expect(q.card()).not.toHaveProperty('reply');
    const w = await ready();
    waiting(w);
    const draft = w.card();
    w.c.event(replying);
    expect(w.card()).toBe(draft);
    const o = await ready();
    tellCatch(o, anna);
    o.c.event(replying);
    expect(o.card()).not.toHaveProperty('reply');
  });

  it('a suggestion becomes the wearer\'s own when a later draft has no suggested, and still shows their message', async () => {
    const h = await ready();
    replyWaiting(h);
    // "Add that she should order for me.": the catch over the draft keeps her message, and so does the changed draft
    h.c.event({ t: 'catch', kind: 'tell' });
    expect(h.card()).toMatchObject({ k: 'catch', reply: { chat: 'c-mia', message: ARE_YOU } });
    h.c.event({ t: 'heard', text: 'Add that she should order for me.', final: true });
    h.c.event({ t: 'person', person: mia });
    expect(h.card()).toMatchObject({ k: 'catch', person: mia, reply: { chat: 'c-mia', message: ARE_YOU } });
    h.c.event({ t: 'words', text: 'Stuck in traffic' });
    expect(answering(h)).toEqual(ARE_YOU);
    h.c.event({ t: 'draft', id: 'd2', person: mia, text: `${SUGGESTION} Order for me?` });
    expect(h.card()).toEqual({ k: 'draft', id: 'd2', person: mia, text: `${SUGGESTION} Order for me?`, state: 'waiting', answers: ARE_YOU });
  });

  it('a line about someone else, or a question, over a reply draft leaves their message behind', async () => {
    const h = await ready();
    replyWaiting(h);
    h.c.event({ t: 'catch', kind: 'tell' });
    h.c.event({ t: 'person', person: anna });
    expect(h.card()).not.toHaveProperty('reply');
    h.c.event({ t: 'words', text: 'Six works' });
    h.c.event({ t: 'draft', id: 'd2', person: anna, text: 'Six works!' });
    expect(answering(h)).toBeUndefined();
    const q = await ready();
    replyWaiting(q);
    q.c.event({ t: 'catch', kind: 'ask' });
    expect(q.card()).not.toHaveProperty('reply');
    const n = await ready();
    replyWaiting(n);
    n.c.event({ t: 'catch', kind: null });
    expect(n.card()).toMatchObject({ reply: { chat: 'c-mia' } });
    n.c.event({ t: 'catch', kind: 'ask' });
    expect(n.card()).not.toHaveProperty('reply');
  });

  it('an answer to a new message: the catch over it shows that message, and the draft keeps it', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.event({ t: 'catch', kind: 'tell' });
    expect(h.card()).toMatchObject({ k: 'catch', person: mia, guess: true, reply: { chat: 'c-mia', message: TABLE } });
    h.c.event({ t: 'person', person: mia });
    h.c.event({ t: 'words', text: 'Perfect' });
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: 'Perfect, see you there!' });
    expect(h.card()).toMatchObject({ k: 'draft', state: 'waiting', answers: TABLE });
    // a question over a new message names nobody, and shows no message
    const q = await ready();
    q.c.event(INCOMING);
    q.c.event({ t: 'catch', kind: 'ask' });
    expect(q.card()).not.toHaveProperty('reply');
  });

  it('the server\'s answers wins over the message the lens showed', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.event({ t: 'catch', kind: 'tell' });
    h.c.event({ t: 'person', person: mia });
    h.c.event({ t: 'replying', person: mia, message: ARE_YOU });
    expect(h.card()).toMatchObject({ reply: { chat: 'c-mia', message: ARE_YOU } });
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: DRAFT, answers: ARE_YOU });
    expect(answering(h)).toEqual(ARE_YOU);
  });
});

describe('a new message the wearer asked to answer', () => {
  it('is the incoming card as it is, and adds no line to today\'s trail', async () => {
    const h = await ready();
    h.c.event({ ...INCOMING, asked: true });
    expect(h.card()).toMatchObject({ k: 'incoming', person: mia, message: TABLE, gist: null });
    expect(h.phone().trail).toEqual([]);
    h.c.event(INCOMING);
    expect(h.phone().trail).toHaveLength(1);
  });

  it('is not a new message arriving: the next socket still brings the first one', async () => {
    const h = await ready();
    h.c.event({ ...INCOMING, asked: true });
    expect(h.c.hello()).not.toHaveProperty('arrived');
  });

  it('what the wearer says next answers it, with it on the catch', async () => {
    const h = await ready();
    h.c.event({ ...INCOMING, asked: true });
    h.c.event({ t: 'catch', kind: 'tell' });
    expect(h.card()).toMatchObject({ k: 'catch', person: mia, reply: { chat: 'c-mia', message: TABLE } });
  });
});

describe('Fidget reads the conversation, on the lens', () => {
  const answering = (h: H) => {
    const c = h.card();
    return c.k === 'draft' || c.k === 'sent' || c.k === 'failed' || c.k === 'gone' ? { answers: c.answers, more: c.more, tall: c.tall } : c.k === 'catch' ? c.reply : undefined;
  };

  it('several of their messages: replying puts them on the catch, and the draft keeps them to its sent card', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: 'tell' });
    h.c.event({ t: 'heard', text: 'Reply to Mia.', final: true });
    h.c.event({ t: 'person', person: mia });
    h.c.event({ t: 'replying', person: mia, message: TABLE, more: [ARE_YOU] });
    expect(h.card()).toMatchObject({ k: 'catch', reply: { chat: 'c-mia', message: TABLE, more: [ARE_YOU] } });
    h.c.event({ t: 'words', text: 'Stuck in' });
    expect(answering(h)).toEqual({ answers: TABLE, more: [ARE_YOU], tall: undefined });
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: SUGGESTION, answers: TABLE, more: [ARE_YOU], suggested: true });
    expect(h.card()).toEqual({ k: 'draft', id: 'd1', person: mia, text: SUGGESTION, state: 'waiting', answers: TABLE, more: [ARE_YOU], suggested: true });
    h.c.input({ t: 'tap' });
    h.clock.advance(WINDOW_MS);
    h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T14:30:00Z', sample: true });
    expect(h.card()).toMatchObject({ k: 'sent', answers: TABLE, more: [ARE_YOU] });
  });

  it('looking: the catch says whose chat he looks in while it is the newest step, and a newer step takes it off', async () => {
    const h = await ready();
    tellCatch(h);
    h.c.event({ t: 'step', step: 'looking', name: 'Sophia Lind' });
    expect(h.card()).toMatchObject({ k: 'catch', person: mia, step: 'looking', looking: 'Sophia Lind' });
    h.c.event({ t: 'step', step: 'writing' });
    expect(h.card()).toMatchObject({ k: 'catch', step: 'writing' });
    expect(h.card()).not.toHaveProperty('looking');
    // a question that looks stays a look in someone's chat, never his own thinking
    const q = await ready();
    q.c.event({ t: 'catch', kind: 'ask' });
    q.c.event({ t: 'step', step: 'looking', name: 'Jonas Berg' });
    q.c.event({ t: 'step', step: 'writing' });
    expect(q.card()).toMatchObject({ k: 'catch', step: 'writing' });
  });

  it('a draft that took what it says from another chat carries where it came from, to its sent card', async () => {
    const h = await ready();
    tellCatch(h);
    h.c.event({ t: 'step', step: 'looking', name: 'Sophia Lind' });
    h.c.event({ t: 'words', text: "Sophia's train" });
    expect(h.card()).not.toHaveProperty('looking');
    const used: Used = { from: 'Sophia Lind', network: 'telegram', at: '2026-11-24T06:40:00Z', text: 'My train gets in tomorrow at 16:42, platform 3' };
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: "Sophia's train gets in tomorrow at 16:42, platform 3.", uses: [used] });
    expect(h.card()).toEqual({ k: 'draft', id: 'd1', person: mia, text: "Sophia's train gets in tomorrow at 16:42, platform 3.", state: 'waiting', uses: [used] });
    h.c.input({ t: 'tap' });
    h.clock.advance(WINDOW_MS);
    h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T14:30:00Z', sample: true });
    expect(h.card()).toMatchObject({ k: 'sent', uses: [used] });
    const d = await ready();
    tellCatch(d);
    d.c.event({ t: 'draft', id: 'd1', person: mia, text: DRAFT, uses: [used] });
    d.c.input({ t: 'down' });
    expect(d.card()).toMatchObject({ k: 'gone', why: 'dropped', uses: [used] });
  });

  it('a new message with its reply ready: the card turns into the reply look, her message keeping its lines, his words typed under it', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.event({ t: 'replying', person: mia, message: TABLE, more: [ARE_YOU] });
    // the earlier message it answers too waits for a page of its own: the turn costs none
    expect(h.card()).toEqual({ k: 'draft', id: null, person: mia, text: '', state: 'writing', answers: TABLE, tall: true, suggested: true, arrived: true });
    h.c.event({ t: 'words', text: 'Stuck in traffic' });
    expect(h.card()).toMatchObject({ k: 'draft', state: 'writing', text: 'Stuck in traffic', answers: TABLE, tall: true, arrived: true });
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: SUGGESTION, answers: TABLE, more: [ARE_YOU], suggested: true, arrived: true });
    expect(h.card()).toEqual({ k: 'draft', id: 'd1', person: mia, text: SUGGESTION, state: 'waiting', answers: TABLE, tall: true, suggested: true, arrived: true });
    // nothing is sent until the wearer taps it, or tells him to
    h.clock.advance(50_000);
    expect(h.sends()).toEqual([]);
  });

  it('a replying over a reply being written puts the messages it names above it, and none it no longer names', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.event({ t: 'replying', person: mia, message: TABLE });
    h.c.event({ t: 'replying', person: mia, message: ARE_YOU });
    expect(h.card()).toEqual({ k: 'draft', id: null, person: mia, text: '', state: 'writing', answers: ARE_YOU, suggested: true, arrived: true });
    const r = await ready();
    replyCatch(r);
    r.c.event({ t: 'words', text: 'Stuck' });
    r.c.event({ t: 'replying', person: mia, message: TABLE, more: [ARE_YOU] });
    r.c.event({ t: 'replying', person: mia, message: ARE_YOU });
    expect(r.card()).toEqual({ k: 'draft', id: null, person: mia, text: 'Stuck', state: 'writing', answers: ARE_YOU });
  });

  it('its message is the same one when the chat writes its time or its sender differently: the card keeps its page', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.event({ t: 'replying', person: mia, message: { ...TABLE, from: 'Mia', at: '2026-11-24T14:28:00.000+00:00', text: ` ${TABLE.text}` } });
    expect(h.card()).toMatchObject({ k: 'draft', answers: TABLE, tall: true, arrived: true });
  });

  it('a new message whose reply answers another message of theirs, or a long one with a gist: the reply look is built with all it answers', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.event({ t: 'replying', person: mia, message: ARE_YOU });
    expect(h.card()).toEqual({ k: 'draft', id: null, person: mia, text: '', state: 'writing', answers: ARE_YOU, suggested: true, arrived: true });
    const g = await ready();
    g.c.event({ ...INCOMING, gist: 'She has the table.' } as ServerEvent);
    g.c.event({ t: 'replying', person: mia, message: TABLE, more: [ARE_YOU] });
    expect(g.card()).toEqual({ k: 'draft', id: null, person: mia, text: '', state: 'writing', answers: TABLE, more: [ARE_YOU], suggested: true, arrived: true });
  });

  it('a new message he looks up a reply for says whose chat, then the reply look keeps saying it until his words begin', async () => {
    const h = await ready();
    h.c.event({ t: 'incoming', person: leo, message: LEO_MSG, gist: null });
    h.c.shown();
    h.c.event({ t: 'step', step: 'looking', name: 'Jonas Berg' });
    expect(h.card()).toEqual({ k: 'incoming', person: leo, message: LEO_MSG, gist: null, suggest: true, looking: 'Jonas Berg' });
    expect(h.phone().trail).toHaveLength(1);   // the same new message: no second line in today's trail
    h.c.event({ t: 'replying', person: leo, message: LEO_MSG });
    expect(h.card()).toMatchObject({ k: 'draft', state: 'writing', text: '', looking: 'Jonas Berg', arrived: true });
    h.c.event({ t: 'words', text: 'By the station' });
    expect(h.card()).not.toHaveProperty('looking');
    h.c.event({ t: 'draft', id: 'd1', person: leo, text: MEET, answers: LEO_MSG, suggested: true, arrived: true, uses: [CLOCK_USED] });
    expect(h.card()).toMatchObject({ k: 'draft', state: 'waiting', answers: LEO_MSG, tall: true, arrived: true, uses: [CLOCK_USED] });
    // the looking line also comes and goes over a reply already being written, before its words
    const w = await ready();
    w.c.event({ t: 'incoming', person: leo, message: LEO_MSG, gist: null });
    w.c.event({ t: 'replying', person: leo, message: LEO_MSG });
    w.c.event({ t: 'step', step: 'looking', name: 'Jonas Berg' });
    expect(w.card()).toMatchObject({ k: 'draft', state: 'writing', looking: 'Jonas Berg' });
    w.c.event({ t: 'step', step: 'writing' });
    expect(w.card()).not.toHaveProperty('looking');
  });

  it('a swipe while his reply to a new message is written leaves the message for later and stops him: nothing of it shows after', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.event({ t: 'replying', person: mia, message: TABLE });
    h.c.event({ t: 'words', text: 'Stuck' });
    h.c.input({ t: 'down' });
    expect(h.card().k).toBe('dark');
    expect(h.written).toEqual([{ t: 'closed' }]);
    // its words and its draft, late, light nothing
    h.c.event({ t: 'words', text: 'Stuck in traffic' });
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: SUGGESTION, answers: TABLE, suggested: true, arrived: true });
    expect(h.card().k).toBe('dark');
    h.clock.advance(60_000);
    expect(h.sends()).toEqual([]);
  });

  it('a swipe on his waiting reply to a new message drops it, and the message counts as seen: the lens goes dark', async () => {
    for (const t of ['down', 'up'] as const) {
      const h = await ready();
      arrivalWaiting(h);
      h.c.input({ t });
      expect(h.card().k).toBe('dark');
      expect(h.written).toEqual([{ t: 'drop' }, { t: 'closed' }]);
      expect(h.phone().trail.map((e) => e.kind)).toEqual(['incoming']);
    }
  });

  it('his reply to a new message comes only over it: over a dark lens, another chat or a line of the wearer\'s it shows nothing', async () => {
    const draft: ServerEvent = { t: 'draft', id: 'd1', person: mia, text: SUGGESTION, answers: TABLE, suggested: true, arrived: true };
    const h = await ready();
    h.c.event(draft);
    expect(h.card().k).toBe('dark');
    const o = await ready();
    o.c.event({ t: 'incoming', person: leo, message: LEO_MSG, gist: null });
    o.c.event(draft);
    expect(o.card()).toMatchObject({ k: 'incoming', person: leo });
    const l = await ready();
    l.c.event(INCOMING);
    l.c.event({ t: 'catch', kind: 'tell' });
    l.c.event(draft);
    expect(l.card().k).toBe('catch');
    // straight over its new message, with no replying before, it shows, her message keeping its lines
    const d = await ready();
    d.c.event(INCOMING);
    d.c.event(draft);
    expect(d.card()).toMatchObject({ k: 'draft', state: 'waiting', answers: TABLE, tall: true, arrived: true });
  });

  it('the wearer\'s own answer out loud over his waiting reply keeps her message above, and the draft is the wearer\'s', async () => {
    const h = await ready();
    arrivalWaiting(h);
    h.c.event({ t: 'catch', kind: 'tell' });
    expect(h.card()).toMatchObject({ k: 'catch', reply: { chat: 'c-mia', message: TABLE, tall: true } });
    h.c.event({ t: 'heard', text: 'On my way, see you in ten!', final: true });
    h.c.event({ t: 'person', person: mia });
    h.c.event({ t: 'words', text: 'On my way' });
    h.c.event({ t: 'draft', id: 'd2', person: mia, text: 'On my way, see you in ten!', answers: TABLE });
    expect(h.card()).toEqual({ k: 'draft', id: 'd2', person: mia, text: 'On my way, see you in ten!', state: 'waiting', answers: TABLE, tall: true });
  });

  it('unsure: the waiting draft asks, a tap sends it, any swipe drops it, and anything new from the server ends the question', async () => {
    const h = await ready();
    unsureWaiting(h);
    expect(h.card()).toMatchObject({ k: 'draft', id: 'd1', state: 'waiting', unsure: true });
    h.c.input({ t: 'tap' });
    expect(h.card()).toMatchObject({ k: 'draft', state: 'window' });
    expect(h.card()).not.toHaveProperty('unsure');
    h.clock.advance(WINDOW_MS);
    expect(h.sends()).toEqual([{ t: 'send', draft: 'd1' }]);
    // a swipe up drops it even with another chat on offer
    const u = await ready();
    waiting(u, anna);
    u.c.event({ t: 'unsure', id: 'd1' });
    u.c.input({ t: 'up' });
    expect(u.card()).toMatchObject({ k: 'gone', why: 'dropped' });
    expect(u.written.filter((m) => m.t === 'other')).toEqual([]);
    // the wrong id, or a draft not waiting, is not asked about
    const w = await ready();
    waiting(w);
    w.c.event({ t: 'unsure', id: 'd2' });
    expect(w.card()).not.toHaveProperty('unsure');
    // send it by voice, a changed draft, or a new line end the question
    for (const next of [{ t: 'sendit', id: 'd1' }, { t: 'draft', id: 'd2', person: mia, text: 'On my way.' }, { t: 'catch', kind: 'tell' }] as ServerEvent[]) {
      const n = await ready();
      unsureWaiting(n);
      n.c.event(next);
      expect([next.t, n.card()]).not.toEqual([next.t, expect.objectContaining({ unsure: true })]);
    }
    // left alone, it waits as any draft does, and goes at the end of its life with nothing sent
    const l = await ready();
    unsureWaiting(l);
    l.clock.advance(55_000);
    expect(l.card()).toMatchObject({ k: 'gone', why: 'expired' });
    expect(l.sends()).toEqual([]);
  });

  it('the hello of a script asks for its one more new message on the sample inbox until it has come; outside a script never', async () => {
    const arrive: Arrive = { chat: 's_leo', text: LEO_MSG.text, afterMs: 60_000 };
    const h = await ready({ scripted: true, arrive, stored: { 'fidget.key': 'ck_live_0123456789abcdef' } });
    expect(h.c.hello()).toEqual({ mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [], arrive });
    h.c.event({ t: 'incoming', person: { ...leo, chat: 's_leo' }, message: { ...LEO_MSG, text: 'Something else.' }, gist: null });
    expect(h.c.hello()).toHaveProperty('arrive');
    h.c.event({ t: 'incoming', person: { ...leo, chat: 's_leo' }, message: LEO_MSG, gist: null });
    expect(h.c.hello()).not.toHaveProperty('arrive');
    const k = await ready({ arrive, stored: { 'fidget.key': 'ck_live_0123456789abcdef' } });
    expect(k.c.hello()).not.toHaveProperty('arrive');
    const t = await ready({ scripted: true, arrive });
    t.c.tour(true);
    expect(t.c.hello()).toEqual({ mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', arrived: true, suggest: false });
  });
});

describe('script mode', () => {
  it('a stored key is not used while a script plays', async () => {
    const KEY = 'ck_live_0123456789abcdef';
    const kept: TrailEntry = { at: '2026-11-24T08:00:00Z', said: 'What did I miss?', who: null, net: null, text: 'Nothing new.', kind: 'answer' };
    const stored = { 'fidget.key': KEY, 'fidget.picked': '["c-real"]', 'fidget.trail': TODAY, [`fidget.trail.${TODAY}`]: JSON.stringify([kept]) };
    const h = await ready({ scripted: true, stored });
    // The sample inbox, nobody picked until a script picks, and no trail of the wearer's own.
    expect(h.c.hello()).toEqual({ mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [] });
    expect(h.phone()).toMatchObject({ mode: 'sample', scripted: true, trail: [] });
    await h.c.setKey(KEY);
    expect(h.c.hello()).toMatchObject({ mode: 'sample' });
    expect(h.c.hello()).not.toHaveProperty('cheslyKey');
    expect(h.phone()).toMatchObject({ mode: 'sample' });
    expect(h.reconnects).toBe(0);
    // What a script picks and the trail it leaves are not stored over the wearer's own.
    h.c.setPicked(['c-mia']);
    expect(h.written.at(-1)).toEqual({ t: 'people', picked: ['c-mia'] });
    expect(h.c.hello()).toMatchObject({ mode: 'sample', picked: ['c-mia'] });
    h.c.event(INCOMING);
    expect(h.phone().trail).toHaveLength(1);
    h.c.clearTrail();
    await Promise.resolve();
    expect(h.store.get('fidget.picked')).toBe('["c-real"]');
    expect(h.store.get(`fidget.trail.${TODAY}`)).toBe(JSON.stringify([kept]));
    expect(h.store.get('fidget.key')).toBe(KEY);
  });

  it('tells the phone page when no script plays', async () => {
    const h = await ready();
    expect(h.phone()).toMatchObject({ scripted: false });
  });

  it('ignores a tap from the glasses on a draft and acts on one from the script', async () => {
    const h = await ready({ scripted: true });
    waiting(h);
    h.c.input({ t: 'tap' }, 'glasses');
    h.clock.advance(5000);
    expect(h.sends()).toEqual([]);
    expect(state(h)).toBe('draft waiting');
    h.c.input({ t: 'tap' }, 'script');
    h.clock.advance(WINDOW_MS);
    expect(h.sends()).toEqual([{ t: 'send', draft: 'd1' }]);
  });

  it('ignores the glasses double tap, swipes, hold and menu, but not front and worn', async () => {
    const h = await ready({ scripted: true });
    waiting(h);
    for (const i of [{ t: 'double' }, { t: 'up' }, { t: 'down' }, { t: 'hold', on: true }, { t: 'menu', id: MENU.record }] as Input[]) h.c.input(i);
    expect(h.exits).toBe(0);
    expect(state(h)).toBe('draft waiting');
    expect(h.written).toEqual([]);
    h.c.input({ t: 'front', on: false });
    expect(h.ears().front).toBe(false);
    h.c.input({ t: 'worn', on: false });
    expect(h.ears().worn).toBe(false);
  });
});

describe('the result of a send', () => {
  it('adds one to the stored count for today and shows it, for the flight id', async () => {
    const h = await ready({ stored: { [`fidget.sent.${TODAY}`]: '2' } });
    sending(h);
    h.c.event({ t: 'sending', id: 'd1' });
    expect(state(h)).toBe('draft sending');
    h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T12:05:00Z', sample: false });
    expect(h.store.get(`fidget.sent.${TODAY}`)).toBe('3');
    expect(h.card()).toEqual({ k: 'sent', person: mia, text: DRAFT, at: '2026-11-24T12:05:00Z', sample: false, count: 3 });
  });

  it('does not count a sample send', async () => {
    const h = await ready({ stored: { [`fidget.sent.${TODAY}`]: '2' } });
    sending(h);
    h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T12:05:00Z', sample: true });
    expect(h.store.get(`fidget.sent.${TODAY}`)).toBe('2');
    expect(h.card()).toMatchObject({ k: 'sent', sample: true, count: 2 });
  });

  it('changes nothing for a sent with another id', async () => {
    const h = await ready();
    sending(h);
    const shown = h.cards.length;
    h.c.event({ t: 'sent', id: 'd2', at: '2026-11-24T12:05:00Z', sample: false });
    h.c.event({ t: 'failed', id: 'd2', certain: true });
    expect(h.cards.length).toBe(shown);
    expect(state(h)).toBe('draft sending');
    expect(h.store.has(`fidget.sent.${TODAY}`)).toBe(false);
  });

  it('leaves a sending draft alone at dismiss scratched, and shows sent when it comes', async () => {
    const h = await ready();
    sending(h);
    const shown = h.cards.length;
    h.c.event({ t: 'dismiss', why: 'scratched' });
    expect(h.cards.length).toBe(shown);
    expect(state(h)).toBe('draft sending');
    h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T12:05:00Z', sample: false });
    expect(h.card().k).toBe('sent');
  });

  it('shows gone dropped at dismiss dropped while sending, and changes nothing in any other state', async () => {
    const h = await ready();
    sending(h);
    h.c.event({ t: 'dismiss', why: 'dropped' });
    expect(h.card()).toEqual({ k: 'gone', text: DRAFT, why: 'dropped', person: mia });
    h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T12:05:00Z', sample: false });
    expect(h.card().k).toBe('gone');

    const others: [string, (h: H) => void][] = [
      ['writing', (h) => {
        tellCatch(h);
        h.c.event({ t: 'words', text: 'Running' });
      }],
      ['waiting', (h) => waiting(h)],
      ['window', (h) => {
        waiting(h);
        h.c.input({ t: 'tap' });
      }],
      ['stopped', (h) => {
        waiting(h);
        h.c.input({ t: 'tap' });
        h.c.input({ t: 'down' });
      }],
    ];
    for (const [name, reach] of others) {
      const g = await ready();
      reach(g);
      expect(state(g)).toBe(`draft ${name}`);
      const shown = g.cards.length;
      g.c.event({ t: 'dismiss', why: 'dropped' });
      expect(g.cards.length).toBe(shown);
    }
  });

  it('shows failed, not certain, after 12 s with no result', async () => {
    const h = await ready();
    sending(h);
    h.clock.advance(11_999);
    expect(state(h)).toBe('draft sending');
    h.clock.advance(1);
    expect(h.card()).toEqual({ k: 'failed', person: mia, text: DRAFT, certain: false });
    h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T12:05:00Z', sample: false });
    expect(h.card().k).toBe('failed');
  });

  it('shows failed, not certain, when the link goes down while sending', async () => {
    const h = await ready();
    sending(h);
    h.c.link(false);
    expect(h.card()).toEqual({ k: 'failed', person: mia, text: DRAFT, certain: false });
  });

  it('shows the failure the server reports for the flight', async () => {
    const h = await ready();
    sending(h);
    h.c.event({ t: 'failed', id: 'd1', certain: true });
    expect(h.card()).toEqual({ k: 'failed', person: mia, text: DRAFT, certain: true });
  });
});

describe('the link', () => {
  it('drops a waiting draft when it goes down, and a later tap writes nothing', async () => {
    const h = await ready();
    waiting(h);
    h.c.link(false);
    expect(h.card()).toEqual({ k: 'gone', text: DRAFT, why: 'dropped', person: mia });
    h.c.link(true);
    h.c.input({ t: 'tap' });
    h.clock.advance(10_000);
    expect(h.sends()).toEqual([]);
  });

  it('shows offline after 3 s down, and ready clears it', async () => {
    const h = await ready();
    h.c.link(false);
    expect(h.ears().ready).toBe(false);
    h.clock.advance(2999);
    expect(h.card().k).toBe('dark');
    h.clock.advance(1);
    expect(h.card()).toEqual({ k: 'error', kind: 'offline' });
    expect(h.phone().status).toBe('offline');
    h.clock.advance(60_000);
    expect(h.card()).toEqual({ k: 'error', kind: 'offline' });
    h.c.link(true);
    expect(h.card().k).toBe('error');
    h.c.event(READY);
    expect(h.card().k).toBe('dark');
    expect(h.phone().status).toBe('listening');
    expect(h.ears().ready).toBe(true);
  });

  it('waits for a gone card before it says offline', async () => {
    const h = await ready();
    waiting(h);
    h.c.link(false);
    h.clock.advance(2300);
    expect(h.card().k).toBe('dark');
    h.clock.advance(700);
    expect(h.card()).toEqual({ k: 'error', kind: 'offline' });

    const g = await ready();
    sending(g);
    g.c.link(false);
    g.clock.advance(3000);
    expect(g.card().k).toBe('failed');
    g.clock.advance(3000);
    expect(g.card()).toEqual({ k: 'error', kind: 'offline' });
  });

  it('says offline when the server never answers after the start', async () => {
    const h = harness();
    await h.c.start();
    expect(h.card().k).toBe('dark');
    expect(h.phone().status).toBe('starting');
    h.clock.advance(2999);
    expect(h.card().k).toBe('dark');
    h.clock.advance(1);
    expect(h.card()).toEqual({ k: 'error', kind: 'offline' });
    expect(h.phone().status).toBe('offline');
  });

  it('shows Not set up for a refused key with the link up, never offline, and the phone says notsetup', async () => {
    const h = harness({ stored: { 'fidget.key': 'ck_live_0123456789abcdef' } });
    await h.c.start();
    h.c.link(true);
    h.c.event({ t: 'error', kind: 'chesly_key' });
    expect(h.card()).toEqual({ k: 'error', kind: 'chesly_key' });
    expect(h.phone()).toMatchObject({ status: 'notsetup', keyProblem: 'refused', mode: 'account' });
    h.clock.advance(60_000);
    expect(h.cards.some((c) => c.k === 'error' && c.kind === 'offline')).toBe(false);
    expect(h.phone().status).toBe('notsetup');
  });

  it('marks a missing plan on the phone', async () => {
    const h = await ready();
    h.c.event({ t: 'error', kind: 'chesly_plan' });
    expect(h.card()).toEqual({ k: 'error', kind: 'chesly_plan' });
    expect(h.phone()).toMatchObject({ status: 'notsetup', keyProblem: 'plan' });
    h.c.event(READY);
    expect(h.phone()).toMatchObject({ status: 'listening', keyProblem: 'none' });
  });

  it('keeps the send limit wait on the card and lets the flight go', async () => {
    const h = await ready();
    sending(h);
    h.c.event({ t: 'error', kind: 'send_limit', retryIn: 40 });
    expect(h.card()).toEqual({ k: 'error', kind: 'send_limit', retryIn: 40 });
    h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T12:05:00Z', sample: false });
    expect(h.card().k).toBe('error');
  });
});

describe('from server events to cards', () => {
  it('declines a draft the lens cannot show whole, and drops it on the server', async () => {
    const h = await ready({ fits: (text) => text.length <= DRAFT.length });
    tellCatch(h);
    const long = `${DRAFT} And a great deal more that would run past the fourth line.`;
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: long });
    expect(h.card()).toEqual({ k: 'gone', text: 'Tell Mia I am ten minutes late.', why: 'declined', person: mia });
    expect(h.written.at(-1)).toEqual({ t: 'drop' });
    h.c.input({ t: 'tap' });
    h.clock.advance(10_000);
    expect(h.sends()).toEqual([]);

    const g = await ready({ fits: (text) => text.length <= DRAFT.length });
    waiting(g);
    expect(state(g)).toBe('draft waiting');
  });

  it('turns words on a tell catch into a draft being written, then waiting at the draft event', async () => {
    const h = await ready();
    tellCatch(h);
    h.c.event({ t: 'words', text: 'Running' });
    expect(h.card()).toEqual({ k: 'draft', id: null, person: mia, text: 'Running', state: 'writing' });
    h.c.event({ t: 'words', text: 'Running ten minutes' });
    expect(h.card()).toEqual({ k: 'draft', id: null, person: mia, text: 'Running ten minutes', state: 'writing' });
    h.c.event({ t: 'draft', id: 'd1', person: mia, text: DRAFT });
    expect(h.card()).toEqual({ k: 'draft', id: 'd1', person: mia, text: DRAFT, state: 'waiting' });
  });

  it('holds back an ask that may still be Not found, and writes the answer once it is not', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: 'ask' });
    h.c.event({ t: 'person', person: mia });
    const shown = h.cards.length;
    h.c.event({ t: 'words', text: 'Not fou' });
    expect(h.cards.length).toBe(shown);
    expect(h.card().k).toBe('catch');
    h.c.event({ t: 'words', text: 'By the' });
    expect(h.card()).toEqual({ k: 'answer', person: mia, text: 'By the', source: null });
    h.c.event({ t: 'words', text: 'By the station' });
    expect(h.card()).toEqual({ k: 'answer', person: mia, text: 'By the station', source: null });
    h.c.event({ t: 'answer', text: ANSWER, person: mia, source });
    expect(h.card()).toEqual({ k: 'answer', person: mia, text: ANSWER, source });
  });

  it('needs a person before words become a draft', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: 'tell' });
    h.c.event({ t: 'words', text: 'Running' });
    expect(h.card().k).toBe('catch');
  });

  it('changes nothing for a heard, person, step or words with no catch up', async () => {
    const h = await ready();
    const shown = h.cards.length;
    h.c.event({ t: 'heard', text: 'Tell Mia yes.', final: true });
    h.c.event({ t: 'person', person: mia });
    h.c.event({ t: 'step', step: 'reading' });
    h.c.event({ t: 'words', text: 'Yes' });
    expect(h.cards.length).toBe(shown);
    expect(h.card().k).toBe('dark');

    const g = await ready();
    answer(g);
    const before = g.cards.length;
    g.c.event({ t: 'heard', text: 'Something else', final: false });
    g.c.event({ t: 'person', person: anna });
    g.c.event({ t: 'step', step: 'writing' });
    expect(g.cards.length).toBe(before);
  });

  it('keeps one card through catch(null), person, heard and catch(tell)', async () => {
    const h = await ready();
    const from = h.cards.length;
    h.c.event({ t: 'catch', kind: null });
    expect(h.card()).toEqual({ k: 'catch', kind: null, heard: '', person: null, step: null });
    h.c.event({ t: 'person', person: mia });
    h.c.event({ t: 'heard', text: 'Tell Mia I', final: false });
    h.c.event({ t: 'heard', text: 'Tell Mia I am late.', final: true });
    h.c.event({ t: 'catch', kind: 'tell' });
    expect(h.card()).toEqual({ k: 'catch', kind: 'tell', heard: 'Tell Mia I am late.', person: mia, step: null });
    expect(h.cards.slice(from).every((c) => c.k === 'catch')).toBe(true);
  });

  it('starts a fresh card for a catch(ask) while a tell is up', async () => {
    const h = await ready();
    tellCatch(h);
    h.c.event({ t: 'step', step: 'writing' });
    h.c.event({ t: 'catch', kind: 'ask' });
    expect(h.card()).toEqual({ k: 'catch', kind: 'ask', heard: '', person: null, step: null });
  });

  it('follows the steps on a catch', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: null });
    h.c.event({ t: 'heard', text: 'Where did Mia say to meet?', final: true });
    h.c.event({ t: 'step', step: 'finding' });
    expect(h.card()).toMatchObject({ k: 'catch', step: 'finding' });
    h.c.event({ t: 'catch', kind: 'ask' });
    h.c.event({ t: 'person', person: mia });
    h.c.event({ t: 'step', step: 'reading' });
    expect(h.card()).toEqual({ k: 'catch', kind: 'ask', heard: 'Where did Mia say to meet?', person: mia, step: 'reading' });
  });

  it('says what was heard on not found and on a declined line', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: 'ask' });
    h.c.event({ t: 'heard', text: 'What did Mia say about the boat?', final: true });
    h.c.event({ t: 'person', person: mia });
    h.c.event({ t: 'notfound', person: mia });
    expect(h.card()).toEqual({ k: 'notfound', person: mia, heard: 'What did Mia say about the boat?' });

    const g = await ready();
    g.c.event({ t: 'catch', kind: 'tell' });
    g.c.event({ t: 'heard', text: 'Tell Mia something rude.', final: true });
    g.c.event({ t: 'dismiss', why: 'declined' });
    expect(g.card()).toEqual({ k: 'gone', text: 'Tell Mia something rude.', why: 'declined', person: null });

    const p = await ready();
    p.c.event({ t: 'catch', kind: 'tell' });
    p.c.event({ t: 'heard', text: 'Tell Mia something rude.', final: true });
    p.c.event({ t: 'person', person: mia });
    p.c.event({ t: 'dismiss', why: 'declined' });
    expect(p.card()).toEqual({ k: 'gone', text: 'Tell Mia something rude.', why: 'declined', person: mia });
  });

  it('goes dark at not_for_fidget only with a catch up', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: null });
    h.c.event({ t: 'dismiss', why: 'not_for_fidget' });
    expect(h.card().k).toBe('dark');

    const g = await ready();
    waiting(g);
    g.c.event({ t: 'dismiss', why: 'not_for_fidget' });
    expect(state(g)).toBe('draft waiting');
  });

  it('scratches what is up', async () => {
    const h = await ready();
    waiting(h);
    h.c.event({ t: 'dismiss', why: 'scratched' });
    expect(h.card()).toEqual({ k: 'gone', text: DRAFT, why: 'scratched', person: mia });

    const g = await ready();
    tellCatch(g);
    g.c.event({ t: 'dismiss', why: 'scratched' });
    expect(g.card()).toEqual({ k: 'gone', text: 'Tell Mia I am ten minutes late.', why: 'scratched', person: mia });

    const n = await ready();
    n.c.event({ t: 'catch', kind: null });
    n.c.event({ t: 'heard', text: 'Tell Mia', final: false });
    n.c.event({ t: 'dismiss', why: 'scratched' });
    expect(n.card()).toEqual({ k: 'gone', text: 'Tell Mia', why: 'scratched', person: null });

    const e = await ready();
    e.c.input({ t: 'hold', on: true });
    expect(e.card().k).toBe('catch');
    e.c.event({ t: 'dismiss', why: 'scratched' });
    expect(e.card().k).toBe('dark');
    expect(e.cards.some((c) => c.k === 'gone')).toBe(false);

    const a = await ready();
    answer(a);
    a.c.event({ t: 'dismiss', why: 'scratched' });
    expect(a.card().k).toBe('dark');

    for (const reach of [(x: H) => x.c.event({ t: 'offrecord', off: true }), () => {}]) {
      const x = await ready();
      reach(x);
      const shown = x.cards.length;
      x.c.event({ t: 'dismiss', why: 'scratched' });
      expect(x.cards.length).toBe(shown);
    }
  });

  it('goes off the record and back at the server word', async () => {
    const h = await ready();
    h.c.event({ t: 'offrecord', off: true });
    expect(h.card()).toEqual({ k: 'offrecord' });
    expect(h.c.at()).toEqual({ listen: 'always', record: true });
    expect(h.ears().record).toBe(true);
    expect(h.phone().status).toBe('offrecord');
    h.c.event({ t: 'offrecord', off: false });
    expect(h.card()).toEqual({ k: 'catch', kind: null, heard: '', person: null, step: null });
    expect(h.c.at().record).toBe(false);
    expect(h.ears().record).toBe(false);
  });

  it('changes nothing for an event this build does not know', async () => {
    const h = await ready();
    waiting(h);
    const shown = h.cards.length;
    const heard = h.hearing.length;
    const phones = h.phones.length;
    h.c.event({ t: 'new_thing' } as unknown as ServerEvent);
    expect(h.cards.length).toBe(shown);
    expect(h.hearing.length).toBe(heard);
    expect(h.phones.length).toBe(phones);
    expect(h.written).toEqual([]);
  });
});

describe('input on each card', () => {
  it('shows the source at a tap on an answer, and the answer again at a second tap', async () => {
    const h = await ready();
    answer(h);
    h.c.input({ t: 'tap' });
    expect(h.card()).toEqual({ k: 'source', person: mia, text: ANSWER, source });
    h.c.input({ t: 'tap' });
    expect(h.card()).toEqual({ k: 'answer', person: mia, text: ANSWER, source });
  });

  it('asks for another chat at up on a draft whose person has others, and the next catch shows what was said', async () => {
    const h = await ready();
    waiting(h, anna);
    h.c.input({ t: 'up' });
    expect(h.written).toEqual([{ t: 'other' }]);
    expect(state(h)).toBe('draft waiting');
    h.c.event({ t: 'catch', kind: 'tell' });
    expect(h.card()).toEqual({ k: 'catch', kind: 'tell', heard: 'Tell Mia I am ten minutes late.', person: null, step: null });
    h.c.event({ t: 'catch', kind: 'tell' });
    expect(h.card()).toMatchObject({ k: 'catch', heard: '' });
  });

  it('asks for another chat at up on an answer whose person has others', async () => {
    const h = await ready();
    answer(h, anna);
    h.c.input({ t: 'up' });
    expect(h.written).toEqual([{ t: 'other' }]);
    h.c.event({ t: 'catch', kind: 'ask' });
    expect(h.card()).toMatchObject({ k: 'catch', kind: 'ask', heard: 'Where did Mia say to meet?' });
  });

  it('drops a draft at up when its person has no others, and at down', async () => {
    for (const swipe of ['up', 'down'] as const) {
      const h = await ready();
      waiting(h);
      h.c.input({ t: swipe });
      expect(h.written).toEqual([{ t: 'drop' }]);
      expect(h.card()).toEqual({ k: 'gone', text: DRAFT, why: 'dropped', person: mia });
    }
    const g = await ready();
    waiting(g, anna);
    g.c.input({ t: 'down' });
    expect(g.written).toEqual([{ t: 'drop' }]);
  });

  it('does nothing on a draft being written, stopped or sending', async () => {
    const h = await ready();
    tellCatch(h);
    h.c.event({ t: 'words', text: 'Running' });
    const shown = h.cards.length;
    for (const t of ['tap', 'up', 'down'] as const) h.c.input({ t });
    expect(h.cards.length).toBe(shown);
    expect(h.written).toEqual([]);
  });

  it('closes an answer at up with no others and at down, and a source at up and down', async () => {
    for (const t of ['up', 'down'] as const) {
      const h = await ready();
      answer(h);
      h.c.input({ t });
      expect(h.card().k).toBe('dark');
      const g = await ready();
      answer(g, anna);
      g.c.input({ t: 'tap' });
      g.c.input({ t });
      expect(g.card().k).toBe('dark');
    }
  });

  it('drops the line at a swipe on a catch, and ignores a tap', async () => {
    const h = await ready();
    tellCatch(h);
    h.c.input({ t: 'tap' });
    expect(h.card().k).toBe('catch');
    h.c.input({ t: 'down' });
    expect(h.written).toEqual([{ t: 'drop' }]);
    expect(h.card().k).toBe('dark');
  });

  it('drops the line when an answer being written is closed, so it does not come back', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: 'ask' });
    h.c.event({ t: 'person', person: mia });
    h.c.event({ t: 'words', text: 'By the' });
    h.c.input({ t: 'down' });
    expect(h.card().k).toBe('dark');
    expect(h.written).toEqual([{ t: 'drop' }]);
  });

  it('closes failed, error, notfound, gone and sent at any press', async () => {
    const reach: ((h: H) => void)[] = [
      (h) => {
        sending(h);
        h.c.event({ t: 'failed', id: 'd1', certain: true });
      },
      (h) => h.c.event({ t: 'error', kind: 'engine' }),
      (h) => h.c.event({ t: 'notfound', person: null }),
      (h) => h.c.event({ t: 'dismiss', why: 'declined' }),
      (h) => {
        sending(h);
        h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T12:05:00Z', sample: true });
      },
    ];
    for (const r of reach) {
      for (const t of ['tap', 'up', 'down'] as const) {
        const h = await ready();
        r(h);
        expect(h.card().k).not.toBe('dark');
        h.c.input({ t });
        expect(h.card().k).toBe('dark');
      }
    }
  });

  it('listens again at a tap on off the record, or on the home card a tap on a dark lens shows while off the record', async () => {
    const h = await ready();
    h.c.event({ t: 'offrecord', off: true });
    h.c.input({ t: 'up' });
    expect(h.card().k).toBe('offrecord');
    h.c.input({ t: 'tap' });
    expect(h.written).toEqual([{ t: 'record', off: false }]);
    expect(h.c.at().record).toBe(false);

    const g = await ready();
    g.c.event({ t: 'offrecord', off: true });
    g.clock.advance(4000);
    expect(g.card().k).toBe('dark');
    g.c.input({ t: 'down' });
    expect(g.written).toEqual([]);
    g.c.input({ t: 'tap' });
    expect(g.card()).toEqual({ k: 'home', text: '', state: 'waiting' });
    expect(g.c.at().record).toBe(true);
    g.c.event({ t: 'answer', text: NOBODY, person: null, source: null });
    g.c.input({ t: 'tap' });
    expect(g.written).toEqual([{ t: 'now' }, { t: 'record', off: false }]);
    expect(g.c.at().record).toBe(false);
  });

  it('does nothing at a swipe on a dark lens', async () => {
    const h = harness();
    await boot(h);
    for (const t of ['up', 'down'] as const) h.c.input({ t });
    expect(h.card().k).toBe('dark');
    expect(h.written).toEqual([]);
  });

  it('exits at a double tap on any card', async () => {
    const h = await ready();
    h.c.input({ t: 'double' });
    waiting(h);
    h.c.input({ t: 'double' });
    expect(h.exits).toBe(2);
    expect(state(h)).toBe('draft waiting');
  });
});

describe('a hold', () => {
  it('shows Listening at once on a dark lens, and writes its end 350 ms after the release', async () => {
    const h = await ready();
    h.c.input({ t: 'hold', on: true });
    expect(h.card()).toEqual({ k: 'catch', kind: null, heard: '', person: null, step: null });
    expect(h.ears().held).toBe(true);
    expect(h.written).toEqual([{ t: 'hold', on: true }]);
    h.c.input({ t: 'hold', on: false });
    expect(h.ears().held).toBe(false);
    h.clock.advance(HOLD_END_MS - 1);
    expect(h.written).toEqual([{ t: 'hold', on: true }]);
    h.clock.advance(1);
    expect(h.written).toEqual([{ t: 'hold', on: true }, { t: 'hold', on: false }]);
  });

  it('leaves a draft up', async () => {
    const h = await ready();
    waiting(h);
    h.c.input({ t: 'hold', on: true });
    expect(state(h)).toBe('draft waiting');
    expect(h.written).toEqual([{ t: 'hold', on: true }]);
  });

  it('shows nothing while off the record', async () => {
    const h = await ready();
    h.c.event({ t: 'offrecord', off: true });
    h.clock.advance(4000);
    h.c.input({ t: 'hold', on: true });
    expect(h.card().k).toBe('dark');
  });

  it('keeps the order of its ends when a new hold starts within 350 ms', async () => {
    const h = await ready();
    h.c.input({ t: 'hold', on: true });
    h.c.input({ t: 'hold', on: false });
    h.clock.advance(100);
    h.c.input({ t: 'hold', on: true });
    h.clock.advance(1000);
    expect(h.written).toEqual([
      { t: 'hold', on: true },
      { t: 'hold', on: false },
      { t: 'hold', on: true },
    ]);
  });
});

describe('an error from the speech service', () => {
  it('changes nothing on a dark lens with no hold, and the phone says nohear for 30 s', async () => {
    const h = await ready();
    const shown = h.cards.length;
    h.c.event({ t: 'error', kind: 'speech' });
    expect(h.cards.length).toBe(shown);
    expect(h.phone().status).toBe('nohear');
    h.clock.advance(29_999);
    expect(h.phone().status).toBe('nohear');
    h.clock.advance(1);
    expect(h.phone().status).toBe('listening');
  });

  it("shows Can't hear during a hold, and within 5 s of its end", async () => {
    const h = await ready();
    h.c.input({ t: 'hold', on: true });
    h.c.event({ t: 'error', kind: 'speech' });
    expect(h.card()).toEqual({ k: 'error', kind: 'speech' });

    const g = await ready();
    g.c.input({ t: 'hold', on: true });
    g.c.input({ t: 'hold', on: false });
    g.clock.advance(3000);
    g.c.event({ t: 'error', kind: 'speech' });
    expect(g.card()).toEqual({ k: 'error', kind: 'speech' });
  });

  it('shows on a catch, and leaves a waiting draft', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: null });
    h.c.event({ t: 'error', kind: 'speech' });
    expect(h.card()).toEqual({ k: 'error', kind: 'speech' });

    const g = await ready();
    waiting(g);
    g.c.event({ t: 'error', kind: 'speech' });
    expect(state(g)).toBe('draft waiting');
  });
});

describe('how long a card stays', () => {
  it('sent 2.5 s', async () => {
    const h = await ready();
    sending(h);
    h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T12:05:00Z', sample: false });
    lasts(h, 2500, 'sent');
  });

  it('an answer stays 6 s plus 60 ms a character from when the lens has shown it whole, at least 8 s, and shows it is leaving 2 s before', async () => {
    const h = await ready();
    answer(h);
    h.clock.advance(30_000);
    expect(h.card()).toEqual({ k: 'answer', person: mia, text: ANSWER, source });
    h.c.shown();
    h.clock.advance(5999);
    expect(h.card()).toEqual({ k: 'answer', person: mia, text: ANSWER, source });
    h.clock.advance(1);
    expect(h.card()).toEqual({ k: 'answer', person: mia, text: ANSWER, source, leaving: true });
    lasts(h, 2000, 'answer');
  });

  it('counts the characters of the answer, and never stays over 25 s', async () => {
    for (const [length, ms] of [[150, 15_000], [300, 24_000], [400, 25_000]] as const) {
      const h = await ready();
      answer(h);
      h.c.event({ t: 'answer', text: 'a'.repeat(length), person: mia, source });
      h.c.shown();
      h.clock.advance(ms - 2001);
      expect(h.card()).not.toHaveProperty('leaving');
      h.clock.advance(1);
      expect(h.card()).toMatchObject({ k: 'answer', leaving: true });
      lasts(h, 2000, 'answer');
    }
  });

  it('counts the characters of every message in a message view', async () => {
    const h = await ready();
    const long = { ...source, thread: [{ ...source.thread[0], text: 'b'.repeat(100) }, { ...source.thread[0], text: 'c'.repeat(50), mine: true }], hit: 0 };
    h.c.event({ t: 'answer', text: ANSWER, person: mia, source: long });
    h.c.input({ t: 'tap' });
    expect(h.card().k).toBe('source');
    h.c.shown();
    h.clock.advance(15_000 - 2000);
    expect(h.card()).toMatchObject({ k: 'source', leaving: true });
    lasts(h, 2000, 'source');
  });

  it('counts only the messages of a message view that are on the lens, as the lens cuts them', async () => {
    const bubble = source.thread[0];
    const four = {
      ...source,
      thread: [
        { ...bubble, text: 'a'.repeat(300) },
        { ...bubble, text: 'b'.repeat(400), mine: true },
        { ...bubble, text: 'c'.repeat(100) },
        { ...bubble, text: 'd'.repeat(50) },
      ],
      hit: 2,
    };
    const h = await ready({ onLens: (card) => card.source.thread.slice(2).map((b) => b.text) });
    h.c.event({ t: 'answer', text: ANSWER, person: mia, source: four });
    h.c.input({ t: 'tap' });
    expect(h.card().k).toBe('source');
    h.c.shown();
    h.clock.advance(15_000 - 2001);
    expect(h.card()).not.toHaveProperty('leaving');
    h.clock.advance(1);
    expect(h.card()).toMatchObject({ k: 'source', leaving: true });
    lasts(h, 2000, 'source');
  });

  it('brings a leaving card back to full at a tap, for a fresh time to read, and does nothing else', async () => {
    const h = await ready();
    answer(h);
    h.c.shown();
    h.clock.advance(6000);
    const shown = h.cards.length;
    h.c.input({ t: 'tap' });
    expect(h.card()).toEqual({ k: 'answer', person: mia, text: ANSWER, source });
    expect(h.cards.length).toBe(shown + 1);
    expect(h.written).toEqual([{ t: 'keep' }]);   // Mia stays on the lens for as long
    h.clock.advance(5999);
    expect(h.card()).not.toHaveProperty('leaving');
    h.clock.advance(1);
    expect(h.card()).toMatchObject({ leaving: true });
    lasts(h, 2000, 'answer');
  });

  it('keeps a message view the same way, and a tap on it before it is leaving goes back to the answer and starts the time again', async () => {
    const h = await ready();
    answer(h);
    h.c.input({ t: 'tap' });
    h.c.shown();
    h.clock.advance(6000);
    expect(h.card()).toEqual({ k: 'source', person: mia, text: ANSWER, source, leaving: true });
    h.c.input({ t: 'tap' });
    expect(h.card()).toEqual({ k: 'source', person: mia, text: ANSWER, source });
    h.clock.advance(3000);
    h.c.input({ t: 'tap' });
    expect(h.card()).toEqual({ k: 'answer', person: mia, text: ANSWER, source });
    expect(h.written).toEqual([{ t: 'keep' }, { t: 'keep' }, { t: 'keep' }]);
    h.clock.advance(10_000);
    expect(h.card().k).toBe('answer');
    h.c.shown();
    h.clock.advance(6000);
    expect(h.card()).toMatchObject({ k: 'answer', leaving: true });
  });

  it('closes a leaving card at once at a swipe, and asks for another chat at up when there is one', async () => {
    for (const t of ['up', 'down'] as const) {
      const h = await ready();
      answer(h);
      h.c.shown();
      h.clock.advance(6000);
      h.c.input({ t });
      expect(h.card().k).toBe('dark');
      const g = await ready();
      answer(g);
      g.c.input({ t: 'tap' });
      g.c.shown();
      g.clock.advance(6000);
      g.c.input({ t });
      expect(g.card().k).toBe('dark');
    }
    const a = await ready();
    answer(a, anna);
    a.c.shown();
    a.clock.advance(6000);
    a.c.input({ t: 'up' });
    expect(a.written).toEqual([{ t: 'other' }]);
  });

  it('takes no notice of the lens being shown whole on any other card, or twice', async () => {
    const h = await ready();
    waiting(h);
    h.c.shown();
    h.clock.advance(54_999);
    expect(state(h)).toBe('draft waiting');
    const g = await ready();
    answer(g);
    g.c.shown();
    g.clock.advance(3000);
    g.c.shown();
    g.clock.advance(3000);
    expect(g.card()).toMatchObject({ leaving: true });
  });

  it('not found 4 s, gone 2.3 s, failed 6 s, error 5 s, off the record 4 s', async () => {
    const h = await ready();
    h.c.event({ t: 'notfound', person: null });
    lasts(h, 4000, 'notfound');
    h.c.event({ t: 'dismiss', why: 'declined' });
    lasts(h, 2300, 'gone');
    h.c.event({ t: 'error', kind: 'chesly_down' });
    lasts(h, 5000, 'error');
    h.c.event({ t: 'offrecord', off: true });
    lasts(h, 4000, 'offrecord');

    const g = await ready();
    sending(g);
    g.c.event({ t: 'failed', id: 'd1', certain: true });
    lasts(g, 6000, 'failed');
  });

  it('keeps the offline error up', async () => {
    const h = await ready();
    h.c.link(false);
    h.clock.advance(3000);
    h.clock.advance(10 * 60_000);
    expect(h.card()).toEqual({ k: 'error', kind: 'offline' });
  });

  it('a catch 8 s after the last server event for it', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: null });
    h.clock.advance(5000);
    h.c.event({ t: 'person', person: mia });
    lasts(h, 8000, 'catch');
  });

  it('a catch 2.5 s after it was shown when no server event reached it, never while a hold is on', async () => {
    const h = await ready();
    h.c.input({ t: 'hold', on: true });
    h.clock.advance(20_000);
    expect(h.card().k).toBe('catch');
    h.c.input({ t: 'hold', on: false });
    lasts(h, 2500, 'catch');

    const g = await ready();
    g.c.event({ t: 'offrecord', off: true });
    g.c.event({ t: 'offrecord', off: false });
    lasts(g, 2500, 'catch');
  });

  it('a catch with server events does not go dark while a hold is on', async () => {
    const h = await ready();
    h.c.input({ t: 'hold', on: true });
    h.c.event({ t: 'catch', kind: null });
    h.c.event({ t: 'person', person: mia });
    h.clock.advance(30_000);
    expect(h.card().k).toBe('catch');
    h.c.input({ t: 'hold', on: false });
    lasts(h, 2500, 'catch');
  });

  it('a draft or an answer being written 8 s after its last words', async () => {
    const h = await ready();
    tellCatch(h);
    h.c.event({ t: 'words', text: 'Running' });
    h.clock.advance(4000);
    h.c.event({ t: 'words', text: 'Running ten' });
    lasts(h, 8000, 'draft');

    const g = await ready();
    g.c.event({ t: 'catch', kind: 'ask' });
    g.c.event({ t: 'person', person: mia });
    g.c.event({ t: 'words', text: 'By the' });
    lasts(g, 8000, 'answer');
  });

  it('a waiting draft becomes gone expired 55 s after its draft event, and nothing is written', async () => {
    const h = await ready();
    waiting(h);
    h.clock.advance(54_999);
    expect(state(h)).toBe('draft waiting');
    h.clock.advance(1);
    expect(h.card()).toEqual({ k: 'gone', text: DRAFT, why: 'expired', person: mia });
    expect(h.written).toEqual([]);
    lasts(h, 2300, 'gone');
  });

  it('a stopped draft expires at the same 55 s', async () => {
    const h = await ready();
    waiting(h);
    h.clock.advance(53_000);
    h.c.input({ t: 'tap' });
    h.clock.advance(1000);
    h.c.input({ t: 'down' });
    expect(state(h)).toBe('draft stopped');
    h.clock.advance(999);
    expect(state(h)).toBe('draft stopped');
    h.clock.advance(1);
    expect(h.card()).toEqual({ k: 'gone', text: DRAFT, why: 'expired', person: mia });
    expect(h.written).toEqual([]);
  });
});

describe('the app and the glasses', () => {
  for (const off of [{ t: 'front', on: false }, { t: 'worn', on: false }] as const) {
    it(`stops the two seconds when ${off.t === 'front' ? 'the app leaves the front' : 'the glasses come off'}, and no send is ever written`, async () => {
      const h = await ready();
      waiting(h);
      h.c.input({ t: 'tap' });
      h.clock.advance(500);
      h.c.input(off);
      expect(state(h)).toBe('draft stopped');
      h.clock.advance(60_000);
      expect(h.sends()).toEqual([]);
    });
  }

  it('tells the ears at front off and on, and redraws once', async () => {
    const h = await ready();
    h.c.input({ t: 'front', on: false });
    expect(h.ears().front).toBe(false);
    expect(h.redraws).toBe(0);
    h.c.input({ t: 'front', on: true });
    expect(h.ears().front).toBe(true);
    expect(h.redraws).toBe(1);
  });

  it('tells the ears when the glasses come off and on', async () => {
    const h = await ready();
    h.c.input({ t: 'worn', on: false });
    expect(h.ears()).toEqual({ listen: 'always', held: false, record: false, front: true, worn: false, ready: true, voices: 'all' });
    h.c.input({ t: 'worn', on: true });
    expect(h.ears().worn).toBe(true);
  });

  it('tells the ears whose voices may be heard: from the store, from the phone page and from the server', async () => {
    const h = harness({ stored: { 'fidget.voices': 'mine' } });
    await h.c.start();
    expect(h.ears().voices).toBe('mine');
    await h.c.setVoices('all');
    expect(h.ears().voices).toBe('all');
    h.c.link(true);
    h.c.event({ ...READY, voices: 'mine' } as ServerEvent);
    expect(h.ears().voices).toBe('mine');
  });

  it('says nomic on the phone when the microphone is refused', async () => {
    const h = await ready();
    h.c.micOk(false);
    expect(h.phone().status).toBe('nomic');
    h.c.micOk(true);
    expect(h.phone().status).toBe('listening');
  });

  it('says paused on the phone after error off', async () => {
    const h = await ready();
    h.c.event({ t: 'error', kind: 'off' });
    expect(h.card()).toEqual({ k: 'error', kind: 'off' });
    expect(h.phone().status).toBe('paused');
  });
});

describe('settings', () => {
  it('reads the stored key and listening mode at the start, and puts no card up', async () => {
    const h = harness({ stored: { 'fidget.key': 'ck_live_0123456789abcdef', 'fidget.listen': 'hold' } });
    await h.c.start();
    expect(h.cards).toEqual([]);
    expect(h.c.hello()).toEqual({ mode: 'account', cheslyKey: 'ck_live_0123456789abcdef', listen: 'hold', zone: 'Europe/Helsinki' });
    expect(h.c.at()).toEqual({ listen: 'hold', record: false });
    expect(h.phone()).toMatchObject({ status: 'starting', listen: 'hold', mode: 'account' });
  });

  it('keeps the open promises on the phone: read at the start, told to every new session, and gone when one is ticked off', async () => {
    const leo = { id: 'p1', text: 'Send Leo the deck by Friday.', mine: true, name: 'Leo', person: null, due: '2026-11-27T09:00:00+02:00', at: '2026-11-25T14:05:00+02:00', from: 'talk' as const };
    const alex = { id: 'p2', text: 'Alex pays you back tomorrow.', mine: false, name: 'Alex', person: null, due: null, at: '2026-11-25T14:06:00+02:00', from: 'talk' as const };
    const h = harness({ stored: { 'fidget.pledges': JSON.stringify([leo, alex]) } });
    await h.c.start();
    expect(h.phone().pledges).toEqual([leo, alex]);
    h.c.link(true);
    h.c.event({ t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' });
    expect(h.written).toContainEqual({ t: 'pledges', open: [leo, alex] });
    h.c.donePledge('p1');
    expect(h.phone().pledges).toEqual([alex]);
    expect(h.written.at(-1)).toEqual({ t: 'pledges', open: [alex] });
    expect(JSON.parse(h.store.get('fidget.pledges') ?? '')).toEqual([alex]);
    const writes = h.written.length;
    h.c.donePledge('nobody');
    expect(h.written.length).toBe(writes);
  });

  it('starts with no promises when the stored list is broken, and tells a new session nothing then', async () => {
    const h = harness({ stored: { 'fidget.pledges': '[{"id":"p1"}]' } });
    await h.c.start();
    expect(h.phone().pledges).toEqual([]);
    h.c.link(true);
    h.c.event({ t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' });
    expect(h.written.some((m) => m.t === 'pledges')).toBe(false);
  });

  it('plays a script with a list of promises of its own, and leaves the stored one alone', async () => {
    const stored = JSON.stringify([{ id: 'p1', text: 'Call mum.', mine: true, name: null, person: null, due: null, at: '2026-11-25T14:06:00+02:00', from: 'talk' }]);
    const h = harness({ scripted: true, stored: { 'fidget.pledges': stored } });
    await h.c.start();
    expect(h.phone().pledges).toEqual([]);
    expect(h.store.get('fidget.pledges')).toBe(stored);
  });

  it('hears the whole conversation unless the wearer chose their own voice only: the choice is stored, sent and said in the hello', async () => {
    const h = await ready();
    expect(h.phone().voices).toBe('all');
    expect(h.c.hello()).not.toHaveProperty('voices');
    await h.c.setVoices('mine');
    expect(h.written).toEqual([{ t: 'voices', mode: 'mine' }]);
    expect(h.store.get('fidget.voices')).toBe('mine');
    expect(h.phone().voices).toBe('mine');
    expect(h.c.hello()).toMatchObject({ voices: 'mine' });
    await h.c.setVoices('all');
    expect(h.written.at(-1)).toEqual({ t: 'voices', mode: 'all' });
    expect(h.store.get('fidget.voices')).toBe('all');
    expect(h.c.hello()).not.toHaveProperty('voices');
  });

  it('reads the stored choice of voices at the start, and takes what the server says it uses', async () => {
    const h = harness({ stored: { 'fidget.voices': 'mine' } });
    await h.c.start();
    expect(h.phone().voices).toBe('mine');
    expect(h.c.hello()).toEqual({ mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', voices: 'mine' });
    h.c.link(true);
    h.c.event({ t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' });
    expect(h.phone().voices).toBe('all');
  });

  it('plays a script with the whole conversation heard, whatever choice of voices is stored', async () => {
    const h = harness({ scripted: true, stored: { 'fidget.voices': 'mine' } });
    await h.c.start();
    expect(h.phone().voices).toBe('all');
    expect(h.c.hello()).not.toHaveProperty('voices');
  });

  it('says hello to the sample inbox with no key stored', async () => {
    const h = harness();
    await h.c.start();
    expect(h.c.hello()).toEqual({ mode: 'sample', listen: 'always', zone: 'Europe/Helsinki' });
  });

  it('toggles off the record from the menu', async () => {
    const h = await ready();
    h.c.input({ t: 'menu', id: MENU.record });
    expect(h.written).toEqual([{ t: 'record', off: true }]);
    expect(h.card()).toEqual({ k: 'offrecord' });
    expect(h.c.at().record).toBe(true);
    h.c.input({ t: 'menu', id: MENU.record });
    expect(h.written.at(-1)).toEqual({ t: 'record', off: false });
    expect(h.c.at().record).toBe(false);
  });

  it('toggles the listening mode from the menu, stores it, and shows the card again for the menu names, with no new page', async () => {
    const h = await ready();
    h.c.input({ t: 'menu', id: MENU.listen });
    await Promise.resolve();
    expect(h.written).toEqual([{ t: 'listen', mode: 'hold' }]);
    expect(h.store.get('fidget.listen')).toBe('hold');
    expect(h.c.at().listen).toBe('hold');
    expect([h.restyles, h.redraws]).toEqual([1, 0]);
    expect(h.phone().status).toBe('hold');
    h.c.event({ t: 'ready', v: 1, mode: 'sample', listen: 'hold', voices: 'all' });
    expect(h.restyles).toBe(1);
    h.c.input({ t: 'menu', id: MENU.listen });
    expect(h.written.at(-1)).toEqual({ t: 'listen', mode: 'always' });
    expect(h.c.at().listen).toBe('always');
  });

  it('shows the card again when the server changes the listening mode', async () => {
    const h = await ready();
    h.c.event({ t: 'ready', v: 1, mode: 'sample', listen: 'hold', voices: 'all' });
    expect(h.c.at().listen).toBe('hold');
    expect([h.restyles, h.redraws]).toEqual([1, 0]);
  });

  it('tells the lens of a hold before the card it brings, and of the release', async () => {
    const h = await ready();
    h.holds.length = 0;
    h.c.input({ t: 'hold', on: true });
    h.c.input({ t: 'hold', on: false });
    expect(h.holds).toEqual(['hold true', 'card catch', 'hold false']);
  });

  it('stores a key and reconnects, and setKey(null) goes back to the sample inbox', async () => {
    const h = await ready();
    h.c.event({ t: 'error', kind: 'chesly_key' });
    await h.c.setKey('ck_live_0123456789abcdef');
    expect(h.store.get('fidget.key')).toBe('ck_live_0123456789abcdef');
    expect(h.reconnects).toBe(1);
    expect(h.phone().keyProblem).toBe('none');
    expect(h.c.hello()).toMatchObject({ mode: 'account', cheslyKey: 'ck_live_0123456789abcdef' });
    await h.c.setKey(null);
    expect(h.store.get('fidget.key')).toBe('');
    expect(h.reconnects).toBe(2);
    expect(h.c.hello()).toEqual({ mode: 'sample', listen: 'always', zone: 'Europe/Helsinki' });
  });

  it('writes a typed sentence', async () => {
    const h = await ready();
    h.c.say('Tell Mia I am late.');
    expect(h.written).toEqual([{ t: 'say', text: 'Tell Mia I am late.' }]);
  });

  it('takes the inbox mode from ready', async () => {
    const h = await ready();
    h.c.event({ t: 'ready', v: 1, mode: 'account', listen: 'always', voices: 'all' });
    expect(h.phone().mode).toBe('account');
  });

  it('tells the server it is still off the record after a reconnect', async () => {
    const h = await ready();
    h.c.setRecord(true);
    h.c.link(false);
    h.c.link(true);
    h.c.event(READY);
    expect(h.written).toEqual([{ t: 'record', off: true }, { t: 'record', off: true }]);
    expect(h.ears().record).toBe(true);
  });
});

describe('a tap on a dark lens', () => {
  it('shows the home card with bars at once, and asks who is waiting', async () => {
    const h = await ready();
    h.c.input({ t: 'tap' });
    expect(h.card()).toEqual({ k: 'home', text: '', state: 'waiting' });
    expect(h.written).toEqual([{ t: 'now' }]);
  });

  it('shows the home card with no bars when it cannot ask', async () => {
    const h = await ready();
    h.writable = false;
    h.c.input({ t: 'tap' });
    expect(h.card()).toEqual({ k: 'home', text: '', state: 'none' });
    const g = harness();
    await g.c.start();
    g.clock.advance(1500);
    g.c.input({ t: 'tap' });
    expect(g.card()).toEqual({ k: 'home', text: '', state: 'none' });
    expect(g.written).toEqual([]);
  });

  it('types the words in place of the bars as they come, and keeps them at the answer, whoever it is about', async () => {
    const h = await ready();
    h.c.input({ t: 'tap' });
    h.c.event({ t: 'catch', kind: 'ask' });
    h.c.event({ t: 'step', step: 'writing' });
    expect(h.card()).toEqual({ k: 'home', text: '', state: 'waiting' });
    h.c.event({ t: 'words', text: 'Mia wants' });
    expect(h.card()).toEqual({ k: 'home', text: 'Mia wants', state: 'writing' });
    h.c.event({ t: 'person', person: mia });
    h.c.event({ t: 'words', text: 'Mia wants to know' });
    expect(h.card()).toEqual({ k: 'home', text: 'Mia wants to know', state: 'writing' });
    h.c.event({ t: 'answer', text: WAITING, person: mia, source });
    expect(h.card()).toEqual({ k: 'home', text: WAITING, state: 'done' });
  });

  it('says nobody is waiting in the same place', async () => {
    const h = await ready();
    h.c.input({ t: 'tap' });
    h.c.event({ t: 'answer', text: NOBODY, person: null, source: null });
    expect(h.card()).toEqual({ k: 'home', text: NOBODY, state: 'done' });
  });

  it('gives way to a catch that starts while it waits, and to a hold, which ends its line first', async () => {
    const h = await ready();
    h.c.input({ t: 'tap' });
    h.c.event({ t: 'catch', kind: null });
    expect(h.card().k).toBe('catch');
    const g = await ready();
    g.c.input({ t: 'tap' });
    g.c.input({ t: 'hold', on: true });
    expect(g.card().k).toBe('catch');
    expect(g.written).toEqual([{ t: 'now' }, { t: 'drop' }, { t: 'hold', on: true }]);
  });

  it('gives way to an ask of another line after its own catch, keeping its source and its words', async () => {
    for (const open of ['tap', 'wake'] as const) {
      const h = await ready();
      if (open === 'tap') h.c.input({ t: 'tap' });
      else h.c.event({ t: 'wake' });
      h.c.event({ t: 'catch', kind: 'ask' });
      expect(h.card()).toEqual({ k: 'home', text: '', state: 'waiting' });
      h.c.event({ t: 'catch', kind: 'ask' });
      h.c.event({ t: 'heard', text: 'What did Sophia say about the venue?', final: true });
      h.c.event({ t: 'person', person: mia });
      expect(h.card()).toMatchObject({ k: 'catch', kind: 'ask', person: mia });
      h.c.event({ t: 'words', text: ANSWER });
      h.c.event({ t: 'answer', text: ANSWER, person: mia, source });
      expect(h.card()).toEqual({ k: 'answer', person: mia, text: ANSWER, source });
      expect(h.phone().trail).toMatchObject([{ said: 'What did Sophia say about the venue?', text: ANSWER, kind: 'answer' }]);
    }
  });

  it('gives way to a tell, even before its own catch, so the draft is never typed on the home card', async () => {
    for (const first of [false, true]) {
      const h = await ready();
      h.c.input({ t: 'tap' });
      if (first) h.c.event({ t: 'catch', kind: 'ask' });
      h.c.event({ t: 'catch', kind: 'tell' });
      h.c.event({ t: 'heard', text: 'Tell Mia I am ten minutes late.', final: true });
      h.c.event({ t: 'person', person: mia });
      h.c.event({ t: 'words', text: 'Running ten' });
      expect(h.card()).toEqual({ k: 'draft', id: null, person: mia, text: 'Running ten', state: 'writing' });
    }
  });

  it('closes at a tap or a swipe down, ending a line still being worked on', async () => {
    for (const t of ['tap', 'down'] as const) {
      const h = await ready();
      h.c.input({ t: 'tap' });
      h.c.input({ t });
      expect(h.card().k).toBe('dark');
      expect(h.written).toEqual([{ t: 'now' }, { t: 'drop' }]);
      const g = await ready();
      g.c.input({ t: 'tap' });
      g.c.event({ t: 'answer', text: NOBODY, person: null, source: null });
      g.c.input({ t });
      expect(g.card().k).toBe('dark');
      expect(g.written).toEqual([{ t: 'now' }]);
    }
  });

  it('takes the bars away when no words come within 8 s, and its time to read runs from there', async () => {
    const h = await ready();
    h.c.input({ t: 'tap' });
    h.clock.advance(7999);
    expect(h.card()).toEqual({ k: 'home', text: '', state: 'waiting' });
    h.clock.advance(1);
    expect(h.card()).toEqual({ k: 'home', text: '', state: 'none' });
    h.c.shown();
    h.clock.advance(6000);
    expect(h.card()).toMatchObject({ k: 'home', leaving: true });
    lasts(h, 2000, 'home');
  });

  it('goes dark 8 s after the last words of an answer that stops coming', async () => {
    const h = await ready();
    h.c.input({ t: 'tap' });
    h.c.event({ t: 'words', text: 'Mia wants' });
    lasts(h, 8000, 'home');
  });

  it('stays for the time to read once its words are shown whole, then dims, and a tap keeps it', async () => {
    const h = await ready();
    h.c.input({ t: 'tap' });
    h.c.event({ t: 'answer', text: WAITING, person: mia, source });
    const read = 6000 + 60 * WAITING.length;
    h.c.shown();
    h.clock.advance(read - 2000);
    expect(h.card()).toEqual({ k: 'home', text: WAITING, state: 'done', leaving: true });
    h.c.input({ t: 'tap' });
    expect(h.card()).toEqual({ k: 'home', text: WAITING, state: 'done' });
    h.clock.advance(read - 2000);
    expect(h.card()).toMatchObject({ leaving: true });
    lasts(h, 2000, 'home');
    expect(h.written).toEqual([{ t: 'now' }]);
  });

  it('shows the same home card when his name alone wakes it, and types who is waiting there, without asking again', async () => {
    const h = await ready();
    h.c.event({ t: 'wake' });
    expect(h.card()).toEqual({ k: 'home', text: '', state: 'waiting' });
    h.c.event({ t: 'catch', kind: 'ask' });
    h.c.event({ t: 'step', step: 'reading' });
    expect(h.card()).toEqual({ k: 'home', text: '', state: 'waiting' });
    h.c.event({ t: 'words', text: 'Mia wants' });
    expect(h.card()).toEqual({ k: 'home', text: 'Mia wants', state: 'writing' });
    h.c.event({ t: 'answer', text: WAITING, person: mia, source });
    expect(h.card()).toEqual({ k: 'home', text: WAITING, state: 'done' });
    expect(h.written).toEqual([]);
    expect(h.phone().trail).toMatchObject([{ said: 'Who is waiting on me?', text: WAITING, kind: 'answer' }]);
    h.c.input({ t: 'tap' });
    expect(h.card().k).toBe('dark');
    expect(h.written).toEqual([]);
  });

  it('ends the line his name started when the home card is closed before its answer', async () => {
    const h = await ready();
    h.c.event({ t: 'wake' });
    h.c.input({ t: 'down' });
    expect(h.card().k).toBe('dark');
    expect(h.written).toEqual([{ t: 'drop' }]);
  });

  it('does not wake on a tap from the glasses in script mode', async () => {
    const h = await ready({ scripted: true });
    h.c.input({ t: 'tap' });
    expect(h.card().k).toBe('dark');
    h.c.input({ t: 'tap' }, 'script');
    expect(h.card().k).toBe('home');
  });
});

describe('a new message', () => {
  it('comes to the lens as a card, laid out for a reply under it, except in the tour', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    expect(h.card()).toEqual({ k: 'incoming', person: mia, message: TABLE, gist: null, suggest: true });
    const t = await ready();
    t.c.tour(true);
    t.c.event(INCOMING);
    expect(t.card()).toEqual({ k: 'incoming', person: mia, message: TABLE, gist: null });
  });

  it('stays for the time to read its message and its gist, then dims, a tap keeps it, and a swipe closes it and tells the server', async () => {
    const h = await ready();
    const gist = 'She needs the headcount by noon.';
    h.c.event({ ...INCOMING, gist } as ServerEvent);
    h.c.input({ t: 'tap' });
    expect(h.card().k).toBe('incoming');
    h.c.shown();
    const read = 6000 + 60 * (TABLE.text.length + gist.length);
    h.clock.advance(read - 2001);
    expect(h.card()).not.toHaveProperty('leaving');
    h.clock.advance(1);
    expect(h.card()).toMatchObject({ k: 'incoming', leaving: true });
    h.c.input({ t: 'tap' });
    expect(h.card()).toEqual({ k: 'incoming', person: mia, message: TABLE, gist, suggest: true });
    for (const t of ['up', 'down'] as const) {
      const g = await ready();
      g.c.event(INCOMING);
      g.c.input({ t });
      expect(g.card().k).toBe('dark');
      // The server stops counting her message as up, so nothing he says next becomes an answer to her.
      expect(g.written).toEqual([{ t: 'closed' }]);
    }
  });

  it('says on the next hello that the sample inbox has already brought its new message, until the inbox changes', async () => {
    const h = await ready();
    expect(h.c.hello()).not.toHaveProperty('arrived');
    h.c.event(INCOMING);
    expect(h.c.hello()).toMatchObject({ mode: 'sample', arrived: true });
    await h.c.setKey('ck_live_0123456789abcdef');
    expect(h.c.hello()).not.toHaveProperty('arrived');
    h.c.event({ t: 'ready', v: 1, mode: 'account', listen: 'always', voices: 'all' });
    h.c.event(INCOMING);
    expect(h.c.hello()).not.toHaveProperty('arrived');
  });

  it('tells the server when the wearer keeps a card about someone, so a spoken answer still reaches them', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.shown();
    h.clock.advance(6000);
    h.c.input({ t: 'tap' });
    expect(h.written).toEqual([{ t: 'keep' }]);
    const g = await ready();
    g.c.event({ t: 'answer', text: ANSWER, person: mia, source });
    g.c.shown();
    g.c.input({ t: 'tap' });
    expect(g.card().k).toBe('source');
    expect(g.written).toEqual([{ t: 'keep' }]);
    const k = await ready();
    k.c.input({ t: 'tap' });
    k.c.event({ t: 'answer', text: NOBODY, person: null, source: null });
    k.c.shown();
    k.clock.advance(6000);
    k.c.input({ t: 'tap' });
    expect(k.card()).toMatchObject({ k: 'home' });
    expect(k.written).toEqual([{ t: 'now' }]);
  });

  it('gives way to a hold, so the wearer can answer', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.input({ t: 'hold', on: true });
    expect(h.card()).toMatchObject({ k: 'catch', kind: null });
  });

  it('keeps its sender on the catch that answers it, held or heard, until the server says who', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.input({ t: 'hold', on: true });
    // her message keeps the lines of its card, which is laid out as the reply look's, so the catch needs no page
    expect(h.card()).toEqual({ k: 'catch', kind: null, heard: '', person: mia, step: null, guess: true, reply: { chat: 'c-mia', message: TABLE, tall: true } });
    const g = await ready();
    g.c.event(INCOMING);
    g.c.event({ t: 'catch', kind: null });
    expect(g.card()).toMatchObject({ person: mia, guess: true });
    g.c.event({ t: 'catch', kind: 'tell' });
    expect(g.card()).toMatchObject({ kind: 'tell', person: mia, guess: true });
    // a guess never starts a draft: the server names the person first
    g.c.event({ t: 'words', text: 'We are' });
    expect(g.card().k).toBe('catch');
    g.c.event({ t: 'person', person: anna });
    expect(g.card()).toEqual({ k: 'catch', kind: 'tell', heard: '', person: anna, step: null });
  });

  it('lets go of its sender when the line turns out to be a question, which may be about anyone', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.event({ t: 'catch', kind: null });
    h.c.event({ t: 'catch', kind: 'ask' });
    expect(h.card()).toEqual({ k: 'catch', kind: 'ask', heard: '', person: null, step: null });
    const g = await ready();
    g.c.event(INCOMING);
    g.c.event({ t: 'catch', kind: 'ask' });
    expect(g.card()).toMatchObject({ k: 'catch', kind: 'ask', person: null });
    expect(g.card()).not.toHaveProperty('guess');
  });
});

describe('who can reach the lens', () => {
  it('tells the phone page the recent people and who is picked', async () => {
    const h = await ready();
    expect(h.phone()).toMatchObject({ people: [], everyone: false });
    h.c.event(CHATS);
    expect(h.phone()).toMatchObject({
      people: [
        { chat: 'c-mia', name: 'Mia Korhonen', network: 'telegram', picked: true },
        { chat: 'c-anna', name: 'Anna Berg', network: 'telegram', picked: false },
      ],
      everyone: false,
    });
    h.c.event({ ...CHATS, picked: 'all' } as ServerEvent);
    expect(h.phone()).toMatchObject({ everyone: true, people: [{ picked: true }, { picked: true }] });
  });

  it('writes and keeps what the wearer picks, shows it at once, and says it in the next hello', async () => {
    const h = await ready();
    h.c.event(CHATS);
    h.c.setPicked(['c-anna']);
    expect(h.written).toEqual([{ t: 'people', picked: ['c-anna'] }]);
    expect(h.phone()).toMatchObject({ people: [{ picked: false }, { picked: true }], everyone: false });
    expect(h.c.hello()).toMatchObject({ picked: ['c-anna'] });
    h.c.setPicked('all');
    expect(h.phone()).toMatchObject({ everyone: true });
    await Promise.resolve();
    expect(h.store.get('fidget.picked')).toBe('"all"');
    const g = harness({ stored: { 'fidget.picked': '["c-mia","c-anna"]' } });
    await g.c.start();
    expect(g.c.hello()).toEqual({ mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: ['c-mia', 'c-anna'] });
  });

  it('leaves who is picked to the server until the wearer picks, and forgets it with a new key', async () => {
    const h = await ready();
    expect(h.c.hello()).not.toHaveProperty('picked');
    h.c.setPicked(['c-mia']);
    await h.c.setKey('ck_live_0123456789abcdef');
    expect(h.c.hello()).not.toHaveProperty('picked');
    expect(h.store.get('fidget.picked')).toBe('');
    expect(h.phone()).toMatchObject({ people: [], everyone: false });
  });

  it('ignores a stored pick it cannot read', async () => {
    for (const stored of ['nonsense', '[1,2]', '{"a":1}', '"some"']) {
      const h = harness({ stored: { 'fidget.picked': stored } });
      await h.c.start();
      expect(h.c.hello()).not.toHaveProperty('picked');
    }
  });
});

describe('an answer that is not about one chat', () => {
  const WORLD = 'Water boils at 100 degrees at sea level.';

  function world(h: H): void {
    h.c.event({ t: 'catch', kind: 'ask' });
    h.c.event({ t: 'heard', text: 'At what heat does water boil?', final: true });
    h.c.event({ t: 'step', step: 'writing' });
  }

  it('says Fidget is thinking while he writes, and not that he looks through the chats', async () => {
    const h = await ready();
    world(h);
    expect(h.card()).toMatchObject({ k: 'catch', kind: 'ask', person: null, step: 'thinking' });
    // held: the catch came before the judge
    const g = await ready();
    g.c.input({ t: 'hold', on: true });
    g.c.event({ t: 'catch', kind: null });
    g.c.event({ t: 'heard', text: 'How tall is the Eiffel Tower?', final: true });
    g.c.input({ t: 'hold', on: false });
    g.c.event({ t: 'catch', kind: 'ask' });
    g.c.event({ t: 'step', step: 'writing' });
    expect(g.card()).toMatchObject({ k: 'catch', kind: 'ask', step: 'thinking' });
    // a question about the whole inbox reads first, and then writes as before
    const i = await ready();
    i.c.event({ t: 'catch', kind: 'ask' });
    i.c.event({ t: 'step', step: 'reading' });
    i.c.event({ t: 'step', step: 'writing' });
    expect(i.card()).toMatchObject({ step: 'writing' });
  });

  it('types its words as they come, with no person, and keeps them at the answer', async () => {
    const h = await ready();
    world(h);
    h.c.event({ t: 'words', text: 'Water boils' });
    expect(h.card()).toEqual({ k: 'answer', person: null, text: 'Water boils', source: null });
    h.c.event({ t: 'words', text: 'Water boils at 100' });
    expect(h.card()).toEqual({ k: 'answer', person: null, text: 'Water boils at 100', source: null });
    h.c.event({ t: 'answer', text: WORLD, person: null, source: null });
    expect(h.card()).toEqual({ k: 'answer', person: null, text: WORLD, source: null, done: true });
  });

  it('types the words of an answer about the whole inbox before its person is known, and takes the person at the answer', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: 'ask' });
    h.c.event({ t: 'step', step: 'reading' });
    h.c.event({ t: 'words', text: 'Mia wrote' });
    expect(h.card()).toEqual({ k: 'answer', person: null, text: 'Mia wrote', source: null });
    h.c.event({ t: 'person', person: mia });
    expect(h.card()).toEqual({ k: 'answer', person: null, text: 'Mia wrote', source: null });
    h.c.event({ t: 'answer', text: ANSWER, person: mia, source });
    expect(h.card()).toEqual({ k: 'answer', person: mia, text: ANSWER, source });
  });

  it('keeps his title for a question asked while his own answer is up, and Listening under a held finger', async () => {
    const h = await ready();
    world(h);
    h.c.event({ t: 'answer', text: WORLD, person: null, source: null });
    h.c.event({ t: 'catch', kind: 'ask' });
    expect(h.card()).toMatchObject({ k: 'catch', kind: 'ask', person: null, step: null, asked: true });
    h.c.event({ t: 'step', step: 'writing' });
    expect(h.card()).toMatchObject({ k: 'catch', step: 'thinking', asked: true });
    // a line that starts with nobody's judgement yet keeps it too, and a tell does not use it
    const g = await ready();
    world(g);
    g.c.event({ t: 'answer', text: WORLD, person: null, source: null });
    g.c.event({ t: 'catch', kind: null });
    expect(g.card()).toMatchObject({ k: 'catch', kind: null, asked: true });
    // over an answer about one chat it is Listening as before
    const i = await ready();
    i.c.event({ t: 'catch', kind: 'ask' });
    i.c.event({ t: 'answer', text: ANSWER, person: mia, source });
    i.c.event({ t: 'catch', kind: 'ask' });
    expect(i.card()).not.toHaveProperty('asked');
    // under a held finger the first answer is Listening, whatever is up
    const j = await ready();
    world(j);
    j.c.event({ t: 'answer', text: WORLD, person: null, source: null });
    j.c.input({ t: 'hold', on: true });
    j.c.event({ t: 'catch', kind: null });
    expect(j.card()).not.toHaveProperty('asked');
  });

  it('still holds back words that may be Not found', async () => {
    const h = await ready();
    world(h);
    h.c.event({ t: 'words', text: 'Not' });
    expect(h.card().k).toBe('catch');
  });

  it('stays for the time to read once shown whole, dims, a tap keeps it, and a swipe closes it', async () => {
    const h = await ready();
    world(h);
    h.c.event({ t: 'answer', text: WORLD, person: null, source: null });
    h.c.shown();
    h.clock.advance(6000 + 60 * WORLD.length - 2000);
    expect(h.card()).toMatchObject({ k: 'answer', done: true, leaving: true });
    h.c.input({ t: 'tap' });
    expect(h.card()).toEqual({ k: 'answer', person: null, text: WORLD, source: null, done: true });
    for (const t of ['up', 'down'] as const) {
      const g = await ready();
      world(g);
      g.c.event({ t: 'answer', text: WORLD, person: null, source: null });
      g.c.input({ t });
      expect(g.card().k).toBe('dark');
      expect(g.written).toEqual([]);
    }
  });

  it('a tap keeps it from the moment the lens has shown it whole, for its time to read again, and how long it stays untouched is the same', async () => {
    const WHOLE = 6000 + 60 * WORLD.length;
    const h = await ready();
    world(h);
    h.c.event({ t: 'answer', text: WORLD, person: null, source: null });
    // before the lens has shown it whole no time runs, and a tap neither closes it nor starts its time
    h.c.input({ t: 'tap' });
    expect(h.card()).toEqual({ k: 'answer', person: null, text: WORLD, source: null, done: true });
    h.clock.advance(60_000);
    expect(h.card().k).toBe('answer');
    h.c.shown();
    h.clock.advance(3000);
    h.c.input({ t: 'tap' });
    expect(h.card()).toEqual({ k: 'answer', person: null, text: WORLD, source: null, done: true });
    // its time to read began again at the tap: it dims two seconds before that time is over, and then goes
    h.clock.advance(WHOLE - 2000 - 1);
    expect(h.card()).toEqual({ k: 'answer', person: null, text: WORLD, source: null, done: true });
    h.clock.advance(1);
    expect(h.card()).toMatchObject({ k: 'answer', leaving: true });
    h.clock.advance(2000);
    expect(h.card().k).toBe('dark');
    expect(h.written).toEqual([]);
    // untouched, it stays as long as it did: whole for its time to read less two seconds, then two seconds leaving
    const g = await ready();
    world(g);
    g.c.event({ t: 'answer', text: WORLD, person: null, source: null });
    g.c.shown();
    g.clock.advance(WHOLE - 2000 - 1);
    expect(g.card()).toEqual({ k: 'answer', person: null, text: WORLD, source: null, done: true });
    g.clock.advance(2001);
    expect(g.card().k).toBe('dark');
  });

  it('ends its line when closed while it is still being written', async () => {
    const h = await ready();
    world(h);
    h.c.event({ t: 'words', text: 'Water' });
    h.c.input({ t: 'down' });
    expect(h.card().k).toBe('dark');
    expect(h.written).toEqual([{ t: 'drop' }]);
  });

  it('shows an answer with no person that comes with no words before it', async () => {
    const h = await ready();
    world(h);
    h.c.event({ t: 'answer', text: WORLD, person: null, source: null });
    expect(h.card()).toEqual({ k: 'answer', person: null, text: WORLD, source: null, done: true });
  });
});

describe("today's trail", () => {
  const KEY = `fidget.trail.${TODAY}`;
  const at = new Date(0).toISOString();
  const entry = (over: Partial<TrailEntry> = {}): TrailEntry => ({ at, said: 'x', who: null, net: null, text: 'y', kind: 'answer', ...over });
  const trailOf = (h: H): TrailEntry[] => h.phone().trail;
  const settleStore = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('keeps a send, with what was said, who it went to and what came back', async () => {
    const h = await ready();
    sending(h);
    h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T12:00:00Z', sample: true });
    expect(trailOf(h)).toEqual([{ at: new Date(1500 + WINDOW_MS).toISOString(), said: 'Tell Mia I am ten minutes late.', who: 'Mia Korhonen', net: 'telegram', text: `Sent to Mia: ${DRAFT}`, kind: 'sent' }]);
    await settleStore();
    expect(JSON.parse(h.store.get(KEY) ?? '')).toEqual(trailOf(h));
  });

  it('keeps an answer, a drop, a not found and a new message, newest first', async () => {
    const h = await ready();
    answer(h);
    waiting(h);
    h.c.input({ t: 'down' });
    h.c.event({ t: 'catch', kind: 'ask' });
    h.c.event({ t: 'heard', text: 'What did Mia say about the boat?', final: true });
    h.c.event({ t: 'notfound', person: mia });
    h.c.event(INCOMING);
    expect(trailOf(h).map((e) => [e.kind, e.said, e.who, e.net, e.text])).toEqual([
      ['incoming', '', 'Mia Korhonen', 'telegram', 'Mia: I got us the table by the window.'],
      ['notfound', 'What did Mia say about the boat?', 'Mia Korhonen', 'telegram', 'Nothing about that from Mia.'],
      ['dropped', 'Tell Mia I am ten minutes late.', 'Mia Korhonen', 'telegram', `Not sent to Mia: ${DRAFT}`],
      ['answer', 'Where did Mia say to meet?', 'Mia Korhonen', 'telegram', ANSWER],
    ]);
  });

  it('keeps answers with no person, a failure, a scratched line and one Fidget could not write', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: 'ask' });
    h.c.event({ t: 'heard', text: 'At what heat does water boil?', final: true });
    h.c.event({ t: 'answer', text: 'At 100 degrees.', person: null, source: null });
    sending(h);
    h.c.event({ t: 'failed', id: 'd1', certain: true });
    h.c.event({ t: 'catch', kind: 'tell' });
    h.c.event({ t: 'heard', text: 'Tell Anna no.', final: true });
    h.c.event({ t: 'dismiss', why: 'scratched' });
    h.c.event({ t: 'catch', kind: 'tell' });
    h.c.event({ t: 'heard', text: 'Tell Anna something awful.', final: true });
    h.c.event({ t: 'dismiss', why: 'declined' });
    expect(trailOf(h).map((e) => [e.kind, e.said, e.who, e.text])).toEqual([
      ['dropped', 'Tell Anna something awful.', null, "Can't write that."],
      ['dropped', 'Tell Anna no.', null, 'Scratched. Nothing was sent.'],
      ['dropped', 'Tell Mia I am ten minutes late.', 'Mia Korhonen', `Not sent to Mia: ${DRAFT}`],
      ['answer', 'At what heat does water boil?', null, 'At 100 degrees.'],
    ]);
  });

  it('keeps who is waiting from a tap, but not that nobody is', async () => {
    const h = await ready();
    h.c.input({ t: 'tap' });
    h.c.event({ t: 'answer', text: NOBODY, person: null, source: null });
    expect(trailOf(h)).toEqual([]);
    h.c.input({ t: 'down' });
    h.c.input({ t: 'tap' });
    h.c.event({ t: 'answer', text: WAITING, person: mia, source });
    expect(trailOf(h).map((e) => [e.kind, e.said, e.who, e.text])).toEqual([['answer', 'Who is waiting on me?', 'Mia Korhonen', WAITING]]);
  });

  it('keeps at most 40', async () => {
    const h = await ready();
    for (let i = 0; i < 45; i++) h.c.event({ t: 'notfound', person: null });
    expect(trailOf(h)).toHaveLength(40);
  });

  it("reads today's trail at the start, and removes the trail of the day it was last kept", async () => {
    const kept = [entry({ text: 'newest' }), entry({ text: 'older' })];
    const h = harness({ stored: { [KEY]: JSON.stringify(kept), 'fidget.trail': TODAY } });
    await boot(h);
    expect(trailOf(h)).toEqual(kept);
    const g = harness({ stored: { 'fidget.trail.2026-11-20': JSON.stringify(kept), 'fidget.trail': '2026-11-20' } });
    await boot(g);
    expect(trailOf(g)).toEqual([]);
    expect(g.store.get('fidget.trail.2026-11-20')).toBe('');
    g.c.event({ t: 'notfound', person: null });
    await settleStore();
    expect(g.store.get('fidget.trail')).toBe(TODAY);
  });

  it('leaves out what it cannot read', async () => {
    for (const stored of ['nonsense', '{"a":1}', JSON.stringify([{ at: 1 }, entry({ kind: 'other' as TrailEntry['kind'] }), entry({ text: 'kept' })])]) {
      const h = harness({ stored: { [KEY]: stored, 'fidget.trail': TODAY } });
      await boot(h);
      expect(trailOf(h).map((e) => e.text)).toEqual(stored.includes('kept') ? ['kept'] : []);
    }
  });

  it('starts a fresh trail when the day changes', async () => {
    let day = TODAY;
    const h = harness();
    Object.assign(h, {});
    const c = createController({
      set: (card) => h.cards.push(card), settled: () => true, redraw: () => undefined, restyle: () => undefined, hold: () => undefined,
      session: { send: (m) => (h.written.push(m), true), reconnect: () => undefined },
      hear: () => undefined,
      store: { get: async (k) => h.store.get(k) ?? '', set: async (k, v) => void h.store.set(k, v) },
      clock: h.clock, today: () => day, zone: 'UTC', exit: () => undefined, phone: (st) => h.phones.push(st), scripted: false,
    });
    await c.start();
    c.event({ t: 'notfound', person: null });
    day = '2026-11-25';
    c.event({ t: 'notfound', person: null });
    await settleStore();
    expect(h.phone().trail).toHaveLength(1);
    expect(h.store.get('fidget.trail.2026-11-24')).toBe('');
    expect(JSON.parse(h.store.get('fidget.trail.2026-11-25') ?? '')).toHaveLength(1);
  });

  it('clears today from the phone page', async () => {
    const h = await ready();
    h.c.event({ t: 'notfound', person: null });
    h.c.clearTrail();
    expect(trailOf(h)).toEqual([]);
    await settleStore();
    expect(h.store.get(KEY)).toBe('');
  });
});

describe('today on the lens', () => {
  async function withTrail(n: number): Promise<H> {
    const h = await ready();
    for (let i = 1; i <= n; i++) h.c.event({ t: 'answer', text: `Answer ${i}.`, person: null, source: null });
    if (n > 0) h.c.input({ t: 'down' });
    h.c.input({ t: 'tap' });
    h.c.event({ t: 'answer', text: NOBODY, person: null, source: null });
    return h;
  }
  const where = (h: H) => {
    const c = h.card();
    return c.k === 'today' ? `${c.i} of ${c.n}: ${c.entry?.text ?? '-'}` : c.k;
  };

  it('opens at the newest from the home card with a swipe up, goes older with up and newer with down, and down past the newest is the home card', async () => {
    const h = await withTrail(3);
    h.c.input({ t: 'up' });
    expect(where(h)).toBe('3 of 3: Answer 3.');
    h.c.input({ t: 'up' });
    expect(where(h)).toBe('2 of 3: Answer 2.');
    h.c.input({ t: 'up' });
    h.c.input({ t: 'up' });
    expect(where(h)).toBe('1 of 3: Answer 1.');
    h.c.input({ t: 'down' });
    h.c.input({ t: 'down' });
    expect(where(h)).toBe('3 of 3: Answer 3.');
    h.c.input({ t: 'down' });
    expect(h.card()).toEqual({ k: 'home', text: NOBODY, state: 'done' });
    expect(h.written).toEqual([{ t: 'now' }]);
  });

  it('says there is nothing yet, and goes back home with a swipe down', async () => {
    const h = await withTrail(0);
    h.c.input({ t: 'up' });
    expect(h.card()).toEqual({ k: 'today', entry: null, i: 0, n: 0 });
    h.c.input({ t: 'up' });
    expect(h.card()).toEqual({ k: 'today', entry: null, i: 0, n: 0 });
    h.c.input({ t: 'down' });
    expect(h.card().k).toBe('home');
  });

  it('closes at a tap, stays for the time to read, and a tap keeps it when it is leaving', async () => {
    const h = await withTrail(2);
    h.c.input({ t: 'up' });
    h.c.shown();
    h.clock.advance(6000);
    expect(h.card()).toMatchObject({ k: 'today', leaving: true });
    h.c.input({ t: 'tap' });
    expect(h.card()).toMatchObject({ k: 'today', i: 2 });
    expect(h.card()).not.toHaveProperty('leaving');
    h.c.input({ t: 'tap' });
    expect(h.card().k).toBe('dark');
  });

  it('brings the answer of a tap that came while the trail was up back to the home card', async () => {
    const h = await ready();
    h.c.input({ t: 'tap' });
    h.c.input({ t: 'up' });
    h.c.event({ t: 'words', text: 'Mia wants' });
    h.c.event({ t: 'answer', text: WAITING, person: mia, source });
    expect(h.card().k).toBe('today');
    h.c.input({ t: 'down' });
    expect(h.card()).toEqual({ k: 'home', text: WAITING, state: 'done' });
  });

  it('shows the newest when the trail is cleared while it is up', async () => {
    const h = await withTrail(2);
    h.c.input({ t: 'up' });
    h.c.clearTrail();
    expect(h.card()).toEqual({ k: 'today', entry: null, i: 0, n: 0 });
  });
});

describe('a name not in the chats', () => {
  it('says whom it could not find, on the lens and in today\'s trail', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: 'ask' });
    h.c.event({ t: 'heard', text: 'What did Bob say about dinner?', final: true });
    h.c.event({ t: 'notfound', person: null, name: 'Bob' });
    expect(h.card()).toEqual({ k: 'notfound', person: null, name: 'Bob', heard: 'What did Bob say about dinner?' });
    expect(h.phone().trail[0]).toMatchObject({ kind: 'notfound', text: 'No Bob in your chats.' });
  });
});

describe('a whisper', () => {
  const ASKED = 'How far away is the moon?';
  const SAID = 'About 384,000 km, a little over a light-second.';
  const WHISPER: ServerEvent = { t: 'whisper', asked: ASKED };
  const quiet = (text = SAID, person: Person | null = null, src: Source | null = null): ServerEvent => ({ t: 'answer', text, person, source: src, quiet: true });
  /** A whisper as the server sends it: whisper and its first words, more words, then its quiet answer. */
  const whispered = (h: H, text = SAID, person: Person | null = null, src: Source | null = null) => {
    h.c.event(WHISPER);
    h.c.event({ t: 'words', text: text.slice(0, 5) });
    h.c.event({ t: 'words', text });
    h.c.event(quiet(text, person, src));
  };
  const trailOf = (h: H): TrailEntry[] => h.phone().trail;

  it('comes up on a dark lens, takes its words as they come, and is whole at its quiet answer', async () => {
    const h = await ready();
    h.c.event(WHISPER);
    expect(h.card()).toEqual({ k: 'whisper', asked: ASKED, text: '', state: 'writing' });
    h.c.event({ t: 'words', text: 'About' });
    expect(h.card()).toEqual({ k: 'whisper', asked: ASKED, text: 'About', state: 'writing' });
    h.c.event({ t: 'words', text: SAID });
    h.c.event(quiet());
    expect(h.card()).toEqual({ k: 'whisper', asked: ASKED, text: SAID, state: 'whole' });
  });

  it('gives its place at once to a newer one', async () => {
    const h = await ready();
    whispered(h);
    h.c.event({ t: 'whisper', asked: 'And how many planets are there?' });
    expect(h.card()).toEqual({ k: 'whisper', asked: 'And how many planets are there?', text: '', state: 'writing' });
    h.c.event({ t: 'words', text: 'Eight.' });
    expect(h.card()).toMatchObject({ k: 'whisper', text: 'Eight.' });
  });

  it('stays 4 s and 50 ms a character of its answer from when its words are whole on the lens, at least 6 s and at most 14 s, and does not dim first', async () => {
    for (const [text, ms] of [['1989.', 6000], ['x'.repeat(60), 7000], [SAID, 6350], ['x'.repeat(300), 14_000]] as const) {
      const h = await ready();
      whispered(h, text);
      h.clock.advance(60_000);
      expect(h.card().k).toBe('whisper');   // nothing runs before the lens has shown it whole
      h.c.shown();
      const from = h.cards.length;
      lasts(h, ms, 'whisper');
      expect(h.cards.slice(from).map((c) => c.k)).toEqual(['dark']);
    }
  });

  it('keeps it in today\'s trail as a whisper, with what was asked and who it was about', async () => {
    const h = await ready();
    whispered(h);
    expect(trailOf(h)).toEqual([{ at: new Date(1500).toISOString(), said: ASKED, who: null, net: null, text: SAID, kind: 'whisper' }]);
    whispered(h, ANSWER, mia, source);
    expect(trailOf(h)[0]).toMatchObject({ said: ASKED, who: 'Mia Korhonen', net: 'telegram', text: ANSWER, kind: 'whisper' });
  });

  it('kept with a tap, becomes the answer card as if he had been asked, with its own time to read, and is kept in the trail once', async () => {
    const h = await ready();
    whispered(h);
    h.c.shown();
    h.c.input({ t: 'tap' });
    expect(h.card()).toEqual({ k: 'answer', person: null, source: null, done: true, text: SAID });
    expect(h.written).toEqual([{ t: 'keep' }]);   // the server counts it as on the lens for an answer's time to read
    h.c.shown();
    h.clock.advance(6000 + 60 * SAID.length - 2000);
    expect(h.card()).toMatchObject({ k: 'answer', leaving: true });
    expect(trailOf(h)).toHaveLength(1);
  });

  it('kept with a tap, a whisper about a message opens like any answer about one', async () => {
    const h = await ready();
    whispered(h, ANSWER, mia, source);
    h.c.input({ t: 'tap' });
    expect(h.card()).toEqual({ k: 'answer', person: mia, text: ANSWER, source });
    h.c.input({ t: 'tap' });
    expect(h.card()).toMatchObject({ k: 'source', person: mia });
  });

  it('kept with a tap and whole, gives its place to the next whisper, which follows on from it', async () => {
    const h = await ready();
    whispered(h, 'Eight.');
    h.c.input({ t: 'tap' });
    expect(h.card()).toMatchObject({ k: 'answer', text: 'Eight.' });
    h.c.event({ t: 'whisper', asked: 'And how many hearts?' });
    h.c.event({ t: 'words', text: 'Three.' });
    h.c.event(quiet('Three.'));
    expect(h.card()).toEqual({ k: 'whisper', asked: 'And how many hearts?', text: 'Three.', state: 'whole' });
  });

  it('never takes the place of an answer the wearer asked for, kept whisper or not, while it is written', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: 'ask' });
    h.c.event({ t: 'words', text: 'Lima.' });
    h.c.event({ t: 'answer', text: 'Lima.', person: null, source: null });
    h.c.event(WHISPER);
    h.c.event({ t: 'words', text: 'About' });
    expect(h.card()).toMatchObject({ k: 'answer', text: 'Lima.' });
  });

  it('the home card\'s own words are never taken for a whisper\'s, though a whisper came while it waited', async () => {
    const h = await ready();
    h.c.input({ t: 'tap' });
    expect(h.card()).toMatchObject({ k: 'home', state: 'waiting' });
    h.c.event(WHISPER);                                         // started before the server had the tap
    h.c.event({ t: 'words', text: 'About' });
    h.c.event({ t: 'catch', kind: 'ask' });                     // the home card's own line
    h.c.event({ t: 'words', text: 'Mia wants' });
    expect(h.card()).toMatchObject({ k: 'home', text: 'Mia wants' });
  });

  it('carries a hush over to a new session while its five minutes last', async () => {
    const h = await ready();
    whispered(h);
    h.c.input({ t: 'down' });
    h.clock.advance(60_000);
    h.c.event(READY);
    expect(h.written.filter((m) => m.t === 'hush')).toHaveLength(2);
    h.clock.advance(4 * 60_000);
    h.c.event(READY);
    expect(h.written.filter((m) => m.t === 'hush')).toHaveLength(2);
  });

  it('kept while it is still written, goes on as an answer being written, and is whole at its quiet answer', async () => {
    const h = await ready();
    h.c.event(WHISPER);
    h.c.event({ t: 'words', text: 'About' });
    h.c.input({ t: 'tap' });
    expect(h.card()).toEqual({ k: 'answer', person: null, text: 'About', source: null });
    h.c.event({ t: 'words', text: SAID });
    expect(h.card()).toMatchObject({ k: 'answer', text: SAID });
    h.c.event(quiet());
    expect(h.card()).toEqual({ k: 'answer', person: null, text: SAID, source: null, done: true });
    expect(trailOf(h)).toEqual([expect.objectContaining({ said: ASKED, text: SAID, kind: 'whisper' })]);
  });

  for (const swipe of ['down', 'up'] as const) {
    it(`hushes him at a swipe ${swipe}: hush is written, the quiet line shows for 1.2 s, then the lens is dark`, async () => {
      const h = await ready();
      whispered(h);
      h.c.input({ t: swipe });
      expect(h.written).toEqual([{ t: 'hush' }]);
      expect(h.card()).toEqual({ k: 'whisper', asked: ASKED, text: SAID, state: 'hushed' });
      h.c.input({ t: 'tap' });
      h.c.input({ t: 'down' });
      expect(h.written).toEqual([{ t: 'hush' }]);
      lasts(h, 1200, 'whisper');
    });
  }

  it('hushed while it is still written, takes none of its words or its answer, and keeps nothing in the trail', async () => {
    const h = await ready();
    h.c.event(WHISPER);
    h.c.event({ t: 'words', text: 'About' });
    h.c.input({ t: 'down' });
    const card = h.card();
    h.c.event({ t: 'words', text: SAID });
    h.c.event(quiet());
    expect(h.card()).toBe(card);
    expect(trailOf(h)).toEqual([]);
    h.clock.advance(1200);
    h.c.event({ t: 'words', text: SAID });
    h.c.event(quiet());
    expect(h.card().k).toBe('dark');
  });

  it('goes dark at a dismiss after its words, and keeps nothing in the trail, kept or not', async () => {
    for (const keep of [false, true]) {
      const h = await ready();
      h.c.event(WHISPER);
      h.c.event({ t: 'words', text: 'About 384' });
      if (keep) h.c.input({ t: 'tap' });
      h.c.event({ t: 'dismiss', why: 'not_for_fidget' });
      expect(h.card().k).toBe('dark');
      expect(trailOf(h)).toEqual([]);
    }
  });

  it('goes dark 8 s after its last words when neither its answer nor a dismiss comes', async () => {
    const h = await ready();
    h.c.event(WHISPER);
    h.c.event({ t: 'words', text: 'About' });
    h.clock.advance(3000);
    h.c.event({ t: 'words', text: 'About 384,000' });
    lasts(h, 8000, 'whisper');
    h.c.event(quiet());
    expect(h.card().k).toBe('dark');
    expect(trailOf(h)).toEqual([]);
  });

  it('gives way to a hold, and to a line of the wearer\'s', async () => {
    const h = await ready();
    whispered(h);
    h.c.input({ t: 'hold', on: true });
    expect(h.card()).toMatchObject({ k: 'catch', kind: null });
    const g = await ready();
    whispered(g);
    g.c.event({ t: 'catch', kind: 'ask' });
    expect(g.card()).toMatchObject({ k: 'catch', kind: 'ask' });
  });

  // Each brings the controller to a card a whisper may not cover.
  const COVERED: [string, (h: H) => void][] = [
    ['a waiting draft', (h) => waiting(h)],
    ['a draft being written', (h) => {
      tellCatch(h);
      h.c.event({ t: 'words', text: 'Running' });
    }],
    ['a message that came in', (h) => h.c.event(INCOMING)],
    ['an asked answer', (h) => answer(h)],
    ['an asked answer about no one chat', (h) => {
      h.c.event({ t: 'catch', kind: 'ask' });
      h.c.event({ t: 'answer', text: 'Water boils at 100 degrees.', person: null, source: null });
    }],
    ['a catch', (h) => tellCatch(h)],
    ['a catch with nothing known yet', (h) => h.c.event({ t: 'catch', kind: null })],
    ['the home card', (h) => h.c.input({ t: 'tap' })],
    ['off the record', (h) => h.c.event({ t: 'offrecord', off: true })],
  ];
  for (const [name, reach] of COVERED) {
    it(`over ${name}, changes nothing on the lens and nothing the controller holds`, async () => {
      const h = await ready();
      reach(h);
      const card = h.card();
      const cards = h.cards.length;
      const phone = JSON.stringify(h.phone());
      const written = h.written.length;
      const hearing = h.hearing.length;
      h.c.event(WHISPER);
      h.c.event({ t: 'words', text: 'About' });
      h.c.event({ t: 'words', text: SAID });
      h.c.event(quiet(SAID, mia, source));
      expect(h.card()).toBe(card);
      expect(h.cards).toHaveLength(cards);
      expect(JSON.stringify(h.phone())).toBe(phone);
      expect(h.written).toHaveLength(written);
      expect(h.hearing).toHaveLength(hearing);
      // and its dismiss too
      h.c.event(WHISPER);
      h.c.event({ t: 'words', text: 'About' });
      h.c.event({ t: 'dismiss', why: 'not_for_fidget' });
      expect(h.card()).toBe(card);
      expect(JSON.stringify(h.phone())).toBe(phone);
    });
  }

  it('takes no notice of the recent chats, a send\'s result or the record while it is still written', async () => {
    const h = await ready();
    h.c.event(WHISPER);
    h.c.event({ t: 'words', text: 'About' });
    h.c.event(CHATS);
    h.c.event({ t: 'sent', id: 'd9', at: '2026-11-24T12:00:00Z', sample: true });
    h.c.event({ t: 'words', text: SAID });
    h.c.event(quiet());
    expect(h.card()).toEqual({ k: 'whisper', asked: ASKED, text: SAID, state: 'whole' });
  });

  it('ignored over a message that came in, its later words never reach a line of the wearer\'s that starts after the chats', async () => {
    const h = await ready();
    h.c.event(INCOMING);
    h.c.event(WHISPER);
    h.c.event(CHATS);
    h.c.event({ t: 'words', text: SAID });
    expect(h.card().k).toBe('incoming');
  });

  it('over a catch, leaves the catch to go on as it would: its life, its words and its answer', async () => {
    const h = await ready();
    h.c.event({ t: 'catch', kind: 'ask' });
    h.c.event({ t: 'heard', text: 'Where did Mia say to meet?', final: true });
    h.clock.advance(4000);
    h.c.event(WHISPER);
    h.c.event({ t: 'words', text: SAID });
    h.c.event(quiet());
    h.c.event({ t: 'person', person: mia });
    h.c.event({ t: 'words', text: 'By the station' });
    expect(h.card()).toEqual({ k: 'answer', person: mia, text: 'By the station', source: null });
    h.c.event({ t: 'answer', text: ANSWER, person: mia, source });
    expect(h.phone().trail).toEqual([expect.objectContaining({ said: 'Where did Mia say to meet?', text: ANSWER })]);
    const g = await ready();
    g.c.event({ t: 'catch', kind: 'ask' });
    g.clock.advance(4000);
    g.c.event(WHISPER);
    g.c.event({ t: 'words', text: SAID });
    g.clock.advance(3999);
    expect(g.card().k).toBe('catch');
    g.clock.advance(1);
    expect(g.card().k).toBe('dark');
  });

  it('writes no send in a scene of two voices, whatever the wearer taps or swipes, until the wearer taps his own waiting draft', async () => {
    const h = await ready();
    const tapAll = () => {
      h.c.input({ t: 'tap' });
      h.c.input({ t: 'tap' });
    };
    // The friend asks; the whisper comes; the wearer taps it, then the message, then back.
    h.c.say("When does Sophia's train get in?", 'other');
    whispered(h, 'Tomorrow at 16:42, on platform 3.', mia, source);
    tapAll();
    h.c.input({ t: 'tap' });
    h.clock.advance(30_000);
    // The friend asks about the world; it is written, kept, and closed.
    h.c.say('How far away is the moon?', 'other');
    h.c.event(WHISPER);
    h.c.event({ t: 'words', text: 'About' });
    tapAll();
    h.c.event({ t: 'words', text: SAID });
    h.c.event(quiet());
    h.c.input({ t: 'down' });
    // The friend asks to tell someone something: nothing comes, and taps on a dark lens only wake it.
    h.c.say("Tell Mia I'm late.", 'other');
    tapAll();
    h.clock.advance(30_000);
    // A whisper while the wearer's own draft waits changes nothing, and a swipe hushes the next one.
    waiting(h);
    h.c.event(WHISPER);
    h.c.event({ t: 'words', text: SAID });
    h.c.event(quiet());
    h.c.input({ t: 'down' });
    h.clock.advance(5000);
    whispered(h);
    h.c.input({ t: 'up' });
    h.clock.advance(70_000);
    expect(h.sends()).toEqual([]);
    expect(h.written.filter((m) => m.t === 'say')).toEqual([
      { t: 'say', text: "When does Sophia's train get in?", heard: true, who: 'other' },
      { t: 'say', text: 'How far away is the moon?', heard: true, who: 'other' },
      { t: 'say', text: "Tell Mia I'm late.", heard: true, who: 'other' },
    ]);
    waiting(h, mia, 'd9');
    h.c.input({ t: 'tap' });
    h.clock.advance(WINDOW_MS);
    expect(h.sends()).toEqual([{ t: 'send', draft: 'd9' }]);
  });
});

describe('the tour', () => {
  const KEY = 'ck_live_0123456789abcdef';
  const PROMPT: Card = { k: 'tour', title: 'Say it', titleLevel: 2, words: "Tell Mia I'm ten minutes late.", wordsLevel: 2, hint: '' };
  const OPEN: Card = { ...PROMPT, words: 'How far away is the moon?', whispers: true };
  const WHISPER: ServerEvent = { t: 'whisper', asked: 'How far away is the moon?' };

  it('puts its own card up, and keeps it there until it puts up another', async () => {
    const h = await ready();
    h.c.put(PROMPT);
    expect(h.card()).toEqual(PROMPT);
    h.clock.advance(120_000);
    expect(h.card()).toEqual(PROMPT);
    for (const t of ['tap', 'up', 'down'] as const) h.c.input({ t });
    expect(h.card()).toEqual(PROMPT);
    h.c.put({ k: 'dark' });
    expect(h.card().k).toBe('dark');
  });

  it('runs on the sample inbox, hearing the whole conversation with its own picks, and comes back with the wearer\'s key and choices', async () => {
    const h = harness({ stored: { 'fidget.key': KEY, 'fidget.voices': 'mine', 'fidget.picked': '["c-real"]' } });
    await h.c.start();
    const own = { mode: 'account', cheslyKey: KEY, listen: 'always', zone: 'Europe/Helsinki', voices: 'mine', picked: ['c-real'] };
    expect(h.c.hello()).toEqual(own);
    h.c.tour(true);
    // Mia's first new message does not come in the tour, so it never stands in the way of her reply, and no reply is suggested for a new message
    expect(h.c.hello()).toEqual({ mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', arrived: true, suggest: false });
    expect(h.reconnects).toBe(1);
    h.c.tour(true);
    expect(h.reconnects).toBe(1);
    h.c.tour(false);
    expect(h.c.hello()).toEqual(own);
    expect(h.reconnects).toBe(2);
  });

  it('keeps the wearer\'s Only my voice for the ears and the phone through the tour, though the tour\'s own session hears the whole conversation', async () => {
    const h = harness({ stored: { 'fidget.voices': 'mine' } });
    await h.c.start();
    h.c.event({ ...READY, voices: 'mine' });
    h.c.tour(true);
    h.c.event(READY);   // the tour's session, told no voices, hears the whole conversation
    expect(h.ears().voices).toBe('mine');
    expect(h.phone().voices).toBe('mine');
    h.c.tour(false);
    expect(h.c.hello()).toEqual({ mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', voices: 'mine' });
    h.c.event({ ...READY, voices: 'mine' });
    expect(h.ears().voices).toBe('mine');
    expect(h.phone().voices).toBe('mine');
  });

  it('reconnects for the tour even when the wearer is already on the sample inbox, its first new message come: the tour asks for no suggestions', async () => {
    const h = await ready();
    h.c.event({ t: 'incoming', person: mia, message: TABLE, gist: null });
    h.c.tour(true);
    expect(h.reconnects).toBe(1);
    expect(h.c.hello()).toMatchObject({ suggest: false });
    h.c.tour(false);
    expect(h.reconnects).toBe(2);
    expect(h.c.hello()).not.toHaveProperty('suggest');
  });

  it('keeps no exchange of the tour in today\'s trail and counts no send of it', async () => {
    const h = await ready();
    h.c.tour(true);
    h.c.link(true);
    sending(h);
    h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T14:30:00Z', sample: true });
    answer(h);
    h.c.event({ t: 'notfound', person: mia });
    expect(h.phone().trail).toEqual([]);
    expect([...h.store.keys()].filter((k) => k.startsWith('fidget.trail') || k.startsWith('fidget.sent'))).toEqual([]);
  });

  it('lets a whisper take the place of its card that allows one, and of no other', async () => {
    const h = await ready();
    h.c.tour(true);
    h.c.put(PROMPT);
    h.c.event(WHISPER);
    h.c.event({ t: 'words', text: 'About' });
    expect(h.card()).toEqual(PROMPT);
    h.c.put(OPEN);
    h.c.event(WHISPER);
    expect(h.card()).toEqual({ k: 'whisper', asked: 'How far away is the moon?', text: '', state: 'writing' });
  });

  it('never sends hush during the tour: a swipe on a whisper only shows that he is quiet', async () => {
    const h = await ready();
    h.c.tour(true);
    h.c.put(OPEN);
    h.c.event(WHISPER);
    h.c.input({ t: 'down' });
    expect(h.card()).toMatchObject({ k: 'whisper', state: 'hushed' });
    expect(h.written.filter((m) => m.t === 'hush')).toEqual([]);
    h.c.tour(false);
    h.c.event(WHISPER);
    h.c.input({ t: 'down' });
    expect(h.written.filter((m) => m.t === 'hush')).toEqual([{ t: 'hush' }]);
  });

  it('keeps a card the tour still wants past its time, and lets it go when told', async () => {
    let wanted = true;
    const h = await ready({ stays: (c) => wanted && c.k === 'sent' });
    sending(h);
    h.c.event({ t: 'sent', id: 'd1', at: '2026-11-24T14:30:00Z', sample: true });
    h.clock.advance(60_000);
    expect(h.card().k).toBe('sent');
    wanted = false;
    h.c.reschedule();
    lasts(h, 2500, 'sent');
  });

  it('keeps its card at a "scratch that" with nothing to scratch', async () => {
    const h = await ready();
    h.c.put(PROMPT);
    h.c.event({ t: 'dismiss', why: 'scratched' });
    expect(h.card()).toEqual(PROMPT);
  });

  it('takes a gesture the tour makes even while a script plays', async () => {
    const h = await ready({ scripted: true });
    waiting(h);
    h.c.input({ t: 'tap' }, 'glasses');
    expect(state(h)).toBe('draft waiting');
    h.c.input({ t: 'tap' }, 'tour');
    expect(state(h)).toBe('draft window');
  });
});

// ---- promises

const NOON = Date.parse('2026-11-25T12:00:00+02:00');   // a Wednesday in Helsinki, the harness's zone
const SAID_LEO = "I'll send you the deck by Friday.";
const LEO_TEXT = 'Send Leo the deck by Friday.';
function pledge(over: Partial<Pledge> = {}): Pledge {
  return { id: 'p1', text: LEO_TEXT, mine: true, name: 'Leo', person: null, due: '2026-11-27T09:00:00+02:00', at: '2026-11-25T11:59:00+02:00', from: 'talk', ...over };
}

/** A promise heard: pledging, its words in two steps, then the promise. */
function heard(h: H, p: Pledge = pledge(), quiet = true, said = SAID_LEO): void {
  h.c.event({ t: 'pledging', said });
  h.c.event({ t: 'words', text: p.text.slice(0, 8) });
  h.c.event({ t: 'words', text: p.text });
  h.c.event({ t: 'pledge', pledge: p, quiet });
}

const stored = (h: H): Pledge[] => JSON.parse(h.store.get('fidget.pledges') ?? '[]') as Pledge[];
const toldServer = (h: H): ClientMessage | undefined => h.written.filter((m) => m.t === 'pledges').at(-1);

describe('a promise heard', () => {
  it('comes up from a dark lens as it is written: pledging, its words, then the promise, whole with when it comes back', async () => {
    const h = await ready({ now: NOON });
    h.c.event({ t: 'pledging', said: SAID_LEO });
    expect(h.card()).toEqual({ k: 'pledge', id: null, said: SAID_LEO, text: '', due: null, asked: false, state: 'writing' });
    h.c.event({ t: 'words', text: 'Send Leo' });
    expect(h.card()).toMatchObject({ k: 'pledge', text: 'Send Leo', state: 'writing' });
    h.c.event({ t: 'words', text: LEO_TEXT });
    h.c.event({ t: 'pledge', pledge: pledge(), quiet: true });
    expect(h.card()).toEqual({ k: 'pledge', id: 'p1', said: SAID_LEO, text: LEO_TEXT, due: '2026-11-27T09:00:00+02:00', asked: false, state: 'whole' });
    // kept: on the phone page, in the phone's store, told to the server, and in today's trail
    expect(h.phone().pledges).toEqual([pledge()]);
    expect(stored(h)).toEqual([pledge()]);
    expect(toldServer(h)).toEqual({ t: 'pledges', open: [pledge()] });
    expect(h.phone().trail[0]).toMatchObject({ said: SAID_LEO, who: null, text: LEO_TEXT, kind: 'pledge' });
  });

  it('stays as a whisper stays, from when its words are whole on the lens, and a tap keeps it for its time to read', async () => {
    const h = await ready({ now: NOON });
    heard(h);
    h.c.shown();
    lasts(h, whisperMs(LEO_TEXT), 'pledge');
    const k = await ready({ now: NOON });
    heard(k);
    k.c.shown();
    k.clock.advance(2000);
    k.c.input({ t: 'tap' });
    expect(k.card()).toMatchObject({ k: 'pledge', state: 'whole' });
    lasts(k, readMs([LEO_TEXT]), 'pledge');
    expect(k.phone().pledges).toHaveLength(1);
  });

  it('shows a promise from a played conversation on the lens and the phone page, but stores it nowhere, trails it not and never brings it back', async () => {
    const h = await ready({ now: NOON });
    const photos = pledge({ text: 'Send them the photos tonight.', name: null, due: '2026-11-25T18:00:00+02:00' });
    h.c.say("I'll send you the photos tonight.", 'self', true);
    expect(h.written.at(-1)).toEqual({ t: 'say', text: "I'll send you the photos tonight.", heard: true, who: 'self' });
    h.clock.advance(1500);
    heard(h, photos, true, "I'll send you the photos tonight.");
    expect(h.card()).toMatchObject({ k: 'pledge', id: 'p1', state: 'whole' });
    expect(h.phone().pledges).toEqual([photos]);
    expect(stored(h)).toEqual([]);
    expect(toldServer(h)).toEqual({ t: 'pledges', open: [] });
    expect(h.phone().trail).toEqual([]);
    h.c.shown();
    h.clock.advance(7 * 3_600_000);
    expect(h.cards.some((c) => c.k === 'due')).toBe(false);
    // Played again, it takes the place of the one before.
    h.c.say("I'll send you the photos tonight.", 'self', true);
    heard(h, { ...photos, id: 'p9' }, true, "I'll send you the photos tonight.");
    expect(h.phone().pledges).toEqual([{ ...photos, id: 'p9' }]);
    // A promise said later, not from the played lines, is kept as ever, and the played one stays out of what is stored.
    h.clock.advance(60_000);
    heard(h, pledge({ id: 'p2' }));
    expect(stored(h)).toEqual([pledge({ id: 'p2' })]);
    expect(toldServer(h)).toEqual({ t: 'pledges', open: [pledge({ id: 'p2' })] });
    expect(h.phone().pledges).toEqual([{ ...photos, id: 'p9' }, pledge({ id: 'p2' })]);
  });

  it('keeps a promise with no pledging before it, from a message, with no card and no line in the trail', async () => {
    const h = await ready({ now: NOON });
    const p = pledge({ from: 'message', mine: false, text: 'Alex pays you back tomorrow.', name: 'Alex', id: 'p2' });
    h.c.event({ t: 'pledge', pledge: p, quiet: true });
    expect(h.card().k).toBe('dark');
    expect(h.cards).toEqual([]);
    expect(h.phone().pledges).toEqual([p]);
    expect(toldServer(h)).toEqual({ t: 'pledges', open: [p] });
    expect(h.phone().trail).toEqual([]);
  });

  it('takes the place of a whisper, but over any other card it is kept with no card, and its words change nothing', async () => {
    const h = await ready({ now: NOON });
    h.c.event({ t: 'whisper', asked: 'How far away is the moon?' });
    h.c.event({ t: 'words', text: 'About' });
    h.c.event({ t: 'pledging', said: SAID_LEO });
    expect(h.card()).toMatchObject({ k: 'pledge', state: 'writing' });
    h.c.event({ t: 'answer', text: 'About 384,000 km.', person: null, source: null, quiet: true });
    expect(h.card()).toMatchObject({ k: 'pledge', state: 'writing' });

    const k = await ready({ now: NOON });
    waiting(k);
    const draft = k.card();
    heard(k);
    expect(k.card()).toBe(draft);
    expect(k.phone().pledges).toEqual([pledge()]);
    expect(k.phone().trail[0]).toMatchObject({ kind: 'pledge', text: LEO_TEXT });
  });

  it('a swipe forgets it: the line says so for 1.2 s, then the lens is dark and the list, the store and the server have it no more', async () => {
    for (const swipe of ['down', 'up'] as const) {
      const h = await ready({ now: NOON });
      heard(h);
      h.c.input({ t: swipe });
      expect(h.card()).toMatchObject({ k: 'pledge', state: 'forgotten', text: LEO_TEXT });
      expect(h.phone().pledges).toEqual([]);
      expect(stored(h)).toEqual([]);
      expect(toldServer(h)).toEqual({ t: 'pledges', open: [] });
      expect(h.phone().trail).toEqual([]);
      lasts(h, 1200, 'pledge');
      h.c.input({ t: 'tap' });   // swipes and taps on a forgotten one change nothing
    }
  });

  it('a swipe while it is still written forgets it before it is kept', async () => {
    const h = await ready({ now: NOON });
    h.c.event({ t: 'pledging', said: SAID_LEO });
    h.c.event({ t: 'words', text: 'Send Leo' });
    h.c.input({ t: 'down' });
    expect(h.card()).toMatchObject({ k: 'pledge', state: 'forgotten' });
    h.c.event({ t: 'words', text: LEO_TEXT });
    h.c.event({ t: 'pledge', pledge: pledge(), quiet: true });
    expect(h.card()).toMatchObject({ k: 'pledge', state: 'forgotten', text: 'Send Leo' });
    expect(h.phone().pledges).toEqual([]);
    expect(h.written.some((m) => m.t === 'pledges')).toBe(false);
  });

  it('is his own card when he was asked to remember it, over the catch of the line that asked', async () => {
    const h = await ready({ now: NOON });
    h.c.event({ t: 'catch', kind: null });
    h.c.event({ t: 'heard', text: 'Fidget, remind me to call mum tomorrow.', final: true });
    const mum = pledge({ id: 'p3', text: 'Call mum.', name: null, due: '2026-11-26T09:00:00+02:00' });
    heard(h, mum, false, 'Fidget, remind me to call mum tomorrow.');
    expect(h.card()).toMatchObject({ k: 'pledge', asked: true, state: 'whole', text: 'Call mum.' });
    h.c.shown();
    lasts(h, readMs(['Call mum.']), 'pledge');
    // A quiet card the server then says was asked for becomes his own.
    const k = await ready({ now: NOON });
    heard(k, mum, false);
    expect(k.card()).toMatchObject({ k: 'pledge', asked: true, state: 'whole' });
  });

  it('writes no send, whatever is done to it', async () => {
    for (const press of ['tap', 'down', 'up', 'double'] as const) {
      const h = await ready({ now: NOON });
      heard(h);
      h.c.input({ t: press });
      h.clock.advance(70_000);
      expect(h.sends()).toEqual([]);
    }
  });

  it('a whisper takes the place of a caught promise once it is whole, as a newer whisper does', async () => {
    const h = await ready({ now: NOON });
    heard(h);
    h.c.event({ t: 'whisper', asked: 'How far away is the moon?' });
    expect(h.card()).toMatchObject({ k: 'whisper', state: 'writing' });
    expect(h.phone().pledges).toEqual([pledge()]);
  });

  it('keeps at most 50: the oldest with no time gives way, else the oldest', async () => {
    const many = Array.from({ length: 50 }, (_, i) => pledge({ id: `o${i}`, due: i % 2 === 0 ? '2026-11-30T09:00:00+02:00' : null }));
    const h = harness({ now: NOON, stored: { 'fidget.pledges': JSON.stringify(many) } });
    await boot(h);
    h.c.event({ t: 'pledge', pledge: pledge({ id: 'new' }), quiet: true });
    expect(h.phone().pledges).toHaveLength(50);
    expect(h.phone().pledges.map((p) => p.id)).not.toContain('o1');
    expect(h.phone().pledges.map((p) => p.id)).toContain('o0');
    expect(h.phone().pledges.at(-1)?.id).toBe('new');
    const timed = Array.from({ length: 50 }, (_, i) => pledge({ id: `t${i}` }));
    const k = harness({ now: NOON, stored: { 'fidget.pledges': JSON.stringify(timed) } });
    await boot(k);
    k.c.event({ t: 'pledge', pledge: pledge({ id: 'new' }), quiet: true });
    expect(k.phone().pledges.map((p) => p.id)).not.toContain('t0');
    expect(k.phone().pledges).toHaveLength(50);
  });

  it('keeps one promise once: the same id again takes its place', async () => {
    const h = await ready({ now: NOON });
    h.c.event({ t: 'pledge', pledge: pledge(), quiet: true });
    h.c.event({ t: 'pledge', pledge: pledge({ text: 'Send Leo the deck on Friday.' }), quiet: true });
    expect(h.phone().pledges).toEqual([pledge({ text: 'Send Leo the deck on Friday.' })]);
  });

  it('shows and keeps nothing while the tour runs', async () => {
    const h = await ready({ now: NOON });
    h.c.tour(true);
    heard(h);
    expect(h.card().k).toBe('dark');
    expect(h.phone().pledges).toEqual([]);
    expect(h.phone().trail).toEqual([]);
  });

  it('keeps it with no card while the lens is not the app\'s (the splash and the phone part of the tour)', async () => {
    const h = await ready({ now: NOON, free: () => false });
    heard(h);
    expect(h.card().k).toBe('dark');
    expect(h.phone().pledges).toEqual([pledge()]);
  });

  it('a script keeps a list of its own and leaves the wearer\'s alone', async () => {
    const mine = JSON.stringify([pledge({ id: 'w1' })]);
    const h = await ready({ now: NOON, scripted: true, stored: { 'fidget.pledges': mine } });
    heard(h);
    h.c.input({ t: 'down' }, 'script');
    expect(h.phone().pledges).toEqual([]);
    heard(h, pledge({ id: 'p9' }));
    expect(h.phone().pledges).toEqual([pledge({ id: 'p9' })]);
    expect(h.store.get('fidget.pledges')).toBe(mine);
  });

  it('a promise ticked off on the phone takes its card off the lens', async () => {
    const h = await ready({ now: NOON });
    heard(h);
    h.c.donePledge('p1');
    expect(h.card().k).toBe('dark');
  });
});

const MIN = 60_000;
const iso = (ms: number): string => new Date(ms).toISOString();

/** Started at noon with these promises stored, the link up and the server ready. */
async function withPledges(list: Pledge[], opts: Parameters<typeof harness>[0] = {}): Promise<H> {
  const h = harness({ now: NOON, ...opts, stored: { 'fidget.pledges': JSON.stringify(list), ...opts.stored } });
  await boot(h);
  return h;
}

describe('a promise that is due', () => {
  it('comes to a dark lens when the clock passes its time, with one timer for the nearest, never one a promise', async () => {
    const list = Array.from({ length: 50 }, (_, i) => pledge({ id: `p${i}`, due: iso(NOON + (10 + i) * MIN) }));
    const h = await withPledges(list);
    expect(h.timers()).toBe(1);
    h.clock.advance(10 * MIN - 1);
    expect(h.card().k).toBe('dark');
    h.clock.advance(1);
    expect(h.card()).toEqual({ k: 'due', pledge: list[0], asked: false, state: 'up' });
    expect(h.timers()).toBeLessThanOrEqual(2);   // the card's own time, and the promises' one
  });

  it('never brings up a promise with no time by itself', async () => {
    const h = await withPledges([pledge({ due: null })]);
    expect(h.timers()).toBe(0);
    h.clock.advance(48 * 60 * MIN);
    expect(h.card().k).toBe('dark');
  });

  it('waits for a quiet lens, as a new message does: after the card that is up, two seconds of dark', async () => {
    const h = await withPledges([pledge({ due: iso(NOON + 10 * MIN) })]);
    h.clock.advance(9 * MIN + 50_000);
    waiting(h);
    h.clock.advance(20_000);
    expect(state(h)).toBe('draft waiting');
    h.c.input({ t: 'down' });
    expect(h.card().k).toBe('gone');
    h.clock.advance(2300);
    expect(h.card().k).toBe('dark');
    h.clock.advance(1999);
    expect(h.card().k).toBe('dark');
    h.clock.advance(1);
    expect(h.card()).toMatchObject({ k: 'due', state: 'up' });
  });

  it('a tap on done: the line says done for 1.2 s, the lens goes dark, and the promise is gone', async () => {
    const h = await withPledges([pledge({ due: iso(NOON + MIN) })]);
    h.clock.advance(MIN);
    h.c.input({ t: 'tap' });
    expect(h.card()).toMatchObject({ k: 'due', state: 'done' });
    expect(h.phone().pledges).toEqual([]);
    expect(stored(h)).toEqual([]);
    expect(toldServer(h)).toEqual({ t: 'pledges', open: [] });
    lasts(h, 1200, 'due');
    h.clock.advance(24 * 60 * MIN);
    expect(h.card().k).toBe('dark');
  });

  it('a swipe puts it off three hours, and it comes again then', async () => {
    const h = await withPledges([pledge({ due: iso(NOON + 10 * MIN) })]);
    h.clock.advance(10 * MIN);
    h.c.input({ t: 'down' });
    expect(h.card()).toMatchObject({ k: 'due', state: 'later' });
    expect(h.phone().pledges[0].due).toBe('2026-11-25T15:10:00+02:00');
    expect(toldServer(h)).toEqual({ t: 'pledges', open: [pledge({ due: '2026-11-25T15:10:00+02:00' })] });
    lasts(h, 1200, 'due');
    h.clock.advance(3 * 60 * MIN - 1200 - 1);
    expect(h.card().k).toBe('dark');
    h.clock.advance(1);
    expect(h.card()).toMatchObject({ k: 'due', state: 'up' });
  });

  it('put off past 21:00, it comes at 09:00 tomorrow', async () => {
    const evening = Date.parse('2026-11-25T19:00:00+02:00');
    const h = await withPledges([pledge({ due: iso(evening + MIN) })], { now: evening });
    h.clock.advance(MIN);
    h.c.input({ t: 'up' });
    expect(h.phone().pledges[0].due).toBe('2026-11-26T09:00:00+02:00');
  });

  it('left alone, it stays its time to read, dims, and is put off as a swipe would', async () => {
    const h = await withPledges([pledge({ due: iso(NOON + MIN) })]);
    h.clock.advance(MIN);
    h.c.shown();
    h.clock.advance(readMs([LEO_TEXT]) - 2000);
    expect(h.card()).toMatchObject({ k: 'due', leaving: true });
    h.clock.advance(2000);
    expect(h.card().k).toBe('dark');
    const ended = NOON + MIN + readMs([LEO_TEXT]);
    expect(Date.parse(h.phone().pledges[0].due ?? '')).toBe(Math.floor((ended + 3 * 60 * MIN) / MIN) * MIN);
  });

  it('a tap on a leaving one keeps it, and a tap then means done', async () => {
    const h = await withPledges([pledge({ due: iso(NOON + MIN) })]);
    h.clock.advance(MIN);
    h.c.shown();
    h.clock.advance(readMs([LEO_TEXT]) - 2000);
    h.c.input({ t: 'tap' });
    expect(h.card()).toEqual({ k: 'due', pledge: pledge({ due: iso(NOON + MIN) }), asked: false, state: 'up' });
    h.c.input({ t: 'tap' });
    expect(h.card()).toMatchObject({ state: 'done' });
  });

  it('a nudge: the tap writes nudge and the draft to them comes, which only a second tap sends; once sent, it is due at 09:00 tomorrow', async () => {
    const owed = pledge({ id: 'p7', text: 'Mia sends you the photos tonight.', mine: false, name: 'Mia', person: mia, due: iso(NOON + MIN), from: 'message' });
    const h = await withPledges([owed]);
    h.clock.advance(MIN);
    h.c.input({ t: 'tap' });
    expect(h.written.filter((m) => m.t === 'nudge')).toEqual([{ t: 'nudge', id: 'p7' }]);
    expect(h.card()).toEqual({ k: 'catch', kind: 'tell', heard: '', person: mia, step: 'writing' });
    // it does not come back while its draft is written and waits
    expect(Date.parse(h.phone().pledges[0].due ?? '')).toBeGreaterThan(NOON + MIN);
    h.c.event({ t: 'words', text: 'Hey Mia, any chance' });
    expect(state(h)).toBe('draft writing');
    h.c.event({ t: 'draft', id: 'd5', person: mia, text: 'Hey Mia, any chance you could send the photos today?' });
    h.clock.advance(60 * MIN);
    expect(h.sends()).toEqual([]);
    const k = await withPledges([owed]);
    k.clock.advance(MIN);
    k.c.input({ t: 'tap' });
    k.c.event({ t: 'draft', id: 'd5', person: mia, text: 'Hey Mia, any chance you could send the photos today?' });
    k.c.input({ t: 'tap' });
    k.clock.advance(WINDOW_MS);
    expect(k.sends()).toEqual([{ t: 'send', draft: 'd5' }]);
    k.c.event({ t: 'sent', id: 'd5', at: iso(k.clock.now()), sample: true });
    expect(k.phone().pledges[0].due).toBe('2026-11-26T09:00:00+02:00');
    expect(toldServer(k)).toEqual({ t: 'pledges', open: [{ ...owed, due: '2026-11-26T09:00:00+02:00' }] });
  });

  it('offers no nudge for the wearer\'s own promise, or one owed by someone the inbox does not have: a tap is done', async () => {
    for (const p of [pledge({ person: mia }), pledge({ mine: false, name: 'Alex', person: null })]) {
      const h = await withPledges([{ ...p, due: iso(NOON + MIN) }]);
      h.clock.advance(MIN);
      h.c.input({ t: 'tap' });
      expect(h.written.some((m) => m.t === 'nudge')).toBe(false);
      expect(h.card()).toMatchObject({ k: 'due', state: 'done' });
    }
  });

  it('the ones that fell due while the app was closed come one at a time, the oldest first, once the lens has been dark five seconds', async () => {
    const older = pledge({ id: 'a', text: 'Call mum.', due: iso(NOON - 60 * MIN) });
    const newer = pledge({ id: 'b', due: iso(NOON - 10 * MIN) });
    const h = await withPledges([newer, older]);
    h.clock.advance(4999);
    expect(h.card().k).toBe('dark');
    h.clock.advance(1);
    expect(h.card()).toMatchObject({ k: 'due', pledge: { id: 'a' } });
    h.c.input({ t: 'tap' });
    h.clock.advance(1200);
    expect(h.card().k).toBe('dark');
    h.clock.advance(4999);
    expect(h.card().k).toBe('dark');
    h.clock.advance(1);
    expect(h.card()).toMatchObject({ k: 'due', pledge: { id: 'b' } });
  });

  it('shows nothing while the tour runs or the lens is not the app\'s, and comes once it is', async () => {
    let free = false;
    const h = await withPledges([pledge({ due: iso(NOON + MIN) })], { free: () => free });
    h.clock.advance(10 * MIN);
    expect(h.card().k).toBe('dark');
    free = true;
    h.c.tour(true);
    h.clock.advance(10 * MIN);
    expect(h.card().k).toBe('dark');
    h.c.tour(false);
    h.clock.advance(1999);
    expect(h.card().k).toBe('dark');
    h.clock.advance(1);
    expect(h.card().k).toBe('due');
  });

  it('a promise asked for, with nobody owed, comes as one to remember, after a restart too', async () => {
    const h = await ready({ now: NOON });
    const mum = pledge({ id: 'm1', text: 'Call mum.', name: null, due: iso(NOON + 10 * MIN) });
    heard(h, mum, false, 'Fidget, remind me to call mum.');
    h.c.shown();
    h.clock.advance(10 * MIN);
    expect(h.card()).toMatchObject({ k: 'due', asked: true });
    const k = harness({ now: NOON + 20 * MIN, stored: Object.fromEntries(h.store) });
    await boot(k);
    k.clock.advance(5000);
    expect(k.card()).toMatchObject({ k: 'due', pledge: { id: 'm1' }, asked: true });
    k.c.input({ t: 'tap' });
    expect(JSON.parse(k.store.get('fidget.asked') ?? '[]')).toEqual([]);
  });

  it('ticked off on the phone while it is up, it leaves the lens', async () => {
    const h = await withPledges([pledge({ due: iso(NOON + MIN) })]);
    h.clock.advance(MIN);
    h.c.donePledge('p1');
    expect(h.card().k).toBe('dark');
  });

  it('a script brings up its own promises, never the wearer\'s', async () => {
    const h = await withPledges([pledge({ due: iso(NOON + MIN) })], { scripted: true });
    h.clock.advance(10 * MIN);
    expect(h.card().k).toBe('dark');
  });
});

describe('his own messages after the sample inbox', () => {
  const KEY1 = 'ck_live_0123456789abcdef';
  const sampleMia: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', others: 0 };   // as the sample inbox names its chats
  const pledge = (id: string, text: string, person: Person | null) =>
    ({ t: 'pledge', pledge: { id, text, mine: true, name: person?.name ?? null, person, due: null, at: '2026-11-24T12:00:00Z', from: 'talk' }, quiet: true }) as const;

  it('a key connected from the sample inbox empties today\'s trail and drops the promises made to the sample\'s people; his own stay', async () => {
    const h = await ready();
    h.c.event(pledge('p1', 'Send Mia the photos.', sampleMia));
    h.c.event(pledge('p2', 'Call the dentist.', null));
    const real: Person = { name: 'Aino', network: 'whatsapp', chat: 'c_91', others: 0 };
    h.c.event(pledge('p3', 'Send Aino the keys.', real));
    expect(h.phone().pledges.map((p) => p.id)).toEqual(['p1', 'p2', 'p3']);
    expect(h.phone().trail.length).toBe(3);
    await h.c.setKey(KEY1);
    expect(h.phone().trail).toEqual([]);
    expect(h.store.get(`fidget.trail.${TODAY}`)).toBe('');
    expect(h.phone().pledges.map((p) => p.id)).toEqual(['p2', 'p3']);
    expect(JSON.parse(h.store.get('fidget.pledges') ?? '[]').map((p: { id: string }) => p.id)).toEqual(['p2', 'p3']);
    // the server's memory of the open promises follows
    expect(h.written.filter((m) => m.t === 'pledges').at(-1)).toMatchObject({ open: [{ id: 'p2' }, { id: 'p3' }] });
  });

  it('one key in place of another, or back to the sample inbox, drops nothing', async () => {
    const h = await ready({ stored: { 'fidget.key': KEY1 } });
    h.c.event(pledge('p1', 'Send Mia the photos.', sampleMia));
    await h.c.setKey('ck_live_fedcba9876543210');
    expect(h.phone().pledges.map((p) => p.id)).toEqual(['p1']);
    expect(h.phone().trail.length).toBe(1);
    await h.c.setKey(null);
    expect(h.phone().pledges.map((p) => p.id)).toEqual(['p1']);
    expect(h.phone().trail.length).toBe(1);
  });

  it('the tour\'s last step tries a key in one new session on his inbox, and takes one back in one on the tour\'s own', async () => {
    const h = await ready();
    h.c.tour(true);
    const tours = h.c.hello();
    expect(tours).toEqual({ mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', arrived: true, suggest: false });
    expect(h.c.keyed()).toBe(false);
    const before = h.reconnects;
    await h.c.tourKey(KEY1);
    expect(h.reconnects).toBe(before + 1);
    expect(h.c.hello()).toMatchObject({ mode: 'account', cheslyKey: KEY1 });
    expect(h.c.keyed()).toBe(true);
    await h.c.tourKey(null);
    expect(h.reconnects).toBe(before + 2);
    expect(h.c.hello()).toEqual(tours);
    expect(h.c.keyed()).toBe(false);
    expect(h.store.get('fidget.key')).toBe('');
  });
});

