/// <reference types="node" />
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINES } from '../../bench/lines';
import { createRenderer, pretextMeasure } from '../src/renderer';
import { ARRIVALS, GALLERY_PARTS, pcmOf, playScripts, runScript, SCRIPTS, speak, type ScriptsHost, type Step } from '../src/script';
import { screenFor } from '../src/screens';
import type { ServerEvent } from '@fidget/shared';
import type { Art, Card, Input, Page } from '../src/types';
import { fakeClock } from './fake-clock';

type FakeClock = ReturnType<typeof fakeClock>;

const MIA = { name: 'Mia Korhonen', network: 'telegram', chat: 'c1', others: 0 };

async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

/** Moves the fake clock on in small steps, letting the script's promises run between them. */
async function run(clock: FakeClock, ms: number, step = 10): Promise<void> {
  for (let t = 0; t < ms; t += step) {
    clock.advance(step);
    await flush();
  }
}

/** A controller that plays a tell when it is told one, and a send after a tap. */
function fakeHost(clock: FakeClock) {
  let card: Card = { k: 'dark' };
  let settled = false;
  let record = false;
  const said: { text: string; at: number; who?: string }[] = [];
  const inputs: { i: Input; from: string; at: number }[] = [];
  const spoken: string[] = [];
  const shown: { card: Card; at: number }[] = [];
  const picks: (string[] | 'all')[] = [];
  const host: ScriptsHost = {
    pick(picked) {
      picks.push(picked);
    },
    show(next) {
      shown.push({ card: next, at: clock.now() });
      card = next;
    },
    say(text, who) {
      said.push({ text, at: clock.now(), ...(who === undefined ? {} : { who }) });
      clock.after(500, () => {
        card = { k: 'catch', kind: 'tell', heard: text, person: MIA, step: null };
      });
      clock.after(1500, () => {
        settled = false;
        card = { k: 'draft', id: 'd1', person: MIA, text: 'Running ten minutes late.', state: 'waiting' };
      });
      clock.after(2000, () => {
        settled = true;
      });
    },
    input(i, from) {
      inputs.push({ i, from, at: clock.now() });
      if (i.t === 'tap' && card.k === 'draft') {
        const d = card;
        card = { ...d, state: 'window' };
        clock.after(2000, () => {
          card = { k: 'sent', person: MIA, text: d.text, at: '2026-11-24T12:00:00Z', sample: true, count: 0 };
        });
      }
      if (i.t === 'down' && card.k === 'draft') card = { k: 'gone', text: card.text, why: 'dropped', person: card.person };
    },
    card: () => card,
    settled: () => settled,
    async speak(id) {
      spoken.push(id);
    },
    ready: () => true,
    record: () => record,
    setRecord(off) {
      record = off;
      card = { k: 'dark' };
    },
  };
  return {
    host,
    said,
    inputs,
    spoken,
    shown,
    picks,
    set(next: Card, isSettled = true) {
      card = next;
      settled = isSettled;
    },
    offRecord() {
      record = true;
    },
  };
}

describe('runScript', () => {
  it('says, waits for the card to count, taps as the script, rests, and ends done', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    const log: string[] = [];
    const steps: Step[] = [{ say: "Tell Mia I'm ten minutes late." }, { until: 'draft' }, { rest: 2500 }, { tap: true }, { until: 'sent' }, { rest: 1000 }];
    let result: boolean | null = null;
    void runScript(steps, fake.host, clock, (l) => log.push(l), 'tour').then((r) => (result = r));
    await run(clock, 4000);
    expect(fake.said.map((s) => s.text)).toEqual(["Tell Mia I'm ten minutes late."]);
    // the draft is up at 1500 but counts only once settled, at 2000; the rest then holds the tap back 2500 ms
    expect(fake.inputs).toEqual([]);
    await run(clock, 1000);
    expect(fake.inputs).toHaveLength(1);
    expect(fake.inputs[0].i).toEqual({ t: 'tap' });
    expect(fake.inputs[0].from).toBe('script');
    expect(fake.inputs[0].at).toBeGreaterThanOrEqual(4500);
    expect(fake.inputs[0].at).toBeLessThan(4600);
    await run(clock, 2400);
    expect(result).toBeNull();   // still resting after the sent card
    await run(clock, 1100);
    expect(result).toBe(true);
    expect(log).toEqual(['fidget:script start tour draft,sent', 'fidget:script done tour']);
  });

  it('says a line as heard in a voice when the step says so, and as typed to him otherwise', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    const log: string[] = [];
    await runScript([
      { say: 'Like why is the sky blue?', heard: true, who: 'other' },
      { say: 'Like what?', heard: true, who: 'self' },
      { say: 'Fidget, how far away is the moon?' },
    ], fake.host, clock, (l) => log.push(l), 'voices');
    // a heard line is logged by its step and voice, never its words, so a run can time what follows it
    expect(log).toEqual(['fidget:script start voices -', 'fidget:script heard voices 1 other', 'fidget:script heard voices 2 self', 'fidget:script done voices']);
    expect(fake.said.map(({ text, who }) => (who === undefined ? { text } : { text, who }))).toEqual([
      { text: 'Like why is the sky blue?', who: 'other' },
      { text: 'Like what?', who: 'self' },
      { text: 'Fidget, how far away is the moon?' },
    ]);
  });

  it('checks that the lens stays dark for a while, and fails at the first card that lights it', async () => {
    for (const [lit, result] of [[null, true], [3000, false]] as const) {
      const clock = fakeClock();
      const fake = fakeHost(clock);
      const log: string[] = [];
      let done: boolean | null = null;
      void runScript([{ rest: 100 }, { dark: 5000 }], fake.host, clock, (l) => log.push(l), 'voices').then((r) => (done = r));
      if (lit !== null) clock.after(lit, () => fake.set({ k: 'whisper', asked: 'x', text: 'y', state: 'writing' }));
      await run(clock, 2900, 100);
      expect(done).toBeNull();
      await run(clock, 300, 100);
      // a card that lights the lens fails the step at once
      expect(done).toBe(result ? null : false);
      await run(clock, 2100, 100);
      expect(done).toBe(result);
      expect(log.at(-1)).toBe(result ? 'fidget:script done voices' : 'fidget:script failed voices 2');
    }
  });

  it('counts a whisper once its words are whole and shown', async () => {
    for (const [card, isSettled, counts] of [
      [{ k: 'whisper', asked: 'Why is the sky blue?', text: 'Sunlight', state: 'writing' }, true, false],
      [{ k: 'whisper', asked: 'Why is the sky blue?', text: 'Sunlight scatters.', state: 'whole' }, false, false],
      [{ k: 'whisper', asked: 'Why is the sky blue?', text: 'Sunlight scatters.', state: 'whole' }, true, true],
    ] as const) {
      const clock = fakeClock();
      const fake = fakeHost(clock);
      let result: boolean | null = null;
      void runScript([{ say: 'Like why is the sky blue?', heard: true, who: 'other' }, { until: 'whisper' }], fake.host, clock, () => {}, 'voices').then((r) => (result = r));
      fake.set(card, isSettled);
      await run(clock, 31_000, 100);
      expect(result).toBe(counts);
    }
  });

  it('fails an until that never comes after 30 seconds, with its step number', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    const log: string[] = [];
    let result: boolean | null = null;
    void runScript([{ say: 'Where did Jonas say to meet?' }, { until: 'answer' }, { tap: true }], fake.host, clock, (l) => log.push(l), 'tour').then((r) => (result = r));
    await run(clock, 29_900, 100);
    expect(result).toBeNull();
    await run(clock, 300, 100);
    expect(result).toBe(false);
    expect(log).toEqual(['fidget:script start tour answer', 'fidget:script failed tour 2']);
    expect(fake.inputs).toEqual([]);
  });

  it('counts an answer once it is complete: with its source, or done with no person', async () => {
    for (const [card, counts] of [
      [{ k: 'answer', person: null, text: 'Water boils', source: null }, false],
      [{ k: 'answer', person: null, text: 'Water boils at 100 degrees.', source: null, done: true }, true],
    ] as const) {
      const clock = fakeClock();
      const fake = fakeHost(clock);
      let result: boolean | null = null;
      void runScript([{ say: 'At what heat does water boil?' }, { until: 'answer' }], fake.host, clock, () => {}, 'world').then((r) => (result = r));
      fake.set(card);
      await run(clock, 31_000, 100);
      expect(result).toBe(counts);
    }
  });

  it('does not count the card that was up before the sentence was said', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    fake.set({ k: 'draft', id: 'd0', person: MIA, text: 'An older draft.', state: 'waiting' });
    let result: boolean | null = null;
    void runScript([{ say: "Tell Mia I'm ten minutes late." }, { until: 'draft' }], fake.host, clock, () => {}, 'twenty').then((r) => (result = r));
    await run(clock, 1000);
    expect(result).toBeNull();
    await run(clock, 1200);
    expect(result).toBe(true);
  });

  it('swipes as a down from the script', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    fake.set({ k: 'draft', id: 'd1', person: MIA, text: 'Running late.', state: 'waiting' });
    let result: boolean | null = null;
    void runScript([{ swipe: true }, { until: 'gone' }], fake.host, clock, () => {}, 'tour').then((r) => (result = r));
    await run(clock, 100);
    expect(fake.inputs.map((x) => [x.i, x.from])).toEqual([[{ t: 'down' }, 'script']]);
    expect(result).toBe(true);
  });

  it('swipes up and holds as the script, and picks who can reach the lens', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    let result: boolean | null = null;
    void runScript([{ up: true }, { hold: true }, { hold: false }, { pick: ['s_mia'] }, { pick: [] }], fake.host, clock, () => {}, 'today').then((r) => (result = r));
    await run(clock, 100);
    expect(fake.inputs.map((x) => [x.i, x.from])).toEqual([[{ t: 'up' }, 'script'], [{ t: 'hold', on: true }, 'script'], [{ t: 'hold', on: false }, 'script']]);
    expect(fake.picks).toEqual([['s_mia'], []]);
    expect(result).toBe(true);
  });

  it('changes a menu item as the script', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    let result: boolean | null = null;
    void runScript([{ menu: 2 }, { menu: 1 }], fake.host, clock, () => {}, 'gallery').then((r) => (result = r));
    await run(clock, 100);
    expect(fake.inputs.map((x) => [x.i, x.from])).toEqual([[{ t: 'menu', id: 2 }, 'script'], [{ t: 'menu', id: 1 }, 'script']]);
    expect(result).toBe(true);
  });

  it('fails a pick step where nothing can pick', async () => {
    const clock = fakeClock(0);
    const { pick: _, ...host } = fakeHost(clock).host;
    const log: string[] = [];
    void runScript([{ pick: 'all' }], host, clock, (l) => log.push(l), 'incoming');
    await run(clock, 100);
    expect(log.at(-1)).toBe('fidget:script failed incoming 1');
  });

  it('does not count the card that was up when the script last pressed', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    fake.set({ k: 'today', entry: null, i: 0, n: 0 });
    let result: boolean | null = null;
    void runScript([{ up: true }, { until: 'today' }], fake.host, clock, () => {}, 'today').then((r) => (result = r));
    await run(clock, 31_000, 100);
    expect(result).toBe(false);
  });

  it('counts the home card once who is waiting is answered, or once no answer is coming, and shown', async () => {
    for (const [card, settled, counts] of [
      [{ k: 'home', text: '', state: 'waiting' }, true, false],
      [{ k: 'home', text: 'Mia wants', state: 'writing' }, true, false],
      [{ k: 'home', text: 'Nobody is waiting on you.', state: 'done' }, false, false],
      [{ k: 'home', text: 'Nobody is waiting on you.', state: 'done' }, true, true],
      [{ k: 'home', text: '', state: 'none' }, true, true],
    ] as const) {
      const clock = fakeClock();
      const fake = fakeHost(clock);
      let result: boolean | null = null;
      void runScript([{ tap: true }, { until: 'home' }], fake.host, clock, () => {}, 'today').then((r) => (result = r));
      fake.set(card, settled);
      await run(clock, 31_000, 100);
      expect(result).toBe(counts);
    }
  });

  it('puts a card on the stage directly', async () => {
    const clock = fakeClock(0);
    const fake = fakeHost(clock);
    const card: Card = { k: 'offrecord' };
    let result: boolean | null = null;
    void runScript([{ show: card }, { rest: 1000 }, { show: { k: 'dark' } }], fake.host, clock, () => {}, 'gallery').then((r) => (result = r));
    await run(clock, 1100);
    expect(fake.shown).toEqual([{ card, at: 0 }, { card: { k: 'dark' }, at: 1000 }]);
    expect(result).toBe(true);
  });

  it('fails a show step where nothing can put a card on the stage', async () => {
    const clock = fakeClock(0);
    const { show: _, ...host } = fakeHost(clock).host;
    const log: string[] = [];
    let result: boolean | null = null;
    void runScript([{ show: { k: 'offrecord' } }], host, clock, (l) => log.push(l), 'gallery').then((r) => (result = r));
    await run(clock, 100);
    expect(result).toBe(false);
    expect(log.at(-1)).toBe('fidget:script failed gallery 1');
  });

  it('fails a speak whose sound cannot be read', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    fake.host.speak = () => Promise.reject(new Error('no fixture'));
    const log: string[] = [];
    let result: boolean | null = null;
    void runScript([{ speak: 'tell-mia-late' }, { until: 'draft' }], fake.host, clock, (l) => log.push(l), 'voice').then((r) => (result = r));
    await run(clock, 50);
    expect(result).toBe(false);
    expect(log).toEqual(['fidget:script start voice draft', 'fidget:script failed voice 1']);
  });
});

describe('the clock, for a scene of promises', () => {
  it('moves the clock on', async () => {
    const clock = fakeClock(5000);
    const moved: number[] = [];
    const host = { ...fakeHost(clock).host, later: (ms: number) => void moved.push(ms) };
    let result: boolean | null = null;
    void runScript([{ rest: 100 }, { later: 3_600_000 }], host, clock, () => {}, 'promises').then((r) => (result = r));
    await run(clock, 200);
    expect(moved).toEqual([3_600_000]);
    expect(result).toBe(true);
  });

  it('fails a later where nothing can take it', async () => {
    const clock = fakeClock(0);
    const log: string[] = [];
    void runScript([{ later: 1000 }], fakeHost(clock).host, clock, (l) => log.push(l), 'promises');
    await run(clock, 100);
    expect(log.at(-1)).toBe('fidget:script failed promises 1');
  });

  it('counts a promise heard once it is whole and shown, and one that is due once it is up and shown', async () => {
    const heard: Card = { k: 'pledge', id: null, said: 'x', text: 'Send', due: null, asked: false, state: 'writing' };
    const due: Card = { k: 'due', pledge: { id: 'p1', text: 'Send it.', mine: true, name: null, person: null, due: null, at: '', from: 'talk' }, asked: false, state: 'up' };
    for (const [until, card, settled, counts] of [
      ['pledge', heard, true, false],
      ['pledge', { ...heard, id: 'p1', state: 'whole' }, false, false],
      ['pledge', { ...heard, id: 'p1', state: 'whole' }, true, true],
      ['due', due, false, false],
      ['due', due, true, true],
      ['due', { ...due, state: 'done' }, true, false],
    ] as [Card['k'], Card, boolean, boolean][]) {
      const clock = fakeClock(0);
      const fake = fakeHost(clock);
      let result: boolean | null = null;
      void runScript([{ until }], fake.host, clock, () => {}).then((r) => (result = r));
      fake.set(card, settled);
      await run(clock, 200);
      expect(result).toBe(counts ? true : null);
    }
  });
});

describe('the tour\'s steps', () => {
  it('waits for the tour to reach a step, on the lens or on the phone, and presses the phone\'s buttons', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    let lens = 'G0';
    let phone: string | null = 'P0';
    const pressed: string[] = [];
    fake.host.tour = () => ({ lens, phone });
    fake.host.press = (b) => {
      pressed.push(`${b} at ${clock.now()}`);
      if (phone === 'P0') phone = 'P1';
    };
    const log: string[] = [];
    let result: boolean | null = null;
    void runScript([{ step: 'P0' }, { phone: 'act' }, { step: 'P1' }, { step: 'G1' }, { phone: 'second' }], fake.host, clock, (l) => log.push(l), 'tour').then((r) => (result = r));
    await run(clock, 200);
    expect(pressed).toHaveLength(1);
    expect(result).toBeNull();
    lens = 'G1';
    await run(clock, 200);
    expect(pressed.map((p) => p.split(' ')[0])).toEqual(['act', 'second']);
    expect(Number(pressed[1].split(' ').at(-1))).toBeGreaterThanOrEqual(200);
    expect(result).toBe(true);
  });

  it('fails a step the tour does not reach in 30 s, and a phone button with no phone', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    fake.host.tour = () => ({ lens: 'G5', phone: null });
    const log: string[] = [];
    void runScript([{ step: 'G6' }], fake.host, clock, (l) => log.push(l), 'tour');
    await run(clock, 30_100, 100);
    expect(log.at(-1)).toBe('fidget:script failed tour 1');
    const bare = fakeHost(clock);
    const log2: string[] = [];
    await runScript([{ phone: 'act' }], bare.host, clock, (l) => log2.push(l), 'x');
    expect(log2.at(-1)).toBe('fidget:script failed x 1');
  });

  it('begins a script while the tour\'s own card is up, as on a dark lens', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    fake.set({ k: 'tour', title: '', titleLevel: 2, words: '', wordsLevel: 2, hint: 'tap: start here' });
    const log: string[] = [];
    void playScripts(['one'], fake.host, clock, (l) => log.push(l), { one: [{ rest: 10 }] });
    await run(clock, 2200, 50);
    expect(log).toContain('fidget:script done one');
  });
});

describe('playScripts', () => {
  it('waits for the server, plays the scripts in turn with the lens dark for 2 seconds before each, then says it is over', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    let ready = false;
    fake.host.ready = () => ready;
    const log: string[] = [];
    let over = false;
    void playScripts(['one', 'nope', 'two'], fake.host, clock, (l) => log.push(l), {
      one: [{ say: 'First.' }, { until: 'draft' }],
      two: [{ say: 'Second.' }],
    }).then(() => (over = true));
    await run(clock, 1000);
    expect(fake.said).toEqual([]);
    ready = true;
    await run(clock, 1990);
    expect(fake.said).toEqual([]);
    await run(clock, 100);
    expect(fake.said.map((s) => s.text)).toEqual(['First.']);
    // the tell it started keeps a draft up; the next script waits for the lens to go dark
    await run(clock, 5000);
    expect(fake.said).toHaveLength(1);
    fake.set({ k: 'dark' });
    const darkAt = clock.now();
    await run(clock, 2200);
    expect(fake.said.map((s) => s.text)).toEqual(['First.', 'Second.']);
    expect(fake.said[1].at - darkAt).toBeGreaterThanOrEqual(2000);
    await run(clock, 3000);
    expect(over).toBe(true);
    expect(log).toEqual([
      'fidget:script start one draft',
      'fidget:script done one',
      'fidget:script failed nope 0',
      'fidget:script start two -',
      'fidget:script done two',
      'fidget:scripts over',
    ]);
  });

  it('starts the tour afresh for every tour script after the first, which the page already started on its own', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    const fresh: string[] = [];
    fake.host.fresh = async () => void fresh.push(`at ${fake.said.length}`);
    const log: string[] = [];
    void playScripts(['tour-a', 'other', 'tour-b'], fake.host, clock, (l) => log.push(l), {
      'tour-a': [{ say: 'A.' }], other: [{ say: 'O.' }], 'tour-b': [{ say: 'B.' }],
    });
    for (let i = 0; i < 8; i++) {
      await run(clock, 2500);
      fake.set({ k: 'dark' });
    }
    expect(fake.said.map((x) => x.text)).toEqual(['A.', 'O.', 'B.']);
    expect(fresh).toEqual(['at 2']);
  });

  it('waits for the splash to end before the first script, though the card under it is dark', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    let lens = 'G0';
    fake.host.tour = () => ({ lens, phone: null });
    const log: string[] = [];
    void playScripts(['one'], fake.host, clock, (l) => log.push(l), { one: [{ say: 'First.' }] });
    await run(clock, 3000);
    expect(fake.said).toEqual([]);
    lens = 'off';
    const overAt = clock.now();
    await run(clock, 2200);
    expect(fake.said.map((s) => s.text)).toEqual(['First.']);
    expect(fake.said[0].at - overAt).toBeGreaterThanOrEqual(2000);
  });

  it('puts the wearer back on the record before the next script', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    fake.offRecord();
    const log: string[] = [];
    void playScripts(['one'], fake.host, clock, (l) => log.push(l), { one: [{ rest: 10 }] });
    await run(clock, 2200);
    expect(fake.host.record()).toBe(false);
    expect(log).toContain('fidget:script done one');
  });

  it('fails every script when the server never answers', async () => {
    const clock = fakeClock();
    const fake = fakeHost(clock);
    fake.host.ready = () => false;
    const log: string[] = [];
    void playScripts(['shots', 'voice'], fake.host, clock, (l) => log.push(l));
    await run(clock, 30_200, 100);
    expect(log).toEqual(['fidget:script failed shots 0', 'fidget:script failed voice 0', 'fidget:scripts over']);
  });
});

describe('speak', () => {
  it('feeds the sound as frames of 3,200 bytes every 100 ms, then 1.5 seconds of silence', async () => {
    const clock = fakeClock();
    const pcm = new Uint8Array(7000).fill(7);
    const fed: { n: number; at: number; zeros: boolean }[] = [];
    let done = false;
    void speak(pcm, (f) => fed.push({ n: f.length, at: clock.now(), zeros: f.every((b) => b === 0) }), clock).then(() => (done = true));
    await run(clock, 1800);
    expect(fed.slice(0, 3)).toEqual([
      { n: 3200, at: 0, zeros: false },
      { n: 3200, at: 100, zeros: false },
      { n: 600, at: 200, zeros: false },
    ]);
    const tail = fed.slice(3);
    expect(tail).toHaveLength(15);
    expect(tail.every((f) => f.n === 3200 && f.zeros)).toBe(true);
    expect(tail[14].at).toBe(1700);
    expect(done).toBe(true);
  });
});

describe('pcmOf', () => {
  function wav(chunks: [string, number][], data: number[]): Uint8Array {
    const parts: number[] = [...'RIFF'].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0], [...'WAVE'].map((c) => c.charCodeAt(0)));
    const chunk = (id: string, body: number[]) => {
      const n = body.length;
      parts.push(...[...id].map((c) => c.charCodeAt(0)), n & 255, (n >> 8) & 255, 0, 0, ...body);
      if (n % 2) parts.push(0);
    };
    for (const [id, size] of chunks) chunk(id, new Array<number>(size).fill(0));
    chunk('data', data);
    return new Uint8Array(parts);
  }

  it('finds the samples behind the extra chunks that macOS writes', () => {
    const file = wav([['JUNK', 28], ['fmt ', 16], ['FLLR', 7]], [1, 2, 3, 4]);
    expect([...pcmOf(file)]).toEqual([1, 2, 3, 4]);
  });

  it('skips a plain 44-byte header when the file is not a RIFF file it can walk', () => {
    const raw = new Uint8Array(50).fill(9);
    expect(pcmOf(raw)).toHaveLength(6);
  });
});

describe('SCRIPTS', () => {
  const says = (steps: Step[]) => steps.flatMap((s) => ('say' in s ? [s.say] : []));
  const untils = (steps: Step[]) => steps.flatMap((s) => ('until' in s ? [s.until] : []));

  it('shots is the shot list', () => {
    expect(SCRIPTS.shots).toEqual([
      { say: "Tell Mia I'm ten minutes late." }, { until: 'draft' }, { rest: 2500 }, { tap: true }, { until: 'sent' }, { rest: 3500 },
      { say: 'What did Sophia say about the venue?' }, { until: 'answer' }, { rest: 3000 },
      { say: "Tell her I'll be there at seven." }, { until: 'draft' }, { rest: 2000 }, { swipe: true }, { until: 'gone' }, { rest: 3000 },
      { say: 'Where did Jonas say to meet?' }, { until: 'answer' }, { rest: 2500 }, { tap: true }, { until: 'source' }, { rest: 3000 },
    ]);
  });

  const steps = (steps: Step[]) => steps.flatMap((s) => ('step' in s ? [s.step] : []));
  const GLASSES = ['G1', 'G2', 'G3', 'G4', 'G4b', 'G5', 'G6', 'G7', 'G8', 'G8b', 'G9', 'G10', 'G11', 'G12', 'G14', 'off'];

  it('tour walks the phone with its buttons, then every glasses step by gesture and typed line', () => {
    const t = SCRIPTS.tour;
    expect(steps(t)).toEqual(['P0', 'P1', 'P1b', 'P2', 'P3', 'P3b', 'P4', 'P5', ...GLASSES]);
    expect(t.filter((s) => 'phone' in s)).toHaveLength(7);
    expect(says(t)).toEqual(["Tell Mia I'm ten minutes late.", 'On my way, see you in ten!', 'What did Sophia say about the venue?', 'How far away is the moon?']);
    expect(t.find((s) => 'say' in s && s.say === 'How far away is the moon?')).toEqual({ say: 'How far away is the moon?', heard: true, who: 'self' });
    expect(t.filter((s) => 'tap' in s)).toHaveLength(6);
  });

  it('tour-phone walks it all with the phone\'s buttons and nothing else', () => {
    const t = SCRIPTS['tour-phone'];
    expect(t.some((s) => 'say' in s || 'tap' in s || 'swipe' in s || 'up' in s || 'hold' in s)).toBe(false);
    expect(steps(t)).toEqual(['P0', 'P1', 'P1b', 'P2', 'P3', 'P3b', 'P4', 'P5', ...GLASSES]);
    expect(t.filter((s) => 'phone' in s).length).toBeGreaterThanOrEqual(14);
    // A pass proves the whisper: G12's press is followed by waiting for it.
    const g12 = t.findIndex((s) => 'step' in s && s.step === 'G12');
    expect(t.slice(g12, t.findIndex((s) => 'step' in s && s.step === 'G14'))).toEqual([{ step: 'G12' }, { rest: 2500 }, { phone: 'act' }, { until: 'whisper' }]);
  });

  it('tour-idle starts the glasses part from the phone and then does nothing at all: the help carries it to the end', () => {
    const t = SCRIPTS['tour-idle'];
    expect(t.some((s) => 'say' in s || 'tap' in s || 'swipe' in s || 'up' in s || 'hold' in s)).toBe(false);
    expect(t.filter((s) => 'phone' in s)).toHaveLength(8);
    expect(steps(t).slice(-GLASSES.length + 1)).toEqual(GLASSES.slice(1));
    const g12 = t.findIndex((s) => 'step' in s && s.step === 'G12');
    expect(t[g12 + 1]).toEqual({ until: 'whisper' });
  });

  it('twenty says every bench line, then scratches a draft and goes off the record, and never taps', () => {
    const steps = SCRIPTS.twenty;
    expect(steps.some((s) => 'tap' in s || 'swipe' in s)).toBe(false);
    const spoken = says(steps);
    expect(spoken).toHaveLength(LINES.length + 2);
    expect([...spoken.slice(0, LINES.length)].sort()).toEqual(LINES.map((l) => l.say).sort());
    expect(spoken.slice(-2)).toEqual(['Scratch that.', 'Off the record.']);
    // each sentence is followed by the card it should give, and the scratch follows a draft
    const expected = spoken.slice(0, LINES.length).map((s) => (LINES.find((l) => l.say === s)!.kind === 'tell' ? 'draft' : 'answer'));
    expect(untils(steps)).toEqual([...expected, 'gone', 'offrecord']);
    expect(expected.at(-1)).toBe('draft');
    // the last two cards stay up a while, so a run in the simulator sees them before the next script
    expect(steps.slice(-6)).toEqual([{ say: 'Scratch that.' }, { until: 'gone' }, { rest: 3000 }, { say: 'Off the record.' }, { until: 'offrecord' }, { rest: 4000 }]);
    steps.forEach((s, i) => {
      if ('say' in s) expect(steps[i + 1]).toHaveProperty('until');
    });
  });

  it('incoming picks Mia, waits for her new message, answers it with a typed line and sends it, sees her answer come, then picks nobody', () => {
    expect(SCRIPTS.incoming).toEqual([
      { pick: ['s_mia'] }, { until: 'incoming' }, { rest: 3000 },
      { say: "Tell her we're five minutes away." }, { until: 'draft' }, { rest: 2000 }, { tap: true }, { until: 'sent' },
      { until: 'incoming' }, { rest: 4000 }, { swipe: true }, { pick: [] },
    ]);
  });

  it("today taps the dark lens, walks today's trail up and back down to the home card, and closes it", () => {
    expect(SCRIPTS.today).toEqual([
      { tap: true }, { until: 'home' }, { rest: 3000 },
      { up: true }, { until: 'today' }, { rest: 2500 }, { up: true }, { rest: 2500 }, { up: true }, { rest: 2500 },
      { swipe: true }, { rest: 2500 }, { swipe: true }, { rest: 2500 }, { swipe: true }, { until: 'home' }, { rest: 2500 },
      { tap: true }, { until: 'dark' },
    ]);
    expect(SCRIPTS.today.some((s) => 'say' in s || 'speak' in s)).toBe(false);
  });

  it('anything holds for a question about the world, asks Fidget by name spoken and typed, and wakes him with his name alone', () => {
    expect(SCRIPTS.anything).toEqual([
      { hold: true }, { speak: 'world-tower' }, { hold: false }, { until: 'answer' }, { rest: 3000 },
      { speak: 'named-moon' }, { until: 'answer' }, { rest: 3000 },
      { say: "Fidget, what's the capital of Canada?" }, { until: 'answer' }, { rest: 3000 },
      { say: 'Hey Fidget' }, { until: 'home' }, { rest: 3000 },
    ]);
    expect(SCRIPTS.anything.some((s) => 'tap' in s)).toBe(false);
  });

  it('has a fixture for every sentence a script speaks', () => {
    const ids = Object.values(SCRIPTS).flat().flatMap((s) => ('speak' in s ? [s.speak] : []));
    for (const id of ids) expect(existsSync(new URL(`../../bench/fixtures/${id}.wav`, import.meta.url)), id).toBe(true);
  });

  it('voice speaks one tell and one ask from the bench fixtures, and never taps', () => {
    const steps = SCRIPTS.voice;
    const tell = LINES.find((l) => l.kind === 'tell')!;
    const ask = LINES.find((l) => l.kind === 'ask')!;
    expect(steps).toEqual([{ speak: tell.id }, { until: 'draft' }, { speak: ask.id }, { until: 'answer' }]);
  });

  describe('voices', () => {
    const steps = SCRIPTS.voices;
    type Said = Extract<Step, { say: string }>;
    const lines = steps.filter((x): x is Said => 'say' in x);
    /** What comes after each line, up to the next line. */
    const after = (line: Said): Step[] => {
      const i = steps.indexOf(line);
      const next = steps.findIndex((x, j) => j > i && 'say' in x);
      return steps.slice(i + 1, next < 0 ? undefined : next);
    };
    const whispered = lines.filter((l) => after(l).some((x) => 'until' in x && x.until === 'whisper'));

    it('plays a scene of two voices with typed lines only, each heard in its voice', () => {
      expect(steps.some((x) => 'speak' in x || 'hold' in x || 'menu' in x || 'pick' in x || 'show' in x)).toBe(false);
      for (const l of lines) expect(l).toEqual({ say: l.say, heard: true, who: expect.stringMatching(/^(self|other)$/) });
      expect(new Set(lines.map((l) => l.who))).toEqual(new Set(['self', 'other']));
    });

    it('opens with the wearer talking, so the friend is in his conversation', () => {
      expect(lines[0].who).toBe('self');
    });

    it('whispers to a question the wearer asks a friend, and to two the friend asks, one of them about where someone said to meet', () => {
      expect(whispered.filter((l) => l.who === 'self').length).toBeGreaterThanOrEqual(1);
      const friend = whispered.filter((l) => l.who === 'other');
      expect(friend.length).toBeGreaterThanOrEqual(2);
      expect(friend.some((l) => /where/i.test(l.say) && /meet/i.test(l.say) && /Jonas/.test(l.say))).toBe(true);
      expect(lines.findIndex((l) => whispered.includes(l) && l.who === 'self')).toBeLessThan(lines.findIndex((l) => whispered.includes(l) && l.who === 'other'));
    });

    it('leaves the lens dark when the friend asks to tell someone something, and at small talk', () => {
      const tell = lines.find((l) => l.who === 'other' && /^tell mia/i.test(l.say));
      expect(tell).toBeDefined();
      expect(after(tell!)).toEqual([{ dark: expect.any(Number) }]);
      for (const l of lines.filter((x) => !whispered.includes(x))) {
        const rest = after(l);
        expect(rest[0]).toMatchObject({ dark: expect.any(Number) });
        expect((rest[0] as { dark: number }).dark).toBeGreaterThanOrEqual(2500);
        expect(rest.some((x) => 'until' in x)).toBe(false);
      }
    });

    it('keeps a whisper with a tap, then hushes him with a swipe last, and sends nothing', () => {
      const taps = steps.flatMap((x, i) => ('tap' in x ? [i] : []));
      const swipes = steps.flatMap((x, i) => ('swipe' in x ? [i] : []));
      expect(taps).toHaveLength(1);
      expect(swipes).toHaveLength(1);
      expect(taps[0]).toBeLessThan(swipes[0]);
      expect(steps.slice(taps[0] + 1, taps[0] + 2)).toEqual([{ until: 'answer' }]);
      expect(steps.slice(swipes[0] + 1)).toEqual([{ until: 'dark' }]);
      for (const i of [...taps, ...swipes]) expect(steps.slice(0, i).filter((x) => 'until' in x).at(-1)).toEqual({ until: 'whisper' });
      expect(steps.some((x) => 'until' in x && (x.until === 'draft' || x.until === 'sent'))).toBe(false);
    });

    it('waits for the lens to go dark after each whisper before the next line', () => {
      for (const l of whispered.slice(0, -1)) expect(after(l).at(-1)).toEqual({ until: 'dark' });
    });
  });

  describe('promises', () => {
    const steps = SCRIPTS.promises;
    const said = steps.flatMap((x, i) => ('say' in x ? [{ ...x, i }] : []));
    const next = (i: number): Step => steps[i + 1];
    const at = (pred: (x: Step) => boolean, from = 0) => steps.findIndex((x, i) => i >= from && pred(x));

    it('is heard for real: typed lines in both voices, rests, gestures and a moving clock, and nothing typed to him', () => {
      expect(steps.every((x) => 'say' in x || 'rest' in x || 'until' in x || 'dark' in x || 'tap' in x || 'swipe' in x || 'later' in x)).toBe(true);
      expect(said.every((x) => x.heard === true && x.who !== undefined)).toBe(true);
      expect(said.some((x) => x.who === 'other')).toBe(true);
      expect(said.some((x) => /fidget/i.test(x.say))).toBe(false);
    });

    it('begins with its first line: the runner waits out the splash, so no rest is needed before it', () => {
      expect(steps[0]).toMatchObject({ say: expect.any(String) });
    });

    it('waits for each promise whole, and for a dark lens after a line that is none', () => {
      const kept = said.filter((x) => 'until' in next(x.i));
      expect(kept.length).toBeGreaterThanOrEqual(3);
      for (const x of kept) expect(next(x.i)).toEqual({ until: 'pledge' });
      for (const x of said.filter((y) => !kept.includes(y))) expect(next(x.i)).toMatchObject({ dark: expect.any(Number) });
      // only the wearer's lines are kept in this scene, one of them about someone the inbox has
      expect(kept.every((x) => x.who === 'self')).toBe(true);
      expect(kept.some((x) => /\bLeo\b/.test(x.say))).toBe(true);
      // and one line only sounds like a promise
      expect(said.some((x) => x.who === 'self' && /^I'll /.test(x.say) && 'dark' in next(x.i))).toBe(true);
    });

    it('a swipe forgets one, right after it is whole', () => {
      const swipe = at((x) => 'swipe' in x);
      expect(steps.slice(0, swipe).filter((x) => 'until' in x).at(-1)).toEqual({ until: 'pledge' });
      expect(steps[swipe + 1]).toEqual({ until: 'dark' });
    });

    it('a promise falls due and is ticked off; another falls due and is nudged up to its draft, which is never tapped', () => {
      const first = at((x) => 'later' in x);
      const done = at((x) => 'tap' in x, first);
      expect(steps.slice(first, done)).toContainEqual({ until: 'due' });
      const second = at((x) => 'later' in x, done);
      const nudge = at((x) => 'tap' in x, second);
      expect(steps.slice(second, nudge)).toContainEqual({ until: 'due' });
      const after = steps.slice(nudge + 1);
      expect(after).toContainEqual({ until: 'draft' });
      expect(after.some((x) => 'tap' in x)).toBe(false);
      expect(after.some((x) => 'swipe' in x)).toBe(true);
      expect(steps.some((x) => 'until' in x && x.until === 'sent')).toBe(false);
    });

    it('moves the clock only on a dark lens, and far enough for each promise whatever the hour it is played at', () => {
      const moves = steps.flatMap((x, i) => ('later' in x ? [{ ms: x.later, i }] : []));
      expect(moves).toHaveLength(2);
      for (const m of moves) expect(steps.slice(0, m.i).filter((x) => 'until' in x).at(-1)).toEqual({ until: 'dark' });
      // an hour for the first, and two hours in all for the second: both said as a time from now, so no hour of the day matters
      expect(moves[0].ms).toBeGreaterThan(3_600_000);
      expect(moves[0].ms + moves[1].ms).toBeGreaterThan(2 * 3_600_000);
      expect(said.filter((x) => /\bin (an hour|two hours)\b/.test(x.say))).toHaveLength(2);
    });
  });

  describe('reply', () => {
    const steps = SCRIPTS.reply;
    const said = steps.flatMap((x, i) => ('say' in x ? [{ ...x, i }] : []));
    const after = (line: string) => {
      const i = said.find((x) => x.say === line)?.i ?? -1;
      expect(i).toBeGreaterThanOrEqual(0);
      return steps[i + 1];
    };

    it('is heard for real: typed lines in both voices, rests and waits, nothing typed to him, and no gesture at all', () => {
      expect(steps.every((x) => 'say' in x || 'rest' in x || 'until' in x || 'dark' in x)).toBe(true);
      expect(said.every((x) => x.heard === true && x.who !== undefined)).toBe(true);
      expect(said.some((x) => x.who === 'other')).toBe(true);
      expect(said.some((x) => /fidget/i.test(x.say))).toBe(false);
    });

    it('opens with a friend asking if the wearer is still coming, and the wearer stuck in traffic, twenty minutes at least, both left dark', () => {
      expect(said[0]).toMatchObject({ who: 'other' });
      expect(said[0].say).toMatch(/still coming/i);
      expect(said[1]).toMatchObject({ who: 'self' });
      expect(said[1].say).toMatch(/traffic/i);
      expect(said[1].say).toMatch(/twenty minutes at least/i);
      for (const x of said.slice(0, 2)) expect(steps[x.i + 1]).toMatchObject({ dark: expect.any(Number) });
    });

    it('asks for a reply to Mia, changes it, sends it by voice, tells Anna six works and drops it, then has him look up Sophia\'s train for Mia and drops it, each waited for', () => {
      expect(said.slice(2).map((x) => [x.say, x.who])).toEqual([
        ['Reply to Mia.', 'self'], ['Add that she should order for me.', 'self'], ['Send it.', 'self'], ['Tell Anna six works.', 'self'], ['Drop it.', 'self'],
        ["Tell Mia when Sophia's train gets in.", 'self'], ['Drop it.', 'self'],
      ]);
      expect(after("Tell Mia when Sophia's train gets in.")).toEqual({ until: 'draft' });
      expect(steps[said.at(-1)!.i + 1]).toEqual({ until: 'gone' });
      expect(after('Reply to Mia.')).toEqual({ until: 'draft' });
      expect(after('Add that she should order for me.')).toEqual({ until: 'draft' });
      expect(after('Send it.')).toEqual({ until: 'sent' });
      expect(after('Tell Anna six works.')).toEqual({ until: 'draft' });
      expect(after('Drop it.')).toEqual({ until: 'gone' });
    });

    it('rests on each draft before the next line, and lets the sent card go dark before Anna', () => {
      for (const line of ['Reply to Mia.', 'Add that she should order for me.', 'Tell Anna six works.', "Tell Mia when Sophia's train gets in."]) {
        const i = said.find((x) => x.say === line)!.i;
        expect(steps[i + 2]).toMatchObject({ rest: expect.any(Number) });
        expect((steps[i + 2] as { rest: number }).rest).toBeGreaterThanOrEqual(2500);
      }
      const anna = said.find((x) => x.say === 'Tell Anna six works.')!.i;
      expect(steps.slice(0, anna).filter((x) => 'until' in x).at(-1)).toEqual({ until: 'dark' });
      expect(steps.at(-1)).toEqual({ until: 'dark' });
    });
  });

  describe('arrives', () => {
    const steps = SCRIPTS.arrives;
    const said = steps.flatMap((x, i) => ('say' in x ? [{ ...x, i }] : []));

    it('lets Mia and Leo reach the lens, and nobody after it', () => {
      expect(steps[0]).toEqual({ pick: ['s_mia', 's_leo'] });
      expect(steps.at(-1)).toEqual({ pick: [] });
    });

    it('is heard for real: typed lines in both voices, nothing typed to him, the friend asking if the wearer is still coming, the wearer stuck in traffic, both left dark', () => {
      expect(said.every((x) => x.heard === true && x.who !== undefined)).toBe(true);
      expect(said.some((x) => /fidget/i.test(x.say))).toBe(false);
      expect([said[0].who, said[1].who]).toEqual(['other', 'self']);
      expect(said[0].say).toMatch(/still coming/i);
      expect(said[1].say).toMatch(/stuck in traffic, twenty minutes at least/i);
      for (const x of said.slice(0, 2)) expect(steps[x.i + 1]).toMatchObject({ dark: expect.any(Number) });
    });

    it('waits for Mia\'s new message and her reply ready under it, which one tap sends; then Leo\'s, whose reply the wearer sends by voice', () => {
      expect(untils(steps)).toEqual(['incoming', 'draft', 'sent', 'incoming', 'dark', 'incoming', 'draft', 'sent', 'incoming', 'dark']);
      expect(steps.filter((x) => 'tap' in x)).toHaveLength(1);
      const tap = steps.findIndex((x) => 'tap' in x);
      expect(steps.slice(0, tap).filter((x) => 'until' in x).map((x) => ('until' in x ? x.until : ''))).toEqual(['incoming', 'draft']);
      expect(said.slice(2).map((x) => [x.say, x.who])).toEqual([['Send it.', 'self']]);
      expect(steps[said[2].i + 1]).toEqual({ until: 'sent' });
      // the answers to them are left for later, and Leo's new message may take a minute to come
      expect(steps.filter((x) => 'swipe' in x)).toHaveLength(2);
      expect(steps).toContainEqual({ until: 'incoming', ms: 60_000 });
    });

    it('asks in its hello for Leo\'s message, from his chat on the sample inbox, a minute after ready', () => {
      expect(ARRIVALS).toEqual({ arrives: { chat: 's_leo', text: 'Where are you meeting Jonas before the match?', afterMs: 60_000 } });
    });
  });

  describe('gallery', () => {
    const steps = SCRIPTS.gallery;
    const cards = steps.flatMap((x) => ('show' in x ? [x.show] : []));
    const art: Art = { frames: () => 2, pose: () => new Uint8Array(), mark: () => new Uint8Array(), meter: () => new Uint8Array(), blank: () => new Uint8Array() };
    const at = { now: new Date(), zone: 'UTC', listen: 'always' as const, record: false };

    /** The texts of a card's page as the lens font lays them out. */
    async function texts(card: Card): Promise<Page['texts']> {
      const pages: Page[] = [];
      const bridge = { page: async (page: Page) => void pages.push(page), text: async () => {}, picture: async () => {} };
      await createRenderer(bridge, art, pretextMeasure).show(screenFor(card, at));
      return pages[0].texts;
    }
    const views = cards.filter((c): c is Extract<Card, { k: 'source' }> => c.k === 'source');

    it('only shows cards and rests, a few seconds each, holds and changes the menu, and ends dark, always listening and on the record', () => {
      expect(steps.every((x) => 'show' in x || 'rest' in x || 'hold' in x || 'menu' in x)).toBe(true);
      for (const id of [1, 2]) expect(steps.filter((x) => 'menu' in x && x.menu === id).length % 2).toBe(0);
      expect(steps.filter((x) => 'hold' in x).map((x) => ('hold' in x ? x.hold : null))).toEqual([true, false]);
      steps.forEach((x, i) => {
        if ('show' in x && i < steps.length - 2) expect(steps[i + 1]).toMatchObject({ rest: expect.any(Number) });
      });
      expect(cards.at(-1)).toEqual({ k: 'dark' });
    });

    it("shows an answer, its message view with a thread of four, one of them the wearer's own, the source message on two lines", async () => {
      expect(cards[0]).toMatchObject({ k: 'answer' });
      const four = views[0];
      expect(four.source.thread).toHaveLength(4);
      expect(four.source.thread.filter((b) => b.mine)).toHaveLength(1);
      const hit = (await texts(four)).find((b) => b.border?.color === 15);
      expect(hit?.text.split('\n')).toHaveLength(2);
    });

    it('shows a message view with only the source message, a long one that is cut, the leaving state and the inbox catch', async () => {
      expect(views.some((v) => v.source.thread.length === 1)).toBe(true);
      const cut = await Promise.all(views.map(async (v) => (await texts(v)).find((b) => b.border?.color === 15)?.text ?? ''));
      expect(cut.some((t) => t.endsWith('…') && t.split('\n').length === 3)).toBe(true);
      expect(cards.some((c) => (c.k === 'source' || c.k === 'answer') && c.leaving === true)).toBe(true);
      expect(cards).toContainEqual(expect.objectContaining({ k: 'catch', kind: 'ask', person: null, step: 'reading' }));
    });

    it('walks the shared page: a hold, a tell from its catch to sent, a long question and a long draft, a send that may not have gone, a scratched draft, not found, an error and off the record', () => {
      const kinds = cards.map((c) => (c.k === 'draft' ? `draft ${c.state}` : c.k === 'catch' ? `catch ${c.kind ?? 'none'}` : c.k));
      for (const k of ['catch none', 'catch tell', 'catch ask', 'draft writing', 'draft waiting', 'draft window', 'draft sending', 'sent', 'failed', 'gone', 'notfound', 'error', 'offrecord']) expect(kinds).toContain(k);
      const drafts = cards.filter((c): c is Extract<Card, { k: 'draft' }> => c.k === 'draft');
      expect(drafts.some((d) => pretextMeasure.lines(d.text, 556) > 4)).toBe(true);
    });

    it('shows what the first round left unfilmed', () => {
      const kinds = cards.map((c) => (c.k === 'home' ? `home ${c.state}` : c.k === 'gone' ? `gone ${c.why}` : c.k === 'failed' ? `failed ${c.certain}` : c.k));
      for (const k of ['home none', 'failed true', 'gone declined', 'gone dropped', 'gone expired']) expect(kinds).toContain(k);
      expect(cards).toContainEqual(expect.objectContaining({ k: 'incoming', gist: expect.any(String), leaving: true }));
      expect(cards).toContainEqual(expect.objectContaining({ k: 'catch', kind: 'ask', person: null, step: 'thinking' }));
      const networks = new Set(cards.flatMap((c) => ('person' in c && c.person !== null ? [c.person.network] : [])));
      for (const n of ['whatsapp', 'linkedin', 'instagram', 'signal', 'line', 'tiktok', 'messenger']) expect(networks).toContain(n);
      // a hold over a new message, which answers it
      const held = steps.findIndex((x) => 'hold' in x && x.hold);
      expect(steps.slice(0, held).filter((x) => 'show' in x).at(-1)).toMatchObject({ show: { k: 'incoming' } });
      // the home card in each listening mode: hold to talk, then off the record
      const menus = steps.flatMap((x, i) => ('menu' in x ? [i] : []));
      expect(menus.length).toBeGreaterThanOrEqual(4);
      expect(steps.slice(menus[0], menus[1]).some((x) => 'show' in x && x.show.k === 'home')).toBe(true);
    });

    it('shows what the third round left unfilmed: a long draft and a window that end whole, a long thing said in Today, an inbox answer about no one chat', () => {
      // every waiting draft as long as the lens takes is typed out before it waits, so the run's stills of it show it
      // whole (22 ms a letter, its pauses, and the lane), with its line and hint
      steps.forEach((x, i) => {
        if (!('show' in x) || x.show.k !== 'draft' || x.show.state !== 'waiting' || pretextMeasure.lines(x.show.text, 556) <= 4) return;
        expect(steps[i - 2]).toMatchObject({ show: { k: 'draft', state: 'writing', text: x.show.text } });
        expect((steps[i - 1] as { rest: number }).rest).toBeGreaterThanOrEqual(22 * x.show.text.length + 3000);
      });
      // a window and a stop always come over a draft that is already shown whole
      steps.forEach((x, i) => {
        if (!('show' in x) || x.show.k !== 'draft' || (x.show.state !== 'window' && x.show.state !== 'stopped')) return;
        const before = steps.slice(0, i).filter((y) => 'show' in y).at(-1);
        expect(before).toMatchObject({ show: { k: 'draft', text: x.show.text } });
      });
      expect(cards.some((c) => c.k === 'today' && c.entry !== null && c.entry.said.length >= 70)).toBe(true);
      expect(cards.some((c) => c.k === 'answer' && c.person === null && c.source === null && c.done !== true)).toBe(true);
    });

    it('shows a whisper typed, whole, kept, and hushed, and one whose question is cut to its line', () => {
      const whispers = cards.filter((c): c is Extract<Card, { k: 'whisper' }> => c.k === 'whisper');
      expect(new Set(whispers.map((w) => w.state))).toEqual(new Set(['writing', 'whole', 'hushed']));
      // typed: the same whisper grows while it is written, then is whole
      const i = cards.findIndex((c) => c.k === 'whisper' && c.state === 'writing');
      expect(cards[i + 1]).toMatchObject({ k: 'whisper', state: 'writing' });
      expect((cards[i + 1] as { text: string }).text.startsWith((cards[i] as { text: string }).text)).toBe(true);
      // kept: the answer card right after a whole whisper, with the same words
      const kept = cards.findIndex((c, j) => j > 0 && c.k === 'answer' && cards[j - 1].k === 'whisper');
      expect(cards[kept - 1]).toMatchObject({ k: 'whisper', state: 'whole' });
      expect(cards[kept]).toEqual({ k: 'answer', person: null, source: null, done: true, text: (cards[kept - 1] as { text: string }).text });
      // hushed: over a whole whisper with the same words
      const hushed = cards.findIndex((c) => c.k === 'whisper' && c.state === 'hushed');
      expect(cards[hushed - 1]).toMatchObject({ k: 'whisper', state: 'whole', text: (cards[hushed] as { text: string }).text });
      expect(whispers.some((w) => pretextMeasure.width(`└  ${w.asked}`) > 556)).toBe(true);
    });

    it('shows a promise heard: typed, whole with a time and with none, forgotten, and one asked for', () => {
      const heard = cards.filter((c): c is Extract<Card, { k: 'pledge' }> => c.k === 'pledge');
      expect(new Set(heard.map((c) => c.state))).toEqual(new Set(['writing', 'whole', 'forgotten']));
      const i = cards.findIndex((c) => c.k === 'pledge' && c.state === 'writing');
      expect(cards[i + 1]).toMatchObject({ k: 'pledge', state: 'writing' });
      expect(heard.some((c) => c.state === 'whole' && c.due === null)).toBe(true);
      expect(heard.some((c) => c.state === 'whole' && c.due !== null && !c.asked)).toBe(true);
      expect(heard.some((c) => c.state === 'whole' && c.asked)).toBe(true);
      const forgotten = cards.findIndex((c) => c.k === 'pledge' && c.state === 'forgotten');
      expect(cards[forgotten - 1]).toMatchObject({ k: 'pledge', state: 'whole' });
    });

    it('shows a promise that is due under every title, with a nudge, done, later, and leaving', () => {
      const due = cards.filter((c): c is Extract<Card, { k: 'due' }> => c.k === 'due');
      const titles = new Set(due.map((c) => screenFor(c, at).title.text.trim()));
      for (const t of ['You promised Leo', 'You promised', 'Leo promised you', 'Promised to you', 'Remember']) expect(titles).toContain(t);
      expect(due.some((c) => screenFor(c, at).hint.startsWith('tap: nudge'))).toBe(true);
      expect(new Set(due.map((c) => c.state))).toEqual(new Set(['up', 'done', 'later']));
      expect(due.some((c) => c.leaving === true)).toBe(true);
      expect(new Set(due.map((c) => c.pledge.from))).toEqual(new Set(['talk', 'sent', 'message']));
    });

    it('shows a reply: their message from the catch on, a suggestion typed and waiting, the wearer\'s change, its window, sending and sent', async () => {
      const first = cards.findIndex((c) => c.k === 'catch' && c.reply !== undefined);
      expect(cards[first - 1]).toMatchObject({ k: 'catch', kind: 'tell', person: { chat: 'gallery-mia' } });
      expect(cards[first - 1]).not.toHaveProperty('reply');
      const sent = cards.findIndex((c, i) => i > first && c.k === 'sent');
      const run = cards.slice(first, sent + 1);
      const kinds = run.map((c) => (c.k === 'draft' ? `draft ${c.state}${c.suggested === true ? ' suggested' : ''}` : c.k));
      for (const k of ['catch', 'draft writing', 'draft waiting suggested', 'draft waiting', 'draft window', 'draft sending', 'sent']) expect(kinds).toContain(k);
      // a suggestion first, then the wearer's own after the catch that changed it
      expect(kinds.indexOf('draft waiting suggested')).toBeLessThan(kinds.indexOf('draft waiting'));
      expect(run.every((c) => ('answers' in c && c.answers !== undefined) || (c.k === 'catch' && c.reply !== undefined))).toBe(true);
      // one page, from the catch that shows her message to the sent card
      const pages: Page[] = [];
      const bridge = { page: async (page: Page) => void pages.push(page), text: async () => {}, picture: async () => {} };
      const renderer = createRenderer(bridge, art, pretextMeasure);
      for (const card of run) await renderer.show(screenFor(card, at));
      expect(pages).toHaveLength(1);
    });

    it('shows a long message of theirs on two lines over a short reply, and on one over a reply as long as the lens takes, which is not cut', async () => {
      const replies = cards.filter((c): c is Extract<Card, { k: 'draft' }> => c.k === 'draft' && c.state === 'waiting' && c.answers !== undefined && pretextMeasure.width(c.answers.text) > 2 * 442);
      const laid = await Promise.all(replies.map(async (c) => {
        const boxes = await texts(c);
        const lines = (name: string) => boxes.find((b) => b.name === name)?.text.split('\n') ?? [];
        return { theirs: lines('theirs').length, words: lines('words').length, whole: lines('words').join(' ') === c.text };
      }));
      expect(laid).toContainEqual({ theirs: 2, words: 1, whole: true });
      expect(laid).toContainEqual({ theirs: 1, words: 4, whole: true });
      expect(cards).toContainEqual(expect.objectContaining({ k: 'gone', why: 'dropped', answers: expect.any(Object) }));
    });

    it('fits every page of the gallery in eight text boxes', async () => {
      for (const card of cards.filter((c) => c.k !== 'dark')) expect((await texts(card)).length).toBeLessThanOrEqual(8);
    });

    it('shows every state of Fidget reads the conversation, and plays them alone as its reads part', async () => {
      const reads = GALLERY_PARTS.reads().flatMap((x) => ('show' in x ? [x.show] : []));
      expect(cards.slice(-reads.length)).toEqual(reads.map((c) => expect.objectContaining({ k: c.k })));
      const draftOf = (c: Card) => (c.k === 'draft' ? c : null);
      expect(reads.some((c) => draftOf(c)?.more?.length === 1)).toBe(true);
      expect(reads.some((c) => draftOf(c)?.more?.length === 2)).toBe(true);
      expect(reads.some((c) => c.k === 'catch' && c.step === 'looking' && c.person !== null)).toBe(true);
      expect(reads.some((c) => c.k === 'catch' && c.step === 'looking' && c.person === null)).toBe(true);
      expect(reads.some((c) => draftOf(c)?.uses?.length === 1 && draftOf(c)?.state === 'window')).toBe(true);
      expect(reads.some((c) => c.k === 'sent' && c.uses !== undefined)).toBe(true);
      expect(reads.some((c) => draftOf(c)?.unsure === true && draftOf(c)?.arrived === true)).toBe(true);
      expect(reads.some((c) => draftOf(c)?.unsure === true && draftOf(c)?.arrived !== true)).toBe(true);
      expect(reads.some((c) => c.k === 'incoming' && c.suggest === true && c.looking !== undefined)).toBe(true);
      expect(reads.some((c) => c.k === 'incoming' && c.suggest === true && c.leaving === true)).toBe(true);
      expect(reads.some((c) => draftOf(c)?.uses?.length === 2)).toBe(true);
      // a new message turns into the reply look on its own page: every card from it to its sent card lays the same boxes
      const from = reads.findIndex((c) => c.k === 'incoming' && c.suggest === true && c.message.text.startsWith('I got us the table by the window.'));
      const to = reads.findIndex((c, i) => i > from && c.k === 'sent');
      const boxes = async (c: Card) => JSON.stringify((await texts(c)).map(({ id, x, y, w, h, border }) => [id, x, y, w, h, border ?? null]));
      const first = await boxes(reads[from]);
      for (const c of reads.slice(from, to + 1)) expect([c.k, await boxes(c)]).toEqual([c.k, first]);
    });
  });
});
