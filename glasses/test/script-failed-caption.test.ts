// A script that did not play through says so to a host that can show it, besides its line in the log: a step that failed,
// a name no script has, and a server that never got ready.
import { describe, expect, it } from 'vitest';
import { playScripts, runScript, type Caption, type ScriptHost, type ScriptsHost, type Step } from '../src/script';
import type { Card } from '../src/types';
import { fakeClock } from './fake-clock';

const DARK: Card = { k: 'dark' };

function host(more: Partial<ScriptHost> = {}): ScriptHost {
  return { say: () => {}, input: () => {}, card: () => DARK, settled: () => true, speak: async () => {}, ...more };
}

describe('a script that did not play through', () => {
  it('tells the host once, at the step that failed, and stops there', async () => {
    const shown: Caption[] = [];
    const log: string[] = [];
    const plan: Step[] = [{ speak: 'gone' }, { speak: 'never' }];
    const spoke: string[] = [];
    const h = host({ caption: (c) => shown.push(c), speak: async (id) => { spoke.push(id); throw new Error('no fixture'); } });
    expect(await runScript(plan, h, fakeClock(0), (line) => log.push(line), 'k')).toBe(false);
    expect(shown).toEqual([{ failed: true }]);
    expect(spoke).toEqual(['gone']);
    expect(log.some((line) => line.includes('failed'))).toBe(true);
  });

  it('tells it nothing when every step played', async () => {
    const shown: Caption[] = [];
    expect(await runScript([{ speak: 'here' }], host({ caption: (c) => shown.push(c) }), fakeClock(0), () => {}, 'k')).toBe(true);
    expect(shown).toEqual([]);
  });

  it('fails the same on a host that shows nothing', async () => {
    expect(await runScript([{ speak: 'gone' }], host({ speak: async () => { throw new Error('no fixture'); } }), fakeClock(0), () => {}, 'k')).toBe(false);
  });

  it('tells the host of a name no script has', async () => {
    const shown: Caption[] = [];
    const log: string[] = [];
    const h = { ...host({ caption: (c) => shown.push(c) }), ready: () => true, record: () => false, setRecord: () => {} } as ScriptsHost;
    await playScripts(['nosuch'], h, fakeClock(0), (line) => log.push(line), {});
    expect(shown).toEqual([{ failed: true }]);
    expect(log).toEqual(['fidget:script failed nosuch 0', 'fidget:scripts over']);
  });
});
