/// <reference types="node" />
// The script `knows`: three recorded voices over three days, the clock moved on between them, nothing lit until the question, and
// the answer last; and what it needs of the app: a recording played as another voice, a clock moved on for the server too, and a
// memory that starts from nothing with the voices he knows on.
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ClientMessage, Note } from '@fidget/shared';
import { createMemory } from '../src/memory';
import { runScript, SCRIPTS, untilNext, type ScriptHost, type Step } from '../src/script';
import type { Card } from '../src/types';
import { fakeClock } from './fake-clock';

const ZONE = 'Europe/Helsinki';

describe('the next such day and time', () => {
  it('Friday 27 November 2026, 21:00 in Helsinki: Monday at 19:05 is three days less two hours on; Wednesday 19:20 two days after that', () => {
    const now = Date.parse('2026-11-27T19:00:00Z');
    const monday = now + untilNext(now, ZONE, 'Monday', '19:05');
    expect(new Date(monday).toISOString()).toBe('2026-11-30T17:05:00.000Z');
    const wednesday = monday + untilNext(monday, ZONE, 'Wednesday', '19:20');
    expect(new Date(wednesday).toISOString()).toBe('2026-12-02T17:20:00.000Z');
    const friday = wednesday + untilNext(wednesday, ZONE, 'Friday', '12:30');
    expect(new Date(friday).toISOString()).toBe('2026-12-04T10:30:00.000Z');
  });
  it('the same day later on, or a week on when that time today has passed', () => {
    const now = Date.parse('2026-11-30T10:00:00Z');   // Monday, 12:00 in Helsinki
    expect(untilNext(now, ZONE, 'Monday', '19:05')).toBe(7 * 3_600_000 + 5 * 60_000);
    expect(untilNext(now, ZONE, 'Monday', '11:00')).toBe(7 * 86_400_000 - 3_600_000);
  });
});

describe('the script', () => {
  const steps = SCRIPTS.knows;
  it('plays the three voices from recordings that exist, moves the clock to Monday, Wednesday and Friday, and ends on the answer', () => {
    const spoken = steps.flatMap((s) => ('speak' in s ? [[s.speak, s.who ?? 'self']] : []));
    expect(spoken).toEqual([
      ['knows-come-in', 'self'], ['knows-leo-hi', 'other'], ['knows-table-smells', 'other'], ['knows-lasagne', 'self'],
      ['knows-leo-birthday', 'other'], ['knows-when', 'self'],
    ]);
    for (const [id] of spoken) expect(existsSync(new URL(`../../bench/fixtures/${id}.wav`, import.meta.url)), id).toBe(true);
    expect(steps.flatMap((s) => ('travel' in s ? [s.travel] : []))).toEqual([{ day: 'Monday', time: '19:05' }, { day: 'Wednesday', time: '19:20' }, { day: 'Friday', time: '12:30' }]);
    expect(steps.filter((s) => 'until' in s)).toEqual([{ until: 'answer' }]);
    // Every line before the question must leave the lens dark.
    const question = steps.findIndex((s) => 'speak' in s && s.speak === 'knows-when');
    expect(steps.some((s) => 'hold' in s)).toBe(false);
    expect(steps.slice(0, question).filter((s) => 'speak' in s).length).toBe(5);
    for (let i = 0; i < question; i += 1) if ('speak' in steps[i]) expect('dark' in steps[i + 1], `after step ${i + 1}`).toBe(true);
  });

  it('a speak step passes its voice, and a travel step moves the clock by the time to that day', async () => {
    const clock = fakeClock(Date.parse('2026-11-27T19:00:00Z'));
    const spoke: [string, string | undefined][] = [];
    const moved: number[] = [];
    const host: ScriptHost = {
      say: () => {}, input: () => {}, card: (): Card => ({ k: 'dark' }), settled: () => true,
      speak: async (id, who) => { spoke.push([id, who]); },
      travel: (ms) => { moved.push(ms); },
    };
    const plan: Step[] = [{ travel: { day: 'Monday', time: '19:05' } }, { speak: 'knows-leo-hi', who: 'other' }, { speak: 'knows-come-in' }];
    const logs: string[] = [];
    expect(await runScript(plan, host, clock, (l) => logs.push(l), 'k', ZONE)).toBe(true);
    expect(moved).toEqual([Date.parse('2026-11-30T17:05:00Z') - Date.parse('2026-11-27T19:00:00Z')]);
    expect(spoke).toEqual([['knows-leo-hi', 'other'], ['knows-come-in', undefined]]);
  });

  it('a travel step fails a script whose host cannot move the server\'s clock', async () => {
    const clock = fakeClock(0);
    const host: ScriptHost = { say: () => {}, input: () => {}, card: (): Card => ({ k: 'dark' }), settled: () => true, speak: async () => {} };
    expect(await runScript([{ travel: { day: 'Monday', time: '19:05' } }], host, clock, () => {}, 'k', ZONE)).toBe(false);
  });
});

describe('a memory that starts from nothing', () => {
  const SAMPLE: Note = { id: 'n1', at: '2026-11-25T17:20:00.000Z', about: 'Leo Salminen', mine: false, text: "Leo's birthday is on 14 December." };
  it('forgets the sample notes and turns the voices on when the server first tells the notes; then the voices it is told show', async () => {
    const sent: ClientMessage[] = [];
    const views: unknown[] = [];
    const m = createMemory({ store: { get: async () => '', set: async () => {} }, keeps: false, fresh: true, blank: true, send: (msg) => { sent.push(msg); return true; }, show: (v) => views.push(v) });
    await m.start();
    expect(m.hello().me).toMatch(/^[A-Za-z0-9_-]{24}$/);
    m.event({ t: 'notes', notes: [SAMPLE], on: true });
    expect(sent).toEqual([{ t: 'forget' }, { t: 'prints', on: true }]);
    expect(views.at(-1)).toMatchObject({ notes: [], voices: { on: true } });
    m.event({ t: 'notes', notes: [SAMPLE], on: true });
    expect(sent).toHaveLength(2);
    m.event({ t: 'prints', on: true, known: [{ id: 'v1', name: 'Leo', about: 'Leo Salminen', at: '2026-11-30T17:06:00.000Z' }], heard: [], learned: 'Leo' });
    expect(views.at(-1)).toMatchObject({ voices: { on: true, known: [{ name: 'Leo' }], learned: 'Leo' } });
  });
});
