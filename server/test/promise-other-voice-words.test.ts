// A promise heard in another voice reaches the lens only once it is made: its words come whole, once, right before the
// promise. Until then nothing of it shows, so a line the writer garbles, or one that turns out to be no promise, leaves the
// lens dark. The wearer's own promise still shows its words as they are written.

import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Turn, type Around, type TurnDeps, type TurnStart } from '../src/engine/turn';
import type { Jev } from '../src/jev/client';
import type { Writer, WriteResult } from '../src/writer/claude';
import type { WriteJob } from '../src/writer/prompts';
import { NAMES, NOW, ZONE, fakeClock, flush, jevAnswers, recorder, recordingInbox, type JevScript } from './fakes';

const kinds = (events: ServerEvent[]) => events.map((e) => e.t);
const FOUR = (first: string, who: string, due: string, owed: 'wearer' | 'them') => `${first}\nwho: ${who}\ndue: ${due}\nowed: ${owed}`;
const OVERHEARD = { for_fidget: 0.1, verb: 'none' as const, person: 'none', pledge: 0.9, same_talk: 0.9 };

function judge(script: JevScript): Jev {
  return { async ask(state, questions) { return { answers: jevAnswers(script, questions, state), tokens: 100 }; } };
}

/** A writer whose words come in the steps given, and whose answer waits for finish(). */
function stepped(steps: string[], result: WriteResult): Writer & { finish(): void; jobs: WriteJob[] } {
  let go: () => void = () => {};
  const done = new Promise<void>((resolve) => { go = resolve; });
  const jobs: WriteJob[] = [];
  return {
    jobs,
    finish: () => go(),
    async write(job, onWords) {
      jobs.push(job);
      for (const s of steps) onWords(s);
      await done;
      if (result.ok) onWords(result.text.split('\n')[0]);
      return result;
    },
  };
}

function rig(writer: Writer, script: JevScript = { judge: OVERHEARD }) {
  const { events, emit } = recorder();
  const clock = fakeClock(NOW);
  let n = 0;
  const inbox = recordingInbox(clock.now);
  const deps: TurnDeps = {
    inbox, jev: judge(script), writer, emit, now: clock.now, zone: ZONE, names: NAMES, newId: () => `d${++n}`,
    pledges: () => [], after: (ms, fn) => { const h = clock.set(fn, ms); return () => clock.clear(h); },
  };
  return { deps, events, clock, inbox };
}

// The wearer spoke four seconds ago: a friend's promise is kept in a talk the wearer is in.
const around = (over: Partial<Around> = {}): Around => ({
  talk: [{ who: 'self', text: 'I paid for the taxi.', at: NOW.getTime() - 4_000 }], shows: 'nothing', spokeAgoMs: 4_000, hushed: false, busy: false, before: null, incoming: null, ...over,
});
const start = (over: Partial<TurnStart> = {}): TurnStart => ({ held: false, lens: null, around: () => around(), ...over });

describe('a promise heard in another voice', () => {
  it('comes to the lens whole, once, right before the promise: nothing of it while it is written', async () => {
    const writer = stepped(['They', 'They pay you'], { ok: true, text: FOUR('They pay you back tomorrow.', 'none', '2026-11-25T09:00', 'wearer') });
    const r = rig(writer);
    const end = new Turn(r.deps, start({ voice: 'other' })).final("Thanks. Oh, I'll pay you back for the taxi tomorrow.");
    await flush();
    expect(writer.jobs).toHaveLength(1);
    expect(writer.jobs[0]).toMatchObject({ kind: 'pledge', voice: 'other' });
    expect(r.events).toEqual([]);                       // its first words are out of the writer, and the lens is dark
    writer.finish();
    expect(await end).toEqual({ kind: 'pledge' });
    expect(kinds(r.events)).toEqual(['pledging', 'words', 'pledge']);
    expect(r.events[1]).toEqual({ t: 'words', text: 'They pay you back tomorrow.' });
    expect(r.events[2]).toMatchObject({ t: 'pledge', quiet: true, pledge: { text: 'They pay you back tomorrow.', mine: false } });
  });

  it('shows nothing at all when the writer thinks aloud and no promise comes of it', async () => {
    const garbled = 'Another voice sends you the quiz link tomorrow... no name said, and line doesn\'t say who they are. So "They".';
    const writer = stepped(['Another voice sends you', garbled], { ok: true, text: garbled });
    const r = rig(writer);
    const end = new Turn(r.deps, start({ voice: 'other' })).final("Great, I'll send you the quiz link tomorrow.");
    await flush();
    expect(writer.jobs).toHaveLength(1);
    expect(r.events).toEqual([]);
    writer.finish();
    expect(await end).toEqual({ kind: 'nothing' });
    await r.clock.advance(2_000);
    expect(r.events).toEqual([]);
  });

  it('shows nothing when the writer says it is no promise after its first words', async () => {
    const writer = stepped(['They'], { ok: false, why: 'skipped' });
    const r = rig(writer);
    const end = new Turn(r.deps, start({ voice: 'other' })).final("I'll get the door.");
    await flush();
    expect(writer.jobs).toHaveLength(1);
    writer.finish();
    expect(await end).toEqual({ kind: 'nothing' });
    expect(r.events).toEqual([]);
  });
});

describe('the wearer\'s own promise', () => {
  it('still shows its words as they are written, then the promise', async () => {
    const writer = stepped(['Send Leo'], { ok: true, text: FOUR('Send Leo the deck by Friday.', 'Leo', 'none', 'them') });
    const r = rig(writer);
    const end = new Turn(r.deps, start()).final('Right, the deck goes to Leo before Friday then.');
    await flush();
    expect(r.events.filter((e) => e.t === 'words')).toEqual([{ t: 'words', text: 'Send Leo' }]);
    writer.finish();
    expect(await end).toEqual({ kind: 'pledge' });
    expect(kinds(r.events).filter((k) => k === 'pledging' || k === 'words' || k === 'pledge')).toEqual(['pledging', 'words', 'words', 'pledge']);
  });
});

describe('a promise in another voice that the judge reads as a question about the wearer\'s messages too', () => {
  // A friend's "Yes, I'll drop it round tomorrow." after the wearer's "Did you get my parcel by mistake?": sure of the promise, and
  // in a quarter of its plays just over the bars for a question said to him.
  const BOTH = { for_fidget: 0.62, verb: 'ask' as const, about: 'fact' as const, person: 's_sophia', pledge: 0.97, same_talk: 0.84 };

  it('is kept: its writer is asked first, and nothing of the wearer\'s messages is read', async () => {
    const jobs: WriteJob[] = [];
    const writer: Writer = { async write(job) { jobs.push(job); return { ok: true, text: FOUR('They drop your parcel round tomorrow.', 'none', '2026-11-25T09:00', 'wearer') }; } };
    const r = rig(writer, { judge: BOTH });
    expect(await new Turn(r.deps, start({ voice: 'other' })).final("Yes, I'll drop it round tomorrow.")).toEqual({ kind: 'pledge' });
    expect(jobs.map((j) => j.kind)).toEqual(['pledge']);
    expect(kinds(r.events)).toEqual(['pledging', 'words', 'pledge']);
    expect(r.inbox.reads).toEqual([]);
  });

  it('is that question after all when its writer says it is no promise: the turn goes on, and the question is answered as a whisper', async () => {
    const jobs: WriteJob[] = [];
    const writer: Writer = {
      async write(job, onWords) {
        jobs.push(job);
        if (job.kind === 'pledge') return { ok: false, why: 'skipped' };
        onWords('By the station clock, at 17:40.');
        return { ok: true, text: 'By the station clock, at 17:40.' };
      },
    };
    // A friend's question that tells of a promise: the judge reads the promise in it, and the question about Jonas's message.
    const r = rig(writer, { judge: { ...BOTH, person: 's_jonas' }, scan: { 'Meet by the station clock at 17:40': 0.95 } });
    const end = await new Turn(r.deps, start({ voice: 'other' })).final('Did Jonas say where he will meet you tomorrow?');
    expect(jobs.map((j) => j.kind)).toEqual(['pledge', 'ask']);   // its writer said Skip., and the question went to its own
    expect(end).toMatchObject({ kind: 'answer', person: { chat: 's_jonas' } });
    expect(kinds(r.events)).toEqual(['whisper', 'words', 'answer']);
    expect(r.events.at(-1)).toMatchObject({ t: 'answer', quiet: true, text: 'By the station clock, at 17:40.' });
  });
});
