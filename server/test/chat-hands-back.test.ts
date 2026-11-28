// A question that reached the writer of general answers but is about the wearer's own things (his messages, who is waiting on him,
// what he promised or may be forgetting) is handed back: that writer replies "Mine.", and the question is answered from the inbox.
// He never says he cannot see the wearer's messages.
import { describe, expect, it } from 'vitest';
import { Turn, type TurnDeps, type TurnStart } from '../src/engine/turn';
import { createWriter, type AnthropicLike, type StreamLike } from '../src/writer/claude';
import { systemFor, type WriteJob } from '../src/writer/prompts';
import { NAMES, NOW, ZONE, recorder, recordingInbox, scriptedJev, scriptedWriter, type JevScript, type WriteScript } from './fakes';

/** A client whose one stream says these pieces. */
function saying(deltas: string[]): AnthropicLike {
  return {
    beta: {
      messages: {
        stream() {
          async function* events() {
            yield { type: 'message_start' };
            yield { type: 'content_block_start' };
            for (const text of deltas) yield { type: 'content_block_delta', delta: { type: 'text_delta', text } };
            yield { type: 'message_stop' };
          }
          const stream: StreamLike = {
            [Symbol.asyncIterator]: () => events(),
            finalMessage: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: deltas.join('') }] }),
          };
          return stream;
        },
      },
    },
  } as AnthropicLike;
}

const AT = '2026-11-25T15:00:00Z';
const CHAT: WriteJob = { kind: 'chat', question: 'Am I missing anything?', now: AT };

describe('the writer of general answers', () => {
  it('is told that the wearer\'s own things are answered elsewhere, to hand such a question back, and never to say it cannot see them', () => {
    const s = systemFor('chat');
    expect(s).toContain('reply with exactly: Mine.');
    expect(s).toContain('Never say that you cannot see');
    // Only a question is handed back. A remark that tells him something (a fact about someone, a plan) asks for nothing the inbox
    // holds: handed back, it was answered from the inbox and so never noted (the judges' step with Anna's new flat).
    expect(s).toContain('When they ask a question whose answer only those hold');
    expect(s).toContain('A remark that tells you something, such as a fact about someone or a plan of their own, asks for nothing of those: answer it as any other line.');
    expect(systemFor('whisper')).not.toContain('Mine.');
  });

  it('reads "Mine." as a question handed back, and shows none of it', async () => {
    const seen: string[] = [];
    expect(await createWriter({ client: saying(['Mine', '.']), zone: 'UTC', hedgeMs: 0 }).write(CHAT, (s) => seen.push(s))).toEqual({ ok: false, why: 'mine' });
    expect(seen).toEqual([]);
  });

  it('answers as ever when it is a general question', async () => {
    expect(await createWriter({ client: saying(['About 384,400 km.']), zone: 'UTC', hedgeMs: 0 }).write({ ...CHAT, question: 'How far away is the moon?' }, () => {})).toEqual({ ok: true, text: 'About 384,400 km.' });
  });
});

function rig(judge: JevScript['judge'], writes: WriteScript[]) {
  const { events, emit } = recorder();
  const writer = scriptedWriter(writes);
  let n = 0;
  const deps: TurnDeps = { inbox: recordingInbox(() => NOW, {}), jev: scriptedJev({ judge }), writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => `d${++n}` };
  const start: TurnStart = { held: true, lens: null };
  return { deps, start, events, writer };
}

describe('a question about the wearer\'s own things that was read as a general one', () => {
  it('is answered from the inbox once its writer hands it back', async () => {
    const r = rig({ for_fidget: 0.95, verb: 'ask', person: 'none', about: 'world', answerable: 0.6 }, [
      { result: { ok: false, why: 'mine' } },
      { words: ['Mia is waiting and asks if you are on your way.'], steps: [{ head: ['from', '1'] }] },
    ]);
    const end = await new Turn(r.deps, r.start).final('Am I missing anything?');
    expect(r.writer.jobs.map((j) => j.kind)).toEqual(['chat', 'inbox']);
    expect(r.writer.jobs[1]).toMatchObject({ kind: 'inbox', question: 'Am I missing anything?' });
    const last = r.events.at(-1);
    expect(last).toMatchObject({ t: 'answer', text: 'Mia is waiting and asks if you are on your way.' });
    expect(end.kind).toBe('answer');
    expect(r.events.some((e) => e.t === 'error')).toBe(false);
  });

  it('a general question is still answered by that writer alone', async () => {
    const r = rig({ for_fidget: 0.95, verb: 'ask', person: 'none', about: 'world', answerable: 0.95 }, [{ words: ['About 384,400 km.'] }]);
    await new Turn(r.deps, r.start).final('How far away is the moon?');
    expect(r.writer.jobs.map((j) => j.kind)).toEqual(['chat']);
    expect(r.events.at(-1)).toMatchObject({ t: 'answer', text: 'About 384,400 km.' });
  });
});
