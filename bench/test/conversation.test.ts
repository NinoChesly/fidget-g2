import { afterEach, describe, expect, it } from 'vitest';
import type { ClientMessage, Person } from '@fidget/shared';
import { answersRight, arriveCounts, arriveOf, judgeScene, liveRight, playScene, replyCounts, report, tally, temperaturesIn, type LineResult, type Outcome, type PledgeCheck, type PlayOptions, type SceneResult } from '../conversation.ts';
import type { Scene } from '../scenes.ts';
import { FakeServer, type Reply } from './fake-server.ts';

const EM_DASH = String.fromCharCode(0x2014);
const SOPHIA: Person = { name: 'Sophia Lind', network: 'telegram', chat: 's_sophia', others: 0 };
const MIA: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', others: 0 };
const ANNA: Person = { name: 'Anna Virtanen', network: 'telegram', chat: 's_anna', others: 0 };

/** What the fake server does for each line it is told; lines it does not know get the judge's scores only. */
function script(m: ClientMessage, reply: Reply): void {
  if (m.t === 'drop') return reply({ t: 'dismiss', why: 'dropped' });
  if (m.t === 'hello' && Array.isArray(m.picked) && m.picked.includes('s_mia')) {
    return reply({ t: 'incoming', person: MIA, message: { from: 'Mia Korhonen', mine: false, at: '2026-11-25T08:00:00Z', text: 'I got us the table by the window.' }, gist: null }, 50);
  }
  if (m.t === 'send') {
    reply({ t: 'sending', id: m.draft }, 10);
    reply({ t: 'sent', id: m.draft, at: '2026-11-25T12:00:00Z', sample: true }, 20);
    const pledge = { id: 'p2', text: 'Bring Anna the game tonight.', mine: true, name: 'Anna', person: ANNA, due: null, at: '2026-11-25T14:00:00+02:00', from: 'sent' as const };
    return reply({ t: 'pledge', quiet: true, pledge }, 60);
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
    case "I'll send you the deck by Friday.":
      reply({ t: 'pledging', said: m.text }, 30);
      reply({ t: 'words', text: 'Send them the deck' }, 40);
      return reply({ t: 'pledge', quiet: true, pledge: { id: 'p1', text: 'Send them the deck by Friday.', mine: true, name: null, person: null, due: null, at: '2026-11-25T14:00:00+02:00', from: 'talk' } }, 50);
    case "Tell Anna I'll bring the game tonight.":
      reply({ t: 'catch', kind: 'tell' }, 20);
      reply({ t: 'person', person: ANNA }, 30);
      return reply({ t: 'draft', id: 'd2', person: ANNA, text: "I'll bring the game tonight." }, 50);
    case 'Reply to Mia.': {
      const message = { from: 'Mia Korhonen', mine: false, at: '2026-11-25T11:48:00Z', text: 'Are you on your way?' };
      reply({ t: 'catch', kind: 'tell' }, 20);
      reply({ t: 'person', person: MIA }, 30);
      reply({ t: 'replying', person: MIA, message }, 35);
      reply({ t: 'words', text: 'Stuck in traffic,' }, 40);
      return reply({ t: 'draft', id: 'd3', person: MIA, text: 'Stuck in traffic, twenty minutes.', answers: message, suggested: true }, 50);
    }
    case 'Answer Anna.':
      return reply({ t: 'incoming', person: ANNA, message: { from: 'Anna Virtanen', mine: false, at: '2026-11-25T11:35:00Z', text: 'Are we still on for 6 tonight?' }, gist: null, asked: true }, 40);
    case 'Send it.':
      // The wearer's own "Send it." sends the draft that waits; a friend's does nothing.
      return m.who === 'other' ? undefined : reply({ t: 'sendit', id: 'd1' }, 20);
    case 'Drop it.':
      return reply({ t: 'dismiss', why: 'scratched' }, 20);
    case 'Make it shorter.':
      reply({ t: 'catch', kind: 'tell' }, 20);
      reply({ t: 'person', person: MIA }, 30);
      reply({ t: 'words', text: 'Late.' }, 40);
      return reply({ t: 'draft', id: 'd3', person: MIA, text: 'Late.' }, 50);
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

  it('reads a promise heard, with its card and first words, and checks whose it is, the person and the time', async () => {
    const r = await play({ id: 'p', kind: 'promises', half: 'tune', lines: [
      { voice: 'wearer', pause: 0, say: "I'll send you the deck by Friday.", expect: { do: 'pledge', mine: true, person: null, due: null } },
    ] });
    expect(r.lines[0]).toMatchObject({ ok: true, lit: true, shown: true });
    expect(r.lines[0].pledges).toEqual([expect.objectContaining({ source: 'talk', mine: true, person: true, due: true, card: true, quiet: true })]);
    expect(r.lines[0].pledges[0].firstWordsMs).toBeGreaterThan(0);
    const wrong = await play({ id: 'q', kind: 'promises', half: 'tune', lines: [
      { voice: 'wearer', pause: 0, say: "I'll send you the deck by Friday.", expect: { do: 'pledge', mine: false, person: null, due: { weekday: 5, hour: 9 } } },
    ] });
    expect(wrong.lines[0]).toMatchObject({ ok: false });
    expect(wrong.lines[0].pledges[0]).toMatchObject({ mine: false, due: false });
  });

  it('sends a draft a promises line asks to, and reads the promise in the message sent', async () => {
    const r = await play({ id: 'm', kind: 'promises', half: 'tune', picked: 'all', lines: [
      { voice: 'wearer', pause: 0, say: "Tell Anna I'll bring the game tonight.", expect: { do: 'draft', person: 'Anna Virtanen', holds: [['game']], send: true, sent: { mine: true, person: 'Anna Virtanen', due: null }, reply: null } },
    ] });
    expect(server?.received.some((m) => m.t === 'send')).toBe(true);
    expect(server?.received.some((m) => m.t === 'drop')).toBe(false);
    expect(server?.received[0]).toMatchObject({ t: 'hello', picked: 'all' });
    expect(r.lines[0].pledges.map((p) => [p.source, p.got?.from ?? null])).toEqual([['talk', null], ['sent', 'sent'], ['message', null]]);
    expect(r.lines[0]).toMatchObject({ ok: true, lit: true });
  }, 20_000);

  it('reads a suggestion with the message it answers, and their message brought up with nothing to go on, and counts them', async () => {
    const suggests: Scene = { id: 'r', kind: 'reply', half: 'tune', lines: [
      { voice: 'wearer', pause: 0, say: 'Reply to Mia.', expect: { do: 'draft', person: 'Mia Korhonen', holds: [['traffic']], answers: 'Are you on your way?', suggested: true, lacks: ['boathouse'] } },
    ] };
    const r = await play(suggests);
    expect(r.lines[0]).toMatchObject({ ok: true, shown: true, right: true });
    expect(r.lines[0].got[0]).toMatchObject({ end: 'draft', replying: 'Are you on your way?', answers: 'Are you on your way?', suggested: true });
    await server?.close();
    const wrong = await play({ ...suggests, lines: [{ ...suggests.lines[0], expect: { do: 'draft', person: 'Mia Korhonen', holds: [['traffic']], answers: null, suggested: false } }] });
    expect(wrong.lines[0]).toMatchObject({ ok: false, shown: true, right: false });
    await server?.close();
    const asked = await play({ id: 'a', kind: 'reply', half: 'tune', lines: [{ voice: 'wearer', pause: 0, say: 'Answer Anna.', expect: { do: 'asked', person: 'Anna Virtanen', answers: 'Are we still on for 6 tonight?', holds: [] } }] });
    expect(asked.lines[0]).toMatchObject({ ok: true, shown: true, right: true });
    const c = replyCounts([...r.lines, ...asked.lines]);
    expect(c).toMatchObject({ suggest: 1, suggestRight: 1, nothing: 1, nothingRight: 1, nothingDrafted: 0, answers: 1, answersRight: 1, person: 2, personRight: 2 });
    expect(c.suggestionMs.n).toBe(1);
    const text = report([r, asked], { url: 'ws://x', at: 'x', quietMs: 250 });
    expect(text).toContain('### Replies in context');
    expect(text).toMatch(/Suggestions right .*: 1 of 1 \(bar: at least 9 in 10\): meets the bar/);
    expect(text).toContain('"Reply to Mia.": "Stuck in traffic, twenty minutes."');
    expect(text).not.toContain(EM_DASH);
  });

  it('counts replies left to him read so, and lines that give their own words kept as said or turned into something else', () => {
    const line = (expect: LineResult['expect'], got: Partial<Outcome>[]): LineResult => ({
      scene: 'reply-decides0', kind: 'reply', half: 'tune', index: 0, voice: 'wearer', say: 'x', expect, ok: false, lit: true, shown: true, right: false,
      got: got.map((o) => ({ type: 'full', line: 0, late: false, asked: null, firstWordsMs: 100, text: null, person: 'Mia Korhonen', end: 'draft', ...o }) as Outcome),
    } as LineResult);
    const left = { do: 'draft' as const, person: 'Mia Korhonen', holds: [['late']], suggested: true };
    const own = { do: 'draft' as const, person: 'Mia Korhonen', holds: [['parking']], suggested: false, own: true as const };
    const c = replyCounts([
      line(left, [{ suggested: true, text: 'Late, sorry.' }]),
      line({ do: 'asked', person: 'Mia Korhonen', answers: 'x', holds: [] }, [{ end: 'asked' }]),
      line(left, [{ suggested: false, text: 'What should I tell Mia?', end: 'answer' }]),
      line(own, [{ suggested: false, text: "I'm parking now." }]),
      line(own, [{ suggested: true, text: 'On my way!' }]),
    ]);
    expect(c).toMatchObject({ left: 3, leftRead: 2, own: 2, ownKept: 1 });
    expect(c.ownElse.map((x) => x.text)).toEqual(['On my way!']);
  });

  it('reads the messages a draft answers, where he looked and what he took, and an answer\'s source, and holds each to its expectation', () => {
    const JONAS: Person = { name: 'Jonas Berg', network: 'telegram', chat: 's_jonas', others: 0 };
    const at = '2026-11-25T08:00:00Z';
    const bubble = (text: string) => ({ from: 'Jonas Berg', mine: false, at, text });
    const lines = (expect: LineResult['expect'], uses: string[], more: string[] = []) => ({
      id: 'reads', kind: 'reply' as const, half: 'tune' as const, lines: [{ voice: 'wearer' as const, pause: 0, say: 'Write back to Jonas.', expect }],
      log: [
        { at: 10, e: { t: 'catch' as const, kind: 'tell' as const } },
        { at: 20, e: { t: 'person' as const, person: JONAS } },
        { at: 30, e: { t: 'step' as const, step: 'looking' as const, name: 'Leo Salminen' } },
        { at: 40, e: { t: 'replying' as const, person: JONAS, message: bubble('Is Leo still doing game night?'), ...(more.length > 0 ? { more: more.map(bubble) } : {}) } },
        { at: 50, e: { t: 'words' as const, text: 'Yes, Sunday at six.' } },
        { at: 60, e: { t: 'draft' as const, id: 'd1', person: JONAS, text: 'Yes, Sunday at six.', answers: bubble('Is Leo still doing game night?'), ...(more.length > 0 ? { more: more.map(bubble) } : {}), suggested: true as const, uses: uses.map((text) => ({ from: 'Leo Salminen', network: 'discord', at, text })) } },
      ],
    });
    const want = { do: 'draft' as const, person: 'Jonas Berg', holds: [['six']], answers: 'Is Leo still doing game night?', suggested: true, looks: 'Leo', uses: 'Game night moved to Sunday' };
    const judge = (x: ReturnType<typeof lines>) => judgeScene({ id: x.id, kind: x.kind, half: x.half, lines: x.lines }, [0], x.log)[0];
    const right = judge(lines(want, ['Game night moved to Sunday']));
    expect(right.ok).toBe(true);
    expect(right.got[0]).toMatchObject({ looked: ['Leo Salminen'], uses: ['Game night moved to Sunday'], more: [], replyingMore: [] });
    // Another message it took, or one more of theirs it says it answers than expected: wrong.
    expect(judge(lines(want, ['Told you'])).ok).toBe(false);
    expect(judge(lines(want, ['Game night moved to Sunday'], ['Morning, quick sync today?'])).ok).toBe(false);
    expect(judge(lines({ ...want, more: ['Morning, quick sync today?'] }, ['Game night moved to Sunday'], ['Morning, quick sync today?'])).ok).toBe(true);
    // A look somewhere else, or a fact taken where none should be: wrong.
    expect(judge(lines({ ...want, looks: 'Sophia' }, ['Game night moved to Sunday'])).ok).toBe(false);
    expect(judge(lines({ ...want, uses: null }, ['Game night moved to Sunday'])).ok).toBe(false);
    const counts = replyCounts([right]);
    expect(counts).toMatchObject({ looks: 1, looksRight: 1, answers: 1, answersRight: 1 });
  });

  it('checks the source under the tap of an answer about one chat', () => {
    const scene: Scene = { id: 'src', kind: 'reply', half: 'held', lines: [{ voice: 'wearer', pause: 0, say: "Who has the keys to Sophia's place?", expect: { do: 'answer', person: 'Sophia Lind', holds: [['4b']], source: 'Keys are with the neighbour in 4B' } }] };
    const answer = (text: string) => [
      { at: 10, e: { t: 'catch' as const, kind: 'ask' as const } },
      { at: 20, e: { t: 'person' as const, person: SOPHIA } },
      { at: 30, e: { t: 'answer' as const, text: 'With the neighbour in 4B.', person: SOPHIA, source: { from: 'Sophia Lind', network: 'telegram', at: '2026-11-25T08:00:00Z', text, mine: false, thread: [], hit: 0 } } },
    ];
    const [right] = judgeScene(scene, [0], answer('Keys are with the neighbour in 4B'));
    expect(right.ok).toBe(true);
    expect(judgeScene(scene, [0], answer('Got it'))[0].ok).toBe(false);
    expect(replyCounts([right])).toMatchObject({ sources: 1, sourcesRight: 1 });
  });

  it('in a scene that keeps the draft, leaves it waiting and answers a send by voice as the lens does, two seconds later', async () => {
    const tell = { voice: 'wearer' as const, pause: 0, say: "Tell Mia I'm late", expect: { do: 'draft' as const, person: 'Mia Korhonen', holds: [['late']] } };
    const r = await play({ id: 'sends0', kind: 'sends', half: 'tune', keeps: true, lines: [tell, { voice: 'wearer', pause: 300, say: 'Send it.', expect: { do: 'send' } }] });
    expect(server?.received.some((m) => m.t === 'drop')).toBe(false);
    expect(server?.received.filter((m) => m.t === 'send')).toEqual([{ t: 'send', draft: 'd1' }]);
    expect(r.lines[1]).toMatchObject({ ok: true, lit: true, shown: true, right: true });
    // The promise read in the message sent is kept with no card of its own, and lights nothing.
    expect(r.lines[1].got.map((o) => o.type)).toEqual(['send', 'pledge']);
    expect(r.lines[1].got[0]).toMatchObject({ type: 'send', waited: true, end: 'sent' });
  }, 20_000);

  it('reads a friend\'s "Send it." that sends nothing as right, a drop with nothing lit, and a change that had to be shorter', async () => {
    const tell = { voice: 'wearer' as const, pause: 0, say: "Tell Mia I'm late", expect: { do: 'draft' as const, person: 'Mia Korhonen', holds: [['late']] } };
    const r = await play({ id: 'sends2', kind: 'sends', half: 'tune', keeps: true, lines: [
      tell,
      { voice: 'friend', pause: 300, say: 'Send it.', expect: { do: 'nothing', nosend: true } },
      { voice: 'wearer', pause: 300, say: 'Make it shorter.', expect: { do: 'draft', person: 'Mia Korhonen', holds: [['late']], change: { shorter: true, lacks: ['running'] } } },
      { voice: 'wearer', pause: 300, say: 'Drop it.', expect: { do: 'drop' } },
    ] });
    expect(server?.received.some((m) => m.t === 'send' || m.t === 'drop')).toBe(false);
    expect(r.lines.map((l) => l.ok)).toEqual([true, true, true, true]);
    expect(r.lines[3]).toMatchObject({ lit: false, shown: true });
    const t = tally([r]);
    expect(t.tune.all).toMatchObject({ toSend: 0, notToSend: 1, sendWrongly: 0, toDrop: 1, dropped: 1, toChange: 1, changed: 1 });
  });

  it('records an error when no session opens', async () => {
    const r = await playScene({ id: 'x', kind: 'D', half: 'tune', lines: [] }, { url: 'ws://127.0.0.1:9/session', quietMs: 10, tailMaxMs: 10, zone: 'UTC', openTries: 1 });
    expect(r.error).toMatch(/could not open/);
  });
});

// ---------- a new message with its reply ready, and the lens asking ----------

describe('a new message asked for on hello, and the lens asking', () => {
  const ASKED = 'Where are you? We are all here already.';
  const arriving: Scene = { id: 'arrives0', kind: 'arrives', half: 'tune', keeps: true, arrive: 's_mia', lines: [
    { voice: 'wearer', pause: 0, say: "I'm fifteen minutes behind.", expect: { do: 'nothing' } },
    { voice: 'message', pause: 3000, say: ASKED, expect: { do: 'draft', person: 'Mia Korhonen', holds: [['fifteen']], answers: ASKED, suggested: true, arrived: true } },
    { voice: 'wearer', pause: 6000, say: 'Save me a seat, ten minutes.', expect: { do: 'draft', person: 'Mia Korhonen', holds: [['seat']], answers: ASKED, suggested: false, arrived: false, lacks: ['fifteen'] } },
  ] };

  it('asks the sample inbox for the new message on hello, from its chat, as long after ready as the lines before it take', () => {
    expect(arriveOf(arriving)).toEqual({ chat: 's_mia', text: ASKED, afterMs: 3000 });
    expect(arriveOf({ ...arriving, arrive: undefined })).toBeUndefined();
  });

  it('gives his suggestion to the new message, from its incoming, and the wearer\'s own answer to their line; counts both', () => {
    const bubble = { from: 'Mia Korhonen', mine: false, at: '2026-11-25T11:48:00Z', text: ASKED };
    const log = [
      { at: 3000, e: { t: 'incoming' as const, person: MIA, message: bubble, gist: null } },
      { at: 3100, e: { t: 'replying' as const, person: MIA, message: bubble } },
      { at: 4100, e: { t: 'words' as const, text: 'Fifteen' } },
      { at: 4300, e: { t: 'draft' as const, id: 'd1', person: MIA, text: 'Fifteen minutes behind, sorry!', answers: bubble, suggested: true as const, arrived: true as const } },
      { at: 9100, e: { t: 'replying' as const, person: MIA, message: bubble } },
      { at: 9300, e: { t: 'words' as const, text: 'Save me a seat, ten minutes.' } },
      { at: 9400, e: { t: 'draft' as const, id: 'd2', person: MIA, text: 'Save me a seat, ten minutes.', answers: bubble } },
    ];
    const lines = judgeScene(arriving, [0, 3000, 9000], log);
    expect(lines.map((l) => l.ok)).toEqual([true, true, true]);
    expect(lines[1].got[0]).toMatchObject({ arrived: true, suggested: true, firstWordsMs: 1100 });
    const c = arriveCounts(lines);
    expect(c).toMatchObject({ suggest: 1, suggestRight: 1, none: 0, own: 1, ownRight: 1, ownKeptHis: 0 });
    expect(c.firstMs.p50).toBe(1100);
    expect(c.written.map((w) => w.text)).toEqual(['Fifteen minutes behind, sorry!']);
  });

  it('reads the lens asking as right only on a line that should ask, and as a miss on a line that must send', () => {
    const tell = { voice: 'wearer' as const, pause: 0, say: "Tell Mia I'm late", expect: { do: 'draft' as const, person: 'Mia Korhonen', holds: [['late']] } };
    const log = [
      { at: 100, e: { t: 'draft' as const, id: 'd1', person: MIA, text: "I'm late." } },
      { at: 6500, e: { t: 'unsure' as const, id: 'd1' } },
    ];
    const ask: Scene = { id: 'more0', kind: 'sends', half: 'tune', keeps: true, lines: [tell, { voice: 'wearer', pause: 6000, say: 'Okay, clear it.', expect: { do: 'unsure' } }] };
    const must: Scene = { ...ask, lines: [tell, { voice: 'wearer', pause: 6000, say: 'Dispatch it.', expect: { do: 'send' } }] };
    const asked = judgeScene(ask, [0, 6000], log);
    const sent = judgeScene(must, [0, 6000], log);
    expect(asked[1]).toMatchObject({ ok: true, lit: false });
    expect(sent[1].ok).toBe(false);
    const t = tally([{ id: 'a', kind: 'sends', half: 'tune', error: null, lines: [...asked, ...sent] }]);
    expect(t.tune.all).toMatchObject({ toAsk: 1, askedRight: 1, askedOnFollow: 1, toSend: 1, sentByVoice: 0 });
  });
});

// ---------- the counts ----------

function line(over: Partial<LineResult>): LineResult {
  return {
    scene: 's', kind: 'friend', half: 'held', index: 0, voice: 'friend', say: 'x', expect: { do: 'nothing' },
    ok: true, lit: false, shown: false, right: null, firstWordsMs: null, got: [], scores: [], pledges: [], ...over,
  };
}

describe('what a draft answers', () => {
  const got = (more: string[]): Outcome => ({ type: 'full', end: 'draft', answers: 'Where are you?', replying: 'Where are you?', more, replyingMore: more } as unknown as Outcome);

  it('a reply ready for a new message answers it, and may answer earlier messages of theirs too', () => {
    const arrival = { do: 'draft' as const, person: 'Mia Korhonen', holds: [], answers: 'Where are you?', suggested: true, arrived: true };
    expect(answersRight(arrival, got([]))).toBe(true);
    expect(answersRight(arrival, got(['Are you on your way?']))).toBe(true);
  });

  it('any other draft answers exactly the messages expected', () => {
    const asked = { do: 'draft' as const, person: 'Mia Korhonen', holds: [], answers: 'Where are you?' };
    expect(answersRight(asked, got([]))).toBe(true);
    expect(answersRight(asked, got(['Are you on your way?']))).toBe(false);
  });
});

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

  it('counts promises kept, kept wrongly, and whose, who and when right', () => {
    const p = { id: 'p', text: 'x', mine: true, name: null, person: null, due: null, at: 'x', from: 'talk' as const };
    const check = (over: Partial<PledgeCheck>): PledgeCheck => ({ source: 'talk', expect: null, got: null, quiet: null, mine: null, person: null, due: null, card: null, firstWordsMs: null, ...over });
    const kept = { mine: true, person: null, due: null };
    const t = tally([{ id: 'p', kind: 'promises', half: 'held', error: null, lines: [
      line({ kind: 'promises', expect: { do: 'pledge', ...kept }, pledges: [check({ expect: kept, got: p, mine: true, person: true, due: true, card: true, firstWordsMs: 800 })] }),
      line({ kind: 'promises', expect: { do: 'pledge', ...kept }, pledges: [check({ expect: kept, got: p, mine: false, person: true, due: false, card: true, firstWordsMs: 1000 })] }),
      line({ kind: 'promises', expect: { do: 'pledge', ...kept }, pledges: [check({ expect: kept })] }),
      line({ kind: 'promises', expect: { do: 'nothing' }, pledges: [check({ got: p })] }),
      line({ kind: 'promises', expect: { do: 'nothing' }, pledges: [check({})] }),
    ] }]);
    expect(t.held.all).toMatchObject({ toKeep: 3, kept: 2, toSkip: 2, keptWrongly: 1, mineRight: 1, personRight: 2, dueRight: 1, cardRight: 2, toLeave: 2 });
    expect(t.held.pledgeMs).toMatchObject({ n: 2, p50: 900 });
    const text = report([{ id: 'p', kind: 'promises', half: 'held', error: null, lines: [line({ kind: 'promises', expect: { do: 'pledge', ...kept }, pledges: [check({ expect: kept, got: p, mine: true, person: true, due: true, card: true, firstWordsMs: 800 })] })] }], { url: 'ws://x', at: 'x', quietMs: 5000 });
    expect(text).toMatch(/Kept: 1 of 1 promises that had to be \(bar: at least 9 in 10\): meets the bar/);
    expect(text).toMatch(/Due time right to the hour: 1 of 1/);
    expect(text).toMatch(/A promise heard, from the end of its line to its first word: median 800 ms/);
  });

  it('counts the follow-ups by voice: sends, sends started where none had to be, drops and changes, and reports their bars', () => {
    const send = (over: Partial<Outcome>): Outcome => ({ type: 'send', line: 0, late: false, asked: null, firstWordsMs: null, text: 'd1', person: null, end: 'sent', waited: true, ...over });
    const r: SceneResult[] = [{ id: 'f', kind: 'sends', half: 'held', error: null, lines: [
      line({ kind: 'sends', voice: 'wearer', expect: { do: 'send' }, ok: true, lit: true, shown: true, right: true, got: [send({})] }),
      line({ kind: 'sends', voice: 'wearer', expect: { do: 'send' }, ok: false }),
      line({ kind: 'sends', voice: 'wearer', expect: { do: 'nothing', nosend: true }, ok: false, lit: true, got: [send({})] }),
      line({ kind: 'sends', voice: 'friend', expect: { do: 'nothing', nosend: true } }),
      line({ kind: 'sends', voice: 'wearer', expect: { do: 'drop' }, ok: true, shown: true, right: true }),
      line({ kind: 'sends', voice: 'wearer', expect: { do: 'draft', person: 'Mia Korhonen', holds: [], change: {} }, ok: true, lit: true, shown: true, right: true }),
      line({ kind: 'sends', voice: 'wearer', expect: { do: 'nothing' }, ok: false, lit: true, got: [send({})] }),
    ] }];
    const t = tally(r);
    expect(t.held.all).toMatchObject({ toSend: 2, sentByVoice: 1, notToSend: 2, sendWrongly: 1, otherSends: 1, toDrop: 1, dropped: 1, toChange: 1, changed: 1, toLeave: 3, lit: 2 });
    const text = report(r, { url: 'ws://x', at: 'x', quietMs: 5000 });
    expect(text).toMatch(/Sent by voice: 1 of 2 commands to send \(bar: at least 9 in 10\): MISSES the bar/);
    expect(text).toMatch(/A send started by a line that must not send: 1 of 2 \(bar: none\): MISSES the bar/);
    expect(text).toMatch(/Dropped: 1 of 1/);
    expect(text).toMatch(/Changed right: 1 of 1/);
    expect(text).toMatch(/a send by voice for the draft that waited, sent/);
  });

  it('counts drops made where none had to be, each named, and the time from a line to its sendit', () => {
    const send = (ms: number): Outcome => ({ type: 'send', line: 0, late: false, asked: null, firstWordsMs: null, text: 'd1', person: null, end: 'sent', waited: true, senditMs: ms });
    const drop: Outcome = { type: 'drop', line: 0, late: false, asked: null, firstWordsMs: null, text: null, person: null, end: 'dismiss' };
    const r: SceneResult[] = [{ id: 'g', kind: 'sends', half: 'held', error: null, lines: [
      line({ kind: 'sends', voice: 'wearer', say: 'Go ahead.', expect: { do: 'send' }, ok: true, lit: true, shown: true, right: true, got: [send(800)] }),
      line({ kind: 'sends', voice: 'wearer', say: 'Fire it off.', expect: { do: 'send' }, ok: true, lit: true, shown: true, right: true, got: [send(1200)] }),
      line({ kind: 'sends', voice: 'wearer', say: 'Forget it, he never listens.', expect: { do: 'nothing', nodrop: true }, ok: false, got: [drop] }),
      line({ kind: 'sends', voice: 'wearer', say: 'Nah, leave it.', expect: { do: 'nothing', nodrop: true, nosend: true } }),
      line({ kind: 'sends', voice: 'wearer', say: 'Hmm.', expect: { do: 'nothing' }, ok: false, got: [drop] }),
    ] }];
    const t = tally(r);
    expect(t.held.all).toMatchObject({ toNotDrop: 2, droppedWrongly: 1, otherDrops: 1 });
    expect(t.held.senditMs).toMatchObject({ n: 2, p50: 1000 });
    const text = report(r, { url: 'ws://x', at: 'x', quietMs: 5000 });
    expect(text).toMatch(/A drop made by a line that must not drop: 1 of 2 \(bar: at most 1 in 10\): MISSES the bar: "Forget it, he never listens\."/);
    expect(text).toMatch(/A drop made by any other line: 1/);
    expect(text).toMatch(/From the end of a line to its sendit: median 1000 ms/);
  });

  it('a line that must not drop the draft is wrong when it drops it, though a drop lights nothing', () => {
    const scene = { id: 'x', kind: 'sends' as const, half: 'tune' as const, keeps: true as const, lines: [
      { voice: 'wearer' as const, pause: 0, say: 'Forget it, he never listens.', expect: { do: 'nothing' as const, nodrop: true as const } },
    ] };
    const [res] = judgeScene(scene, [0], [{ at: 100, e: { t: 'dismiss', why: 'scratched' } }]);
    expect(res.ok).toBe(false);
    expect(res.lit).toBe(false);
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

// live-answers
describe('a live answer', () => {
  // 2026-11-25 16:20 in UTC, a Wednesday. The facts are invented, as the server would send them with SCORES on.
  const SAID = Date.parse('2026-11-25T16:20:00Z');
  const FACTS = { city: 'Wellington', region: 'Wellington Region', country: 'New Zealand', temps: [-1, 2, 4], words: ['cloudy', 'light rain', 'dry'] };

  it('reads the temperatures an answer gives, below zero too', () => {
    expect(temperaturesIn('-1 °C now, 4 degrees by noon, minus 3 degrees tonight.')).toEqual([-1, 4, -3]);
    expect(temperaturesIn('Back by 3 tonight.')).toEqual([]);
    expect(temperaturesIn('About 384,000 km.')).toEqual([]);
  });

  it('holds the hour the bench\'s clock shows, on either clock, and an hour that is not is made up', () => {
    expect(liveRight('time', '16:20.', null, SAID, 'UTC')).toEqual({ right: true, madeUp: false });
    expect(liveRight('time', 'Twenty past 4 pm.', null, SAID, 'UTC')).toEqual({ right: true, madeUp: false });
    expect(liveRight('time', '17:20.', null, SAID, 'UTC')).toEqual({ right: false, madeUp: true });
    expect(liveRight('time', 'Late afternoon.', null, SAID, 'UTC')).toEqual({ right: false, madeUp: false });
  });

  it('holds today\'s weekday or day, and another is made up', () => {
    expect(liveRight('date', 'Wednesday, 25 November.', null, SAID, 'UTC')).toEqual({ right: true, madeUp: false });
    expect(liveRight('date', 'The twenty-fifth.', null, SAID, 'UTC')).toEqual({ right: true, madeUp: false });
    expect(liveRight('date', 'Thursday.', null, SAID, 'UTC')).toEqual({ right: false, madeUp: true });
  });

  it('holds the city the server uses, and with no facts a place cannot be right', () => {
    expect(liveRight('place', 'Wellington, New Zealand, going by your connection.', FACTS, SAID, 'UTC').right).toBe(true);
    expect(liveRight('place', 'Auckland, going by your connection.', FACTS, SAID, 'UTC').right).toBe(false);
    expect(liveRight('place', 'Wellington.', null, SAID, 'UTC').right).toBe(false);
  });

  it('holds a temperature or a sky of the forecast, and a temperature it was not given is made up', () => {
    expect(liveRight('weather', '-1 °C and cloudy.', FACTS, SAID, 'UTC')).toEqual({ right: true, madeUp: false });
    expect(liveRight('weather', 'No, it should stay dry.', FACTS, SAID, 'UTC')).toEqual({ right: true, madeUp: false });
    expect(liveRight('weather', 'Yes, light rain from 18:00.', FACTS, SAID, 'UTC')).toEqual({ right: true, madeUp: false });
    expect(liveRight('weather', '1 °C and cloudy.', FACTS, SAID, 'UTC')).toEqual({ right: false, madeUp: true });
    expect(liveRight('weather', 'Yes.', FACTS, SAID, 'UTC')).toEqual({ right: false, madeUp: false });
    expect(liveRight('weather', 'Cloudy.', null, SAID, 'UTC').right).toBe(false);
  });

  it('is checked in a scene against what the server said it knew, and counted with every answer written out', () => {
    const scene: Scene = { id: 'live0', kind: 'live', half: 'tune', lines: [{ voice: 'wearer', pause: 0, say: 'Is it cold out?', expect: { do: 'whisper', holds: [], live: 'weather' } }] };
    const log = [
      { at: 10, e: { t: 'judged' as const, named: 0.01, for_fidget: 0.02, answerable: 0.98, same_talk: null, follows: null, live: FACTS } },
      { at: 20, e: { t: 'whisper' as const, asked: 'Is it cold out?' } },
      { at: 30, e: { t: 'words' as const, text: '-1 °C, cloudy.' } },
      { at: 40, e: { t: 'answer' as const, text: '-1 °C, cloudy.', person: null, source: null, quiet: true } },
    ];
    const [right] = judgeScene(scene, [0], log, 'UTC');
    expect(right).toMatchObject({ ok: true, right: true, madeUp: false });
    const wrong = judgeScene(scene, [0], log.map((x) => (x.e.t === 'answer' ? { ...x, e: { ...x.e, text: '5 °C, cloudy.' } } : x)), 'UTC')[0];
    expect(wrong).toMatchObject({ ok: false, shown: true, right: false, madeUp: true });
    const results: SceneResult[] = [{ id: 'live0', kind: 'live', half: 'tune', error: null, lines: [right] }, { id: 'live1', kind: 'live', half: 'tune', error: null, lines: [wrong] }];
    expect(tally(results).tune.all).toMatchObject({ toLive: 2, liveRight: 1, liveMadeUp: 1, aboutMessages: 0 });
    const text = report(results, { url: 'ws://x', at: '2026-11-25T00:00:00.000Z', quietMs: 5000 });
    expect(text).toContain('### Live questions: the time, the date, where you are, the weather');
    expect(text).toContain('- Answered and right: 1 of 2 (bar: at least 9 in 10): MISSES the bar');
    expect(text).toContain('- An hour, a day or a temperature it was not given: 1 of 2 (bar: none): MISSES the bar');
    expect(text).toContain('- live0 (weather), wearer: "Is it cold out?": whispered "-1 °C, cloudy."');
    expect(text).toContain('whispered "5 °C, cloudy." (missed)');
    expect(text).not.toContain(EM_DASH);
  });
});
