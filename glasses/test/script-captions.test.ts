/// <reference types="node" />
// A script can say what it plays, for a host that shows it (the browser demo, under the lens): the day it moved the clock to, and
// each recording's words with whose voice it is. And it can wait for what he learned from the talk, instead of a fixed time: until
// he knows a voice by a name, and until he keeps a number of notes, the lens dark all the while.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runScript, SCRIPTS, type Caption, type ScriptHost, type Step } from '../src/script';
import type { Card } from '../src/types';
import { fakeClock } from './fake-clock';

const ZONE = 'Europe/Helsinki';
const DARK: Card = { k: 'dark' };

function host(more: Partial<ScriptHost> = {}): ScriptHost {
  return { say: () => {}, input: () => {}, card: () => DARK, settled: () => true, speak: async () => {}, ...more };
}

describe('what a script says, for a host that can show it', () => {
  const plan: Step[] = [
    { travel: { day: 'Monday', time: '19:05' } },
    { speak: 'knows-leo-hi', who: 'other', says: { who: 'A new voice', words: "Hi, I'm Leo. It's so nice to finally meet you." } },
    { speak: 'knows-come-in' },
  ];

  it('names the day it moves the clock to, and gives a recording\'s words before it plays', async () => {
    const clock = fakeClock(Date.parse('2026-11-27T19:00:00Z'));
    const shown: Caption[] = [];
    const order: string[] = [];
    const h = host({ caption: (c) => { shown.push(c); order.push('caption'); }, speak: async () => { order.push('speak'); }, travel: () => { order.push('travel'); } });
    expect(await runScript(plan, h, clock, () => {}, 'k', ZONE)).toBe(true);
    expect(shown).toEqual([{ when: 'Monday, 19:05' }, { who: 'A new voice', words: "Hi, I'm Leo. It's so nice to finally meet you." }]);
    expect(order).toEqual(['travel', 'caption', 'caption', 'speak', 'speak']);
  });

  it('plays the same on a host that shows nothing', async () => {
    const spoke: string[] = [];
    const h = host({ speak: async (id) => { spoke.push(id); }, travel: () => {} });
    expect(await runScript(plan, h, fakeClock(Date.parse('2026-11-27T19:00:00Z')), () => {}, 'k', ZONE)).toBe(true);
    expect(spoke).toEqual(['knows-leo-hi', 'knows-come-in']);
  });
});

describe('waiting for what he learned', () => {
  it('knows: goes on once he knows a voice by that name', async () => {
    const clock = fakeClock(0);
    let names: string[] = [];
    const run = runScript([{ knows: 'Leo' }], host({ voices: () => names }), clock, () => {}, 'k');
    clock.advance(5_000);
    names = ['Mia'];
    clock.advance(5_000);
    names = ['Mia', 'Leo'];
    clock.advance(200);
    expect(await run).toBe(true);
    expect(clock.now()).toBeLessThan(11_000);
  });

  it('knows: fails when he does not come to know it in time', async () => {
    const clock = fakeClock(0);
    const logs: string[] = [];
    const run = runScript([{ knows: 'Leo', ms: 8_000 }], host({ voices: () => [] }), clock, (l) => logs.push(l), 'k');
    clock.advance(9_000);
    expect(await run).toBe(false);
    expect(logs.at(-1)).toBe('fidget:script failed k 1');
  });

  it('knows: fails the moment the lens lights, since learning a voice lights nothing', async () => {
    const clock = fakeClock(0);
    let card: Card = DARK;
    const run = runScript([{ knows: 'Leo' }], host({ voices: () => [], card: () => card }), clock, () => {}, 'k');
    clock.advance(1_000);
    card = { k: 'answer', person: null, text: 'x', source: null, done: true };
    clock.advance(200);
    expect(await run).toBe(false);
  });

  it('knows and noted: fail on a host that cannot tell what he learned', async () => {
    expect(await runScript([{ knows: 'Leo' }], host(), fakeClock(0), () => {}, 'k')).toBe(false);
    expect(await runScript([{ noted: 1 }], host(), fakeClock(0), () => {}, 'k')).toBe(false);
  });

  it('noted: goes on once he keeps that many notes', async () => {
    const clock = fakeClock(0);
    let kept = 0;
    const run = runScript([{ noted: 1 }], host({ notes: () => kept }), clock, () => {}, 'k');
    clock.advance(12_000);
    kept = 1;
    clock.advance(200);
    expect(await run).toBe(true);
  });
});

describe('the script knows', () => {
  const steps = SCRIPTS.knows;

  it('gives every recording the words that recording says, and whose voice it is as someone watching can tell', () => {
    const fixtures = readFileSync(new URL('../../bench/make-fixtures.ts', import.meta.url), 'utf8').split('\n');
    const speaks = steps.flatMap((s) => ('speak' in s ? [s] : []));
    for (const s of speaks) {
      const line = fixtures.find((l) => l.includes(`'${s.speak}'`)) ?? '';
      expect(s.says, s.speak).toBeDefined();
      expect(line, s.speak).toContain(s.says!.words);
    }
    // Leo's name is never given for his voice: on Wednesday it is the voice from Monday, which is all a person there would know.
    expect(speaks.map((s) => s.says!.who)).toEqual(['You', 'A new voice', 'Another new voice', 'You', 'The voice from Monday', 'You']);
  });

  it('waits until he knows Leo\'s voice before Wednesday\'s line, and until the note is kept before the question', () => {
    const at = (is: (s: Step) => boolean): number => steps.findIndex(is);
    const wednesday = at((s) => 'travel' in s && s.travel.day === 'Wednesday');
    const knows = at((s) => 'knows' in s);
    const birthday = at((s) => 'speak' in s && s.speak === 'knows-leo-birthday');
    const friday = at((s) => 'travel' in s && s.travel.day === 'Friday');
    const noted = at((s) => 'noted' in s);
    const question = at((s) => 'speak' in s && s.speak === 'knows-when');
    expect([wednesday, knows, birthday, friday, noted, question].every((i) => i >= 0)).toBe(true);
    expect(wednesday < knows && knows < birthday && birthday < friday && friday < noted && noted < question).toBe(true);
    expect(steps[knows]).toEqual({ knows: 'Leo' });
    expect(steps[noted]).toEqual({ noted: 1 });
  });
});
