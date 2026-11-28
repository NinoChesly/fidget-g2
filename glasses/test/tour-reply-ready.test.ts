// @vitest-environment happy-dom
// The tour's phone screen for a new message that comes with its reply ready: where it stands in the tour, what it says,
// and its sample card, which is the lens's own card for a reply he suggests for a new message, on the sample inbox's
// people and their own messages, with every line whole by the lens's measure.
import { describe, expect, it, vi } from 'vitest';
import type { ClientMessage, ServerEvent } from '@fidget/shared';
import { createController } from '../src/controller';
import type { Mirror } from '../src/mirror';
import { createRenderer, pretextMeasure } from '../src/renderer';
import { screenFor } from '../src/screens';
import { ARRIVALS, SCRIPTS } from '../src/script';
import { createTour, type LensCard } from '../src/tour';
import { PHONE } from '../src/tour-copy';
import { createLensCard, sampleCard } from '../src/tour-lens';
import { copyFor, mountTourPhone, type TourPhoneActions, type TourScreen } from '../src/tour-phone';
import type { Art, Card, Level, Page } from '../src/types';
import { fakeClock } from './fake-clock';
import { SAMPLE_CHATS } from '../../server/src/inbox/sample-data';

const NOW = new Date('2026-11-25T12:00:00').getTime();
const AT = { now: new Date(NOW), zone: 'UTC', listen: 'always' as const, record: false };
const LEO_ASKS = 'Where are you meeting Jonas before the match?';
const REPLY = 'By the station clock at 17:40.';
const HINT = 'tap or tell me to send  ·  swipe: drop it';
const bytes = (s: string) => new TextEncoder().encode(s);
const art: Art = { frames: () => 2, pose: (p, f) => bytes(`pose ${p} ${f}`), mark: (m) => bytes(`mark ${m}`), meter: () => bytes('meter'), blank: () => bytes('blank') };
const settle = () => new Promise((r) => setTimeout(r, 0));

type Draft = Extract<Card, { k: 'draft' }>;
const ready = (): Draft => {
  const card = sampleCard('P1b', NOW, 'always');
  if (card.k !== 'draft') throw new Error('not a draft');
  return card;
};

/** The texts of a card's page as the lens font lays them out. */
async function texts(card: Card): Promise<Page['texts']> {
  const pages: Page[] = [];
  const bridge = { page: async (page: Page) => void pages.push(page), text: async () => {}, picture: async () => {} };
  await createRenderer(bridge, art, pretextMeasure).show(screenFor(card, AT));
  return pages[0].texts;
}

describe('where the screen stands in the tour', () => {
  /** The tour alone, with nothing behind it: only its phone part is walked. */
  function tourOn() {
    const cards: LensCard[] = [];
    const screens: string[] = [];
    const tour = createTour({
      clock: fakeClock(0),
      store: { get: async () => '', set: async () => undefined },
      keeps: true,
      look: () => undefined,
      splash: () => Promise.resolve(),
      put: () => undefined,
      card: () => ({ k: 'dark' }),
      settled: () => true,
      input: () => undefined,
      say: () => true,
      pass: () => undefined,
      drop: () => undefined,
      keep: () => undefined,
      online: () => true,
      touring: () => undefined,
      reschedule: () => undefined,
      listen: () => 'always',
      voices: () => 'all',
      setListen: () => undefined,
      setVoices: () => undefined,
      phone: (view) => void (view !== null && screens.push(view.screen)),
      lensCard: (what) => void cards.push(what),
    });
    return { tour, cards, screens };
  }

  it('comes right after the message he writes, and before the question he answers, with its own card on the phone', async () => {
    const t = tourOn();
    await t.tour.start('stored');
    expect(t.tour.phoneStep()).toBe('P0');
    const walked: (string | null)[] = [];
    for (let i = 0; i < 3; i++) {
      t.tour.act();
      walked.push(t.tour.phoneStep());
    }
    expect(walked).toEqual(['P1', 'P1b', 'P2']);
    expect(t.screens.slice(-3)).toEqual(['P1', 'P1b', 'P2']);
    expect(t.cards.slice(-3)).toEqual(['P1', 'P1b', 'P2']);
  });

  it('is one of the tour\'s phone steps wherever they are listed: the scripts press through the same steps in the same order, and the bar counts them', async () => {
    const t = tourOn();
    await t.tour.start('stored');
    const walked: string[] = [];
    for (let step = t.tour.phoneStep(); step !== null && !walked.includes(step); step = t.tour.phoneStep()) {
      walked.push(step);
      if (step !== 'P5') t.tour.act();
    }
    expect(walked).toEqual(['P0', 'P1', 'P1b', 'P2', 'P3', 'P3b', 'P4', 'P5']);
    for (const name of ['tour', 'tour-phone', 'tour-idle']) {
      const steps = SCRIPTS[name].flatMap((s) => ('step' in s && s.step.startsWith('P') ? [s.step] : []));
      expect(steps, name).toEqual(walked);
    }
    // the progress bar has a segment for each screen after the splash, and fills one more on each
    document.body.innerHTML = '';
    const actions: TourPhoneActions = { act: vi.fn(), second: vi.fn(), end: vi.fn(), setListen: vi.fn(), setVoices: vi.fn() };
    const phone = mountTourPhone(document.body, document.createElement('div'), actions);
    const counted = walked.slice(1).map((screen) => {
      phone.show({ screen: screen as TourScreen, listen: 'always', voices: 'all', says: null });
      const bar = document.querySelector<HTMLElement>('[data-progress]')!;
      return [bar.getAttribute('aria-valuenow'), bar.getAttribute('aria-valuemax'), bar.querySelectorAll('[data-seg][data-on]').length];
    });
    expect(counted).toEqual(walked.slice(1).map((_, i) => [String(i + 1), String(walked.length - 1), i + 1]));
    phone.hide();
  });

  it('adds no step on the glasses: the lens stays on the tour\'s waiting card while the phone shows it', async () => {
    const t = tourOn();
    await t.tour.start('stored');
    t.tour.act();
    t.tour.act();
    expect(t.tour.phoneStep()).toBe('P1b');
    expect(t.tour.step()).toBe('G1');
  });
});

describe('what the phone says on it', () => {
  it('in his voice: the reply is ready when someone asks what he can answer, one tap sends it, and nothing goes by itself', () => {
    expect(PHONE.P1b).toEqual({ line: 'When someone asks what I can answer, I have the reply ready.', quiet: 'One tap sends it. Nothing goes by itself.', action: 'Next' });
    // the same words however he listens
    for (const listen of ['always', 'hold'] as const)
      for (const voices of ['all', 'mine'] as const) expect(copyFor({ screen: 'P1b', listen, voices, says: null })).toEqual(PHONE.P1b);
  });

  it('shows the line, the quiet line and Next, as the second of the seven steps, with Skip', () => {
    document.body.innerHTML = '';
    const actions: TourPhoneActions = { act: vi.fn(), second: vi.fn(), end: vi.fn(), setListen: vi.fn(), setVoices: vi.fn() };
    const phone = mountTourPhone(document.body, document.createElement('div'), actions);
    phone.show({ screen: 'P1b', listen: 'always', voices: 'all', says: null });
    const q = (sel: string) => document.querySelector<HTMLElement>(sel)!;
    expect(q('[data-tour]').getAttribute('data-screen')).toBe('P1b');
    expect(q('[data-line]').textContent).toBe('When someone asks what I can answer, I have the reply ready.');
    expect([q('[data-quiet]').hidden, q('[data-quiet]').textContent]).toEqual([false, 'One tap sends it. Nothing goes by itself.']);
    expect([q('[data-act]').hidden, q('[data-act]').textContent]).toEqual([false, 'Next']);
    expect(q('[data-second]').hidden).toBe(true);
    expect(q('[data-field]').hidden).toBe(true);
    expect(q('[data-choices]').hidden).toBe(true);
    expect(q('[data-end]').textContent).toBe('Skip');
    const bar = q('[data-progress]');
    expect([bar.hidden, bar.getAttribute('aria-valuenow'), bar.getAttribute('aria-valuemax')]).toEqual([false, '2', '7']);
    expect([...bar.querySelectorAll('[data-seg]')].map((s) => s.hasAttribute('data-on'))).toEqual([true, true, false, false, false, false, false]);
    phone.hide();
  });
});

describe('its sample card', () => {
  it('is Leo\'s new message with the reply under it, said to be a suggestion that is not sent, and where its time came from', () => {
    const card = ready();
    expect(card).toEqual({
      k: 'draft', id: 'sample', person: { name: 'Leo Salminen', network: 'discord', chat: 's_leo', others: 0 }, text: REPLY, state: 'waiting',
      answers: { from: 'Leo Salminen', mine: false, at: new Date(NOW).toISOString(), text: LEO_ASKS },
      tall: true, suggested: true, arrived: true,
      uses: [{ from: 'Jonas Berg', network: 'telegram', at: expect.any(String), text: 'Meet by the station clock at 17:40' }],
    });
    const s = screenFor(card, AT);
    expect([s.title.text, s.title.level, s.title.mark]).toEqual(['      To Leo', 4, 'bubble']);
    expect(s.right.text).toBe('Discord');
    expect(s.above).toEqual({ text: LEO_ASKS, level: 2, border: 3, most: 3 });
    expect([s.words.text, s.words.level]).toEqual([REPLY, 4]);
    expect(s.under).toEqual({ text: 'My suggestion. Not sent yet.', level: 2 });
    expect(s.step).toMatchObject({ text: '└  from Jonas, Telegram', level: 1 });
    expect(s.hint).toBe(HINT);
    expect(s.fidget?.pose).toBe('read');
    // the same card however he listens
    expect(sampleCard('P1b', NOW, 'hold')).toEqual(card);
  });

  it('is on the sample inbox\'s own people, and the two messages are theirs: the one Leo writes in the arrives scene, and Jonas\'s of the evening before', () => {
    const card = ready();
    const chat = (id: string) => SAMPLE_CHATS.find((c) => c.chat === id)!;
    const leo = chat('s_leo');
    expect(card.person).toEqual({ name: leo.name, network: leo.network, chat: leo.chat, others: 0 });
    expect(card.answers?.from).toBe(leo.name);
    expect(ARRIVALS.arrives).toMatchObject({ chat: leo.chat, text: card.answers?.text });
    const jonas = chat('s_jonas');
    const used = card.uses![0];
    expect([used.from, used.network]).toEqual([jonas.name, jonas.network]);
    const lines = jonas.lines.flatMap((l) => ('plan' in l ? l.plan.map(([, line]) => line) : [l]));
    expect(lines).toContainEqual(['d1 21:14', 'them', used.text]);
    const at = new Date(used.at);
    expect([at.getDate(), at.getHours(), at.getMinutes()]).toEqual([24, 21, 14]);
  });

  it('is the card the lens itself shows once the reply he suggests for a new message is whole', async () => {
    const clock = fakeClock(0);
    const written: ClientMessage[] = [];
    const store = new Map<string, string>();
    const c = createController({
      set: () => undefined,
      settled: () => true,
      redraw: () => undefined,
      restyle: () => undefined,
      hold: () => undefined,
      session: { send: (m) => { written.push(m); return true; }, reconnect: () => undefined },
      hear: () => undefined,
      store: { get: async (k) => store.get(k) ?? '', set: async (k, v) => { store.set(k, v); } },
      clock,
      today: () => '2026-11-25',
      zone: 'UTC',
      exit: () => undefined,
      phone: () => undefined,
      scripted: false,
    });
    await c.start();
    c.link(true);
    c.event({ t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' });
    clock.advance(1500);
    const card = ready();
    const events: ServerEvent[] = [
      { t: 'incoming', person: card.person, message: card.answers!, gist: null },
      { t: 'step', step: 'looking', name: card.uses![0].from },
      { t: 'replying', person: card.person, message: card.answers! },
      { t: 'words', text: card.text },
      { t: 'draft', id: 'd1', person: card.person, text: card.text, answers: card.answers!, suggested: true, arrived: true, uses: card.uses },
    ];
    for (const e of events) c.event(e);
    expect(c.card()).toEqual({ ...card, id: 'd1' });
    // and nothing of it was sent, or told to go
    expect(written.filter((m) => m.t === 'send' || m.t === 'unseen')).toEqual([]);
  });

  it('fits the lens by the lens\'s own measure: every line whole, their message on one line, eight boxes at most', async () => {
    const boxes = await texts(ready());
    const text = (name: string) => boxes.find((b) => b.name === name)?.text ?? '';
    const lines = (name: string) => text(name).split('\n').filter((l) => l.trim() !== '');
    expect(lines('title')).toEqual(['      To Leo']);
    expect(text('right').trim()).toBe('Discord');
    expect(lines('theirs')).toEqual([`  ${LEO_ASKS}`]);
    expect(lines('words')).toEqual([REPLY]);
    expect(lines('under')).toEqual(['My suggestion. Not sent yet.']);
    expect(lines('step')).toEqual(['└  from Jonas, Telegram']);
    expect(text('hint')).toBe(HINT);
    expect(boxes.map((b) => b.text).join('\n')).not.toContain('…');
    expect(boxes.length).toBeLessThanOrEqual(8);
    // the lines under the words end above Fidget's corner, and the hint beside it
    const from = boxes.find((b) => b.name === 'step')!;
    const lowest = from.y + 27 * from.text.split('\n').length;
    expect(lowest).toBeLessThanOrEqual(218);
  });

  it('is drawn on the phone\'s own copy of the lens, never on the glasses', async () => {
    const mirror = () => {
      const calls: string[] = [];
      const shown = new Map<number, { text: string; level: Level }>();
      const m: Mirror = {
        el: document.createElement('div'),
        page(p) {
          calls.push('page');
          for (const t of p.texts) shown.set(t.id, { text: t.text, level: t.level });
        },
        text(id, text, level) {
          calls.push(`text ${id}`);
          shown.set(id, { text, level });
        },
        picture: (id) => void calls.push(`picture ${id}`),
        dark: () => void calls.push('dark'),
      };
      return { m, calls, shown };
    };
    const live = mirror();
    const sample = mirror();
    const lens = createLensCard({ live: live.m, sample: sample.m, art, measure: pretextMeasure, now: () => NOW, zone: 'UTC', menu: () => [{ id: 1, name: 'Off the record' }] });
    lens.show('P1b', 'always');
    await settle();
    expect(live.calls).toEqual([]);
    expect(sample.calls[0]).toBe('page');
    expect(sample.shown.get(1)).toEqual({ text: '      To Leo', level: 4 });
    expect(sample.shown.get(8)).toEqual({ text: `  ${LEO_ASKS}`, level: 2 });
    expect(sample.shown.get(3)).toEqual({ text: REPLY, level: 4 });
    expect(sample.shown.get(4)?.text.split('\n').at(-1)).toBe('My suggestion. Not sent yet.');
    expect(sample.shown.get(5)?.text.split('\n').at(-1)).toBe('└  from Jonas, Telegram');
    expect(sample.shown.get(7)?.text).toBe(HINT);
    // the bubble by the title and Fidget reading, as on the glasses
    expect(sample.calls).toEqual(expect.arrayContaining(['picture 21', 'picture 20']));
    expect([sample.m.el.hidden, live.m.el.hidden]).toEqual([false, true]);
  });

  it('never names Claude, never says AI or "the first", and has no em dash, on the phone or on the card', async () => {
    const lens = (await texts(ready())).map((b) => b.text);
    const words = [PHONE.P1b.line, PHONE.P1b.quiet ?? '', PHONE.P1b.action ?? '', ...lens].join('\n');
    expect(words).not.toMatch(/claude|anthropic|\bA\.?I\b|\u2014|the first/i);
  });
});
