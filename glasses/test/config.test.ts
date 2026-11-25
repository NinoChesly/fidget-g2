import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

const ORIGIN = 'fidget-g2.fidget-server.workers.dev';

interface Permission { name: string; desc: string; whitelist?: string[] }

function manifest(): { permissions: Permission[] } {
  return JSON.parse(readFileSync(fileURLToPath(new URL('../app.json', import.meta.url)), 'utf8'));
}

async function config(url: string) {
  vi.resetModules();
  vi.stubEnv('VITE_FIDGET_URL', url);
  return import('../src/config');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('where Fidget\'s server is', () => {
  it('is the hosted server, unless a build says otherwise', async () => {
    const { HOSTED, SERVER_URL } = await config('');
    expect(HOSTED).toBe(`wss://${ORIGIN}/session`);
    expect(SERVER_URL).toBe(HOSTED);
  });

  it('is the address a build names with VITE_FIDGET_URL', async () => {
    const { SERVER_URL } = await config('ws://127.0.0.1:8787/session');
    expect(SERVER_URL).toBe('ws://127.0.0.1:8787/session');
  });
});

describe('the package\'s network permission', () => {
  it('reaches the hosted server and nothing else', () => {
    const network = manifest().permissions.filter((p) => p.name === 'network');
    expect(network).toHaveLength(1);
    expect(network[0].whitelist).toEqual([`https://${ORIGIN}`, `wss://${ORIGIN}`]);
  });
});
