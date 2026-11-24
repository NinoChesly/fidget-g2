// The wearer's real inbox, read and written through the public Chesly API.
// Nothing here logs: not the key, not a URL with a query, not a message.

import { InboxError, type Delivery, type Inbox, type InboxMessage, type InboxPerson } from './types';

const TIMEOUT_MS = 6000;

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

export function createCheslyInbox(opts: { key: string; fetch: typeof fetch; base?: string }): Inbox {
  const base = (opts.base ?? 'https://api.chesly.app').replace(/\/+$/, '');
  const doFetch = opts.fetch;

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

    async names(): Promise<string[]> {
      const found = await chats(new URLSearchParams({ sort: 'recent', limit: '50' }));
      return found.map((c) => c.name);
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
  };
}
