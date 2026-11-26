import { describe, expect, it } from 'vitest';
// After the onboarding tour, on the sample inbox: the sample's first new message still comes, whether the tour was walked
// to its end or skipped from the phone screens after the message came.
import type { ClientMessage, Person, ServerEvent, Source } from '@fidget/shared';
import { createController, WINDOW_MS } from '../src/controller';
import { FOR_ME } from '../src/tour-copy';
import { ASK_WAIT_MS, AWAKE_MS, createTour, FADE_IN_MS, HELP_ACT_MS, HELP_MS, SENT_ON_MS, SOURCE_MS } from '../src/tour';
import { fakeClock } from './fake-clock';
import { createSampleInbox } from '../../server/src/inbox/sample';

const mia: Person = { name: 'Mia', network: 'telegram', chat: 's_mia', others: 0 };
const sophia: Person = { name: 'Sophia', network: 'telegram', chat: 's_sophia', others: 0 };
const VENUE: Source = {
  from: 'Sophia', network: 'telegram', at: '2026-11-24T21:43:00Z', text: 'They loved the hall!', mine: false,
  thread: [{ from: 'Sophia', mine: false, at: '2026-11-24T21:43:00Z', text: 'They loved the hall!' }], hit: 0,
};
const LATE = 'Running ten minutes late, sorry!';
const MOON = 'About 384,000 km.';
const REPLY = { from: 'Mia', mine: false, at: '2026-11-25T10:00:00Z', text: 'Okay, see you soon!' };
const TABLE = { from: 'Mia', mine: false, at: '2026-11-25T09:59:00Z', text: 'I got us the table by the window.' };
const SETTLE = 400;

function world() {
  const clock = fakeClock(0);
  const store = new Map<string, string>();
  const written: ClientMessage[] = [];
  const hellos: unknown[] = [];
  const later = (ms: number, events: ServerEvent[]) => clock.after(ms, () => events.forEach((e) => w.deliver(e)));
  function serve(m: ClientMessage): void {
    if (m.t === 'say') {
      const told = (id: string, text: string): ServerEvent[] => [
        { t: 'catch', kind: 'tell' }, { t: 'heard', text: m.text, final: true }, { t: 'person', person: mia }, { t: 'step', step: 'writing' },
        { t: 'words', text }, { t: 'draft', id, person: mia, text },
      ];
      if (m.text === FOR_ME.G5) later(300, told('d1', LATE));
      else if (m.text === FOR_ME.G8) later(300, told('d2', FOR_ME.G8));
      else if (m.text === FOR_ME.G9) {
        later(300, [{ t: 'catch', kind: 'ask' }, { t: 'heard', text: m.text, final: true }, { t: 'person', person: sophia }, { t: 'step', step: 'reading' },
          { t: 'answer', text: 'They loved it.', person: sophia, source: VENUE }]);
      } else if (m.text === FOR_ME.G12 && m.heard === true) {
        later(300, [{ t: 'whisper', asked: m.text }, { t: 'words', text: MOON }, { t: 'answer', text: MOON, person: null, source: null, quiet: true }]);
      }
    }
    if (m.t === 'send') {
      later(300, [{ t: 'sending', id: m.draft }, { t: 'sent', id: m.draft, at: '2026-11-25T10:00:00Z', sample: true }]);
      // the sample inbox: whoever is sent to answers five seconds later
      later(5300, [{ t: 'incoming', person: mia, message: REPLY, gist: null }]);
    }
  }
  const ctl = createController({
    set(card) {
      ctl.shown();
      w.tour.seen(card);
    },
    settled: () => true,
    redraw: () => undefined,
    restyle: () => undefined,
    hold: () => undefined,
    session: {
      send(m) {
        written.push(m);
        serve(m);
        return true;
      },
      reconnect() {
        hellos.push(ctl.hello());
        later(50, [{ t: 'ready', v: 1, mode: ctl.hello().mode, listen: ctl.at().listen, voices: 'all' }]);
      },
    },
    hear: () => undefined,
    store: { get: async (k) => store.get(k) ?? '', set: async (k, v) => void store.set(k, v) },
    clock,
    today: () => '2026-11-25',
    zone: 'UTC',
    exit: () => undefined,
    phone: () => undefined,
    scripted: false,
    stays: (c) => w.tour.stays(c),
  });
  const tour = createTour({
    clock,
    store: { get: async (k) => store.get(k) ?? '', set: async (k, v) => void store.set(k, v) },
    keeps: true,
    look: () => undefined,
    splash: () => Promise.resolve(),
    put: (c) => ctl.put(c),
    card: () => ctl.card(),
    settled: () => true,
    input: (i) => ctl.input(i, 'tour'),
    say: (text, who) => ctl.say(text, who),
    pass: (e) => ctl.event(e),
    drop: () => void written.push({ t: 'drop' }),
    touring: (on) => ctl.tour(on),
    reschedule: () => ctl.reschedule(),
    listen: () => ctl.at().listen,
    voices: () => 'all',
    setListen: (m) => void ctl.setListen(m),
    setVoices: (m) => void ctl.setVoices(m),
    phone: () => undefined,
    lensCard: () => undefined,
    keep: () => void ctl.keep(),
    online: () => ctl.online(),
  });
  const w = {
    clock, store, written, hellos, ctl, tour,
    deliver(e: ServerEvent) {
      if (!tour.event(e)) ctl.event(e);
    },
    card: () => ctl.card(),
    step: () => tour.step(),
    async boot() {
      await ctl.start();
      ctl.link(true);
      ctl.event({ t: 'ready', v: 1, mode: 'sample', listen: ctl.at().listen, voices: 'all' });
      await tour.start('stored');
    },
  };
  return w;
}

describe('a judge on the sample inbox, right after the tour', () => {
  it('walked to its end: the next session does not say the sample\'s first new message has come, so Mia still writes', async () => {
    const w = world();
    await w.boot();
    // the first session's hello: no arrived, so Mia writes 20 s after ready
    expect(w.ctl.hello()).toEqual({ mode: 'sample', listen: 'always', zone: 'UTC' });
    for (let i = 0; i < 8; i++) w.tour.act();   // P0 to P5, then Start on the glasses
    w.clock.advance(FADE_IN_MS + 6000);
    w.tour.act(); w.clock.advance(AWAKE_MS);                       // G3, then G4
    w.tour.act(); w.clock.advance(400 + SETTLE);                   // G5: "Tell Mia I'm ten minutes late."
    w.tour.act(); w.clock.advance(WINDOW_MS + 400 + 5000);         // G6: tap to send; G7: Mia's reply comes
    expect(w.step()).toBe('G8');
    w.tour.act(); w.clock.advance(400 + SETTLE);                   // G8: "On my way, see you in ten!"
    w.tour.act(); w.clock.advance(WINDOW_MS + 400 + SENT_ON_MS);   // G8b: tap to send
    w.tour.act(); w.clock.advance(400 + SETTLE);                   // G9
    w.tour.act(); w.clock.advance(SOURCE_MS);                      // G10, G11
    w.tour.act(); w.clock.advance(400 + 6000 + 160 + 4000);        // G12, then G14 and its bye
    expect(w.step()).toBe('off');
    expect(w.store.get('fidget.tour')).toBe('done');
    // the session the app opens after the tour
    const after = w.hellos.at(-1);
    expect(after).toEqual({ mode: 'sample', listen: 'always', zone: 'UTC' });
  });

  it('skipped on a phone screen after Mia\'s first message came: her message comes up on the lens', async () => {
    const w = world();
    await w.boot();
    w.tour.act();   // P1: the judge reads the phone screens
    w.clock.advance(20_000);
    w.deliver({ t: 'incoming', person: mia, message: TABLE, gist: null });   // the sample's first new message, 20 s after ready
    expect(w.card().k).toBe('tour');
    w.tour.act(); w.tour.act();   // P1b, P2
    w.tour.end();                 // Skip
    expect(w.step()).toBe('off');
    expect(w.card().k).toBe('incoming');
  });
});

describe('the server\'s sample inbox, with the hello the app sends after the tour', () => {
  const watchFor = (opts: { arrived?: true }) => {
    const clock = fakeClock(Date.parse('2026-11-26T13:00:00Z'));
    const inbox = createSampleInbox(() => new Date(clock.now()), { ...opts, zone: 'UTC' });
    const came: string[] = [];
    inbox.watch((a) => came.push(a.message.text), { signal: new AbortController().signal, after: (ms, fn) => clock.after(ms, fn) });
    clock.advance(120_000);
    return came;
  };
  it('without arrived: Mia writes once, 20 s in', () => {
    expect(watchFor({})).toEqual(['I got us the table by the window.']);
  });
  it('with arrived: nobody writes', () => {
    expect(watchFor({ arrived: true })).toEqual([]);
  });
});
