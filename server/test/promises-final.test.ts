// Promises, the final rounds: one said again shows nothing, whatever comes first of its words and the judge's reading.

import { describe, expect, it } from 'vitest';
import type { Pledge, ServerEvent } from '@fidget/shared';
import { Turn, type Around, type TurnDeps, type TurnStart } from '../src/engine/turn';
import type { Jev } from '../src/jev/client';
import type { Writer, WriteResult } from '../src/writer/claude';
import type { WriteJob } from '../src/writer/prompts';
import { NAMES, NOW, ZONE, fakeClock, flush, jevAnswers, recorder, recordingInbox, type JevScript } from './fakes';

const kinds = (events: ServerEvent[]) => events.map((e) => e.t);
// NOW is Tuesday 24 November 2026, 18:00 in Helsinki.
const THREE = (first: string, who: string, due: string, owed: 'wearer' | 'them' = 'them') => `${first}\nwho: ${who}\ndue: ${due}\nowed: ${owed}`;
const LEO = { name: 'Leo Salminen', network: 'discord', chat: 's_leo', others: 0 };
const DECK: Pledge = { id: 'p0', text: 'Send Leo the deck by Friday.', mine: true, name: 'Leo', person: LEO, due: null, at: '2026-11-24T17:00:00+02:00', from: 'talk' };
const OVERHEARD = { for_fidget: 0.1, verb: 'none' as const, person: 'none', pledge: 0.9 };
const SAID = 'Right, the deck goes to Leo before Friday then.';

/** A judge whose answers come from a script; its reading of whether a promise is an open one again waits for let(), or fails. */
function judge(script: JevScript, again: 'now' | 'held' | 'fails' = 'now'): Jev & { let(): void; againAsked(): number } {
  let go: () => void = () => {};
  const gate = new Promise<void>((resolve) => { go = resolve; });
  let asked = 0;
  return {
    let: () => go(),
    againAsked: () => asked,
    async ask(state, questions) {
      if (Object.keys(questions).some((k) => k.startsWith('again_'))) {
        asked += 1;
        if (again === 'fails') throw new Error('the judge is down');
        if (again === 'held') await gate;
      }
      return { answers: jevAnswers(script, questions, state), tokens: 100 };
    },
  };
}

/** A writer whose first words come at once and whose last words and answer wait for finish(). */
function stepped(first: string, result: WriteResult): Writer & { finish(): void; jobs: WriteJob[] } {
  let go: () => void = () => {};
  const done = new Promise<void>((resolve) => { go = resolve; });
  const jobs: WriteJob[] = [];
  return {
    jobs,
    finish: () => go(),
    async write(job, onWords) {
      jobs.push(job);
      onWords(first);
      await done;
      if (result.ok) onWords(result.text.split('\n')[0]);
      return result;
    },
  };
}

function rig(o: { jev: Jev; writer: Writer; open?: Pledge[] }) {
  const { events, emit } = recorder();
  const clock = fakeClock(NOW);
  let n = 0;
  const deps: TurnDeps = {
    inbox: recordingInbox(clock.now), jev: o.jev, writer: o.writer, emit, now: clock.now, zone: ZONE, names: NAMES, newId: () => `d${++n}`,
    pledges: () => o.open ?? [], after: (ms, fn) => { const h = clock.set(fn, ms); return () => clock.clear(h); },
  };
  return { deps, events, clock };
}

const around = (over: Partial<Around> = {}): Around => ({ talk: [], shows: 'nothing', spokeAgoMs: null, hushed: false, busy: false, before: null, incoming: null, ...over });
const start = (over: Partial<TurnStart> = {}): TurnStart => ({ held: false, lens: null, around: () => around(), ...over });

describe('a promise said again', () => {
  it('shows nothing when the judge\'s reading comes before its words: no pledging, no words, no dismiss', async () => {
    const writer = stepped('Send Leo', { ok: true, text: THREE('Send Leo the deck before Friday.', 'Leo', 'none') });
    const r = rig({ jev: judge({ judge: OVERHEARD, again: { [DECK.text]: 0.9 } }), writer, open: [DECK] });
    const end = new Turn(r.deps, start()).final(SAID);
    await flush();
    writer.finish();
    expect(await end).toEqual({ kind: 'nothing' });
    expect(r.events).toEqual([]);
  });

  it('shows nothing when its first words come before the reading: they wait for it, at most 400 ms', async () => {
    const jev = judge({ judge: OVERHEARD, again: { [DECK.text]: 0.9 } }, 'held');
    const writer = stepped('Send Leo', { ok: true, text: THREE('Send Leo the deck before Friday.', 'Leo', 'none') });
    const r = rig({ jev, writer, open: [DECK] });
    const end = new Turn(r.deps, start()).final(SAID);
    await flush();
    expect(writer.jobs).toHaveLength(1);
    await r.clock.advance(390);
    expect(r.events).toEqual([]);
    jev.let();
    await flush();
    writer.finish();
    expect(await end).toEqual({ kind: 'nothing' });
    await r.clock.advance(1_000);
    expect(r.events).toEqual([]);
  });

  it('asked for by name, it closes his card and shows nothing more', async () => {
    const writer = stepped('Send Leo', { ok: true, text: THREE('Send Leo the deck before Friday.', 'Leo', 'none') });
    const r = rig({ jev: judge({ judge: OVERHEARD, again: { [DECK.text]: 0.9 } }), writer, open: [DECK] });
    const end = new Turn(r.deps, start({ held: true })).final(SAID);
    await flush();
    writer.finish();
    await end;
    expect(kinds(r.events)).toEqual(['catch', 'heard', 'step', 'dismiss']);   // the step: finding Leo, whom the line names
    expect(r.events.at(-1)).toEqual({ t: 'dismiss', why: 'not_for_fidget' });
  });

  it('a reading later than 400 ms after its first words lets them go, as before: one read as said again in time is closed after them', async () => {
    const jev = judge({ judge: OVERHEARD, again: { [DECK.text]: 0.9 } }, 'held');
    const writer = stepped('Send Leo', { ok: true, text: THREE('Send Leo the deck before Friday.', 'Leo', 'none') });
    const r = rig({ jev, writer, open: [DECK] });
    const end = new Turn(r.deps, start()).final(SAID);
    await flush();
    await r.clock.advance(400);
    expect(r.events).toEqual([{ t: 'pledging', said: SAID }, { t: 'words', text: 'Send Leo' }]);
    writer.finish();
    await flush();
    jev.let();
    expect(await end).toEqual({ kind: 'nothing' });
    expect(kinds(r.events)).toEqual(['pledging', 'words', 'words', 'dismiss']);
  });

  it('a reading that fails lets its words go at once, and the promise is kept: a double is better than a promise lost', async () => {
    const writer = stepped('Send Leo', { ok: true, text: THREE('Send Leo the deck before Friday.', 'Leo', 'none') });
    const r = rig({ jev: judge({ judge: OVERHEARD }, 'fails'), writer, open: [DECK] });
    const end = new Turn(r.deps, start()).final(SAID);
    await flush();
    expect(kinds(r.events)).toEqual(['pledging', 'words']);
    writer.finish();
    expect(await end).toEqual({ kind: 'pledge' });
    expect(kinds(r.events)).toEqual(['pledging', 'words', 'words', 'pledge']);
  });
});

describe('a promise while others are open', () => {
  it('read as none of them: its words wait for the reading, then go out, and the rest as they come', async () => {
    const jev = judge({ judge: OVERHEARD, again: { [DECK.text]: 0.05 } }, 'held');
    const writer = stepped('Send Leo', { ok: true, text: THREE('Send Leo the contract by Friday.', 'Leo', 'none') });
    const r = rig({ jev, writer, open: [DECK] });
    const end = new Turn(r.deps, start()).final("And I'll send Leo the contract by Friday too.");
    await flush();
    expect(r.events).toEqual([]);
    jev.let();
    await flush();
    expect(r.events).toEqual([{ t: 'pledging', said: "And I'll send Leo the contract by Friday too." }, { t: 'words', text: 'Send Leo' }]);
    writer.finish();
    expect(await end).toEqual({ kind: 'pledge' });
    expect(kinds(r.events)).toEqual(['pledging', 'words', 'words', 'pledge']);
    expect(r.events.at(-1)).toMatchObject({ pledge: { text: 'Send Leo the contract by Friday.' } });
  });

  it('read as one of them but kept, for another person: its words come whole, right before the promise', async () => {
    const writer = stepped('Send Mia', { ok: true, text: THREE('Send Mia the deck by Friday.', 'Mia', 'none') });
    const r = rig({ jev: judge({ judge: OVERHEARD, again: { [DECK.text]: 0.9 } }), writer, open: [DECK] });
    const end = new Turn(r.deps, start()).final("I'll send Mia the deck by Friday.");
    await flush();
    expect(r.events).toEqual([]);
    writer.finish();
    expect(await end).toEqual({ kind: 'pledge' });
    expect(r.events).toEqual([
      { t: 'pledging', said: "I'll send Mia the deck by Friday." }, { t: 'words', text: 'Send Mia the deck by Friday.' },
      expect.objectContaining({ t: 'pledge', pledge: expect.objectContaining({ text: 'Send Mia the deck by Friday.', person: expect.objectContaining({ chat: 's_mia' }) }) }),
    ]);
  });

  it('a writer that fails while its words wait shows nothing, then or later', async () => {
    const writer = stepped('Send Leo', { ok: false, why: 'failed' });
    const r = rig({ jev: judge({ judge: OVERHEARD, again: { [DECK.text]: 0.9 } }, 'held'), writer, open: [DECK] });
    const end = new Turn(r.deps, start()).final(SAID);
    await flush();
    writer.finish();
    expect(await end).toEqual({ kind: 'nothing' });
    await r.clock.advance(2_000);
    expect(r.events).toEqual([]);
  });

  it('with none open, its words go out as they come, and the judge is not asked', async () => {
    const jev = judge({ judge: OVERHEARD }, 'held');
    const writer = stepped('Send Leo', { ok: true, text: THREE('Send Leo the deck by Friday.', 'Leo', 'none') });
    const r = rig({ jev, writer });
    const end = new Turn(r.deps, start()).final("I'll send Leo the deck by Friday.");
    await flush();
    expect(kinds(r.events)).toEqual(['pledging', 'words']);
    writer.finish();
    expect(await end).toEqual({ kind: 'pledge' });
    expect(jev.againAsked()).toBe(0);
  });
});

describe('a card held back until its writer has begun', () => {
  it('comes up whole at its first words, once, and is his own card from then on: a writer that breaks after them shows the error', async () => {
    const writer: Writer = {
      async write(_job, onWords) {
        onWords('Running ten');
        onWords('Running ten minutes late');
        throw new Error('the stream broke');
      },
    };
    const r = rig({ jev: judge({ judge: { for_fidget: 0.9, verb: 'tell', person: 's_mia' } }), writer });
    expect(await new Turn(r.deps, start()).final("Tell Mia I'm ten minutes late.")).toEqual({ kind: 'nothing' });
    expect(kinds(r.events)).toEqual(['catch', 'heard', 'person', 'words', 'words', 'error']);
    expect(r.events[0]).toEqual({ t: 'catch', kind: 'tell' });
    expect(r.events.at(-1)).toEqual({ t: 'error', kind: 'engine' });
  });
});
