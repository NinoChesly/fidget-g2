// The embedder's container between lines: it stays up an hour with no line, so a visitor who comes soon after another pays no start.
import { describe, expect, it, vi } from 'vitest';

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    constructor(readonly ctx: unknown, readonly env: unknown) {}
  },
}));

import { EMBED_IDLE_MS, Embedder } from '../src/embedder-do';

describe('the embedder between lines', () => {
  it('sleeps after an hour with no line', () => {
    expect(EMBED_IDLE_MS).toBe(60 * 60_000);
  });

  it('gives its container that time as it starts it', async () => {
    const set: number[] = [];
    const container = {
      running: false, images: { base: 'base' },
      start() { this.running = true; },
      setInactivityTimeout: async (ms: number) => { set.push(ms); },
      getTcpPort: () => ({ fetch: async () => new Response('ok') }),
    };
    const embedder = new Embedder({ container } as never, {} as never);
    const res = await embedder.fetch(new Request('http://embedder/wake', { method: 'POST' }));
    expect(res.status).toBe(204);
    expect(set).toEqual([EMBED_IDLE_MS]);
  });
});
