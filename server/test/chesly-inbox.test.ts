import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCheslyInbox } from '../src/inbox/chesly';
import type { Arrival } from '../src/inbox/types';
import { fake } from './fake-fetch';
import { fakeLife, said, sse, streamFetch, type StreamAnswer } from './fake-stream';

afterEach(() => {
  vi.useRealTimers();
});

describe('the Chesly inbox', () => {
  it('is not the sample', () => {
    expect(createCheslyInbox({ key: 'k', fetch: fake([]).fetch }).sample).toBe(false);
  });

  it('asks for direct chats by name and keeps only people', async () => {
    const { fetch, calls } = fake([{ status: 200, json: { chats: [
      { id: 'chat_a', network: 'telegram', name: 'Mia Korhonen', type: 'dm', last_message_at: '2026-11-24T10:00:00Z', is_archived: false, is_message_request: false, unread_count: 2 },
      { id: 'chat_b', network: 'telegram', name: 'Mia fans', type: 'group', last_message_at: null, is_archived: false, is_message_request: false },
      { id: 'chat_c', network: 'slack', name: 'Mia Old', type: 'dm', last_message_at: null, is_archived: true, is_message_request: false },
    ], next_cursor: null } }]);
    const people = await createCheslyInbox({ key: 'ck_live_x', fetch }).people('Mia');
    expect(calls[0].url).toBe('https://api.chesly.app/v1/chats?q=Mia&sort=recent&limit=10');
    expect(calls[0].headers.authorization).toBe('Bearer ck_live_x');
    expect(people).toEqual([{ name: 'Mia Korhonen', network: 'telegram', chat: 'chat_a', lastAt: '2026-11-24T10:00:00Z', unread: 2 }]);
  });

  it('drops message requests and encodes the query', async () => {
    const { fetch, calls } = fake([{ status: 200, json: { chats: [
      { id: 'chat_r', network: 'whatsapp', name: 'Ann Stranger', type: 'dm', last_message_at: null, is_archived: false, is_message_request: true },
    ], next_cursor: null } }]);
    expect(await createCheslyInbox({ key: 'k', fetch, base: 'https://example.test' }).people('Ann & co')).toEqual([]);
    expect(calls[0].url).toBe('https://example.test/v1/chats?q=Ann+%26+co&sort=recent&limit=10');
  });

  it('lists the names of recent direct chats', async () => {
    const { fetch, calls } = fake([{ status: 200, json: { chats: [
      { id: 'chat_a', network: 'telegram', name: 'Mia Korhonen', type: 'dm', last_message_at: '2026-11-24T10:00:00Z', is_archived: false, is_message_request: false },
      { id: 'chat_b', network: 'telegram', name: 'Mia fans', type: 'group', last_message_at: null, is_archived: false, is_message_request: false },
      { id: 'chat_d', network: 'discord', name: 'Leo Salminen', type: 'dm', last_message_at: '2026-11-21T10:00:00Z', is_archived: false, is_message_request: false },
    ], next_cursor: null } }]);
    expect(await createCheslyInbox({ key: 'k', fetch }).names()).toEqual(['Mia Korhonen', 'Leo Salminen']);
    expect(calls[0].url).toBe('https://api.chesly.app/v1/chats?sort=recent&limit=50');
  });

  it('lists the most recent direct chats with their unread counts', async () => {
    const { fetch, calls } = fake([{ status: 200, json: { chats: [
      { id: 'chat_a', network: 'telegram', name: 'Mia Korhonen', type: 'dm', last_message_at: '2026-11-24T10:00:00Z', is_archived: false, is_message_request: false, unread_count: 3 },
      { id: 'chat_b', network: 'telegram', name: 'Mia fans', type: 'group', last_message_at: '2026-11-24T09:00:00Z', is_archived: false, is_message_request: false, unread_count: 9 },
      { id: 'chat_d', network: 'discord', name: 'Leo Salminen', type: 'dm', last_message_at: '2026-11-21T10:00:00Z', is_archived: false, is_message_request: false },
      { id: 'chat_e', network: 'telegram', name: 'Jonas Berg', type: 'dm', last_message_at: null, is_archived: false, is_message_request: false, unread_count: -1 },
    ], next_cursor: null } }]);
    expect(await createCheslyInbox({ key: 'k', fetch }).recent(6)).toEqual([
      { name: 'Mia Korhonen', network: 'telegram', chat: 'chat_a', lastAt: '2026-11-24T10:00:00Z', unread: 3 },
      { name: 'Leo Salminen', network: 'discord', chat: 'chat_d', lastAt: '2026-11-21T10:00:00Z', unread: 0 },
      { name: 'Jonas Berg', network: 'telegram', chat: 'chat_e', lastAt: null, unread: 0 },
    ]);
    expect(calls[0].url).toBe('https://api.chesly.app/v1/chats?sort=recent&limit=6');
  });

  it('reads a refused key or a broken answer on the recent chats as for the people', async () => {
    await expect(createCheslyInbox({ key: 'k', fetch: fake([{ status: 401, json: { code: 'invalid_api_key' } }]).fetch }).recent(6)).rejects.toMatchObject({ kind: 'key' });
    await expect(createCheslyInbox({ key: 'k', fetch: fake([{ status: 200, json: { nope: true } }]).fetch }).recent(6)).rejects.toMatchObject({ kind: 'down' });
    await expect(createCheslyInbox({ key: 'k', fetch: fake([{ throws: true }]).fetch }).recent(6)).rejects.toMatchObject({ kind: 'down' });
  });

  it('reads messages, skipping deleted and empty ones, and pages with before', async () => {
    const { fetch, calls } = fake([{ status: 200, json: { messages: [
      { id: 'm3', text: 'See you there', sent_at: '2026-11-20T09:00:00Z', deleted: false, sender: { name: 'Mia Korhonen', is_me: false } },
      { id: 'm2', text: 'gone', sent_at: '2026-11-20T08:00:00Z', deleted: true, sender: { name: 'Mia Korhonen', is_me: false } },
      { id: 'm1b', text: null, sent_at: '2026-11-20T07:30:00Z', deleted: false, sender: { name: 'Mia Korhonen', is_me: false } },
      { id: 'm1c', text: '', sent_at: '2026-11-20T07:20:00Z', deleted: false, sender: { name: 'Mia Korhonen', is_me: false } },
      { id: 'm1', text: 'On my way', sent_at: '2026-11-20T07:00:00Z', deleted: false, sender: { name: 'Me', is_me: true } },
    ], next_cursor: null } }]);
    const messages = await createCheslyInbox({ key: 'k', fetch }).messages('chat_a', 500, '2026-11-20T10:00:00Z');
    expect(calls[0].url).toBe('https://api.chesly.app/v1/chats/chat_a/messages?limit=100&before=2026-11-20T10%3A00%3A00Z');
    expect(calls[0].method).toBe('GET');
    expect(messages).toEqual([
      { id: 'm3', mine: false, from: 'Mia Korhonen', text: 'See you there', at: '2026-11-20T09:00:00Z' },
      { id: 'm1', mine: true, from: 'Me', text: 'On my way', at: '2026-11-20T07:00:00Z' },
    ]);
  });

  it('reads the first page without before', async () => {
    const { fetch, calls } = fake([{ status: 200, json: { messages: [], next_cursor: null } }]);
    expect(await createCheslyInbox({ key: 'k', fetch }).messages('chat/a', 20)).toEqual([]);
    expect(calls[0].url).toBe('https://api.chesly.app/v1/chats/chat%2Fa/messages?limit=20');
  });

  it('sends with the idempotency key and a JSON body', async () => {
    const { fetch, calls } = fake([{ status: 201, json: { id: 'msg_1', delivery: { status: 'queued', error: null } } }]);
    const out = await createCheslyInbox({ key: 'k', fetch }).send('chat_a', 'I owe you $20 "soon"', 'draft-1');
    expect(calls[0].url).toBe('https://api.chesly.app/v1/chats/chat_a/messages');
    expect(calls[0].method).toBe('POST');
    expect(calls[0].headers['idempotency-key']).toBe('draft-1');
    expect(calls[0].headers['content-type']).toBe('application/json');
    expect(JSON.parse(calls[0].body)).toEqual({ text: 'I owe you $20 "soon"' });
    expect(out).toEqual({ id: 'msg_1', delivery: { status: 'queued', certain: true } });
  });

  it('reads a null delivery as sent', async () => {
    const { fetch } = fake([{ status: 201, json: { id: 'msg_2', delivery: null } }]);
    expect(await createCheslyInbox({ key: 'k', fetch }).send('chat_a', 'hi', 'draft-2'))
      .toEqual({ id: 'msg_2', delivery: { status: 'sent', certain: true } });
  });

  it('reads an uncertain failure', async () => {
    const { fetch, calls } = fake([{ status: 200, json: { id: 'msg_1', delivery: { status: 'failed', error: { code: 'timeout', certain: false } } } }]);
    expect(await createCheslyInbox({ key: 'k', fetch }).delivery('msg_1')).toEqual({ status: 'failed', certain: false });
    expect(calls[0].url).toBe('https://api.chesly.app/v1/messages/msg_1');
  });

  it('reads a failure that does not say it is certain as uncertain', async () => {
    const { fetch } = fake([
      { status: 200, json: { id: 'msg_1', delivery: { status: 'failed', error: null } } },
      { status: 200, json: { id: 'msg_1', delivery: { status: 'failed', error: { code: 'unknown' } } } },
      { status: 200, json: { id: 'msg_1', delivery: { status: 'failed' } } },
    ]);
    const inbox = createCheslyInbox({ key: 'k', fetch });
    for (let i = 0; i < 3; i += 1) expect(await inbox.delivery('msg_1')).toEqual({ status: 'failed', certain: false });
  });

  it('reads a certain failure and a delivered message', async () => {
    const { fetch } = fake([
      { status: 200, json: { id: 'msg_1', delivery: { status: 'failed', error: { code: 'rejected', certain: true } } } },
      { status: 200, json: { id: 'msg_1', delivery: { status: 'delivered', error: null } } },
    ]);
    const inbox = createCheslyInbox({ key: 'k', fetch });
    expect(await inbox.delivery('msg_1')).toEqual({ status: 'failed', certain: true });
    expect(await inbox.delivery('msg_1')).toEqual({ status: 'delivered', certain: true });
  });

  it.each([
    [401, 'invalid_api_key', 'key'], [402, 'api_plan_required', 'plan'], [403, 'insufficient_scope', 'scope'],
    [429, 'send_limit_reached', 'limit'], [409, 'message_request', 'refused'], [503, 'upstream_unavailable', 'down'],
    [429, 'rate_limited', 'limit'], [404, 'chat_not_found', 'refused'], [422, 'text_too_long', 'refused'],
    [400, 'unsupported_chat', 'refused'], [418, 'something_else', 'refused'], [500, 'internal', 'down'],
  ])('turns %i %s into %s', async (status, code, kind) => {
    const { fetch } = fake([{ status, json: { type: 'about:blank', title: 'x', status, code } }]);
    await expect(createCheslyInbox({ key: 'k', fetch }).send('chat_a', 'hi', 'draft-1')).rejects.toMatchObject({ kind });
  });

  it('carries retry_after on a limit', async () => {
    const { fetch } = fake([{ status: 429, json: { status: 429, code: 'send_limit_reached', retry_after: 12 } }]);
    await expect(createCheslyInbox({ key: 'k', fetch }).send('chat_a', 'hi', 'draft-1'))
      .rejects.toMatchObject({ kind: 'limit', retryIn: 12 });
  });

  it('maps an error without a body by its status', async () => {
    const { fetch } = fake([{ status: 401 }, { status: 502 }]);
    const inbox = createCheslyInbox({ key: 'k', fetch });
    await expect(inbox.people('Mia')).rejects.toMatchObject({ kind: 'key' });
    await expect(inbox.people('Mia')).rejects.toMatchObject({ kind: 'down' });
  });

  it('turns a thrown fetch into down', async () => {
    const { fetch } = fake([{ throws: true }]);
    await expect(createCheslyInbox({ key: 'k', fetch }).messages('chat_a', 10)).rejects.toMatchObject({ kind: 'down' });
  });

  it('turns six seconds of silence into down', async () => {
    vi.useFakeTimers();
    const { fetch } = fake([{ hangs: true }]);
    const pending = createCheslyInbox({ key: 'k', fetch }).messages('chat_a', 10);
    const settled = expect(pending).rejects.toMatchObject({ kind: 'down' });
    await vi.advanceTimersByTimeAsync(6000);
    await settled;
  });

  it('turns a garbled answer into down', async () => {
    const { fetch } = fake([{ status: 200, json: { nothing: true } }]);
    await expect(createCheslyInbox({ key: 'k', fetch }).people('Mia')).rejects.toMatchObject({ kind: 'down' });
  });
});

describe('the Chesly inbox, watched', () => {
  const MIA = { name: 'Mia Korhonen', network: 'telegram', chat: 'chat_mia', lastAt: '2026-11-24T16:00:20.000Z', unread: 1 };

  function watched(answers: StreamAnswer[] = []) {
    const s = streamFetch(answers);
    const w = fakeLife();
    const came: Arrival[] = [];
    createCheslyInbox({ key: 'ck_live_x', fetch: s.fetch }).watch((a) => came.push(a), w.life);
    return { ...s, ...w, came };
  }

  it('listens to the live stream of received messages, with the key', async () => {
    const s = watched();
    await s.advance(0);
    expect(s.calls).toHaveLength(1);
    expect(s.calls[0].url).toBe('https://api.chesly.app/v1/events/stream?types=message.received');
    expect(s.calls[0].headers).toMatchObject({ authorization: 'Bearer ck_live_x', accept: 'text/event-stream' });
    expect(s.calls[0].headers['last-event-id']).toBeUndefined();
  });

  it('brings a new message from the other person of a direct chat, and nothing else', async () => {
    const s = watched();
    await s.advance(0);
    const c = s.conns[0];
    c.push('retry: 3000\n\n: ping\n\n');
    c.push(sse('evt_1', 'message.received', said({ chat: 'chat_grp', type: 'group' })));
    c.push(sse('evt_2', 'message.received', said({ me: true })));
    c.push(sse('evt_3', 'message.sent', said()));
    c.push(sse('evt_4', 'message.received', said({ deleted: true })));
    c.push(sse('evt_5', 'message.received', said({ text: null })));
    c.push(sse('evt_6', 'message.received', said({ text: '   ' })));
    c.push('id: evt_7\nevent: message.received\ndata: {not json\n\n');
    await s.advance(0);
    expect(s.came).toEqual([]);
    const one = sse('evt_8', 'message.received', said({ id: 'msg_8' })).replace(/\n/g, '\r\n');
    c.push(one.slice(0, 17));
    await s.advance(0);
    expect(s.came).toEqual([]);
    c.push(one.slice(17));
    c.push(one);                                                   // at least once: the same event again
    await s.advance(0);
    expect(s.came).toEqual([{ person: MIA, message: { id: 'msg_8', mine: false, from: 'Mia Korhonen', text: 'I got us the table by the window.', at: '2026-11-24T16:00:20.000Z' } }]);
  });

  it('comes back after a drop, from the last event it handled, after the wait the stream asks for', async () => {
    const s = watched();
    await s.advance(0);
    s.conns[0].push('retry: 2000\n\n');
    s.conns[0].push(sse('evt_1', 'message.received', said({ id: 'msg_1' })));
    s.conns[0].push(sse('evt_2', 'message.received', said({ chat: 'chat_grp', type: 'group' })));
    s.conns[0].end();
    await s.advance(1_999);
    expect(s.calls).toHaveLength(1);
    await s.advance(1);
    expect(s.calls).toHaveLength(2);
    expect(s.calls[1].headers['last-event-id']).toBe('evt_2');
    s.conns[1].push(sse('evt_3', 'message.received', said({ id: 'msg_3', text: 'Here now' })));
    await s.advance(0);
    expect(s.came.map((a) => a.message.text)).toEqual(['I got us the table by the window.', 'Here now']);
  });

  it('waits longer after each failed open, starts over without the last id when it has expired, and stops on a refused key', async () => {
    const s = watched([
      { stream: true }, { status: 503 }, { throws: true }, { status: 410, json: { code: 'events_expired' } }, { status: 401, json: { code: 'invalid_api_key' } },
    ]);
    await s.advance(0);
    s.conns[0].push(sse('evt_1', 'message.received', said()));
    s.conns[0].end();
    await s.advance(3_000);
    expect(s.calls).toHaveLength(2);
    expect(s.waits()).toEqual([3_000]);
    await s.advance(3_000);
    expect(s.calls).toHaveLength(3);
    expect(s.waits()).toEqual([6_000]);
    await s.advance(6_000);
    expect(s.calls).toHaveLength(5);                               // the 410 tries again at once, without the id
    expect(s.calls.map((c) => c.headers['last-event-id'])).toEqual([undefined, 'evt_1', 'evt_1', 'evt_1', undefined]);
    expect(s.waits()).toEqual([]);
    await s.advance(600_000);
    expect(s.calls).toHaveLength(5);
  });

  it('never loops on an expired stream it has no id for', async () => {
    const s = watched([{ status: 410, json: { code: 'events_expired' } }]);
    await s.advance(0);
    expect(s.waits()).toEqual([3_000]);
  });

  it('starts over when the stream goes quiet past its pings', async () => {
    const s = watched();
    await s.advance(0);
    await s.advance(44_000);
    s.conns[0].push(': ping\n\n');
    await s.advance(44_000);
    expect(s.conns[0].aborted).toBe(false);
    await s.advance(1_000);
    expect(s.conns[0].aborted).toBe(true);
    await s.advance(3_000);
    expect(s.calls).toHaveLength(2);
  });

  it('stops reading when its life ends', async () => {
    const s = watched();
    await s.advance(0);
    s.end();
    await s.advance(0);
    expect(s.conns[0].aborted).toBe(true);
    s.conns[0].push(sse('evt_1', 'message.received', said()));
    await s.advance(600_000);
    expect(s.came).toEqual([]);
    expect(s.calls).toHaveLength(1);
    expect(s.waits()).toEqual([]);
  });
});
