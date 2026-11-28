/// <reference types="node" />
// The script `table`: his voice taught from a recording of him reading the phone page's text, then Monday's lines played with no
// voice tag at all, as a browser's microphone gives them, until Leo is a voice he knows and the table's voice one he holds unnamed;
// and what it needs of the app: a voice taught from a recording, a recording played untagged, a wait for a held voice.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { READ_TEXT } from '@fidget/shared';
import { clipOf, runScript, SCRIPTS, type ScriptHost, type Step } from '../src/script';
import type { Card } from '../src/types';
import { fakeClock } from './fake-clock';

describe('the script table', () => {
  const steps = SCRIPTS.table;
  it('teaches his voice from a recording of the phone page\'s own text, then plays Monday untagged, ending on Leo known and one voice held', () => {
    const page = readFileSync(new URL('../src/phone.ts', import.meta.url), 'utf8');
    expect(page).toContain('const VOICE_READ = READ_TEXT;');
    const read = READ_TEXT;
    const teach = steps[0] as Extract<Step, { teach: string }>;
    expect(teach.teach).toBe('table-wearer-read');
    expect(teach.says?.words).toBe(read);
    const spoken = steps.flatMap((s) => ('speak' in s ? [[s.speak, s.who]] : []));
    expect(spoken).toEqual([['knows-come-in', 'untagged'], ['knows-leo-hi', 'untagged'], ['knows-table-smells', 'untagged'], ['knows-lasagne', 'untagged']]);
    for (const id of ['table-wearer-read', ...spoken.map(([id]) => id!)]) expect(existsSync(new URL(`../../bench/fixtures/${id}.wav`, import.meta.url)), id).toBe(true);
    expect(steps.filter((s) => 'knows' in s || 'held' in s)).toEqual([{ knows: 'Leo' }, { held: 1 }]);
    expect(steps.some((s) => 'until' in s || 'tap' in s)).toBe(false);
    const make = readFileSync(new URL('../../bench/make-fixtures.ts', import.meta.url), 'utf8');
    expect(make).toContain("{ id: 'table-wearer-read', voice: 'wearer', say: READ_TEXT }");
  });

  it('a teach step teaches from its recording; a speak step can be untagged; a held step waits for a voice held unnamed', async () => {
    const clock = fakeClock(0);
    const taught: string[] = [];
    const spoke: [string, string | undefined][] = [];
    let held = 0;
    const host: ScriptHost = {
      say: () => {}, input: () => {}, card: (): Card => ({ k: 'dark' }), settled: () => true,
      speak: async (id, who) => { spoke.push([id, who]); held = 1; },
      teach: async (id) => { taught.push(id); },
      held: () => held,
    };
    const plan: Step[] = [{ teach: 'table-wearer-read' }, { speak: 'knows-leo-hi', who: 'untagged' }, { held: 1 }];
    expect(await runScript(plan, host, clock, () => {})).toBe(true);
    expect(taught).toEqual(['table-wearer-read']);
    expect(spoke).toEqual([['knows-leo-hi', 'untagged']]);
    const bare: ScriptHost = { say: () => {}, input: () => {}, card: (): Card => ({ k: 'dark' }), settled: () => true, speak: async () => {} };
    expect(await runScript([{ teach: 'x' }], bare, clock, () => {})).toBe(false);
  });
});

describe('a voice taught from a recording', () => {
  it('the session is given its first eight seconds at most, as base64, whole samples only', () => {
    expect(atob(clipOf(new Uint8Array(10 * 32_000).fill(3))).length).toBe(8 * 32_000);
    expect(atob(clipOf(new Uint8Array(4001).fill(1))).length).toBe(4000);
    expect(clipOf(new Uint8Array([1, 2, 3, 4]))).toBe(btoa(String.fromCharCode(1, 2, 3, 4)));
  });
});
