import { describe, expect, it } from 'vitest';
import { health } from '../src/health';

describe('the health check', () => {
  it('answers ok, with the commit the server was deployed from when it was given one', async () => {
    expect(await health(undefined).text()).toBe('ok');
    expect(await health('').text()).toBe('ok');
    const deployed = health('0b21c79');
    expect(deployed.status).toBe(200);
    expect(await deployed.text()).toBe('ok 0b21c79');
  });
});
