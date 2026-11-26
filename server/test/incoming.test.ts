// Messages that come to the wearer: who is picked, the sample inbox that is alive, the live stream of a real account,
// a new message that never interrupts, and a tap on a dark lens that asks who is waiting.

import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import {
  NOW, fakeAnthropic, fakeClock, flush, jevFetch, recorder, recordingInbox, settle, type InboxScript, type JevScript,
} from './fakes';
import { said, sse, streamFetch } from './fake-stream';

type Line = { words: string[]; hold?: boolean };
type Options = JevScript & { lines?: Line[]; hello?: Record<string, unknown>; chesly?: typeof fetch; inbox?: InboxScript; sent?: string[] };

const HELLO = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki' };
const KEY = 'ck_live_0123456789abcdef0123';
const say = (text: string) => JSON.stringify({ t: 'say', text });
const of = <T extends ServerEvent['t']>(events: ServerEvent[], t: T) => events.flatMap((e) => (e.t === t ? [e as Extract<ServerEvent, { t: T }>] : []));
const judgeCalls = (f: ReturnType<typeof jevFetch>) => f.jevCalls.filter((c) => 'verb' in c.questions);

async function rig(given: Options = {}) {
  const script = { ...given };
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const fetch = jevFetch(script, script.chesly);
  const anthropic = fakeAnthropic(script.lines ?? [{ words: ['Running late, sorry!'] }]);
  let n = 0;
  const account = script.hello?.mode === 'account';
  const hellos: { arrived?: boolean }[] = [];
  const inbox = recordingInbox(clock.now, script.inbox);
  for (const [i, chat] of (script.sent ?? []).entries()) await inbox.send(chat, 'Hi', `pre${i}`);   // sent before the session: answered by nobody
  const deps: SessionDeps = {
    anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 1000, hedgeMs: 60_000, jevAllowed: async () => true,
    ...(account ? {} : { makeInbox: (h: { arrived?: boolean }) => (hellos.push(h), inbox) }),
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test',
    stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
  };
  const session = new Session(deps);
  await session.onText(JSON.stringify({ ...HELLO, ...script.hello }));
  return { session, events, clock, fetch, anthropic, script, hellos };
}

const MIA = { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', others: 0 };
const ARRIVAL = 'I got us the table by the window.';

describe('who is picked', () => {
  it('sends the recent direct chats after ready, with everyone picked until the wearer picks', async () => {
    const s = await rig();
    expect(s.events.map((e) => e.t)).toEqual(['ready', 'chats']);
    const [chats] = of(s.events, 'chats');
    expect(chats.picked).toBe('all');
    expect(chats.people.map((p) => p.chat)).toEqual(['s_mia', 's_anna', 's_jonas', 's_sophia', 's_leo', 's_sofia']);
    expect(chats.people[0]).toEqual(MIA);
  });

  it('takes who the client picked, on hello and after', async () => {
    const s = await rig({ hello: { picked: 'all' } });
    expect(of(s.events, 'chats')[0].picked).toBe('all');
    await s.session.onText(JSON.stringify({ t: 'people', picked: ['s_leo'] }));
    expect(s.events.at(-1)).toMatchObject({ t: 'chats', picked: ['s_leo'] });
    expect(of(s.events, 'chats')).toHaveLength(2);
  });
});

describe('the sample inbox, alive', () => {
  it('brings Mia twenty seconds after ready, once, and puts her on the lens for a spoken answer', async () => {
    const s = await rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 'none' } });
    await s.clock.advance(19_999);
    expect(of(s.events, 'incoming')).toEqual([]);
    await s.clock.advance(1);
    expect(s.events.at(-1)).toEqual({
      t: 'incoming', person: MIA, gist: null,
      message: { from: 'Mia Korhonen', mine: false, at: new Date(NOW.getTime() + 20_000).toISOString(), text: ARRIVAL },
    });
    await s.clock.advance(600_000);
    expect(of(s.events, 'incoming')).toHaveLength(1);

    const fresh = await rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 'none' } });
    await fresh.clock.advance(25_000);
    await fresh.session.onText(say('Tell her I am on my way'));
    expect(judgeCalls(fresh.fetch)[0].state.lens).toBe('A card about «Mia Korhonen» is on the lens.');
    expect(of(fresh.events, 'draft')[0].person).toMatchObject({ chat: 's_mia' });
  });

  it('brings nobody who is not picked', async () => {
    const s = await rig({ hello: { picked: ['s_anna'] } });
    await s.clock.advance(60_000);
    expect(of(s.events, 'incoming')).toEqual([]);
    const nobody = await rig({ hello: { picked: [] } });
    await nobody.clock.advance(60_000);
    expect(of(nobody.events, 'incoming')).toEqual([]);
  });

  it('has the person answer a send five seconds later, as incoming', async () => {
    const s = await rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_anna' } });
    await s.clock.advance(20_000);
    await s.session.onText(say('Tell Anna I will be there at six'));
    await s.session.onText(JSON.stringify({ t: 'send', draft: of(s.events, 'draft')[0].id }));
    expect(s.events.at(-1)).toMatchObject({ t: 'sent' });
    await s.clock.advance(4_999);
    expect(s.events.at(-1)).toMatchObject({ t: 'sent' });
    await s.clock.advance(1);
    expect(s.events.at(-1)).toMatchObject({ t: 'incoming', person: { chat: 's_anna' }, message: { text: "Perfect, see you at six. I'll bring your charger back tomorrow.", mine: false }, gist: null });
  });
});

describe('the lens person, and the sample arrival, across a keep and a new socket', () => {
  it('keeps the sender on the lens for as long as the wearer keeps the card', async () => {
    const s = await rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 'none' } });
    await s.clock.advance(20_000);
    await s.clock.advance(17_000);
    await s.session.onText('{"t":"keep"}');
    await s.clock.advance(14_000);
    await s.session.onText(say('Tell her I will be there'));
    expect(judgeCalls(s.fetch)[0].state.lens).toBe('A card about «Mia Korhonen» is on the lens.');
  });

  it('forgets the sender 30 s after the card with no keep', async () => {
    const s = await rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 'none' } });
    await s.clock.advance(20_000);
    await s.clock.advance(31_000);
    await s.session.onText(say('Tell her I will be there'));
    expect(judgeCalls(s.fetch)[0].state.lens ?? '').not.toContain('Mia');
  });

  it('tells the inbox when the sample\'s first new message has already come to this lens', async () => {
    expect((await rig({ hello: { arrived: true } })).hellos).toEqual([{ mode: 'sample', arrived: true }]);
    expect((await rig()).hellos).toEqual([{ mode: 'sample' }]);
  });
});

describe('a bare answer to a new message on the lens', () => {
  const NONE = { for_fidget: 0.1, verb: 'none' as const, person: 'none' };
  const heard = (text: string, who: 'self' | 'other' = 'self') => JSON.stringify({ t: 'say', text, heard: true, who });
  const lit = (events: ServerEvent[]) => events.filter((e) => ['catch', 'heard', 'person', 'words', 'draft', 'answer', 'notfound', 'whisper'].includes(e.t));

  for (const line of ['On my way, see you in ten!', 'Yes, ten minutes.', 'Sounds good, see you there.']) {
    it(`makes "${line}", overheard or typed, a draft to her, with her message in front of the judge`, async () => {
      for (const send of [heard, say]) {
        const s = await rig({ judge: { ...NONE, replies: 0.9 }, lines: [{ words: [line] }] });
        await s.clock.advance(20_000);
        await s.session.onText(send(line));
        const replies = judgeCalls(s.fetch)[0].questions.replies;
        expect(replies.instructions).toContain(`«${ARRIVAL}»`);
        expect(replies.instructions).toContain('«Mia Korhonen»');
        expect(of(s.events, 'draft')).toEqual([expect.objectContaining({ person: MIA, text: line })]);
      }
    });
  }

  for (const line of ['I finally booked the flights for March.', 'Did you see that?']) {
    it(`leaves "${line}" dark: a remark is no answer to her`, async () => {
      const s = await rig({ judge: { ...NONE, replies: 0.1 }, lines: [{ words: ['Skip.'] }] });
      await s.clock.advance(20_000);
      const before = s.events.length;
      await s.session.onText(heard(line));
      await flush();
      expect(judgeCalls(s.fetch)[0].questions.replies).toBeDefined();
      expect(lit(s.events.slice(before))).toEqual([]);
    });
  }

  it('asks it only while her card is up, kept by the wearer, and only of the wearer\'s voice', async () => {
    const late = await rig({ judge: { ...NONE, replies: 0.9 } });
    await late.clock.advance(20_000 + 10_000);
    await late.session.onText(heard('On my way, see you in ten!'));
    expect(judgeCalls(late.fetch)[0].questions.replies).toBeUndefined();
    expect(of(late.events, 'draft')).toEqual([]);

    const kept = await rig({ judge: { ...NONE, replies: 0.9 }, lines: [{ words: ['On my way, see you in ten!'] }] });
    await kept.clock.advance(20_000 + 7_000);
    await kept.session.onText('{"t":"keep"}');
    await kept.clock.advance(8_000);
    await kept.session.onText(heard('On my way, see you in ten!'));
    expect(of(kept.events, 'draft')).toEqual([expect.objectContaining({ person: MIA })]);

    const friend = await rig({ judge: { ...NONE, replies: 0.9, same_talk: 0.9 } });
    await friend.clock.advance(15_000);
    await friend.session.onText(heard('So, are you coming?'));          // the wearer spoke: the friend is in his talk
    await friend.clock.advance(5_000);
    await friend.session.onText(heard('On my way, see you in ten!', 'other'));
    expect(judgeCalls(friend.fetch).at(-1)!.questions.replies).toBeUndefined();
    expect(of(friend.events, 'draft')).toEqual([]);
  });

  it('asks nothing of her once the wearer swiped her card away', async () => {
    const s = await rig({ judge: { ...NONE, replies: 0.9 }, lines: [{ words: ['Sure, sounds good, see you there.'] }] });
    await s.clock.advance(20_000);
    expect(of(s.events, 'incoming')).toHaveLength(1);
    await s.session.onText('{"t":"closed"}');
    await s.session.onText(heard('Sure, sounds good, see you there.'));
    await flush();
    expect(judgeCalls(s.fetch)[0].questions.replies).toBeUndefined();
    expect(of(s.events, 'draft')).toEqual([]);
    expect(of(s.events, 'dismiss')).toEqual([]);
  });

  it('writes to whoever a tell names, not to her', async () => {
    const s = await rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_anna', replies: 0.7 } });
    await s.clock.advance(20_000);
    await s.session.onText(heard('Tell Anna I will be there at six'));
    expect(of(s.events, 'draft')[0].person).toMatchObject({ chat: 's_anna' });
  });
});

describe('a new message never interrupts', () => {
  it('waits while a draft waits, and comes once it is sent', async () => {
    const s = await rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_jonas' } });
    await s.clock.advance(10_000);
    await s.session.onText(say('Tell Jonas I am on my way'));
    const draft = of(s.events, 'draft')[0];
    await s.clock.advance(15_000);
    expect(of(s.events, 'incoming')).toEqual([]);
    await s.session.onText(JSON.stringify({ t: 'send', draft: draft.id }));
    expect(s.events.slice(-2).map((e) => e.t)).toEqual(['sending', 'sent']);
    await s.clock.advance(2_499);                                        // the sent card stands
    expect(s.events.at(-1)).toMatchObject({ t: 'sent' });
    await s.clock.advance(1);
    expect(s.events.at(-1)).toMatchObject({ t: 'incoming', person: { chat: 's_mia' } });
  });

  it('lets a failed send stand six seconds before a new message comes', async () => {
    const s = await rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_jonas' }, inbox: { deliveries: [{ status: 'failed', certain: true }] } });
    await s.clock.advance(19_000);
    await s.session.onText(say('Tell Jonas I am on my way'));
    await s.clock.advance(1_000);
    await s.session.onText(JSON.stringify({ t: 'send', draft: of(s.events, 'draft')[0].id }));
    expect(s.events.at(-1)).toMatchObject({ t: 'failed', certain: true });
    await s.clock.advance(5_999);
    expect(of(s.events, 'incoming')).toEqual([]);
    await s.clock.advance(1);
    expect(s.events.at(-1)).toMatchObject({ t: 'incoming' });
  });

  it('waits while a hold is on, and comes once the line the hold brought has ended', async () => {
    const s = await rig();
    await s.clock.advance(19_900);
    await s.session.onText('{"t":"hold","on":true}');
    await s.clock.advance(5_000);
    expect(of(s.events, 'incoming')).toEqual([]);
    await s.session.onText('{"t":"hold","on":false}');
    await s.clock.advance(4_999);                                        // its line may still come
    expect(of(s.events, 'incoming')).toEqual([]);
    await s.clock.advance(1);
    expect(s.events.at(-1)).toMatchObject({ t: 'incoming', person: { chat: 's_mia' } });
  });

  it('waits while a spoken line is still coming in, before anything has taken over', async () => {
    const s = await rig();
    await s.clock.advance(19_900);
    await s.session.heard('so anyway', false);
    await s.clock.advance(5_000);
    expect(of(s.events, 'incoming')).toEqual([]);
    await s.session.heard('okay', true);
    await flush();
    expect(s.events.at(-1)).toMatchObject({ t: 'incoming', person: { chat: 's_mia' } });
  });

  it('does not wait for a line in another voice that is still coming in: the talk around the wearer holds nothing back', async () => {
    const s = await rig();
    await s.clock.advance(19_900);
    await s.session.heard('and then the quiz host asked', false, 'other');
    await s.clock.advance(5_000);
    expect(of(s.events, 'incoming')).toHaveLength(1);
    expect(s.events.at(-1)).toMatchObject({ t: 'incoming', person: { chat: 's_mia' } });
  });

  it('waits while the wearer is off the record, and comes once they are back on it', async () => {
    const s = await rig();
    await s.session.onText('{"t":"record","off":true}');
    await s.clock.advance(60_000);
    expect(of(s.events, 'incoming')).toEqual([]);
    await s.session.onText('{"t":"record","off":false}');
    await flush();
    expect(s.events.at(-1)).toMatchObject({ t: 'incoming', person: { chat: 's_mia' } });
  });

  it('waits while a line is worked on, and comes once nothing is going on', async () => {
    const s = await rig({
      judge: { for_fidget: 0.97, verb: 'tell', person: 's_jonas' },
      lines: [{ words: ['On my way.'], hold: true }, { words: ['Running late, sorry!'] }],
    });
    await s.clock.advance(19_000);
    const working = s.session.onText(say('Tell Jonas I am on my way'));
    for (let i = 0; i < 50 && s.anthropic.calls.length === 0; i += 1) await settle();
    await s.clock.advance(1_000);                                        // Mia writes
    expect(of(s.events, 'incoming')).toEqual([]);
    s.anthropic.release();
    await working;
    await flush();
    expect(of(s.events, 'incoming')).toEqual([]);                        // the draft waits now
    await s.session.onText('{"t":"drop"}');
    expect(s.events.at(-1)).toMatchObject({ t: 'dismiss' });
    await s.clock.advance(2_300);                                        // the dropped draft's card stands
    expect(s.events.at(-1)).toMatchObject({ t: 'incoming' });
  });

  it('waits while a send is out', async () => {
    const queued = { status: 'queued', certain: true } as const;
    const s = await rig({
      judge: { for_fidget: 0.97, verb: 'tell', person: 's_jonas' },
      inbox: { deliveries: [queued, queued, queued, queued, { status: 'sent', certain: true }] },
    });
    await s.session.onText(say('Tell Jonas I am on my way'));
    await s.clock.advance(19_000);
    const sending = s.session.onText(JSON.stringify({ t: 'send', draft: of(s.events, 'draft')[0].id }));
    await s.clock.advance(1_500);
    expect(s.events.at(-1)).toMatchObject({ t: 'sending' });
    await s.clock.advance(500);
    await sending;
    expect(s.events.at(-1)).toMatchObject({ t: 'sent' });
    await s.clock.advance(2_500);
    expect(s.events.at(-1)).toMatchObject({ t: 'incoming' });
  });

  it('stops everything when the session closes', async () => {
    const s = await rig();
    await s.clock.advance(10_000);
    s.session.close();
    await s.clock.advance(60_000);
    expect(of(s.events, 'incoming')).toEqual([]);
    expect(s.clock.pending()).toBe(0);
  });
});

// ---- a real account: the live stream ----

const CHATS = [
  { id: 'chat_mia', network: 'telegram', name: 'Mia Korhonen', type: 'dm', last_message_at: '2026-11-24T15:48:00Z', is_archived: false, is_message_request: false, unread_count: 1 },
  { id: 'chat_leo', network: 'discord', name: 'Leo Salminen', type: 'dm', last_message_at: '2026-11-24T12:00:00Z', is_archived: false, is_message_request: false },
  { id: 'chat_grp', network: 'telegram', name: 'Dinner club', type: 'group', last_message_at: '2026-11-24T11:00:00Z', is_archived: false, is_message_request: false },
];
const LONG = 'So the pizzeria called and they can only keep our table until half past six, can you make it by then or should I move it?';

function account() {
  const stream = streamFetch();
  const chesly = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.includes('/v1/events/stream')) return stream.fetch(input, init);
    if (url.includes('/messages?')) return new Response(JSON.stringify({ messages: [] }), { status: 200 });
    if (url.includes('/v1/chats?')) return new Response(JSON.stringify({ chats: CHATS, next_cursor: null }), { status: 200 });
    throw new Error(`unexpected ${url}`);
  }) as typeof fetch;
  return { stream, chesly };
}

describe('a real account', () => {
  it('picks everyone until the phone page narrows it, and lists only direct chats', async () => {
    const { chesly } = account();
    const s = await rig({ chesly, hello: { mode: 'account', cheslyKey: KEY } });
    expect(of(s.events, 'chats')).toEqual([{
      t: 'chats', picked: 'all',
      people: [{ name: 'Mia Korhonen', network: 'telegram', chat: 'chat_mia', others: 0 }, { name: 'Leo Salminen', network: 'discord', chat: 'chat_leo', others: 0 }],
    }]);
  });

  it('brings a new message from a picked chat, with a gist when it is long, and nothing else', async () => {
    const { stream, chesly } = account();
    const s = await rig({ chesly, hello: { mode: 'account', cheslyKey: KEY, picked: ['chat_mia'] }, lines: [{ words: ['Asks if you can make it by half past six.'] }] });
    await flush();
    expect(stream.conns).toHaveLength(1);
    const c = stream.conns[0];
    c.push(sse('evt_1', 'message.received', said({ chat: 'chat_leo', name: 'Leo Salminen', text: 'Not picked' })));
    c.push(sse('evt_2', 'message.received', said({ chat: 'chat_grp', name: 'Dinner club', type: 'group', text: 'A group' })));
    c.push(sse('evt_3', 'message.received', said({ me: true, text: 'Written by the wearer' })));
    c.push(sse('evt_4', 'message.received', said({ id: 'msg_4', text: 'Short and sweet' })));
    await flush();
    expect(of(s.events, 'incoming')).toEqual([{
      t: 'incoming', person: { name: 'Mia Korhonen', network: 'telegram', chat: 'chat_mia', others: 0 }, gist: null,
      message: { from: 'Mia Korhonen', mine: false, at: '2026-11-24T16:00:20.000Z', text: 'Short and sweet' },
    }]);
    // A short message gets no gist; each new message is read for a promise on the side.
    const gists = () => s.anthropic.calls.filter((call) => String(call.system).startsWith('Someone just wrote a long message'));
    expect(gists()).toHaveLength(0);
    expect(s.anthropic.calls).toHaveLength(1);

    await s.clock.advance(8_000);                                        // the first is read
    c.push(sse('evt_5', 'message.received', said({ id: 'msg_5', text: LONG })));
    await flush();
    expect(s.events.at(-1)).toMatchObject({ t: 'incoming', gist: 'Asks if you can make it by half past six.', message: { text: LONG } });
    expect(gists()).toHaveLength(1);
    expect(String((gists()[0].messages as { content: string }[])[0].content)).toContain(LONG);

    await s.session.onText(JSON.stringify({ t: 'people', picked: 'all' }));
    await s.clock.advance(25_000);
    c.push(sse('evt_6', 'message.received', said({ id: 'msg_6', chat: 'chat_leo', name: 'Leo Salminen', text: 'Now picked' })));
    await flush();
    expect(s.events.at(-1)).toMatchObject({ t: 'incoming', person: { chat: 'chat_leo' }, message: { text: 'Now picked' } });
  });

  it('keeps only the newest message of each chat while it waits, in the order they came', async () => {
    const { stream, chesly } = account();
    const s = await rig({ chesly, hello: { mode: 'account', cheslyKey: KEY, picked: 'all' } });
    await s.session.onText('{"t":"hold","on":true}');   // a finger held: nothing new comes until the line it holds is over
    const c = stream.conns[0];
    c.push(sse('evt_1', 'message.received', said({ id: 'msg_1', text: 'One' })));
    c.push(sse('evt_2', 'message.received', said({ id: 'msg_2', chat: 'chat_leo', name: 'Leo Salminen', text: 'Hey' })));
    c.push(sse('evt_3', 'message.received', said({ id: 'msg_3', text: 'Two' })));
    await flush();
    expect(of(s.events, 'incoming')).toEqual([]);
    await s.session.onText('{"t":"hold","on":false}');
    await s.clock.advance(5_000);   // nothing was heard: the hold's line is over once its tail is
    expect(of(s.events, 'incoming').map((e) => e.message.text)).toEqual(['Hey']);
    await s.clock.advance(7_999);                                        // 'Hey' is read for 8 s
    expect(of(s.events, 'incoming').map((e) => e.message.text)).toEqual(['Hey']);
    await s.clock.advance(1);
    expect(of(s.events, 'incoming').map((e) => e.message.text)).toEqual(['Hey', 'Two']);
  });

  it('comes back after a drop, and stops reading when the session closes', async () => {
    const { stream, chesly } = account();
    const s = await rig({ chesly, hello: { mode: 'account', cheslyKey: KEY, picked: 'all' } });
    await flush();
    stream.conns[0].push(sse('evt_1', 'message.received', said({ id: 'msg_1', text: 'One' })));
    stream.conns[0].end();
    await s.clock.advance(3_000);
    expect(stream.conns).toHaveLength(2);
    expect(stream.conns[1].headers['last-event-id']).toBe('evt_1');
    stream.conns[1].push(sse('evt_2', 'message.received', said({ id: 'msg_2', text: 'Two' })));
    await s.clock.advance(5_000);                                        // 'One' is read for 8 s
    expect(of(s.events, 'incoming').map((e) => e.message.text)).toEqual(['One', 'Two']);
    s.session.close();
    await flush();
    expect(stream.conns[1].aborted).toBe(true);
    await s.clock.advance(600_000);
    expect(stream.conns).toHaveLength(2);
    expect(s.clock.pending()).toBe(0);
  });
});

describe('a tap on a dark lens', () => {
  const NOW_ASK = JSON.stringify({ t: 'now' });

  it('asks who is waiting as a question about the whole inbox, with nothing heard, and puts the person named on the lens', async () => {
    const s = await rig({
      lines: [{ words: ['from: 1\nMia asks', 'from: 1\nMia asks if you are on your way; Anna checks six tonight.'] }],
      judge: { for_fidget: 0.97, verb: 'tell', person: 'none' },
    });
    const mark = s.events.length;
    await s.session.onText(NOW_ASK);
    const after = s.events.slice(mark);
    expect(after.map((e) => e.t)).toEqual(['catch', 'step', 'step', 'words', 'words', 'answer']);
    expect(after[0]).toEqual({ t: 'catch', kind: 'ask' });
    expect(after.at(-1)).toMatchObject({ t: 'answer', text: 'Mia asks if you are on your way; Anna checks six tonight.', person: { chat: 's_mia' } });
    expect(String((s.anthropic.calls[0].messages as { content: string }[])[0].content)).toContain('«Who is waiting on me, and what do they want?»');
    expect(s.fetch.jevCalls).toHaveLength(0);
    await s.session.onText(say('Tell her I am on my way'));
    expect(judgeCalls(s.fetch)[0].state.lens).toBe('A card about «Mia Korhonen» is on the lens.');
  });

  it('says so when nobody is waiting, without asking Claude', async () => {
    for (const script of [{ inbox: { empty: true } }, { sent: ['s_mia', 's_anna', 's_sophia', 's_jonas', 's_leo', 's_sofia'] }]) {
      const s = await rig(script);
      const mark = s.events.length;
      await s.session.onText(NOW_ASK);
      expect(s.events.slice(mark)).toEqual([
        { t: 'catch', kind: 'ask' }, { t: 'step', step: 'reading' },
        { t: 'words', text: 'Nobody is waiting on you.' }, { t: 'answer', text: 'Nobody is waiting on you.', person: null, source: null },
      ]);
      expect(s.anthropic.calls).toHaveLength(0);
    }
  });

  it('answers off the record too, since nothing is heard', async () => {
    const s = await rig({ lines: [{ words: ['Mia asks if you are on your way.'] }] });
    await s.session.onText('{"t":"record","off":true}');
    await s.session.onText(NOW_ASK);
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', person: { chat: 's_mia' } });
  });

  it('keeps a new message waiting until the answer is out', async () => {
    const s = await rig({ lines: [{ words: ['Anna checks six tonight.'], hold: true }] });
    await s.clock.advance(19_000);
    const asking = s.session.onText(NOW_ASK);
    for (let i = 0; i < 50 && s.anthropic.calls.length === 0; i += 1) await settle();
    await s.clock.advance(1_000);
    expect(of(s.events, 'incoming')).toEqual([]);
    s.anthropic.release();
    await asking;
    await flush();
    expect(s.events.at(-1)).toMatchObject({ t: 'answer' });
    await s.clock.advance(7_999);                                        // the answer is read for 8 s
    expect(s.events.at(-1)).toMatchObject({ t: 'answer' });
    await s.clock.advance(1);
    expect(s.events.at(-1)).toMatchObject({ t: 'incoming' });
  });
});

describe('a whisper before a new message', () => {
  it('stands for its own time on the lens, not an answer\'s time to read', async () => {
    const s = await rig({ judge: { for_fidget: 0.1, verb: 'none', person: 'none', answerable: 0.9 }, lines: [{ words: ['Eight.'] }] });
    await s.clock.advance(19_000);
    await s.session.onText(JSON.stringify({ t: 'say', text: 'How many arms does an octopus have?', heard: true }));
    await flush();
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', quiet: true });
    await s.clock.advance(5_999);                                        // a short whisper stays 6 s
    expect(of(s.events, 'incoming')).toEqual([]);
    await s.clock.advance(1);
    expect(s.events.at(-1)).toMatchObject({ t: 'incoming' });
  });
});

describe('what the judge is told is on the lens', () => {
  it('a message that came in, for as long as its person is on the lens', async () => {
    const s = await rig({ judge: { for_fidget: 0.1, verb: 'none', person: 'none' } });
    await s.clock.advance(20_000);
    expect(of(s.events, 'incoming')).toHaveLength(1);
    await s.session.onText(JSON.stringify({ t: 'say', text: 'Nice, the window table.', heard: true }));
    expect(judgeCalls(s.fetch).at(-1)?.state.shows).toBe('A new message that came in is on the lens.');
  });
});

describe('asked to reply with nothing to suggest', () => {
  const heard = (text: string) => JSON.stringify({ t: 'say', text, heard: true, who: 'self' });
  const ON_YOUR_WAY = 'Are you on your way?';

  it('her newest message comes up as a new message does, and the next words become the draft to her, answering it', async () => {
    // The writer's first lines, which the lens never sees, name her message as what waits and what the draft answers.
    const s = await rig({ hello: { picked: [] }, judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia', open_reply: 0.95 }, lines: [{ words: ['answers: 10\nNothing to suggest.'] }, { words: ['answers: 10\nTwenty minutes, sorry!'] }] });
    await s.session.onText(say('Reply to Mia.'));
    expect(of(s.events, 'incoming')).toEqual([{ t: 'incoming', person: MIA, message: expect.objectContaining({ text: ON_YOUR_WAY, mine: false }), gist: null, asked: true }]);
    expect(of(s.events, 'draft')).toEqual([]);
    s.script.judge = { for_fidget: 0.1, verb: 'none', person: 'none', replies: 0.9 };
    await s.session.onText(heard('Twenty minutes, sorry!'));
    expect(judgeCalls(s.fetch).at(-1)!.questions.replies.instructions).toContain(`«${ON_YOUR_WAY}»`);
    const [draft] = of(s.events, 'draft');
    expect(draft).toMatchObject({ person: MIA, text: 'Twenty minutes, sorry!', answers: { text: ON_YOUR_WAY } });
    expect(draft).not.toHaveProperty('suggested');
    const k = s.events.map((e) => e.t);
    expect(k.indexOf('replying')).toBeLessThan(k.indexOf('draft'));
  });

  it('a swipe on her message puts it away as any new message', async () => {
    const s = await rig({ hello: { picked: [] }, judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, lines: [{ words: ['Nothing to suggest.'] }] });
    await s.session.onText(say('Reply to Mia.'));
    await s.session.onText('{"t":"closed"}');
    s.script.judge = { for_fidget: 0.1, verb: 'none', person: 'none', replies: 0.9 };
    await s.session.onText(heard('Twenty minutes, sorry!'));
    expect(judgeCalls(s.fetch).at(-1)!.questions.replies).toBeUndefined();
  });

  it('the writer of a suggestion and of a message to send gets all the talk of the last 90 seconds, not only its last six lines', async () => {
    const s = await rig({ hello: { picked: [] }, judge: { for_fidget: 0.1, verb: 'none', person: 'none' }, lines: [{ words: ['Skip.'] }] });
    const said = ['We are meeting at the boathouse.', 'Lovely.', 'Is it far?', 'Not really.', 'Good.', 'Nice day.', 'Yes.', 'Very.'];
    for (const line of said) {
      await s.session.onText(heard(line));
      await s.clock.advance(5_000);
    }
    s.script.judge = { for_fidget: 0.97, verb: 'tell', person: 's_mia' };
    const asked = s.anthropic.calls.length;
    await s.session.onText(say("Tell Mia where we're meeting."));
    const user = JSON.stringify(s.anthropic.calls.slice(asked)[0]);
    for (const line of said) expect(user).toContain(line);
  });
});
