// A session's first weather and a line spoken to him: held or typed, the judge is asked at once with what he knows by then, and
// only a writer that tells the weather waits for the rest. Overheard, the line still waits, since whether he can answer it from
// the weather is the judge's reading. Every place and forecast here is invented; nothing touches the network.
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import { Turn, type Scores, type TurnDeps, type TurnStart } from '../src/engine/turn';
import { LIVE_WAIT_MS, type LiveNow } from '../src/live/live';
import type { Place } from '../src/live/place';
import { systemFor } from '../src/writer/prompts';
import { NAMES, NOW, ZONE, fakeAnthropic, fakeClock, flush, jevFetch, recorder, recordingInbox, scriptedJev, scriptedWriter, type JevScript, type WriteScript } from './fakes';

const kinds = (events: ServerEvent[]) => events.map((e) => e.t);
const WHERE = { city: 'Wellington', region: 'Wellington Region', country: 'New Zealand' };
// What he knows before the first forecast is in, and once it is.
const UNKNOWN: LiveNow = { judge: 'He knows the place, and not the weather there.', writer: '- The weather: not known.', bench: { ...WHERE, temps: [], words: [] } };
const KNOWN: LiveNow = { judge: 'He knows the place and the weather there: 12 °C and fog now.', writer: '- The weather there: 12 °C, fog.', bench: { ...WHERE, temps: [12], words: ['fog'] } };
const NOWHERE: LiveNow = { judge: 'He knows only the time.', writer: '- Where they are: not known.', bench: null };

/** What a turn is given of the here and now: at once (wait false) as `once` says, and after a wait `waited`, when the test lets it come. */
function liveDep(once: LiveNow, waited: LiveNow) {
  const asked: boolean[] = [];
  let come: () => void = () => {};
  const coming = new Promise<LiveNow>((resolve) => { come = () => resolve(waited); });
  const live = (wait?: boolean): Promise<LiveNow> => {
    asked.push(wait !== false);
    return wait === false ? Promise.resolve(once) : coming;
  };
  return { live, asked, come };
}

type RigOptions = JevScript & { writes?: WriteScript[]; once?: LiveNow; waited?: LiveNow };

function rig(opts: RigOptions) {
  const { events, emit } = recorder();
  const jev = scriptedJev(opts);
  const writer = scriptedWriter(opts.writes ?? {});
  const weather = liveDep(opts.once ?? UNKNOWN, opts.waited ?? KNOWN);
  const scores: Scores[] = [];
  let n = 0;
  const deps: TurnDeps = {
    inbox: recordingInbox(() => NOW), jev, writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => `d${++n}`,
    live: weather.live, judged: (s) => scores.push(s),
  };
  /** The main judge calls made so far. */
  const judged = () => jev.calls.filter((c) => 'verb' in c.questions);
  return { deps, events, writer, weather, scores, judged };
}

const start = (over: Partial<TurnStart> = {}): TurnStart => ({ held: true, lens: null, ...over });
const RAIN = 'Will it rain tomorrow?';
const WORLD = { for_fidget: 0.1, verb: 'none' as const, person: 'none', about: 'world' as const, answerable: 0.9 };
const SCORED = { named: 0.1, for_fidget: 0.1, answerable: 0.9, same_talk: null, follows: null, pledge: 0.1 };

describe('a typed or held line while the session\'s first weather is still out', () => {
  it('its judge is asked at once, with what he knows by then: nothing waits for the weather', async () => {
    const r = rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, writes: [{ words: ["I'm ten minutes late."] }] });
    const end = await new Turn(r.deps, start()).final("Tell Mia I'm ten minutes late.");
    // The whole line ended with the weather never having come.
    expect(end).toMatchObject({ kind: 'draft', person: { chat: 's_mia' }, text: "I'm ten minutes late." });
    expect(r.judged()).toHaveLength(1);
    expect(r.judged()[0].state.live).toBe(UNKNOWN.judge);
    expect(r.weather.asked).toEqual([true, false]);   // the wait for the rest starts first, beside the judge's call
  });

  it('a question about the world waits for it only before its writer: the card is up meanwhile, and the writer tells the weather that came', async () => {
    const r = rig({ judge: WORLD, writes: [{ words: ['No, dry and 12 °C.'] }] });
    let end: unknown = null;
    void new Turn(r.deps, start()).final(RAIN).then((e) => { end = e; });
    await flush();
    expect(r.judged()).toHaveLength(1);
    expect(r.judged()[0].state.live).toBe(UNKNOWN.judge);
    expect(r.writer.jobs).toEqual([]);
    expect(kinds(r.events)).toEqual(['catch', 'heard', 'catch', 'step']);
    expect(end).toBeNull();
    r.weather.come();
    await flush();
    expect(r.writer.jobs).toEqual([expect.objectContaining({ kind: 'chat', question: RAIN, live: KNOWN.writer })]);
    expect(end).toEqual({ kind: 'answer', person: null });
    expect(r.events.at(-1)).toMatchObject({ t: 'answer', text: 'No, dry and 12 °C.' });
  });

  it('when the wait ends with no weather, the writer is told what he knows by then', async () => {
    const r = rig({ judge: WORLD, writes: [{ words: ['I cannot tell: I have no forecast.'] }], waited: UNKNOWN });
    const done = new Turn(r.deps, start()).final(RAIN);
    await flush();
    r.weather.come();
    await done;
    expect(r.writer.jobs).toEqual([expect.objectContaining({ kind: 'chat', live: UNKNOWN.writer })]);
  });

  it('a follow-up he answers from what he knows waits for it in the same way', async () => {
    const before = { question: 'What time is it?', answer: 'It is 18:00.', quiet: false, topic: 'world' as const, person: null };
    const around = () => ({ talk: [], shows: 'answer' as const, spokeAgoMs: null, hushed: false, busy: false, before, incoming: null });
    const r = rig({ judge: { ...WORLD, follows: 0.9 }, writes: [{ words: ['Dry, around 12 °C.'] }] });
    const done = new Turn(r.deps, start({ around })).final('And the weather?');
    await flush();
    expect(r.writer.jobs).toEqual([]);
    r.weather.come();
    await done;
    expect(r.writer.jobs).toEqual([expect.objectContaining({ kind: 'chat', live: KNOWN.writer, before: { question: before.question, answer: before.answer } })]);
  });
});

describe('with the weather already in, or no place to fetch it for', () => {
  it('a typed line is judged and answered from what he knows at once: nothing is waited for', async () => {
    for (const once of [KNOWN, NOWHERE]) {
      const r = rig({ judge: WORLD, writes: [{ words: ['No, dry and 12 °C.'] }], once });
      // The wait is never let come: the line ends without it.
      expect(await new Turn(r.deps, start()).final(RAIN)).toEqual({ kind: 'answer', person: null });
      expect(r.judged()[0].state.live).toBe(once.judge);
      expect(r.writer.jobs).toEqual([expect.objectContaining({ kind: 'chat', live: once.writer })]);
    }
  });
});

describe('a line nobody spoke to him', () => {
  it('still waits for the session\'s first weather before its judge: whether he can answer it is read from what he knows', async () => {
    const r = rig({ judge: WORLD, writes: [{ words: ['Dry, around 12 °C.'] }] });
    let end: unknown = null;
    void new Turn(r.deps, start({ held: false })).final('I wonder if it will rain tomorrow.').then((e) => { end = e; });
    await flush();
    expect(r.judged()).toEqual([]);
    expect(r.weather.asked).toEqual([true]);
    r.weather.come();
    await flush();
    expect(r.judged()).toHaveLength(1);
    expect(r.judged()[0].state.live).toBe(KNOWN.judge);
    expect(r.writer.jobs).toEqual([expect.objectContaining({ kind: 'whisper', live: KNOWN.writer })]);
    expect(end).toEqual({ kind: 'answer', person: null });
    expect(r.scores).toEqual([{ ...SCORED, live: KNOWN.bench }]);
  });
});

describe('the scores told for a typed line (for the bench), which hold what its writer was given of the here and now', () => {
  it('judged with the weather still out: told at once with no live facts, and again with them once the writer has them', async () => {
    const r = rig({ judge: WORLD, writes: [{ words: ['No, dry and 12 °C.'] }] });
    const done = new Turn(r.deps, start()).final(RAIN);
    await flush();
    expect(r.scores).toEqual([SCORED]);
    r.weather.come();
    await done;
    expect(r.scores).toEqual([SCORED, { ...SCORED, live: KNOWN.bench }]);
  });

  it('a line that reaches no such writer tells them once, with no live facts', async () => {
    const r = rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, writes: [{ words: ["I'm ten minutes late."] }] });
    await new Turn(r.deps, start()).final("Tell Mia I'm ten minutes late.");
    expect(r.scores).toEqual([{ named: 0.1, for_fidget: 0.97, answerable: 0.1, same_talk: null, follows: null, pledge: 0.1 }]);
  });

  it('with the weather in when it was judged: once, with the facts the writer is given; with no place, once with none', async () => {
    const known = rig({ judge: WORLD, writes: [{ words: ['No, dry and 12 °C.'] }], once: KNOWN });
    await new Turn(known.deps, start()).final(RAIN);
    expect(known.scores).toEqual([{ ...SCORED, live: KNOWN.bench }]);
    const nowhere = rig({ judge: WORLD, writes: [{ words: ['I do not know where you are.'] }], once: NOWHERE });
    await new Turn(nowhere.deps, start()).final(RAIN);
    expect(nowhere.scores).toEqual([SCORED]);
  });
});

// ---- in a session, with a forecast that has not come back ----

const PLACE: Place = { city: 'Wellington', region: 'Wellington Region', country: 'New Zealand', lat: -41.29, lon: 174.78 };
const HELLO = '{"t":"hello","v":1,"mode":"sample","listen":"always","zone":"Europe/Helsinki","picked":[]}';
const say = (text: string) => JSON.stringify({ t: 'say', text });

/** A forecast in the weather service's shape: 12 °C and fog for every hour from now. */
function forecast(): Response {
  const step = (h: number) => ({
    time: new Date(NOW.getTime() + h * 3_600_000).toISOString(),
    data: { instant: { details: { air_temperature: 12, wind_speed: 3 } }, next_1_hours: { summary: { symbol_code: 'fog' }, details: { precipitation_amount: 0 } } },
  });
  return new Response(JSON.stringify({ properties: { timeseries: Array.from({ length: 40 }, (_, h) => step(h)) } }), { status: 200 });
}

/** A sample session on a place whose forecast comes back only when the test says so. */
async function session(script: JevScript, lines: { words: string[] }[]) {
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  let answer: (r: Response) => void = () => {};
  const met = () => new Promise<Response>((resolve) => { answer = resolve; });
  const fetch = jevFetch(script, (async () => met()) as typeof globalThis.fetch);
  const anthropic = fakeAnthropic(lines);
  let n = 0;
  const deps: SessionDeps = {
    anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 1000, hedgeMs: 60_000, earlyCatch: false, scores: true, jevAllowed: async () => true, place: PLACE,
    makeInbox: () => recordingInbox(clock.now),
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
  };
  const s = new Session(deps);
  await s.onText(HELLO);
  const judged = () => fetch.jevCalls.filter((c) => 'verb' in c.questions);
  const written = () => anthropic.calls.map((c) => ({ system: c.system, user: (c.messages as { content: string }[])[0].content }));
  return { s, events, clock, judged, written, forecastComes: () => answer(forecast()) };
}

describe('a session whose first forecast has not come back', () => {
  it('a typed message is judged and written at once', async () => {
    const t = await session({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' } }, [{ words: ["answers: none\nI'm ten minutes late."] }]);
    const line = t.s.onText(say("Tell Mia I'm ten minutes late."));
    await t.clock.advance(0);
    await line;
    expect(t.judged()).toHaveLength(1);
    expect(t.judged()[0].state.live).toContain('it does not know the weather there');
    expect(t.events.at(-1)).toMatchObject({ t: 'draft', text: "I'm ten minutes late." });
  });

  it('a typed question about the weather is judged at once, and its writer waits for the forecast and tells it', async () => {
    const t = await session({ judge: WORLD }, [{ words: ['No, dry and 12 °C.'] }]);
    const line = t.s.onText(say(RAIN));
    await t.clock.advance(0);
    expect(t.judged()).toHaveLength(1);
    expect(t.written()).toEqual([]);
    t.forecastComes();
    await t.clock.advance(0);
    await line;
    expect(t.written()).toEqual([{ system: systemFor('chat'), user: expect.stringContaining('12 °C, fog') }]);
    expect(t.events.at(-1)).toMatchObject({ t: 'answer', text: 'No, dry and 12 °C.' });
    // Told at once with no live facts, and again with those the writer was given.
    const told = t.events.flatMap((e) => (e.t === 'judged' ? [e.live?.temps ?? null] : []));
    expect(told).toEqual([null, [12]]);
  });

  it(`with no forecast after ${LIVE_WAIT_MS} ms, the writer goes on with the place alone`, async () => {
    const t = await session({ judge: WORLD }, [{ words: ['I have no forecast yet.'] }]);
    const line = t.s.onText(say(RAIN));
    await t.clock.advance(LIVE_WAIT_MS - 1);
    expect(t.written()).toEqual([]);
    await t.clock.advance(1);
    await line;
    expect(t.written()).toEqual([{ system: systemFor('chat'), user: expect.stringContaining('- The weather: not known.') }]);
  });

  it('a heard line still waits for it before its judge', async () => {
    const t = await session({ judge: WORLD }, [{ words: ['Dry, around 12 °C.'] }]);
    const line = t.s.onText(JSON.stringify({ t: 'say', text: 'I wonder if it will rain tomorrow.', heard: true, who: 'self' }));
    await t.clock.advance(LIVE_WAIT_MS - 1);
    expect(t.judged()).toEqual([]);
    t.forecastComes();
    await t.clock.advance(0);
    await line;
    expect(t.judged()).toHaveLength(1);
    expect(t.judged()[0].state.live).toContain('12 °C and fog now');
  });
});
