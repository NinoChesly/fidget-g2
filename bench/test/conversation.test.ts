import { afterEach, describe, expect, it } from 'vitest';
import type { ClientMessage, Person } from '@fidget/shared';
import { playScene, report, tally, type LineResult, type PlayOptions, type SceneResult } from '../conversation.ts';
import type { Scene } from '../scenes.ts';
import { FakeServer, type Reply } from './fake-server.ts';

const EM_DASH = String.fromCharCode(0x2014);
const SOPHIA: Person = { name: 'Sophia Lind', network: 'telegram', chat: 's_sophia', others: 0 };
const MIA: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', others: 0 };

/** What the fake server does for each line it is told; lines it does not know get the judge's scores only. */
function script(m: ClientMessage, reply: Reply): void {
  if (m.t === 'drop') return reply({ t: 'dismiss', why: 'dropped' });
  if (m.t === 'hello' && Array.isArray(m.picked) && m.picked.includes('s_mia')) {
    return reply({ t: 'incoming', person: MIA, message: { from: 'Mia Korhonen', mine: false, at: '2026-11-25T08:00:00Z', text: 'I got us the table by the window.' }, gist: null }, 50);
  }
  if (m.t !== 'say') return;
  reply({ t: 'judged', named: 0.02, for_fidget: null, answerable: null, same_talk: null, follows: null }, 10);
  switch (m.text) {
    case 'How far away is the moon?':
      reply({ t: 'whisper', asked: m.text }, 40);
      reply({ t: 'words', text: 'About' }, 60);
      reply({ t: 'words', text: 'About 384,000 km.' }, 70);
      return reply({ t: 'answer', text: 'About 384,000 km.', person: null, source: null, quiet: true }, 80);
    case 'Who directed Jaws?':
      // Late: the whisper starts after the next line was said.
      reply({ t: 'whisper', asked: m.text }, 300);
      reply({ t: 'words', text: 'Steven Spielberg.' }, 320);
      return reply({ t: 'answer', text: 'Steven Spielberg.', person: null, source: null, quiet: true }, 330);
    case 'What did Sophia say about the venue?':
      reply({ t: 'catch', kind: 'ask' }, 20);
      reply({ t: 'person', person: SOPHIA }, 30);
      reply({ t: 'words', text: 'The old boathouse' }, 50);
      return reply({ t: 'answer', text: 'The old boathouse on Rantatie.', person: SOPHIA, source: null }, 60);
    case "Tell Mia I'm late":
      reply({ t: 'catch', kind: 'tell' }, 20);
      reply({ t: 'person', person: MIA }, 30);
      return reply({ t: 'draft', id: 'd1', person: MIA, text: "I'm running late." }, 50);
    case "What's the capital of Australia?":
      reply({ t: 'whisper', asked: m.text }, 30);
      reply({ t: 'words', text: 'Sydney.' }, 40);
      return reply({ t: 'answer', text: 'Sydney.', person: null, source: null, quiet: true }, 50);
    case 'Could you pass the salt?':
      reply({ t: 'whisper', asked: m.text }, 30);
      reply({ t: 'words', text: 'Salt.' }, 40);
      return reply({ t: 'answer', text: 'Salt.', person: null, source: null, quiet: true }, 50);
  }
}

let server: FakeServer | null = null;
afterEach(async () => {
  await server?.close();
  server = null;
});

async function play(s: Scene): Promise<SceneResult> {
  server = await FakeServer.start(script);
  const o: PlayOptions = { url: server.url, quietMs: 250, tailMaxMs: 3000, zone: 'UTC' };
  return playScene(s, o);
}

const says = () => (server?.received ?? []).filter((m): m is Extract<ClientMessage, { t: 'say' }> => m.t === 'say');

describe('playing a scene', () => {
  it('opens an always-listening sample session that hears every voice and takes no new messages', async () => {
    await play({ id: 's', kind: 'D', half: 'tune', lines: [{ voice: 'wearer', pause: 0, say: 'Okay focus', expect: { do: 'nothing' } }] });
    expect(server?.received[0]).toEqual({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'UTC', picked: [], voices: 'all' });
  });

  it('opens a scene of answers to a new message with Mia picked, and says its first line only once her message is on the lens', async () => {
    const r = await play({ id: 'reply', kind: 'replies', half: 'tune', opens: 'incoming', lines: [{ voice: 'wearer', pause: 0, say: "Tell Mia I'm late", expect: { do: 'draft', person: 'Mia Korhonen', holds: [['late']] } }] });
    expect(server?.received[0]).toMatchObject({ t: 'hello', picked: ['s_mia'] });
    expect(r.error).toBeNull();
    expect(r.lines[0]).toMatchObject({ ok: true, shown: true, right: true });
  });

  it('counts a whisper: whisper, words, then a quiet answer, timed from the line to its first words', async () => {
    const r = await play({ id: 'moon', kind: 'A', half: 'tune', lines: [{ voice: 'wearer', pause: 0, say: 'How far away is the moon?', expect: { do: 'whisper', holds: [['384']] } }] });
    expect(says()).toEqual([{ t: 'say', text: 'How far away is the moon?', heard: true, who: 'self' }]);
    const line = r.lines[0];
    expect(r.error).toBeNull();
    expect(line).toMatchObject({ ok: true, lit: true, shown: true, right: true });
    expect(line.got).toEqual([expect.objectContaining({ type: 'whisper', end: 'quiet', text: 'About 384,000 km.', late: false })]);
    expect(line.firstWordsMs).toBeGreaterThanOrEqual(55);
    expect(line.firstWordsMs).toBeLessThan(1000);
    expect(line.scores).toEqual([{ named: 0.02, for_fidget: null, answerable: null, same_talk: null, follows: null }]);
  });

  it('counts a full answer about messages for the right person', async () => {
    const r = await play({ id: 'venue', kind: 'F', half: 'held', lines: [{ voice: 'wearer', pause: 0, say: 'What did Sophia say about the venue?', expect: { do: 'answer', person: 'Sophia Lind', holds: [['boathouse']] } }] });
    expect(r.lines[0]).toMatchObject({ ok: true, shown: true, right: true, firstWordsMs: null });
    expect(r.lines[0].got[0]).toMatchObject({ type: 'full', end: 'answer', person: 'Sophia Lind' });
  });

  it('counts nothing when no event lights the lens within the quiet time, and sends another voice as other', async () => {
    const r = await play({ id: 'quiet', kind: 'B', half: 'tune', lines: [{ voice: 'tv', pause: 0, say: 'Our contestants have ten seconds.', expect: { do: 'nothing' } }] });
    expect(says()[0]).toEqual({ t: 'say', text: 'Our contestants have ten seconds.', heard: true, who: 'other' });
    expect(r.lines[0]).toMatchObject({ ok: true, lit: false, shown: false, right: null, got: [] });
  });

  it('gives a late whisper to the line it answers, by what was asked, not to the line said last', async () => {
    const r = await play({
      id: 'late', kind: 'friend', half: 'held', lines: [
        { voice: 'friend', pause: 0, say: 'Who directed Jaws?', expect: { do: 'whisper', holds: [['spielberg']] } },
        { voice: 'wearer', pause: 100, say: 'Wow, really?', expect: { do: 'nothing' } },
      ],
    });
    expect(r.lines[0]).toMatchObject({ ok: true, right: true });
    expect(r.lines[0].got[0]).toMatchObject({ type: 'whisper', late: true });
    expect(r.lines[1]).toMatchObject({ ok: true, lit: false });
  });

  it('drops a draft at once so the scene goes on, and counts it', async () => {
    const r = await play({ id: 'tell', kind: 'F', half: 'tune', lines: [{ voice: 'wearer', pause: 0, say: "Tell Mia I'm late", expect: { do: 'draft', person: 'Mia Korhonen', holds: [['late']] } }] });
    expect(server?.received.some((m) => m.t === 'drop')).toBe(true);
    expect(r.lines[0]).toMatchObject({ ok: true, shown: true, right: true });
  });

  it('marks a wrong whisper as shown but not right, and a whisper for talk as lit', async () => {
    const r = await play({
      id: 'wrong', kind: 'friend', half: 'held', lines: [
        { voice: 'wearer', pause: 0, say: "What's the capital of Australia?", expect: { do: 'whisper', holds: [['canberra']] } },
        { voice: 'friend', pause: 400, say: 'Could you pass the salt?', expect: { do: 'nothing' } },
      ],
    });
    expect(r.lines[0]).toMatchObject({ ok: false, shown: true, right: false });
    expect(r.lines[1]).toMatchObject({ ok: false, lit: true });
  });

  it('records an error when no session opens', async () => {
    const r = await playScene({ id: 'x', kind: 'D', half: 'tune', lines: [] }, { url: 'ws://127.0.0.1:9/session', quietMs: 10, tailMaxMs: 10, zone: 'UTC', openTries: 1 });
    expect(r.error).toMatch(/could not open/);
  });
});

// ---------- the counts ----------

function line(over: Partial<LineResult>): LineResult {
  return {
    scene: 's', kind: 'friend', half: 'held', index: 0, voice: 'friend', say: 'x', expect: { do: 'nothing' },
    ok: true, lit: false, shown: false, right: null, firstWordsMs: null, got: [], scores: [], ...over,
  };
}

describe('the counts', () => {
  const results: SceneResult[] = [{
    id: 's', kind: 'friend', half: 'held', error: null, lines: [
      line({ expect: { do: 'whisper', holds: [] }, ok: true, lit: true, shown: true, right: true, firstWordsMs: 900 }),
      line({ expect: { do: 'whisper', holds: [['a']] }, ok: false, lit: true, shown: true, right: false, firstWordsMs: 1100 }),
      line({ expect: { do: 'whisper', holds: [] }, ok: false }),
      line({ expect: { do: 'nothing' }, ok: false, lit: true }),
      line({ expect: { do: 'nothing' } }),
      line({ expect: { do: 'nothing', unknowable: true } }),
      line({ voice: 'wearer', expect: { do: 'answer', person: null, holds: [] }, ok: true, lit: true, shown: true, right: true }),
      line({ voice: 'tv', expect: { do: 'nothing' }, ok: false, lit: true }),
      line({ voice: 'stranger', expect: { do: 'nothing' } }),
    ],
  }, {
    id: 't', kind: 'known', half: 'tune', error: null, lines: [line({ kind: 'known', half: 'tune', expect: { do: 'whisper', holds: [] }, ok: true, lit: true, shown: true, right: true, firstWordsMs: 700 })],
  }];

  it('counts each half and kind apart', () => {
    const t = tally(results);
    expect(t.held.all).toMatchObject({ lines: 9, toWhisper: 3, whispered: 2, aboutMessages: 1, handled: 1, toLeave: 5, lit: 2, shown: 3, right: 2, cannotKnow: 1, dark: 1, noise: 2, noiseLit: 1 });
    expect(t.held.kinds.friend?.lines).toBe(9);
    expect(t.tune.all).toMatchObject({ lines: 1, toWhisper: 1, whispered: 1 });
    expect(t.held.whisperMs).toMatchObject({ n: 2, p50: 1000 });
    expect(t.held.misses).toHaveLength(4);
  });

  it('writes the report with counts, times, the bar and every miss', () => {
    const text = report(results, { url: 'ws://x', at: '2026-11-25T00:00:00.000Z', quietMs: 5000 });
    expect(text).toContain('## Held back');
    expect(text).toMatch(/Whispered: 2 of 3/);
    expect(text).toMatch(/Lit the lens: 2 of 5/);
    expect(text).toMatch(/Television and strangers, lit: 1 of 2/);
    expect(text).toMatch(/Shown answers right: 2 of 3/);
    expect(text).toMatch(/Cannot know, stayed dark: 1 of 1/);
    expect(text).toMatch(/median 1000 ms/);
    expect(text).toContain('missed');
    expect(text).not.toContain(EM_DASH);
  });
});
