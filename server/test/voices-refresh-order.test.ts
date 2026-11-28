// The session asks its memory again for the voices it keeps (after a pass, after a change from the phone). A line that settled while
// that answer was on its way, with its change still being written to the memory, must not be lost under the older picture: the
// next line of the same voice still joins it, and no second voice is made of one person.
import { describe, expect, it } from 'vitest';
import type { Memory } from '../src/memory/memory';
import type { KeptVoice, Prints } from '../src/memory/prints';
import type { SocketLike } from '../src/stt/scribe';
import { fakeAnthropic, flush } from './fakes';
import { rig } from './session-rig';

const ME = 'AbCdEfGhIjKlMnOpQrStUv12';
const HELLO = JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [], arrived: true, me: ME });
const unit = (...xs: number[]) => Float32Array.from(xs).map((x) => x / Math.hypot(...xs));

function held<T>() {
  let give!: (v: T) => void;
  const p = new Promise<T>((r) => { give = r; });
  return { p, give };
}

async function start() {
  const stored: KeptVoice[] = [];   // what the memory holds: a voice is here once its write arrived
  const heard: string[] = [];
  const again: string[] = [];
  const asks: { give: () => void }[] = [];   // each later ask for the voices waits for the test, and answers with what was held when asked
  let first = true;
  const open = (): Memory => ({
    seed: async () => {}, state: async () => ({ notes: [], on: true, name: null }),
    note: async () => [], recall: async () => [], about: async () => [], forget: async () => {}, remember: async () => {}, rename: async () => {},
    prints: async (): Promise<Prints> => {
      const picture: Prints = { on: true, known: [], heard: [], kept: [...stored] };
      if (first) { first = false; return picture; }
      const h = held<void>();
      asks.push({ give: () => h.give() });
      await h.p;
      return picture;
    },
    printsOn: async () => {}, unprint: async () => {},
    heardVoice: async (id, line, _at, print) => { heard.push(line); stored.push({ id, name: null, print: print.print, secs: print.secs }); },
    again: async (_id, line) => { again.push(line); },
    fold: async () => {},
  });
  const prints: { give: (p: Float32Array | null) => void }[] = [];
  const quiet: SocketLike = { send() {}, close() {}, addEventListener() {} };
  const r = await rig({
    anthropic: fakeAnthropic([{ words: ['Skip.'] }]), hello: HELLO, jev: { judge: { for_fidget: 0.1, verb: 'none', person: 'none' } }, connect: async () => quiet,
    deps: { memory: open, keepAlive: () => {}, embed: () => { const h = held<Float32Array | null>(); prints.push(h); return h.p; } },
  });
  await flush();
  const speak = async (text: string, secs: number) => {
    await r.session.onText(JSON.stringify({ t: 'voice', who: 'other' }));
    for (let i = 0; i < secs * 10; i += 1) {
      const frame = new Uint8Array(3200);
      const v = new DataView(frame.buffer);
      for (let k = 0; k < 1600; k += 1) v.setInt16(k * 2, Math.round(5000 * Math.sin((i * 1600 + k) / 9)), true);
      r.session.onAudio(frame);
      await r.clock.advance(100);
    }
    void r.session.heard(text, true, 'other');
    for (let i = 0; i < 5; i += 1) await flush();
  };
  const settle = async () => { for (let i = 0; i < 20; i += 1) await flush(); };
  return { ...r, heard, again, asks, prints, speak, settle };
}

describe('the voices asked for again while a line settles', () => {
  it('an older picture of the voices does not lose a voice a line just made: the next line of that voice joins it', async () => {
    const s = await start();
    // The phone forgets a voice he does not have: the session asks its memory for the voices again, and that answer is on its way.
    await s.session.onText(JSON.stringify({ t: 'unprint', id: 'nobody' }));
    await s.settle();
    expect(s.asks).toHaveLength(1);
    // Meanwhile a new voice speaks and is settled: held, with its write on the way.
    await s.speak("Hi, I'm Leo.", 1.5);
    s.prints[0].give(unit(1, 0, 0));
    await s.settle();
    expect(s.heard).toEqual(["Hi, I'm Leo."]);
    // The answer comes: the picture taken before that voice was written.
    s.asks[0].give();
    await s.settle();
    for (const a of s.asks.slice(1)) a.give();
    await s.settle();
    // The same voice again: it joins the voice it made, and no second voice is made of one person.
    await s.speak('We just got back from the lake.', 2);
    s.prints[1].give(unit(0.9, 0.436, 0));
    await s.settle();
    expect(s.heard).toEqual(["Hi, I'm Leo."]);
    expect(s.again).toEqual(['We just got back from the lake.']);
  });
});
