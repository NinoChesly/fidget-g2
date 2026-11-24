import { describe, expect, it } from 'vitest';
import { choice, createJev, noul } from '../src/jev/client';
import { fake } from './fake-fetch';

describe('the Jev client', () => {
  it('posts the state and the questions and reads the answers', async () => {
    const { fetch, calls } = fake([{ status: 200, json: { model: 'jev-latest', answers: { a: { noul: 0.91 } }, usage: { input_tokens: 412 } } }]);
    const seen: number[] = [];
    const out = await createJev({ key: 'tk', fetch, onTokens: (n) => seen.push(n) }).ask({ line: '«hi»' }, { a: { type: 'noul', instructions: 'Is it?' } });
    expect(calls[0].url).toBe('https://api.typesafe.ai/v1/systemone');
    expect(calls[0].method).toBe('POST');
    expect(calls[0].headers.authorization).toBe('Bearer tk');
    expect(calls[0].headers['content-type']).toBe('application/json');
    expect(JSON.parse(calls[0].body)).toEqual({ model: 'jev-latest', state: { line: '«hi»' }, questions: { a: { type: 'noul', instructions: 'Is it?' } } });
    expect(out).toEqual({ answers: { a: { noul: 0.91 } }, tokens: 412 });
    expect(seen).toEqual([412]);
  });

  it('reads 402 as out of credit, without a retry', async () => {
    const { fetch, calls } = fake([{ status: 402, json: { error: 'credit' } }, { status: 200, json: { answers: {}, usage: { input_tokens: 1 } } }]);
    await expect(createJev({ key: 'tk', fetch }).ask({}, {})).rejects.toMatchObject({ kind: 'credit' });
    expect(calls).toHaveLength(1);
  });

  it('retries a 503 once, then says down', async () => {
    const { fetch, calls } = fake([{ status: 503 }, { status: 503 }, { status: 200, json: { answers: {}, usage: { input_tokens: 1 } } }]);
    await expect(createJev({ key: 'tk', fetch }).ask({}, {})).rejects.toMatchObject({ kind: 'down' });
    expect(calls).toHaveLength(2);
  });

  it('answers after one retried 429', async () => {
    const { fetch, calls } = fake([{ status: 429 }, { status: 200, json: { answers: { a: { noul: 0.2 } }, usage: { input_tokens: 9 } } }]);
    const out = await createJev({ key: 'tk', fetch }).ask({}, { a: { type: 'noul', instructions: 'Is it?' } });
    expect(calls).toHaveLength(2);
    expect(out).toEqual({ answers: { a: { noul: 0.2 } }, tokens: 9 });
  });

  it('retries a thrown fetch once, then says down', async () => {
    const { fetch, calls } = fake([{ throws: true }, { throws: true }]);
    await expect(createJev({ key: 'tk', fetch }).ask({}, {})).rejects.toMatchObject({ kind: 'down' });
    expect(calls).toHaveLength(2);
  });

  it('gives up after the timeout', async () => {
    const { fetch } = fake([{ hangs: true }]);
    const started = Date.now();
    await expect(createJev({ key: 'tk', fetch }).ask({}, {}, 50)).rejects.toMatchObject({ kind: 'timeout' });
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('reads a noul and a choice, and nothing else', () => {
    expect(noul({ noul: 0.7 })).toBe(0.7);
    expect(noul({ noul: 1.4 })).toBeNull();
    expect(noul({ noul: '0.7' })).toBeNull();
    expect(noul(null)).toBeNull();
    expect(choice({ choice: 'tell', confidence: 0.9, probabilities: { tell: 0.83, ask: 0.1 } })).toEqual({ choice: 'tell', p: 0.83 });
    expect(choice({ choice: 'tell' })).toBeNull();
    expect(choice('tell')).toBeNull();
  });
});
