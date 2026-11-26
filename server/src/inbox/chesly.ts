// The wearer's real inbox, read and written through the public Chesly API.
// Nothing here logs: not the key, not a URL with a query, not a message.

import { InboxError, type Arrival, type Delivery, type Inbox, type InboxMessage, type InboxPerson, type WatchLife } from './types';

const TIMEOUT_MS = 6000;
// names() opens a session: a failure that may pass (down, or a limit) is tried again after these waits, then given up.
const NAMES_WAITS_MS = [500, 1_500];
const RETRY_AFTER_MAX_MS = 5_000;   // a limit's own retry_after is waited for only up to this long
const STREAM_RETRY_MS = 3_000;      // the wait before coming back after a drop, unless the stream asks for another
const STREAM_WAIT_MAX_MS = 30_000;  // a failed open waits the retry, then twice that, up to this
const STREAM_QUIET_MS = 45_000;     // a ping comes every 15 s: this long with no byte is a stream that is gone
const SEEN_MAX = 200;               // event ids kept, so an event that comes twice is handled once

type Kind = InboxError['kind'];

const KIND_BY_CODE: Record<string, Kind> = {
  invalid_api_key: 'key',
  api_plan_required: 'plan',
  insufficient_scope: 'scope',
  rate_limited: 'limit',
  send_limit_reached: 'limit',
  message_request: 'refused',
  unsupported_chat: 'refused',
  chat_not_found: 'refused',
  text_too_long: 'refused',
};

const KIND_BY_STATUS: Record<number, Kind> = { 401: 'key', 402: 'plan', 403: 'scope', 429: 'limit' };

interface ApiChat {
  id: string;
  network: string;
  name: string;
  type: string;
  last_message_at: string | null;
  is_archived: boolean;
  is_message_request: boolean;
  unread_count?: number;
}

interface ApiMessage {
  id: string;
  text?: string | null;
  sent_at: string;
  deleted?: boolean;
  sender?: { name?: string | null; is_me?: boolean } | null;
}

interface ApiDelivery {
  status: Delivery['status'];
  error?: { code?: string; certain?: boolean } | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function problem(status: number, body: unknown): InboxError {
  const code = isRecord(body) && typeof body.code === 'string' ? body.code : '';
  const kind: Kind = KIND_BY_CODE[code] ?? (status >= 500 ? 'down' : KIND_BY_STATUS[status] ?? 'refused');
  const after = isRecord(body) ? body.retry_after : undefined;
  const retryIn = kind === 'limit' && typeof after === 'number' && Number.isFinite(after) && after >= 0 ? after : undefined;
  return new InboxError(kind, retryIn);
}

/** How long names() waits before its next try after this failure, the `tried`-th; null when it tries no more. */
function namesAgainIn(err: unknown, tried: number): number | null {
  if (!(err instanceof InboxError) || tried >= NAMES_WAITS_MS.length) return null;
  if (err.kind === 'down') return NAMES_WAITS_MS[tried];
  if (err.kind !== 'limit') return null;
  const asked = (err.retryIn ?? 0) * 1000;
  return asked <= RETRY_AFTER_MAX_MS ? Math.max(NAMES_WAITS_MS[tried], asked) : null;
}

function readDelivery(value: unknown): Delivery {
  if (value == null) return { status: 'sent', certain: true };
  if (!isRecord(value)) throw new InboxError('down');
  const d = value as unknown as ApiDelivery;
  if (d.status !== 'queued' && d.status !== 'sent' && d.status !== 'delivered' && d.status !== 'failed') throw new InboxError('down');
  if (d.status !== 'failed') return { status: d.status, certain: true };
  // Only a failure the API says is certain reads as certainly not sent: otherwise the message may still have gone.
  return { status: 'failed', certain: d.error?.certain === true };
}

function isDirectPerson(chat: unknown): chat is ApiChat {
  return isRecord(chat)
    && chat.type === 'dm'
    && chat.is_message_request === false
    && chat.is_archived === false
    && typeof chat.id === 'string'
    && typeof chat.name === 'string'
    && typeof chat.network === 'string';
}

function personOf(c: ApiChat): InboxPerson {
  const unread = typeof c.unread_count === 'number' && Number.isInteger(c.unread_count) && c.unread_count > 0 ? c.unread_count : 0;
  return { name: c.name, network: c.network, chat: c.id, lastAt: c.last_message_at ?? null, unread };
}

interface StreamEvent { id: string; type: string; data: string }

/** Reads server-sent events from text as it comes: feed it chunks, and it calls back each whole event and each retry. */
function sseReader(onEvent: (e: StreamEvent) => void, onRetry: (ms: number) => void): (chunk: string) => void {
  let buffer = '';
  let id = '';
  let type = '';
  let data: string[] = [];
  const line = (text: string): void => {
    if (text === '') {
      if (data.length > 0) onEvent({ id, type: type || 'message', data: data.join('\n') });
      type = '';
      data = [];
      return;
    }
    if (text.startsWith(':')) return;
    const colon = text.indexOf(':');
    const field = colon < 0 ? text : text.slice(0, colon);
    const value = colon < 0 ? '' : text.slice(colon + 1).replace(/^ /, '');
    if (field === 'data') data.push(value);
    else if (field === 'event') type = value;
    else if (field === 'id' && !value.includes('\0')) id = value;
    else if (field === 'retry' && /^\d+$/.test(value)) onRetry(Number(value));
  };
  return (chunk) => {
    buffer += chunk;
    for (;;) {
      const end = buffer.search(/\r\n|\r|\n/);
      // A lone \r at the end may be the first half of \r\n: wait for the next chunk.
      if (end < 0 || (end === buffer.length - 1 && buffer[end] === '\r')) return;
      const width = buffer.startsWith('\r\n', end) ? 2 : 1;
      line(buffer.slice(0, end));
      buffer = buffer.slice(end + width);
    }
  };
}

/** A new message from the other person of a direct chat, from a `message.received` event; anything else is null. */
function arrivalOf(json: string): Arrival | null {
  let event: unknown;
  try {
    event = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isRecord(event) || event.type !== 'message.received' || !isRecord(event.data)) return null;
  const { message, chat } = event.data;
  if (!isRecord(message) || !isRecord(chat)) return null;
  if (chat.type !== 'dm' || typeof chat.id !== 'string' || typeof chat.name !== 'string' || typeof chat.network !== 'string') return null;
  const m = message as unknown as ApiMessage;
  if (m.sender?.is_me !== false || m.deleted || typeof m.text !== 'string' || m.text.trim() === '') return null;
  if (typeof m.id !== 'string' || typeof m.sent_at !== 'string') return null;
  return {
    person: { name: chat.name, network: chat.network, chat: chat.id, lastAt: m.sent_at, unread: 1 },
    message: { id: m.id, mine: false, from: m.sender.name ?? chat.name, text: m.text, at: m.sent_at },
  };
}

/** wait: how names() waits between its tries (a timer when left out). */
export function createCheslyInbox(opts: { key: string; fetch: typeof fetch; base?: string; wait?: (ms: number) => Promise<void> }): Inbox {
  const base = (opts.base ?? 'https://api.chesly.app').replace(/\/+$/, '');
  const doFetch = opts.fetch;
  const wait = opts.wait ?? ((ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); }));

  async function call(path: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      let response: Response;
      try {
        response = await doFetch(base + path, {
          method: init.method ?? 'GET',
          headers: { authorization: `Bearer ${opts.key}`, accept: 'application/json', ...init.headers },
          body: init.body,
          signal: controller.signal,
        });
      } catch {
        throw new InboxError('down');
      }
      let body: unknown = null;
      try {
        const text = await response.text();
        body = text ? JSON.parse(text) : null;
      } catch {
        if (controller.signal.aborted) throw new InboxError('down');
        body = null;
      }
      if (!response.ok) throw problem(response.status, body);
      return body;
    } finally {
      clearTimeout(timer);
    }
  }

  /** The live stream of received messages, for as long as the life lasts: it comes back after a drop, from the last event handled. */
  function watch(on: (a: Arrival) => void, life: WatchLife): void {
    let last: string | null = null;
    let retry = STREAM_RETRY_MS;
    let failed = 0;
    const seen: string[] = [];

    const handle = (e: StreamEvent): void => {
      if (e.id && seen.includes(e.id)) return;
      if (e.id) {
        seen.push(e.id);
        if (seen.length > SEEN_MAX) seen.shift();
      }
      const arrival = e.type === 'message.received' ? arrivalOf(e.data) : null;
      if (e.id) last = e.id;
      if (arrival) on(arrival);
    };

    /** One stream, until it ends. What happens next: open again after a wait, at once, or never. */
    const once = async (): Promise<'opened' | 'failed' | 'expired' | 'stop'> => {
      const ctrl = new AbortController();
      const stopIt = () => ctrl.abort();
      life.signal.addEventListener('abort', stopIt, { once: true });
      let quiet = () => {};
      const watchQuiet = () => { quiet(); quiet = life.after(STREAM_QUIET_MS, stopIt); };
      try {
        let response: Response;
        try {
          watchQuiet();
          response = await doFetch(`${base}/v1/events/stream?types=message.received`, {
            headers: {
              authorization: `Bearer ${opts.key}`, accept: 'text/event-stream',
              ...(last ? { 'last-event-id': last } : {}),
            },
            signal: ctrl.signal,
          });
        } catch {
          return 'failed';
        }
        if (response.status === 410) {
          if (last === null) return 'failed';   // nothing to forget: a wait, never a loop
          last = null;
          return 'expired';
        }
        if (!response.ok || !response.body) {
          const kind = KIND_BY_STATUS[response.status];
          return kind === 'key' || kind === 'plan' || kind === 'scope' ? 'stop' : 'failed';
        }
        const read = sseReader(handle, (ms) => { retry = ms; });
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done || life.signal.aborted) break;
            watchQuiet();
            read(decoder.decode(value, { stream: true }));
          }
        } catch {
          // a drop: the stream is opened again
        } finally {
          reader.cancel().catch(() => {});
        }
        return 'opened';
      } finally {
        quiet();
        life.signal.removeEventListener('abort', stopIt);
      }
    };

    const wait = (ms: number) => new Promise<void>((resolve) => {
      const done = () => { cancel(); life.signal.removeEventListener('abort', done); resolve(); };
      const cancel = life.after(ms, done);
      life.signal.addEventListener('abort', done, { once: true });
    });

    void (async () => {
      while (!life.signal.aborted) {
        const next = await once();
        if (next === 'stop' || life.signal.aborted) return;
        if (next === 'expired') continue;
        failed = next === 'opened' ? 0 : failed + 1;
        await wait(Math.min(retry * 2 ** Math.max(0, failed - 1), STREAM_WAIT_MAX_MS));
      }
    })();
  }

  async function chats(params: URLSearchParams): Promise<ApiChat[]> {
    const body = await call(`/v1/chats?${params}`);
    if (!isRecord(body) || !Array.isArray(body.chats)) throw new InboxError('down');
    return body.chats.filter(isDirectPerson);
  }

  return {
    sample: false,

    async people(query: string): Promise<InboxPerson[]> {
      const found = await chats(new URLSearchParams({ q: query, sort: 'recent', limit: '10' }));
      return found.map(personOf);
    },

    async recent(limit: number): Promise<InboxPerson[]> {
      const found = await chats(new URLSearchParams({ sort: 'recent', limit: String(Math.max(1, Math.min(Math.floor(limit), 50))) }));
      return found.map(personOf);
    },

    // A session opens on it, so a failure that may pass is tried again.
    async names(): Promise<string[]> {
      for (let tried = 0; ; tried += 1) {
        try {
          const found = await chats(new URLSearchParams({ sort: 'recent', limit: '50' }));
          return found.map((c) => c.name);
        } catch (err) {
          const ms = namesAgainIn(err, tried);
          if (ms === null) throw err;
          await wait(ms);
        }
      }
    },

    async messages(chat: string, limit: number, before?: string): Promise<InboxMessage[]> {
      const params = new URLSearchParams({ limit: String(Math.max(1, Math.min(Math.floor(limit), 100))) });
      if (before) params.set('before', before);
      const body = await call(`/v1/chats/${encodeURIComponent(chat)}/messages?${params}`);
      if (!isRecord(body) || !Array.isArray(body.messages)) throw new InboxError('down');
      const out: InboxMessage[] = [];
      for (const raw of body.messages as unknown[]) {
        if (!isRecord(raw)) continue;
        const m = raw as unknown as ApiMessage;
        if (m.deleted || typeof m.text !== 'string' || m.text.trim() === '') continue;
        if (typeof m.id !== 'string' || typeof m.sent_at !== 'string') continue;
        out.push({ id: m.id, mine: m.sender?.is_me === true, from: m.sender?.name ?? '', text: m.text, at: m.sent_at });
      }
      return out;
    },

    async send(chat: string, text: string, key: string): Promise<{ id: string; delivery: Delivery }> {
      const body = await call(`/v1/chats/${encodeURIComponent(chat)}/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': key },
        body: JSON.stringify({ text }),
      });
      if (!isRecord(body) || typeof body.id !== 'string') throw new InboxError('down');
      return { id: body.id, delivery: readDelivery(body.delivery) };
    },

    async delivery(id: string): Promise<Delivery> {
      const body = await call(`/v1/messages/${encodeURIComponent(id)}`);
      if (!isRecord(body)) throw new InboxError('down');
      return readDelivery(body.delivery);
    },

    watch,
  };
}
