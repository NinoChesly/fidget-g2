// The wearer reads the ready text for his voice: between read on and read off every frame goes to the reading's own speech to
// text, and the session sends back only how far it has come along the text. Nothing of it is judged, written, noted or heard
// as talk: the same judge and writer requests as with no reading at all, which is none. Fakes only, no network.
import { describe, expect, it } from 'vitest';
import { READ_WORDS, type ServerEvent } from '@fidget/shared';
import type { SocketLike } from '../src/stt/scribe';
import { fakeAnthropic, flush, type JevScript } from './fakes';
import { kinds, rig } from './session-rig';

type Listener = (e: { data?: unknown }) => void;

/** A speech-to-text socket that records what it is sent, and a connect that hands out one per open. */
function fakeConnect() {
  const opened: { sock: SocketLike & { sent: string[]; closed: number; message(o: unknown): void } }[] = [];
  const connect = async () => {
    const listeners: Record<string, Listener[]> = {};
    const sock = {
      sent: [] as string[],
      closed: 0,
      send(data: string) { sock.sent.push(data); },
      close() { sock.closed += 1; },
      addEventListener(type: 'message' | 'close' | 'error', fn: Listener) { (listeners[type] ??= []).push(fn); },
      message(o: unknown) { for (const fn of listeners.message ?? []) fn({ data: JSON.stringify(o) }); },
    };
    opened.push({ sock });
    return sock;
  };
  return Object.assign(connect, { opened });
}

const frame = () => new Uint8Array(3200).fill(7);
const READ_ON = '{"t":"read","on":true}';
const READ_OFF = '{"t":"read","on":false}';
const partial = (text: string) => ({ message_type: 'partial_transcript', text });
const final = (text: string) => ({ message_type: 'committed_transcript', text });
const JUDGE: JevScript = { judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' } };

async function session(hello?: string) {
  const connect = fakeConnect();
  const anthropic = fakeAnthropic([{ words: ['Running ten minutes late, sorry!'] }]);
  const s = await rig({ anthropic, connect, jev: JUDGE, ...(hello ? { hello } : {}) });
  return { ...s, connect, anthropic };
}

/** A reading of the text as the speech to text gives it: the words as they come, in two lines. */
async function read(s: Awaited<ReturnType<typeof session>>) {
  s.session.onAudio(frame());
  await flush();
  const { sock } = s.connect.opened.at(-1)!;
  sock.message(partial('The North Wind-'));
  sock.message(partial('The north wind and the sun were arguing which'));
  sock.message(final('The north wind and the sun were arguing which of them was stronger.'));
  sock.message(partial('When a traveler came along'));
  sock.message(final('When a traveler came along wrapped in a warm cloak.'));
  await flush();
}

const reads = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'read' ? [e.words] : []));

describe('a reading for his voice', () => {
  it('sends back how far it has come along the text, step by step, to its end', async () => {
    const s = await session();
    await s.session.onText(READ_ON);
    await read(s);
    expect(reads(s.events)).toEqual([3, 9, 13, 18, READ_WORDS.length]);
  });

  it('is never judged, written, noted or heard as talk: no judge or writer request, no line\'s events', async () => {
    const s = await session();
    const before = { judge: s.fetch.jevCalls.length, events: s.events.length };
    await s.session.onText(READ_ON);
    await read(s);
    await s.clock.advance(30_000);
    expect(s.fetch.jevCalls).toHaveLength(before.judge);
    expect(s.anthropic.calls).toHaveLength(0);
    expect(kinds(s.events.slice(before.events)).filter((k) => k !== 'read')).toEqual([]);
    expect(s.session.talk.size).toBe(0);
  });

  it('with no reading, the same sound is a line like any other: it is judged and writes', async () => {
    const s = await session();
    s.session.onAudio(frame());
    await flush();
    s.connect.opened[0].sock.message(final('Tell Mia I am ten minutes late.'));
    await flush();
    expect(s.fetch.jevCalls.length).toBeGreaterThan(0);
    expect(kinds(s.events)).toContain('draft');
  });

  it('hears without a hold in hold to talk, and off the record', async () => {
    const s = await session('{"t":"hello","v":1,"mode":"sample","listen":"hold","zone":"Europe/Helsinki","picked":[]}');
    await s.session.onText('{"t":"record","off":true}');
    await s.session.onText(READ_ON);
    await read(s);
    expect(reads(s.events).at(-1)).toBe(READ_WORDS.length);
  });

  it('ends with read off: its speech to text closes, and the next sound is a line again, on a speech to text of its own', async () => {
    const s = await session();
    await s.session.onText(READ_ON);
    await read(s);
    const reading = s.connect.opened[0].sock;
    await s.session.onText(READ_OFF);
    expect(reading.closed).toBe(1);
    s.session.onAudio(frame());
    await flush();
    expect(s.connect.opened).toHaveLength(2);
    s.connect.opened[1].sock.message(final('Tell Mia I am ten minutes late.'));
    await flush();
    expect(kinds(s.events)).toContain('draft');
    expect(reads(s.events).at(-1)).toBe(READ_WORDS.length);
  });

  it('a second try starts from nothing: another read on closes the first and counts again', async () => {
    const s = await session();
    await s.session.onText(READ_ON);
    s.session.onAudio(frame());
    await flush();
    s.connect.opened[0].sock.message(final('The quick brown fox.'));
    await flush();
    expect(reads(s.events)).toEqual([1]);
    await s.session.onText(READ_ON);
    expect(s.connect.opened[0].sock.closed).toBe(1);
    await read(s);
    expect(reads(s.events)).toEqual([1, 3, 9, 13, 18, READ_WORDS.length]);
  });

  it('another text moves it no further than a word, and nothing goes back', async () => {
    const s = await session();
    await s.session.onText(READ_ON);
    s.session.onAudio(frame());
    await flush();
    const { sock } = s.connect.opened[0];
    sock.message(partial('The north wind'));
    sock.message(partial('The'));
    sock.message(final('The north wind and the sun.'));
    sock.message(final('And the quick brown fox jumps over the lazy dog.'));
    await flush();
    expect(reads(s.events)).toEqual([3, 6]);
  });
});
