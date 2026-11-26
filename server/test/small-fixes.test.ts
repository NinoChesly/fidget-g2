// The writer requests one session may start: the bound the hosted server is configured with, and a session on the wearer's
// own key that passes it, which is renewed and never told that the sample inbox is resting. And the sample's words: Sophia's
// dinner booking gives its hour as a time of day, never a number that could be the people at the table. And a reply left to
// him right after the wearer said something: that line reaches the reply's writer, which passes it on first unless it was
// plainly not meant for them. And when a time is: every writer that says when gives a time today with no day.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Session } from '../src/engine/session';
import { Turn, type Around, type TurnDeps } from '../src/engine/turn';
import { createSampleInbox } from '../src/inbox/sample';
import type { AnthropicLike, StreamLike } from '../src/writer/claude';
import { systemFor } from '../src/writer/prompts';
import { NAMES, NOW, ZONE, fakeClock, flush, jevFetch, recorder, recordingInbox, scriptedJev, scriptedWriter, type JevScript } from './fakes';

const SERVER = join(import.meta.dirname, '..');
const STT = { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 } as const;
const HELLO = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [] };
const ACCOUNT = { ...HELLO, mode: 'account', cheslyKey: 'ck_live_0123456789abcdef0123' };
const WORLD: JevScript['judge'] = { for_fidget: 0.2, verb: 'ask', person: 'none', about: 'world' };
const say = (text: string) => JSON.stringify({ t: 'say', text });

/** The bound wrangler.jsonc gives the hosted server (it holds whole-line comments only). */
function configuredBound(): number {
  const config = JSON.parse(readFileSync(join(SERVER, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, '')) as { vars: Record<string, string> };
  return Number(config.vars.CLAUDE_STREAMS_PER_SESSION);
}

/** A writer whose every request writes the same short answer; calls: how many requests went out. */
function answering(): AnthropicLike & { calls: number } {
  const writer = {
    calls: 0,
    beta: {
      messages: {
        stream(): StreamLike {
          writer.calls += 1;
          return {
            async *[Symbol.asyncIterator]() {
              yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'About 330 metres tall.' } };
            },
            finalMessage: async () => ({ stop_reason: 'end_turn' }),
          };
        },
      },
    },
  };
  return writer;
}

async function session(hello: Record<string, unknown>, streamsMax: number) {
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const anthropic = answering();
  let n = 0;
  const s = new Session({
    anthropic, jevKey: 'jk_test', fetch: jevFetch({ judge: WORLD }), emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 1_000_000, hedgeMs: 60_000, jevAllowed: async () => true, claudeAllowed: async () => true, streamsMax,
    makeInbox: () => recordingInbox(clock.now),
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: STT,
  });
  await s.onText(JSON.stringify(hello));
  return { s, events, anthropic };
}

const kinds = (events: ServerEvent[], t: ServerEvent['t']) => events.filter((e) => e.t === t);

describe('the writer requests one session may start', () => {
  it('are 1,000: wrangler.jsonc configures it, and the session object falls back on the same', () => {
    expect(configuredBound()).toBe(1000);
    expect(readFileSync(join(SERVER, 'src/session-do.ts'), 'utf8')).toContain('numberVar(env.CLAUDE_STREAMS_PER_SESSION, 1000)');
  });

  it('on the wearer\'s own key, a session goes past them with every question answered, asks to be renewed, and never says the sample inbox is resting', async () => {
    const bound = configuredBound();
    const { s, events, anthropic } = await session(ACCOUNT, bound);
    for (let i = 1; i <= bound; i += 1) await s.onText(say(`How tall is tower ${i}?`));
    expect(anthropic.calls).toBe(bound);
    expect(kinds(events, 'renew')).toEqual([]);
    await s.onText(say('How tall is the last tower?'));
    await flush();
    expect(anthropic.calls).toBe(bound + 1);
    expect(kinds(events, 'answer')).toHaveLength(bound + 1);
    expect(kinds(events, 'error')).toEqual([]);
    expect(kinds(events, 'renew')).toHaveLength(1);
    expect(events.findIndex((e) => e.t === 'renew')).toBeGreaterThan(events.findLastIndex((e) => e.t === 'answer'));
  });

  it('on the sample inbox, the one past them is never sent, and the session ends as the sample inbox resting', async () => {
    const bound = configuredBound();
    const { s, events, anthropic } = await session(HELLO, bound);
    for (let i = 1; i <= bound; i += 1) await s.onText(say(`How tall is tower ${i}?`));
    expect(kinds(events, 'error')).toEqual([]);
    await s.onText(say('How tall is the last tower?'));
    await flush();
    expect(anthropic.calls).toBe(bound);
    expect(kinds(events, 'answer')).toHaveLength(bound);
    expect(kinds(events, 'error')).toEqual([{ t: 'error', kind: 'off' }]);
  });
});

describe("Sophia's dinner", () => {
  it("is booked as a table for eight o'clock: the hour reads as the time, and no message says booked for eight alone", async () => {
    const inbox = createSampleInbox(() => NOW, { zone: 'Europe/Helsinki' });
    const sophia = (await inbox.recent(10)).find((p) => p.chat === 's_sophia');
    const texts = (await inbox.messages('s_sophia', 100)).map((m) => m.text);
    expect(sophia?.name).toBe('Sophia Lind');
    expect(texts).toContain("Dinner on Friday is at the little Thai place by the market, I booked a table for eight o'clock");
    expect(texts.filter((t) => /booked for eight/i.test(t))).toEqual([]);
  });
});

describe('a reply left to him right after the wearer said something', () => {
  const BEHIND = 'Running a few minutes behind, start without me.';

  it('reaches the reply\'s writer with that line, in the wearer\'s voice', async () => {
    const { emit } = recorder();
    const writer = scriptedWriter({ words: [`${BEHIND} Yes, Sunday at six, at Leo's place.`], steps: [{ head: ['answers', '13'] }] });
    const said = { who: 'self' as const, text: BEHIND, at: NOW.getTime() - 2_500 };
    const around = (): Around => ({ talk: [said], talk90: [said], shows: 'nothing', spokeAgoMs: 2_500, hushed: false, busy: false, before: null, incoming: null });
    const deps: TurnDeps = {
      inbox: recordingInbox(() => NOW), jev: scriptedJev({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_jonas', open_reply: 0.95 } }),
      writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => 'd1',
    };
    await new Turn(deps, { held: false, lens: null, around }).final('Write Jonas an answer.');
    expect(writer.jobs[0]).toMatchObject({ kind: 'reply', to: 'Jonas Berg', said: 'Write Jonas an answer.', talk: [{ who: 'wearer', text: BEHIND }] });
  });

  it('is told to pass it on first, even when the chat shows nothing it is about, unless it was plainly not meant for them', () => {
    const s = systemFor('reply');
    expect(s).toContain('What the wearer said in the talk just before asking you to reply is most often what they want them to hear, even when the chat shows nothing it is about: pass it on first, in their words, then answer what is still open.');
    expect(s).toContain('Leave it out only when it was plainly not for them: about someone else or their plans, as in: How many people is Kim\'s table for?, said to someone there with the wearer, as in: Could you pass the salt?, or a remark on what is around them.');
    expect(s).not.toContain('When the wearer said something in the talk just before asking that is for them');
  });
});

describe('when a time is, in every writer that says it', () => {
  const TODAY = 'A time today goes with no day, only its time, as in: At 18:30, also when the message called it tomorrow the day before; but a weekday or a date that the message itself gives stays as it gives it, even when it is today.';
  const OTHER = 'Any other day is said as it is from now, as in: Tomorrow at 18:30. Or: Yesterday at 18:30. A time that has already passed is said as when it was.';

  it('an answer about one chat, a message to send and a reply give a time today with no day, any other day from now, and keep a weekday', () => {
    for (const kind of ['ask', 'tell', 'reply'] as const) {
      const s = systemFor(kind);
      expect(s).toContain(TODAY);
      expect(s).toContain(OTHER);
      expect(s).not.toContain('Say a today, tonight or tomorrow as it is from now');
    }
  });

  it('the summary and the inbox, which say when an older plan is, give a time today with no day too', () => {
    for (const kind of ['summary', 'inbox'] as const) {
      expect(systemFor(kind)).toContain('Mention an older plan only while it is still ahead, and say when it is. A time today goes with no day.');
    }
  });

  it('the promises writer says a promise due today by its hour or its part of the day alone, and any other day from now', () => {
    const s = systemFor('promises');
    expect(s).toContain('A time today goes with no day: a promise due today is said by its hour or its part of the day alone, as in: By 18:30. Or: By the end of the day. Any other day is said as it is from now, as in: Tomorrow at 18:30.');
    // a promise with no hour still gets its day and its part of the day
    expect(s).toContain('With no hour, say the day, and the part of the day when it has one, as in: tonight, this afternoon, by the end of the day.');
    expect(s.indexOf('A time today goes with no day')).toBeGreaterThan(s.indexOf('With no hour, say the day'));
  });

  it('the writers that say no time of a message are not told it', () => {
    for (const kind of ['gist', 'chat', 'whisper', 'nudge', 'confirm'] as const) expect(systemFor(kind)).not.toContain('A time today goes with no day');
  });
});
