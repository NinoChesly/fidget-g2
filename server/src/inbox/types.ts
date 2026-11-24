export interface InboxPerson { name: string; network: string; chat: string; lastAt: string | null; unread: number }
export interface InboxMessage { id: string; mine: boolean; from: string; text: string; at: string }   // at: ISO 8601
export interface Delivery { status: 'queued' | 'sent' | 'delivered' | 'failed'; certain: boolean }
export interface Inbox {
  readonly sample: boolean;
  people(query: string): Promise<InboxPerson[]>;                       // direct chats whose name matches, most recent first
  recent(limit: number): Promise<InboxPerson[]>;                       // direct chats, most recent first
  names(): Promise<string[]>;                                          // full names of recent direct chats, for speech hints
  messages(chat: string, limit: number, before?: string): Promise<InboxMessage[]>;   // newest first, at most 100
  send(chat: string, text: string, key: string): Promise<{ id: string; delivery: Delivery }>;
  delivery(id: string): Promise<Delivery>;
}
export class InboxError extends Error {
  constructor(readonly kind: 'key' | 'plan' | 'scope' | 'limit' | 'down' | 'refused', readonly retryIn?: number) { super(kind); }
}
