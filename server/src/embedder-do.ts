// Fidget's embedder on Cloudflare: a Durable Object with a container of its own (server/embedder/, sherpa-onnx and 3D-Speaker's
// ERes2Net). It starts the container on the first request, waits for it to answer, and hands each line's sound to it for its print.
// The container goes to sleep after EMBED_IDLE_MS with nothing to do. Nothing is logged, and nothing of a line is kept.

import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';

const PORT = 8080;
export const EMBED_IDLE_MS = 60 * 60_000;   // the container sleeps after this long with no line: an hour, so a visitor soon after another pays no start
const READY_MS = 60_000;                      // a container that does not answer within this long of its start is not used
const READY_POLL_MS = 250;

export class Embedder extends DurableObject<Env> {
  private ready: Promise<void> | null = null;

  /** POST /embed with a line's sound: its print, from the container. POST /wake: only starts the container, so a line soon after pays no start. */
  async fetch(request: Request): Promise<Response> {
    const container = this.ctx.container;
    if (!container) return new Response('no container', { status: 503 });
    try {
      await (this.ready ??= this.start(container));
    } catch {
      this.ready = null;
      return new Response('not ready', { status: 503 });
    }
    if (new URL(request.url).pathname === '/wake') return new Response(null, { status: 204 });
    const res = await container.getTcpPort(PORT).fetch('http://embedder/embed', { method: 'POST', body: await request.arrayBuffer() });
    if (res.status >= 500) this.ready = null;
    return res;
  }

  private async start(container: Container): Promise<void> {
    if (!container.running) {
      container.start({ image: container.images.base, instance: 'basic', enableInternet: false });
    }
    await container.setInactivityTimeout(EMBED_IDLE_MS);
    const until = Date.now() + READY_MS;
    for (;;) {
      try {
        const res = await container.getTcpPort(PORT).fetch('http://embedder/health');
        if (res.ok) return;
      } catch {
        // not listening yet
      }
      if (Date.now() > until) throw new Error('embedder did not start');
      await new Promise((r) => setTimeout(r, READY_POLL_MS));
    }
  }
}
