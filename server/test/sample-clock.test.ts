import { describe, expect, it } from 'vitest';
import { Session, type SessionDeps } from '../src/engine/session';
import { createSampleInbox } from '../src/inbox/sample';
import type { Inbox, InboxMessage } from '../src/inbox/types';
import { NOW, fakeAnthropic, fakeClock, flush, jevFetch, recorder } from './fakes';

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

describe('a session\'s sample inbox', () => {
  it('reads its times in the zone the hello gives', async () => {
    const clock = fakeClock(NOW);   // 11:00 in New York
    const { events, emit } = recorder();
    const anthropic = fakeAnthropic([{ words: ['Mia asks if you are on your way.'] }]);
    const deps: SessionDeps = {
      anthropic, jevKey: 'jk_test', fetch: jevFetch({}), emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear, newId: () => 'd1',
      sampleOff: false, callBudget: 100, hedgeMs: 60_000, earlyCatch: true, scores: false, jevAllowed: async () => true,
      connect: async () => { throw new Error('no speech in this test'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
    };
    const session = new Session(deps);
    await session.onText(JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'America/New_York', picked: [] }));
    await session.onText(JSON.stringify({ t: 'now' }));
    await flush();
    expect(events.map((e) => e.t)).toContain('answer');
    const asked = anthropic.calls.map((c) => JSON.stringify(c.messages)).join('\n');
    // Jonas wrote at 21:14 yesterday on the wearer's clock: in UTC that day anchor read 16:14 there
    expect(asked).toContain('Mon, 23 Nov 2026, 21:14: «Meet by the station clock at 17:40»');
  });
});
