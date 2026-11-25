// The front door: a health check, and /session, which hands each glasses session to its own object
// once the meter says the address may open one more.

import type { Env } from './env';
import { health } from './health';

export { MeterDO } from './meter-do';
export { SessionDO } from './session-do';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/health') return health(env.VERSION);
    if (request.method === 'GET' && url.pathname === '/session') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('websocket only', { status: 426 });
      const address = request.headers.get('CF-Connecting-IP') ?? 'local';
      const allowed = await env.METER.getByName('meter').open(address);
      if (!allowed) return new Response('too many sessions', { status: 429 });
      return env.SESSION.get(env.SESSION.newUniqueId()).fetch(request);
    }
    return new Response('not found', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
