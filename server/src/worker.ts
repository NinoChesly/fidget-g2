// The front door: a health check, the film answered in parts, and /session, which hands each glasses session to its own object
// once the meter says the address may open one more, and holds its place there until the session closes. A session past
// that is told the network is busy on a socket that then closes. A server that keeps its usage answers /usage with it.
// A path with no file is a 404: the site's own page for it to a browser, the plain words to anything else.

import type { Env } from './env';
import { refuseBusy } from './busy';
import { FILM_PATH, film } from './film';
import { health } from './health';
import { handOver } from './live/place';
import { keepsUsage, usageAnswer } from './usage';

export { Embedder } from './embedder-do';
export { MemoryDO } from './memory/memory-do';
export { MeterDO } from './meter-do';
export { SessionDO } from './session-do';

/** Where the static files may hold the site's page for a wrong address: served without its ending, or under its file name. */
const NOT_FOUND_PAGES = ['/404', '/404.html'] as const;

/**
 * The answer to a path with no file. A browser opening it (a GET that accepts text/html) gets the site's own page for a
 * wrong address, read from the static files and answered with status 404. Every other request, and a server whose files
 * hold no such page, gets the plain words.
 */
async function notFound(request: Request, assets: Fetcher | undefined): Promise<Response> {
  const plain = (): Response => new Response('not found', { status: 404 });
  if (request.method !== 'GET' || assets === undefined || !(request.headers.get('accept') ?? '').includes('text/html')) return plain();
  try {
    for (const path of NOT_FOUND_PAGES) {
      const page = await assets.fetch(new Request(new URL(path, request.url)));
      if (page.status === 200) return new Response(page.body, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
      await page.body?.cancel();
    }
  } catch {
    // files that cannot be read answer as files without the page do
  }
  return plain();
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/health') return health(env.VERSION);
    if (url.pathname === FILM_PATH) return film(request, env.ASSETS);
    if (request.method === 'GET' && url.pathname === '/usage' && keepsUsage(env.USAGE)) {
      const usage = await env.METER.getByName('meter').usage();
      if (usage) return usageAnswer(usage);
    }
    if (request.method === 'GET' && url.pathname === '/session') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('websocket only', { status: 426 });
      const address = request.headers.get('CF-Connecting-IP') ?? 'local';
      const meter = env.METER.getByName('meter');
      // The session object's own id is the ticket the meter holds its place under; the object gives it back when its socket
      // closes, and here when it never took the socket.
      const id = env.SESSION.newUniqueId();
      const ticket = id.toString();
      if (!(await meter.open(address, ticket))) {
        const { 0: client, 1: server } = new WebSocketPair();
        refuseBusy(server);
        return new Response(null, { status: 101, webSocket: client });
      }
      try {
        // live-answers: the rough place of the connection, from request.cf, handed to the session's object in a header set here, never
        // one a client sent. A city, not a street; never stored, never logged.
        const answer = await env.SESSION.get(id).fetch(handOver(request, request.cf));
        if (answer.status !== 101) await meter.closed(ticket);
        return answer;
      } catch (err) {
        await meter.closed(ticket);
        throw err;
      }
    }
    return notFound(request, env.ASSETS);
  },
} satisfies ExportedHandler<Env>;
