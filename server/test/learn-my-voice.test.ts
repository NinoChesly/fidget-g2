// "Fidget, learn my voice." He does learn voices, and said he could not: the writer of general answers knew nothing of it. Asked by
// the wearer to learn their voice, that writer now replies "Teach.", and the lens begins the reading that teaches it, as the phone
// page's button does. With a voice taught already, he says so.
import { describe, expect, it } from 'vitest';
import { TAUGHT, Turn, type TurnDeps, type TurnStart } from '../src/engine/turn';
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
const CHAT: WriteJob = { kind: 'chat', question: 'Learn my voice.', now: AT };
const WHISPER: WriteJob = { kind: 'whisper', question: 'Learn my voice.', now: AT };

describe('the writer of general answers, asked to learn the wearer\'s voice', () => {
  it('is told that he does learn voices, to reply Teach. when the wearer asks, and never to say he cannot', () => {
    const s = systemFor('chat');
    expect(s).toContain('You do learn voices: the wearer\'s own, when they read you a short text, and those of people who say who they are.');
    expect(s).toContain('reply with exactly: Teach.');
    expect(s).toContain('Never say that you cannot learn voices.');
    expect(systemFor('whisper')).not.toContain('Teach.');   // an overheard line never starts a reading
  });

  it('reads "Teach." as that, shows none of it, and reads it so for a line said to him only', async () => {
    const seen: string[] = [];
    expect(await createWriter({ client: saying(['Tea', 'ch.']), zone: 'UTC', hedgeMs: 0 }).write(CHAT, (s) => seen.push(s))).toEqual({ ok: false, why: 'teach' });
    expect(seen).toEqual([]);
    expect(await createWriter({ client: saying(['Teach.']), zone: 'UTC', hedgeMs: 0 }).write(WHISPER, () => {})).toEqual({ ok: true, text: 'Teach.' });
  });
});

function rig(judge: JevScript['judge'], writes: WriteScript[], taught?: boolean) {
  const { events, emit } = recorder();
  const writer = scriptedWriter(writes);
  let n = 0;
  const deps: TurnDeps = { inbox: recordingInbox(() => NOW, {}), jev: scriptedJev({ judge }), writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => `d${++n}` };
  const start: TurnStart = { held: true, lens: null, ...(taught === undefined ? {} : { taught: () => taught }) };
  return { deps, start, events, writer };
}

const ASKED = { for_fidget: 0.95, verb: 'ask' as const, person: 'none', about: 'world' as const, answerable: 0.6 };

describe('the wearer asks him to learn their voice', () => {
  it('begins the reading: the lens is told to teach, and nothing is answered', async () => {
    const r = rig(ASKED, [{ result: { ok: false, why: 'teach' } }], false);
    const end = await new Turn(r.deps, r.start).final('Learn my voice.');
    expect(r.writer.jobs.map((j) => j.kind)).toEqual(['chat']);
    expect(r.events.at(-1)).toEqual({ t: 'teach' });
    expect(r.events.some((e) => e.t === 'answer' || e.t === 'error' || e.t === 'words')).toBe(false);
    expect(end).toEqual({ kind: 'nothing' });
  });

  it('begins it too in a session that was told nothing of a voice', async () => {
    const r = rig(ASKED, [{ result: { ok: false, why: 'teach' } }]);
    await new Turn(r.deps, r.start).final('Learn my voice.');
    expect(r.events.at(-1)).toEqual({ t: 'teach' });
  });

  it('says he knows it already when a voice is taught, and starts no reading', async () => {
    const r = rig(ASKED, [{ result: { ok: false, why: 'teach' } }], true);
    const end = await new Turn(r.deps, r.start).final('Learn my voice.');
    expect(r.events.some((e) => e.t === 'teach')).toBe(false);
    expect(r.events.at(-1)).toMatchObject({ t: 'answer', text: TAUGHT });
    expect(TAUGHT).toBe('I know your voice already. Forget it on the phone to teach it again.');
    expect(end.kind).toBe('answer');
  });
});
