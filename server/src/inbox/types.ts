import type { ClientMessage } from '@fidget/shared';

/** One more new message a script or the bench asks the sample inbox for on hello: from that chat, that long after the watch starts. */
export type { Arrive } from '@fidget/shared';
export interface InboxPerson { name: string; network: string; chat: string; lastAt: string | null; unread: number }
export interface InboxMessage { id: string; mine: boolean; from: string; text: string; at: string }   // at: ISO 8601
export interface Delivery { status: 'queued' | 'sent' | 'delivered' | 'failed'; certain: boolean }
export interface Arrival { person: InboxPerson; message: InboxMessage }   // a new message in a direct chat, written by the other person
/** A message the sample inbox gained in a session: one the wearer sent, or a reply that came. at: epoch milliseconds. */
export interface Added { chat: string; mine: boolean; text: string; at: number }
/** When a sample inbox was made (epoch milliseconds) and the zone it read its days in: one made again from these holds the same messages. */
export interface Made { at: number; zone: string }
/** What a watch lives by: it ends when `signal` aborts, and waits only with `after`, whose return cancels the wait. */
export interface WatchLife { signal: AbortSignal; after(ms: number, fn: () => void): () => void }
export interface Inbox {
  readonly sample: boolean;
  people(query: string): Promise<InboxPerson[]>;                       // direct chats whose name matches, most recent first
  recent(limit: number): Promise<InboxPerson[]>;                       // direct chats, most recent first
  names(): Promise<string[]>;                                          // full names of recent direct chats, for speech hints
  messages(chat: string, limit: number, before?: string): Promise<InboxMessage[]>;   // newest first, at most 100
  send(chat: string, text: string, key: string): Promise<{ id: string; delivery: Delivery }>;
  delivery(id: string): Promise<Delivery>;
  watch(on: (a: Arrival) => void, life: WatchLife): void;              // new messages as they come, until life.signal aborts
  /** The sample inbox only: what it gained in this session, whether its first new message has come, and when it was made, for a renewal to hand over. */
  handover?(): { added: Added[]; arrived: boolean; made: Made };
  /** The sample inbox only: a reply to a send is still to come. */
  owes?(): boolean;
}
export class InboxError extends Error {
  constructor(readonly kind: 'key' | 'plan' | 'scope' | 'limit' | 'down' | 'refused', readonly retryIn?: number) { super(kind); }
}
