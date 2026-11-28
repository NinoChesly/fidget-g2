// The writer's instructions are marked for the provider's prompt cache on their way out. They are the same words for every
// request of a kind, so every request after the first reads them from the cache. What the model reads stays the same, and
// nothing else of a request moves.

import { describe, expect, it } from 'vitest';
import { anthropicClient, cached } from '../src/writer/claude';
import { systemFor, type WriteJob } from '../src/writer/prompts';

const KINDS: WriteJob['kind'][] = ['ask', 'tell', 'reply', 'summary', 'inbox', 'gist', 'chat', 'whisper', 'pledge', 'promises', 'nudge', 'confirm', 'recall'];
const marked = (text: string) => [{ type: 'text', text, cache_control: { type: 'ephemeral' } }];

describe('the writer\'s instructions, marked for the cache', () => {
  it('puts each kind\'s instructions in one block with the same words, marked for the cache', () => {
    for (const kind of KINDS) {
      const system = systemFor(kind);
      expect(cached({ system }).system, kind).toEqual(marked(system));
    }
    const waiting = systemFor('inbox', true);
    expect(waiting).not.toBe(systemFor('inbox'));
    expect(cached({ system: waiting }).system).toEqual(marked(waiting));
  });

  it('leaves the rest of a request as it was, and the request it was given untouched', () => {
    const messages = [{ role: 'user', content: 'What did Jonas ask?' }];
    const tools = [{ name: 'look' }];
    const params = { model: 'claude-opus-5-5', speed: 'fast', output_config: { effort: 'low' }, max_tokens: 1024, system: 'Be brief.', messages, tools };
    const out = cached(params);
    const { system: _marked, ...rest } = out;
    const { system: _plain, ...before } = params;
    expect(rest).toEqual(before);
    expect(out.messages).toBe(messages);
    expect(out.tools).toBe(tools);
    expect(params.system).toBe('Be brief.');
  });

  it('marks nothing where a request has no instructions in plain words', () => {
    const blocks = [{ type: 'text', text: 'Be brief.' }];
    expect(cached({ system: blocks }).system).toBe(blocks);
    expect(cached({ messages: [] })).toEqual({ messages: [] });
    expect(cached({ system: '' }).system).toBe('');
  });

  it('is how the real client sends a request, at either speed', async () => {
    const bodies: Record<string, unknown>[] = [];
    const refuse = async (_url: unknown, init?: { body?: unknown }): Promise<Response> => {
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'a test sends nothing' } }), {
        status: 400, headers: { 'content-type': 'application/json' },
      });
    };
    const client = anthropicClient('no-key-a-test', refuse as unknown as typeof fetch);
    const system = systemFor('whisper');
    const request = { model: 'claude-opus-5-5', max_tokens: 1024, system, messages: [{ role: 'user', content: 'How far away is the moon?' }] };
    await client.beta.messages.stream({ ...request, speed: 'fast' }).finalMessage().catch(() => {});
    await client.beta.messages.stream(request).finalMessage().catch(() => {});
    expect(bodies).toHaveLength(2);
    expect(bodies[0].system).toEqual(marked(system));
    expect(bodies[0].speed).toBe('fast');
    expect(bodies[1].system).toEqual(marked(system));
    expect(bodies[1]).not.toHaveProperty('speed');
    expect(bodies[0].messages).toEqual(request.messages);
  });
});
