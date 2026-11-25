// Where Fidget's server is: the hosted one. A build can point elsewhere with VITE_FIDGET_URL,
// such as a server on your own computer (ws://127.0.0.1:8787/session).

export const HOSTED: string = 'wss://fidget-g2.fidget-server.workers.dev/session';

const fromEnv: unknown = import.meta.env.VITE_FIDGET_URL;

export const SERVER_URL: string = typeof fromEnv === 'string' && fromEnv !== '' ? fromEnv : HOSTED;
