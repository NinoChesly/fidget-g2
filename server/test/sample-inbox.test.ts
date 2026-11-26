import { describe, expect, it } from 'vitest';
import { createSampleInbox } from '../src/inbox/sample';
import type { Arrival } from '../src/inbox/types';
import { fakeLife } from './fake-stream';

const now = () => new Date('2026-11-24T16:00:00Z');

describe('the sample inbox', () => {
  it('finds people by a part of the name, most recent first, ignoring case and accents', async () => {
    const inbox = createSampleInbox(now);
    expect((await inbox.people('sophia')).map((p) => [p.name, p.network])).toEqual([['Sophia Lind', 'telegram']]);
    expect((await inbox.people('KORHONEN')).map((p) => p.chat)).toEqual(['s_mia']);
    expect(await inbox.people('zzz')).toEqual([]);
  });
  it('lists six names', async () => expect((await createSampleInbox(now).names()).length).toBe(6));
  it('reads newest first and pages back with before', async () => {
    const inbox = createSampleInbox(now);
    const first = await inbox.messages('s_sophia', 10);
    expect(first).toHaveLength(10);
    expect(first[0].at > first[9].at).toBe(true);
    const older = await inbox.messages('s_sophia', 100, first[9].at);
    expect(older).toHaveLength(50);
    expect(older.every((m) => m.at < first[9].at)).toBe(true);
  });
  it('holds the planted messages', async () => {
    const all = await createSampleInbox(now).messages('s_sophia', 100);
    expect(all.some((m) => !m.mine && m.text === 'The venue is the old boathouse on Rantatie, doors at seven')).toBe(true);
    const inbox = createSampleInbox(now);
    const sophia = await inbox.messages('s_sophia', 100);
    expect(sophia).toHaveLength(60);
    expect(new Set(sophia.map((m) => m.at)).size).toBe(60);
    const at = (text: string) => sophia.find((m) => !m.mine && m.text === text)?.at.slice(0, 10);
    expect(at('The venue is the old boathouse on Rantatie, doors at seven')).toBe('2026-11-22');
    expect(at('My train gets in tomorrow at 16:42, platform 3')).toBe('2026-11-24');
    expect(at("Keys are with the neighbour in 4B, she's home after five")).toBe('2026-11-21');
    expect(at('Tickets were 38 euros each so you owe me 76')).toBe('2026-11-18');
    expect((await inbox.messages('s_jonas', 100)).find((m) => m.text === 'Meet by the station clock at 17:40'))
      .toMatchObject({ mine: false, from: 'Jonas Berg', at: '2026-11-23T21:14:00.000Z' });
    expect((await inbox.messages('s_anna', 1))[0]).toMatchObject({ mine: false, text: 'Are we still on for 6 tonight?' });
    expect((await inbox.messages('s_mia', 1))[0]).toMatchObject({ mine: false, text: 'Are you on your way?' });
    expect(await inbox.people('  ')).toEqual([]);
    expect((await inbox.people('s')).map((p) => p.chat)).toEqual(['s_sophia', 's_leo', 's_sofia']);
    expect((await inbox.people('Sofía')).map((p) => p.chat)).toEqual(['s_sofia']);
    expect((await inbox.people('sophia lind')).map((p) => p.chat)).toEqual(['s_sophia']);
  });
  it('sends nowhere, says so, and shows the message in the chat afterwards', async () => {
    const inbox = createSampleInbox(now);
    const out = await inbox.send('s_mia', 'Running ten minutes late, sorry!', 'k1');
    expect(inbox.sample).toBe(true);
    expect(out.delivery).toEqual({ status: 'sent', certain: true });
    expect((await inbox.messages('s_mia', 1))[0]).toMatchObject({ mine: true, text: 'Running ten minutes late, sorry!' });
    expect((await inbox.send('s_mia', 'Running ten minutes late, sorry!', 'k1')).id).toBe(out.id);   // the same key sends once
  });
  it('lists the most recent chats first, with how many came after the wearer last wrote', async () => {
    const inbox = createSampleInbox(now);
    expect((await inbox.recent(6)).map((p) => [p.chat, p.unread])).toEqual([
      ['s_mia', 3], ['s_anna', 1], ['s_jonas', 1], ['s_sophia', 0], ['s_leo', 2], ['s_sofia', 1],
    ]);
    expect((await inbox.recent(2)).map((p) => p.chat)).toEqual(['s_mia', 's_anna']);
    expect((await inbox.recent(6))[0]).toEqual({ name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', lastAt: '2026-11-24T15:48:00.000Z', unread: 3 });
    expect((await inbox.people('anna'))[0].unread).toBe(1);
    await inbox.send('s_mia', 'On my way', 'k2');
    expect((await inbox.recent(1))[0]).toMatchObject({ chat: 's_mia', unread: 0 });
  });
  it('refuses a chat it does not have', async () => {
    await expect(createSampleInbox(now).messages('nope', 5)).rejects.toMatchObject({ kind: 'refused' });
  });
});

describe('the sample inbox, alive', () => {
  it('has Mia write once, twenty seconds after it starts watching, as a real message of her chat', async () => {
    let clock = new Date('2026-11-24T16:00:00Z');
    const inbox = createSampleInbox(() => clock);
    const w = fakeLife();
    const came: Arrival[] = [];
    inbox.watch((a) => came.push(a), w.life);
    clock = new Date('2026-11-24T16:00:19.999Z');
    await w.advance(19_999);
    expect(came).toEqual([]);
    clock = new Date('2026-11-24T16:00:20Z');
    await w.advance(1);
    expect(came).toHaveLength(1);
    expect(came[0].person).toMatchObject({ name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', lastAt: '2026-11-24T16:00:20.000Z', unread: 4 });
    expect(came[0].message).toMatchObject({ mine: false, from: 'Mia Korhonen', text: 'I got us the table by the window.', at: '2026-11-24T16:00:20.000Z' });
    expect((await inbox.messages('s_mia', 1))[0]).toEqual(came[0].message);
    await w.advance(600_000);
    expect(came).toHaveLength(1);
  });

  it('has one more new message come when asked, from that chat, that long after it starts watching, beside Mia\'s own', async () => {
    let clock = new Date('2026-11-24T16:00:00Z');
    const inbox = createSampleInbox(() => clock, { arrive: { chat: 's_leo', text: 'Where are you meeting Jonas before the match?', afterMs: 25_000 } });
    const w = fakeLife();
    const came: Arrival[] = [];
    inbox.watch((a) => came.push(a), w.life);
    clock = new Date('2026-11-24T16:00:20Z');
    await w.advance(20_000);
    expect(came.map((a) => a.person.chat)).toEqual(['s_mia']);
    clock = new Date('2026-11-24T16:00:25Z');
    await w.advance(5_000);
    expect(came.map((a) => a.person.chat)).toEqual(['s_mia', 's_leo']);
    expect(came[1].message).toMatchObject({ mine: false, from: 'Leo Salminen', text: 'Where are you meeting Jonas before the match?', at: '2026-11-24T16:00:25.000Z' });
    expect((await inbox.messages('s_leo', 1))[0]).toEqual(came[1].message);
    await w.advance(600_000);
    expect(came).toHaveLength(2);
  });

  it('has a new message asked for come even when Mia\'s has come already, and none from a chat it does not have', async () => {
    const one = createSampleInbox(() => new Date('2026-11-24T16:00:00Z'), { arrived: true, arrive: { chat: 's_anna', text: 'Still on?', afterMs: 0 } });
    const w1 = fakeLife();
    const came: Arrival[] = [];
    one.watch((a) => came.push(a), w1.life);
    await w1.advance(600_000);
    expect(came.map((a) => a.message.text)).toEqual(['Still on?']);
    expect(one.handover!().arrived).toBe(true);
    const two = createSampleInbox(() => new Date('2026-11-24T16:00:00Z'), { arrived: true, arrive: { chat: 's_nobody', text: 'Hi', afterMs: 0 } });
    const w2 = fakeLife();
    const none: Arrival[] = [];
    two.watch((a) => none.push(a), w2.life);
    await w2.advance(600_000);
    expect(none).toEqual([]);
  });

  it('does not have Mia write when her message has already come to this lens, and still answers a send', async () => {
    const inbox = createSampleInbox(() => new Date('2026-11-24T16:00:00Z'), { arrived: true });
    const w = fakeLife();
    const came: Arrival[] = [];
    inbox.watch((a) => came.push(a), w.life);
    await w.advance(600_000);
    expect(came).toEqual([]);
    await inbox.send('s_anna', 'See you', 'k1');
    await w.advance(5_000);
    expect(came.map((a) => a.message.text)).toEqual(["Perfect, see you at six. I'll bring your charger back tomorrow."]);
  });

  it('answers each send five seconds later with that person\'s own line', async () => {
    let clock = new Date('2026-11-24T16:00:00Z');
    const inbox = createSampleInbox(() => clock);
    const w = fakeLife();
    const came: Arrival[] = [];
    inbox.watch((a) => came.push(a), w.life);
    await w.advance(20_000);
    const lines: Record<string, string> = {
      s_mia: 'Okay, see you soon!', s_anna: "Perfect, see you at six. I'll bring your charger back tomorrow.", s_sophia: 'Great, thanks!',
      s_jonas: 'Sounds good.', s_leo: 'Nice.', s_sofia: 'Thanks.',
    };
    for (const [i, chat] of Object.keys(lines).entries()) {
      await inbox.send(chat, 'On my way', `k${i}`);
      await w.advance(4_999);
      expect(came).toHaveLength(i + 1);
      clock = new Date(clock.getTime() + 5_000);
      await w.advance(1);
      expect(came.at(-1)).toMatchObject({ person: { chat, unread: 1 }, message: { mine: false, text: lines[chat] } });
      expect((await inbox.messages(chat, 1))[0].text).toBe(lines[chat]);
    }
    await inbox.send('s_leo', 'On my way', 'k1');   // the same key sends once, and is answered once
    await w.advance(10_000);
    expect(came).toHaveLength(7);
  });

  it('stops when the watch ends, and answers nothing it is not watching', async () => {
    const inbox = createSampleInbox(now);
    await inbox.send('s_anna', 'Hi', 'k0');
    const w = fakeLife();
    const came: Arrival[] = [];
    inbox.watch((a) => came.push(a), w.life);
    await w.advance(10_000);
    expect(came).toEqual([]);
    await inbox.send('s_anna', 'Hi again', 'k1');
    w.end();
    await w.advance(60_000);
    expect(came).toEqual([]);
    expect((await inbox.messages('s_anna', 1))[0].text).toBe('Hi again');
  });

  it('hands over the messages it gained, whether Mia\'s first new one has come, and whether a reply is still owed', async () => {
    const inbox = createSampleInbox(now);
    const made = { at: now().getTime(), zone: 'UTC' };   // when and in which zone it was made, so a renewal makes it the same
    expect(inbox.handover!()).toEqual({ added: [], arrived: false, made });
    const w = fakeLife();
    inbox.watch(() => {}, w.life);
    await inbox.send('s_anna', 'See you at six', 'k1');
    expect(inbox.owes!()).toBe(true);
    await w.advance(5_000);
    expect(inbox.owes!()).toBe(false);
    expect(inbox.handover!()).toEqual({
      added: [
        { chat: 's_anna', mine: true, text: 'See you at six', at: now().getTime() },
        { chat: 's_anna', mine: false, text: "Perfect, see you at six. I'll bring your charger back tomorrow.", at: now().getTime() + 1 },
      ],
      arrived: false,
      made,
    });
    await w.advance(15_000);
    expect(inbox.handover!().arrived).toBe(true);
    expect(inbox.owes!()).toBe(false);                    // Mia's first message is no reply
    expect(createSampleInbox(now, { arrived: true }).handover!().arrived).toBe(true);
  });

  it('takes up the messages a session before gained, as the newest of their chats, and nothing it does not have', async () => {
    const t = now().getTime();
    const inbox = createSampleInbox(now, {
      added: [
        { chat: 's_mia', mine: true, text: 'Running ten minutes late, sorry!', at: t - 9_000 },
        { chat: 's_mia', mine: false, text: 'No worries!', at: t - 4_000 },
        { chat: 's_nobody', mine: true, text: 'Who?', at: t - 3_000 },
        { chat: 's_mia', mine: true, text: '   ', at: t - 2_000 },
      ],
    });
    const mia = await inbox.messages('s_mia', 3);
    expect(mia.map((m) => [m.mine, m.text])).toEqual([[false, 'No worries!'], [true, 'Running ten minutes late, sorry!'], [false, 'Are you on your way?']]);
    expect(mia[0].at > mia[1].at && mia[1].at > mia[2].at).toBe(true);
    expect((await inbox.recent(1))[0]).toMatchObject({ chat: 's_mia', unread: 1 });
    expect(inbox.owes!()).toBe(false);                    // a message carried over is answered by nobody
    expect(inbox.handover!().added.map((m) => m.text)).toEqual(['Running ten minutes late, sorry!', 'No worries!']);
    await expect(inbox.delivery('s_mia_kept_1')).rejects.toThrow();
  });
});
