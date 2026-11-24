import { describe, expect, it } from 'vitest';
import { createSampleInbox } from '../src/inbox/sample';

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
    expect(at('My train gets in at 16:42, platform 3')).toBe('2026-11-23');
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
      ['s_mia', 3], ['s_anna', 1], ['s_sophia', 1], ['s_jonas', 0], ['s_leo', 1], ['s_sofia', 1],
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
