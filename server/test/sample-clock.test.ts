import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { readCarry, writeCarry, type Handover } from '../src/engine/carry';
import { Session, type SessionDeps } from '../src/engine/session';
import { createSampleInbox } from '../src/inbox/sample';
import type { Inbox, InboxMessage } from '../src/inbox/types';
import { NOW, fakeAnthropic, fakeClock, flush, jevFetch, recorder, type JevScript } from './fakes';

const CHATS = ['s_mia', 's_anna', 's_sophia', 's_jonas', 's_leo', 's_sofia'];

/** Every message of the sample inbox, by chat, oldest first. */
async function chats(inbox: Inbox): Promise<Record<string, InboxMessage[]>> {
  const out: Record<string, InboxMessage[]> = {};
  for (const chat of CHATS) out[chat] = (await inbox.messages(chat, 100)).reverse();
  return out;
}

/** When the message with this text was written, as an ISO time. */
async function at(inbox: Inbox, chat: string, text: string): Promise<string | undefined> {
  return (await inbox.messages(chat, 100)).find((m) => m.text === text)?.at;
}

describe('the sample inbox\'s days, in the wearer\'s zone', () => {
  it('puts a line of N days back at its clock time on the wearer\'s own day, not on the day in UTC', async () => {
    // 15:00 in New York, five hours behind UTC
    const ny = createSampleInbox(() => new Date('2026-11-24T20:00:00Z'), { zone: 'America/New_York' });
    expect(await at(ny, 's_jonas', 'Meet by the station clock at 17:40')).toBe('2026-11-24T02:14:00.000Z');   // yesterday at 21:14 there
    expect(await at(ny, 's_sophia', "Keys are with the neighbour in 4B, she's home after five")).toBe('2026-11-21T14:30:00.000Z');
    // 15:00 in Auckland, thirteen hours ahead: its yesterday is the day before the day in UTC
    const akl = createSampleInbox(() => new Date('2026-11-24T02:00:00Z'), { zone: 'Pacific/Auckland' });
    expect(await at(akl, 's_jonas', 'Meet by the station clock at 17:40')).toBe('2026-11-23T08:14:00.000Z');
  });

  it('keeps the clock time across a change of the clocks between that day and now', async () => {
    // New York left summer time on 1 November: five days before 2 November, 08:40 there was 12:40 in UTC
    const inbox = createSampleInbox(() => new Date('2026-11-02T20:00:00Z'), { zone: 'America/New_York' });
    expect(await at(inbox, 's_sophia', 'My train this morning was 20 minutes late, classic')).toBe('2026-10-28T12:40:00.000Z');
  });

  it('reads the days in UTC when no zone is given, or one the runtime does not know', async () => {
    const plain = createSampleInbox(() => NOW);
    const unknown = createSampleInbox(() => NOW, { zone: 'Mars/Olympus_Mons' });
    expect(await at(plain, 's_jonas', 'Meet by the station clock at 17:40')).toBe('2026-11-23T21:14:00.000Z');
    expect(await chats(unknown)).toEqual(await chats(plain));
  });

  it('reads the same times for a zone however it is spelled, past the number of clock readers it keeps', async () => {
    const now = () => new Date('2026-11-24T13:00:00Z');   // 15:00 in Helsinki
    const spelled = Array.from({ length: 80 }, (_, i) => [...'europe/helsinki'].map((ch, j) => ((i >> (j % 7)) & 1 ? ch.toUpperCase() : ch)).join(''));
    expect(new Set(spelled).size).toBeGreaterThan(64);
    for (const zone of spelled) expect(await at(createSampleInbox(now, { zone }), 's_jonas', 'Meet by the station clock at 17:40'), zone).toBe('2026-11-23T19:14:00.000Z');
  });

  it('counts minutes back from now, whatever the zone', async () => {
    const tokyo = createSampleInbox(() => NOW, { zone: 'Asia/Tokyo' });
    expect((await tokyo.messages('s_mia', 1))[0]).toMatchObject({ text: 'Are you on your way?', at: '2026-11-24T15:48:00.000Z' });
  });

  it('gives every chat its messages in order, each at its own time, all before now, at any hour in any zone', async () => {
    for (const zone of ['UTC', 'America/Los_Angeles', 'Europe/Helsinki', 'Pacific/Kiritimati', 'Etc/GMT+12']) {
      for (let h = 0; h < 24; h += 1) {
        const now = new Date(Date.UTC(2026, 10, 24, h, 7));
        const all = await chats(createSampleInbox(() => now, { zone }));
        for (const [chat, messages] of Object.entries(all)) {
          const times = messages.map((m) => Date.parse(m.at));
          for (let i = 1; i < times.length; i += 1) expect(times[i], `${zone} ${h}h ${chat} ${messages[i].text}`).toBeGreaterThan(times[i - 1]);
          expect(times.at(-1)!, `${zone} ${h}h ${chat}`).toBeLessThan(now.getTime());
        }
      }
    }
  });
});

/** The wearer's date of an instant, as YYYY-MM-DD, and the hour on their clock. */
const dateIn = (ms: number, zone: string) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
const hourIn = (ms: number, zone: string) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' }).format(ms));
const texts = (messages: InboxMessage[]) => messages.map((m) => m.text);

const ANNA_TODAY = ['Thanks for yesterday, it was fun', "Same! Let's do it again", 'I booked a table for four at the pizzeria, under my name', 'Perfect',
  'Can you bring the board game with the dragons?', 'Sure', 'Long day at work', 'Hang in there', 'Are we still on for 6 tonight?'];
const JONAS_TODAY = ['Morning, quick sync today?', 'Sure, after lunch', 'The client call moved to Thursday at 10', 'Thanks for the heads up',
  'Please bring the blue folder with the contracts', 'Will do', 'My new desk is number 214 on the third floor', 'Nice, near the window?', 'Right by it',
  'Where should we meet before the match?', 'Meet by the station clock at 17:40', 'See you there', 'Is Leo still doing game night on Sunday? What time?'];

describe('the day\'s plans, still ahead when the sample is made', () => {
  it('are today\'s, in their very words, at a mid-afternoon hour in any zone', async () => {
    for (const [zone, now] of [['UTC', '2026-11-24T15:00:00Z'], ['America/New_York', '2026-11-24T20:30:00Z'], ['Asia/Tokyo', '2026-11-24T05:59:00Z'], ['Etc/GMT+7', '2026-11-25T23:10:00Z']] as const) {
      const all = await chats(createSampleInbox(() => new Date(now), { zone }));
      expect(texts(all.s_anna), zone).toEqual(ANNA_TODAY);
      expect(texts(all.s_jonas), zone).toEqual(JONAS_TODAY);
      const meet = all.s_jonas.find((m) => m.text === 'Meet by the station clock at 17:40')!;
      expect(dateIn(Date.parse(meet.at), zone), zone).toBe(dateIn(Date.parse(now) - 86_400_000, zone));   // the evening before
    }
  });

  it('are tomorrow\'s in a sample made from 17:00 on the wearer\'s clock: her evening at six and his meeting at 17:40 are never past when it is made', async () => {
    const at1659 = await chats(createSampleInbox(() => new Date('2026-11-24T14:59:00Z'), { zone: 'Europe/Helsinki' }));
    const at1700 = await chats(createSampleInbox(() => new Date('2026-11-24T15:00:00Z'), { zone: 'Europe/Helsinki' }));
    expect(at1659.s_anna.at(-1)?.text).toBe('Are we still on for 6 tonight?');
    expect(at1700.s_anna.at(-1)?.text).toBe('Are we still on for 6 tomorrow?');
    // 22:00 in Helsinki: written today, before his question of 50 minutes ago, for tomorrow
    const now = Date.parse('2026-11-24T20:00:00Z');
    const night = await chats(createSampleInbox(() => new Date(now), { zone: 'Europe/Helsinki' }));
    expect(texts(night.s_anna)).toEqual([...ANNA_TODAY.slice(0, -1), 'Are we still on for 6 tomorrow?']);
    expect(texts(night.s_jonas).slice(-4)).toEqual(['Where should we meet before the match?', 'Meet by the station clock tomorrow at 17:40', 'See you there', 'Is Leo still doing game night on Sunday? What time?']);
    const meet = night.s_jonas.find((m) => m.text === 'Meet by the station clock tomorrow at 17:40')!;
    expect(meet.at).toBe('2026-11-24T11:14:00.000Z');   // 13:14 there
    for (const m of [...night.s_anna, ...night.s_jonas]) expect(m.text, m.text).not.toMatch(/tonight/i);
  });

  it('just after midnight, her question of 25 minutes ago was asked yesterday, so the evening at six is tomorrow\'s, and his meeting stays as written', async () => {
    const now = Date.parse('2026-11-24T22:10:00Z');   // 00:10 in Helsinki
    const all = await chats(createSampleInbox(() => new Date(now), { zone: 'Europe/Helsinki' }));
    const asked = all.s_anna.at(-1)!;
    expect(asked.text).toBe('Are we still on for 6 tomorrow?');
    expect(dateIn(Date.parse(asked.at), 'Europe/Helsinki')).toBe('2026-11-24');   // the day before the wearer's 25 November
    expect(texts(all.s_jonas)).toEqual(JONAS_TODAY);
  });

  it('say tonight only on the day of the evening and before 17:00, and their meeting is always the day after it is set, at any hour in any zone', async () => {
    for (const zone of ['UTC', 'America/Los_Angeles', 'Europe/Helsinki', 'Asia/Kolkata', 'Pacific/Kiritimati', 'Etc/GMT+12']) {
      for (let h = 0; h < 24; h += 1) {
        for (const minute of [0, 7, 30, 59]) {
          const now = Date.UTC(2026, 10, 24, h, minute);
          const all = await chats(createSampleInbox(() => new Date(now), { zone }));
          const today = dateIn(now, zone);
          const label = `${zone} ${dateIn(now, zone)} ${hourIn(now, zone)}h${minute}`;
          const asked = all.s_anna.at(-1)!;
          if (asked.text === 'Are we still on for 6 tonight?') {
            expect(dateIn(Date.parse(asked.at), zone), label).toBe(today);
            expect(hourIn(now, zone), label).toBeLessThan(17);
          } else {
            expect(asked.text, label).toBe('Are we still on for 6 tomorrow?');
            expect(hourIn(now, zone) >= 17 || dateIn(Date.parse(asked.at), zone) !== today, label).toBe(true);
          }
          const meet = all.s_jonas.find((m) => m.text.startsWith('Meet by the station clock'))!;
          if (hourIn(now, zone) < 17) {
            expect(meet.text, label).toBe('Meet by the station clock at 17:40');
            expect(dateIn(Date.parse(meet.at) + 86_400_000, zone), label).toBe(today);
          } else {
            expect(meet.text, label).toBe('Meet by the station clock tomorrow at 17:40');
            expect(dateIn(Date.parse(meet.at), zone), label).toBe(today);
          }
        }
      }
    }
  });
});

describe('Sophia\'s train, still to come at any hour', () => {
  const TRAIN = 'My train gets in tomorrow at 16:42, platform 3';

  it('is written earlier the same day, before now, as her newest exchange, from the first second of the day to its last', async () => {
    const edges = ['00:00:01', '00:01', '00:30', '06:00', '08:41', '09:10', '09:11', '12:00', '15:00', '22:00', '23:59:59'];
    for (const zone of ['UTC', 'America/New_York', 'Europe/Helsinki', 'Asia/Tokyo']) {
      const midnight = Date.parse(new Date(createSampleMidnight(zone)).toISOString());
      for (const edge of edges) {
        const [h, m, s = '0'] = edge.split(':');
        const now = midnight + ((Number(h) * 60 + Number(m)) * 60 + Number(s)) * 1000;
        const sophia = (await chats(createSampleInbox(() => new Date(now), { zone }))).s_sophia;
        const label = `${zone} ${edge}`;
        expect(sophia, label).toHaveLength(60);
        expect(texts(sophia).slice(-4), label).toEqual(["I'm coming back to town tomorrow", 'When do you arrive?', TRAIN, "I'll meet you there"]);
        expect(sophia.at(-1)?.mine, label).toBe(true);
        for (const msg of sophia.slice(-4)) {
          expect(dateIn(Date.parse(msg.at), zone), `${label}: ${msg.text}`).toBe(dateIn(now, zone));
          expect(Date.parse(msg.at), `${label}: ${msg.text}`).toBeLessThan(now);
        }
        expect(sophia.at(-5)?.text, label).toBe('You too');   // yesterday's last
        expect(sophia.at(-42)?.text, label).toBe('The wifi password at the cabin is pinecone42');
      }
    }
  });

  it('keeps her morning time once that hour has passed, and keeps the exchange\'s order when it is spread over the day so far', async () => {
    const at15 = (await chats(createSampleInbox(() => new Date('2026-11-24T13:00:00Z'), { zone: 'Europe/Helsinki' }))).s_sophia;
    expect(at15.find((m) => m.text === TRAIN)?.at).toBe('2026-11-24T06:40:00.000Z');   // 08:40 there
    // 06:00 there: 08:30 to 08:41, and half an hour after, fill the six hours since midnight in the same proportions
    const midnight = Date.parse('2026-11-23T22:00:00Z');
    const now = Date.parse('2026-11-24T04:00:00Z');
    const at6 = (await chats(createSampleInbox(() => new Date(now), { zone: 'Europe/Helsinki' }))).s_sophia;
    const share = (now - midnight) / ((8 * 60 + 41 + 30) * 60_000);
    expect(at6.slice(-4).map((m) => Math.round((Date.parse(m.at) - midnight) / share / 60_000))).toEqual([8 * 60 + 30, 8 * 60 + 31, 8 * 60 + 40, 8 * 60 + 41]);
    expect(Date.parse(at6.at(-1)!.at)).toBeLessThan(now - 15 * 60_000);
  });

  it('leaves nothing in her chat that says she already came back: no train ride or lift home before it', async () => {
    for (const now of ['2026-11-24T13:00:00Z', '2026-11-24T20:00:00Z']) {
      const sophia = (await chats(createSampleInbox(() => new Date(now), { zone: 'Europe/Helsinki' }))).s_sophia;
      for (const m of sophia) expect(m.text, m.text).not.toMatch(/home at last|lift from the station|seats on this train|coming back to town today/i);
      expect(sophia.filter((m) => m.text.includes('16:42')).map((m) => m.text)).toEqual([TRAIN]);
    }
  });
});

/** The instant of midnight on 24 November in a zone, found by stepping a minute at a time from 23 November in UTC. */
function createSampleMidnight(zone: string): number {
  for (let t = Date.UTC(2026, 10, 23, 0, 0); ; t += 60_000) if (dateIn(t, zone) === '2026-11-24' && hourIn(t, zone) === 0) return t;
}

describe('a session\'s sample inbox', () => {
  /** A tap on a dark lens in a sample session opened with this zone: what the writer was asked, as one string. */
  async function tapIn(zone: string): Promise<string> {
    const clock = fakeClock(NOW);
    const { events, emit } = recorder();
    const anthropic = fakeAnthropic([{ words: ['Mia asks if you are on your way.'] }]);
    const deps: SessionDeps = {
      anthropic, jevKey: 'jk_test', fetch: jevFetch({}), emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear, newId: () => 'd1',
      sampleOff: false, callBudget: 100, hedgeMs: 60_000, earlyCatch: true, scores: false, jevAllowed: async () => true,
      connect: async () => { throw new Error('no speech in this test'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
    };
    const session = new Session(deps);
    await session.onText(JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone, picked: [] }));
    await session.onText(JSON.stringify({ t: 'now' }));
    await flush();
    expect(events.map((e) => e.t)).toContain('answer');
    return anthropic.calls.map((c) => JSON.stringify(c.messages)).join('\n');
  }

  it('reads its times in the zone the hello gives', async () => {
    // 11:00 in New York: Jonas wrote at 21:14 yesterday on the wearer's clock, which in UTC days read 16:14 there
    expect(await tapIn('America/New_York')).toContain('Mon, 23 Nov 2026, 21:14: «Meet by the station clock at 17:40»');
  });

  it('has the day\'s plans for tomorrow when the hello\'s clock reads 22:00', async () => {
    const asked = await tapIn('Asia/Dhaka');   // six hours ahead of UTC
    expect(asked).toContain('«Are we still on for 6 tomorrow?»');
    expect(asked).not.toContain('6 tonight');
  });
});

describe('a renewal, which makes the sample again as it was', () => {
  const ZONE = 'Europe/Helsinki';
  const MADE = Date.parse('2026-11-24T14:50:00Z');   // 16:50 in Helsinki: the day's plans are today's
  const REPLY = "Yes, we're still on for 6 tonight.";

  /** A sample made at 16:50 in Helsinki, all it holds then, and what it hands over once the wearer has answered Anna at 16:52. */
  async function answered() {
    let t = MADE;
    const inbox = createSampleInbox(() => new Date(t), { zone: ZONE });
    const before = await chats(inbox);
    t += 2 * 60_000;
    await inbox.send('s_anna', REPLY, 'k1');
    return { before, carried: inbox.handover!() };
  }

  it('hands over when and in which zone it was made', async () => {
    expect((await answered()).carried.made).toEqual({ at: MADE, zone: ZONE });
    expect(createSampleInbox(() => NOW).handover!().made).toEqual({ at: NOW.getTime(), zone: 'UTC' });
    expect(createSampleInbox(() => NOW, { zone: 'Mars/Olympus_Mons' }).handover!().made).toEqual({ at: NOW.getTime(), zone: 'UTC' });
  });

  it('keeps every message, its words and its time, under what the session before gained, at any hour the renewal comes', async () => {
    const { before, carried } = await answered();
    // 17:02 (past the hour from which a new sample's plans are tomorrow's), 18:50 (past both plans), 00:30 and 16:49 the next day
    for (const later of ['2026-11-24T15:02:00Z', '2026-11-24T16:50:00Z', '2026-11-24T22:30:00Z', '2026-11-25T14:49:00Z']) {
      const renewed = await chats(createSampleInbox(() => new Date(later), { zone: ZONE, arrived: true, added: carried.added, ...(carried.made ? { made: carried.made } : {}) }));
      for (const chat of CHATS) expect(renewed[chat].slice(0, before[chat].length), `${later} ${chat}`).toEqual(before[chat]);
      expect(texts(renewed.s_anna).slice(-2), later).toEqual(['Are we still on for 6 tonight?', REPLY]);
      expect(renewed.s_anna).toHaveLength(before.s_anna.length + 1);
      expect(texts(renewed.s_jonas), later).toEqual(JONAS_TODAY);
    }
  });

  it('is made in the zone it was first made in, whatever zone the renewal\'s hello gives', async () => {
    const { before, carried } = await answered();
    const renewed = createSampleInbox(() => new Date('2026-11-24T15:02:00Z'), { zone: 'America/New_York', ...(carried.made ? { made: carried.made } : {}) });
    expect(await chats(renewed)).toEqual(before);
    expect(renewed.handover!().made).toEqual({ at: MADE, zone: ZONE });
  });

  it('is never made after now, whatever it is told', async () => {
    const now = () => new Date('2026-11-24T15:02:00Z');
    const fresh = await chats(createSampleInbox(now, { zone: ZONE }));
    expect(await chats(createSampleInbox(now, { zone: ZONE, made: { at: now().getTime() + 3_600_000, zone: ZONE } }))).toEqual(fresh);
    expect(await chats(createSampleInbox(now, { zone: ZONE, made: { at: Number.NaN, zone: ZONE } }))).toEqual(fresh);
  });

  it('goes through the carry on the clock of the session that reads it, always, and one that cannot be trusted is left out', () => {
    const T = MADE + 125_000;   // the renew, once her reply to the answer has come
    const made = { at: MADE, zone: ZONE };
    const only: Handover = { talk: [], before: null, lens: null, shown: null, came: null, sample: { added: [], arrived: false, made } };
    const raw = writeCarry(only, T);
    expect(raw).not.toBeNull();                                                              // nothing else to carry, and still this
    expect(readCarry(raw!, T + 600_000).sample).toEqual({ added: [], arrived: false, made });   // ten minutes on the way
    const w = JSON.parse(raw!) as { sample: Record<string, unknown> };
    const bad = [{ ago: -1, zone: ZONE }, { ago: 1.5, zone: ZONE }, { ago: '60', zone: ZONE }, { ago: 86_400_001, zone: ZONE }, { ago: 60, zone: '' },
      { ago: 60, zone: 'x'.repeat(65) }, { ago: 60, zone: 42 }, { ago: 60 }, 'yesterday', null];
    for (const b of bad) expect(readCarry(JSON.stringify({ ...w, sample: { ...w.sample, made: b } }), T).sample, JSON.stringify(b)).toEqual({ added: [], arrived: false });
  });

  it('reaches the next session through the app: in the one the renew opens at 17:02, the writer reads in Anna\'s chat what it read before, and the answer under it', async () => {
    const clock = fakeClock(new Date(MADE));
    const script: JevScript = { judge: { for_fidget: 0.97, verb: 'tell', person: 's_anna' } };
    const fetch = jevFetch(script);
    const anthropic = fakeAnthropic([{ words: [REPLY] }, { words: ['She asks if you are still on for six tonight.'] }]);
    let n = 0;
    function open(callBudget: number): { session: Session; events: ServerEvent[] } {
      const { events, emit } = recorder();
      const deps: SessionDeps = {
        anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear, newId: () => `d${++n}`,
        sampleOff: false, callBudget, hedgeMs: 60_000, jevAllowed: async () => true,
        connect: async () => { throw new Error('no speech in this test'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
      };
      return { session: new Session(deps), events };
    }
    const hello = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: ZONE, picked: [] };
    const one = open(1);
    await one.session.onText(JSON.stringify(hello));
    await clock.advance(2 * 60_000);                                                    // 16:52
    await one.session.onText(JSON.stringify({ t: 'say', text: 'Tell Anna yes.' }));
    const draft = one.events.find((e): e is Extract<ServerEvent, { t: 'draft' }> => e.t === 'draft');
    expect(draft).toMatchObject({ text: REPLY, person: { chat: 's_anna' } });
    await one.session.onText(JSON.stringify({ t: 'send', draft: draft!.id }));
    await clock.advance(5_000);                                                         // her answer comes: the session asks for a new one
    const renew = one.events.find((e): e is Extract<ServerEvent, { t: 'renew' }> => e.t === 'renew');
    expect(renew?.carry).toEqual(expect.any(String));
    one.session.close();
    await clock.advance(10 * 60_000 - 5_000);                                            // 17:02
    const two = open(1_000);
    await two.session.onText(JSON.stringify({ ...hello, carry: renew!.carry }));
    script.judge = { for_fidget: 0.97, verb: 'ask', person: 's_anna' };
    script.scan = { [REPLY]: 0.9 };                                                     // the writer gets the answer and the message before it
    const calls = anthropic.calls.length;
    await two.session.onText(JSON.stringify({ t: 'say', text: 'What did Anna say?' }));
    await flush();
    expect(anthropic.calls).toHaveLength(calls + 1);
    const asked = JSON.stringify(anthropic.calls.at(-1));
    expect(asked).toContain('«Anna Virtanen», Tue, 24 Nov 2026, 16:25: «Are we still on for 6 tonight?»');
    expect(asked).toContain(`The wearer, Tue, 24 Nov 2026, 16:52: «${REPLY}»`);
    expect(asked).not.toContain('6 tomorrow');
  });
});
