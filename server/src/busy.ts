// A session the address may not open (it holds as many as the server allows): the socket is still taken, so the app can be
// told why, which it cannot read from a refused upgrade, and then closed.

import type { ServerEvent } from '@fidget/shared';

/** The server's end of a socket pair, as far as a refusal needs it. */
export interface Refusable {
  accept(): void;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export function refuseBusy(server: Refusable): void {
  server.accept();
  server.send(JSON.stringify({ t: 'error', kind: 'busy' } satisfies ServerEvent));
  server.close(1000);
}
