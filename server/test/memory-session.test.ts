// A session and the wearer's memory: who he is, his notes on the phone, the passes that write them, the search beside a line's judge.
import { describe, expect, it } from 'vitest';
import type { Note, ServerEvent } from '@fidget/shared';
import { NOTE_EVERY_MS, NOTE_PAUSE_MS, RECALL_WAIT_MS } from '../src/engine/session';
import { keyId, type Memory } from '../src/memory/memory';
import type { Heard, PassContext } from '../src/memory/notes';
import { fakeAnthropic, flush, type JevScript } from './fakes';
import { rig } from './session-rig';

const ME = 'AbCdEfGhIjKlMnOpQrStUv12';
const hello = (over: Record<string, unknown> = {}) => JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [], arrived: true, me: ME, ...over });
const LEO: Note = { id: 'n1', at: '2026-11-24T12:00:00.000Z', about: 'Leo Salminen', mine: false, text: "Leo's birthday is on Saturday." };

function fakeMemory(o: { notes?: Note[]; on?: boolean; name?: string | null; writes?: Note[][]; recall?: Note[] | 'hangs'; fails?: boolean } = {}) {
  const log: { seeds: string[]; ids: string[]; passes: { lines: Heard[]; ctx: PassContext }[]; recalls: { line: string; names: string[] }[]; forgot: (string | undefined)[]; on: boolean[]; names: string[] } = { seeds: [], ids: [], passes: [], recalls: [], forgot: [], on: [], names: [] };
  const writes = [...(o.writes ?? [])];
  const open = (id: string): Memory => {
    log.ids.push(id);
    return {
      seed: async (zone) => { log.seeds.push(zone); },
      state: async () => {
        if (o.fails) throw new Error('down');
        return { notes: o.notes ?? [], on: o.on ?? true, name: o.name ?? null };
      },
      note: async (lines, ctx) => { log.passes.push({ lines, ctx }); return writes.shift() ?? []; },
      recall: (line, names) => {
        log.recalls.push({ line, names });
        return o.recall === 'hangs' ? new Promise<Note[]>(() => {}) : Promise.resolve(o.recall ?? []);
      },
      about: async () => o.notes ?? [],
      forget: async (id) => { log.forgot.push(id); },
      remember: async (on) => { log.on.push(on); },
      rename: async (name) => { log.names.push(name); },
    };
  };
  return { open, log };
}

async function start(o: Parameters<typeof fakeMemory>[0] & { hello?: string; withMemory?: boolean } = {}) {
  const m = fakeMemory(o);
  const kept: Promise<unknown>[] = [];
  const r = await rig({
    anthropic: fakeAnthropic([{ words: ['Sure.'] }]), hello: o.hello ?? hello(),
    jev: { judge: { for_fidget: 0.1, verb: 'none', person: 'none' } },
    deps: { ...(o.withMemory === false ? {} : { memory: m.open }), keepAlive: (w) => { kept.push(w); } },
  });
  await flush();
  return { ...r, ...m, kept, say: (text: string, who?: 'self' | 'other') => r.session.onText(JSON.stringify(who ? { t: 'say', text, heard: true, who } : { t: 'say', text })) };
}

const kinds = (events: ServerEvent[]) => events.map((e) => e.t);

describe('who the wearer is', () => {
  it('the hello\'s secret id opens his memory, and his notes go to the phone right after ready', async () => {
    const s = await start({ notes: [LEO], name: 'Robin' });
    expect(s.log.ids).toEqual([ME]);
    expect(kinds(s.events).slice(0, 2)).toEqual(['ready', 'notes']);
    expect(s.events[1]).toEqual({ t: 'notes', notes: [LEO], on: true, name: 'Robin' });
  });

  it('on an account the key gives the id, the same on every device, and never the key itself', async () => {
    const key = 'ck_live_abcdefghijklmnopqrstu';
    const s = await start({ hello: hello({ mode: 'account', cheslyKey: key }) });
    expect(s.log.ids).toEqual([await keyId(key)]);
    expect(s.log.ids[0]).toMatch(/^[0-9a-f]{64}$/);
    expect(s.log.ids[0]).not.toContain(key);
  });

  it('with no id, or no memory, or one that does not answer: no notes event and nothing noted', async () => {
    for (const s of [await start({ hello: hello({ me: undefined }) }), await start({ withMemory: false }), await start({ fails: true })]) {
      expect(kinds(s.events)).not.toContain('notes');
      await s.say("Leo's birthday is on Saturday.");
      await s.clock.advance(NOTE_PAUSE_MS);
      expect(s.log.passes).toEqual([]);
    }
  });

  it('on the sample inbox the memory is asked to seed the sample notes first, in the wearer\'s zone; never on an account', async () => {
    const sample = await start();
    expect(sample.log.seeds).toEqual(['Europe/Helsinki']);
    const account = await start({ hello: hello({ mode: 'account', cheslyKey: 'ck_live_abcdefghijklmnopqrstu' }) });
    expect(account.log.seeds).toEqual([]);
    expect(kinds(account.events)).toContain('notes');
  });

  it('the hello\'s name is the wearer\'s, and kept with his notes when it is new; the phone may change it', async () => {
    const s = await start({ hello: hello({ name: 'Robin' }), name: 'N' });
    expect(s.log.names).toEqual(['Robin']);
    await s.session.onText('{"t":"name","name":"Robin K"}');
    expect(s.log.names).toEqual(['Robin', 'Robin K']);
    await s.say('Leo is moving to Tampere.');
    await s.clock.advance(NOTE_PAUSE_MS);
    expect(s.log.passes[0].ctx.name).toBe('Robin K');
  });
});

describe('the passes that write notes', () => {
  it('after a pause, the lines heard and typed since the last, in both voices, go to the memory; each new note goes to the phone', async () => {
    const note: Note = { id: 'n2', at: '2026-11-24T16:00:01.000Z', about: 'Leo Salminen', mine: false, text: 'Leo is moving to Tampere.' };
    const s = await start({ writes: [[note]] });
    await s.say('Leo is moving to Tampere.', 'other');
    await s.say('Since when?');
    await s.clock.advance(NOTE_PAUSE_MS - 1);
    expect(s.log.passes).toEqual([]);
    await s.clock.advance(1);
    expect(s.log.passes).toHaveLength(1);
    expect(s.log.passes[0].lines.map((l) => [l.who, l.text])).toEqual([['other', 'Leo is moving to Tampere.'], ['self', 'Since when?']]);
    expect(s.log.passes[0].ctx).toMatchObject({ people: expect.arrayContaining(['Leo Salminen']), zone: 'Europe/Helsinki' });
    expect(s.events.at(-1)).toEqual({ t: 'noted', note });
  });

  it('a line that was a request to him is no note: a message written, a question answered from the messages', async () => {
    const s = await start({ notes: [LEO] });
    s.script.judge = { for_fidget: 0.97, verb: 'tell', person: 's_mia' };
    await s.say("Tell Mia I'm ten minutes late.");
    s.script.judge = { for_fidget: 0.98, verb: 'ask', person: 's_jonas' };
    s.script.scan = { 'Meet by the station clock at 17:40': 0.95 };
    await s.say('Where did Jonas say to meet?');
    s.script.judge = { for_fidget: 0.1, verb: 'none', person: 'none' };
    await s.say('Jonas moved to Turku last week.', 'other');
    await s.clock.advance(NOTE_PAUSE_MS);
    expect(s.log.passes).toHaveLength(1);
    expect(s.log.passes[0].lines.map((l) => l.text)).toEqual(['Jonas moved to Turku last week.']);
  });

  it(`while the talk goes on, a pass at least every ${NOTE_EVERY_MS / 1000} s`, async () => {
    const s = await start();
    for (let i = 0; i < 8; i += 1) {
      await s.say(`Line number ${i} of the talk.`);
      await s.clock.advance(10_000);
    }
    expect(s.log.passes.length).toBeGreaterThanOrEqual(1);
    expect(s.log.passes[0].lines.length).toBeLessThanOrEqual(7);
  });

  it('off the record nothing is noted, and what was held goes unread', async () => {
    const s = await start();
    await s.say('Leo is moving to Tampere.');
    await s.session.onText('{"t":"record","off":true}');
    await s.clock.advance(NOTE_PAUSE_MS);
    await s.session.onText('{"t":"record","off":false}');
    await s.clock.advance(NOTE_PAUSE_MS);
    expect(s.log.passes).toEqual([]);
  });

  it('with notes turned off nothing is noted; the switch and forgetting go to the memory', async () => {
    const s = await start({ on: false });
    await s.say('Leo is moving to Tampere.');
    await s.clock.advance(NOTE_PAUSE_MS);
    expect(s.log.passes).toEqual([]);
    await s.session.onText('{"t":"remember","on":true}');
    await s.say('Leo is moving to Tampere.');
    await s.clock.advance(NOTE_PAUSE_MS);
    expect(s.log.passes).toHaveLength(1);
    await s.session.onText('{"t":"forget","id":"n1"}');
    await s.session.onText('{"t":"forget"}');
    await s.session.onText('{"t":"remember","on":false}');
    expect(s.log.forgot).toEqual(['n1', undefined]);
    expect(s.log.on).toEqual([true, false]);
  });

  it('when the session closes, the lines held go in one last pass that the object is kept alive for', async () => {
    const s = await start();
    await s.say('Leo is moving to Tampere.');
    s.session.close();
    expect(s.log.passes).toHaveLength(1);
    expect(s.kept).toHaveLength(1);
  });
});

describe('the search beside a line\'s judge', () => {
  it('runs for a line only when there are notes, with the names the line says', async () => {
    const none = await start();
    await none.say("When is Leo's birthday?");
    expect(none.log.recalls).toEqual([]);
    const s = await start({ notes: [LEO], recall: [LEO] });
    await s.say("When is Leo's birthday?");
    expect(s.log.recalls).toEqual([{ line: "When is Leo's birthday?", names: ['Leo Salminen'] }]);
  });

  it(`a writer waits for a search ${RECALL_WAIT_MS} ms at most from when it asks, then writes with no notes`, async () => {
    const s = await start({ notes: [LEO], recall: 'hangs' });
    s.script.judge = { for_fidget: 0.97, verb: 'tell', person: 's_mia' };
    const line = s.say("Tell Mia I'm ten minutes late.");
    await flush();
    expect(s.events.some((e) => e.t === 'draft')).toBe(false);
    await s.clock.advance(RECALL_WAIT_MS);
    await line;
    expect(s.log.recalls).toHaveLength(1);
    expect(s.events.some((e) => e.t === 'draft')).toBe(true);
  });
});

describe('a session whose wearer has no notes', () => {
  it('asks the writer exactly what a session with no memory asks, and says exactly the same to the lens', async () => {
    const lines = ["Tell Mia I'm ten minutes late.", 'Where did Jonas say to meet?', 'How far away is the moon?'];
    const judges: NonNullable<JevScript['judge']>[] = [
      { for_fidget: 0.97, verb: 'tell', person: 's_mia' },
      { for_fidget: 0.98, verb: 'ask', person: 's_jonas' },
      { for_fidget: 0.95, verb: 'ask', person: 'none', about: 'world', answerable: 0.95 },
    ];
    const play = async (withMemory: boolean) => {
      const m = fakeMemory();
      const anthropic = fakeAnthropic([{ words: ['Running ten minutes late, sorry!'] }, { words: ['By the station clock.'] }, { words: ['About 384,400 km.'] }]);
      const r = await rig({
        anthropic, hello: hello(withMemory ? {} : { me: undefined }), jev: { judge: judges[0], scan: { 'Meet by the station clock at 17:40': 0.95 } },
        deps: withMemory ? { memory: m.open } : {},
      });
      for (let i = 0; i < lines.length; i += 1) {
        r.script.judge = judges[i];
        await r.session.onText(JSON.stringify({ t: 'say', text: lines[i] }));
        await r.clock.advance(70_000);
      }
      return { calls: anthropic.calls, events: r.events.filter((e) => e.t !== 'notes'), passes: m.log.passes.length };
    };
    const without = await play(false);
    const withNone = await play(true);
    expect(withNone.calls.length).toBeGreaterThanOrEqual(3);
    expect(withNone.calls).toEqual(without.calls);
    expect(withNone.events).toEqual(without.events);
    expect(withNone.passes).toBeGreaterThan(0);   // the lines were still noted, beside everything else
  });
});
