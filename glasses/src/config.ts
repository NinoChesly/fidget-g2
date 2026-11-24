// Where Fidget's server is. A build for the simulator can point elsewhere with VITE_FIDGET_URL.

export const HOSTED: string = '';   // the deployed server's session address, once there is one

const fromEnv: unknown = import.meta.env.VITE_FIDGET_URL;

export const SERVER_URL: string = (typeof fromEnv === 'string' && fromEnv !== '' ? fromEnv : '') || HOSTED || 'ws://127.0.0.1:8787/session';
