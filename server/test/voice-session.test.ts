// The check of whose voice a line is in, in a session: it only ever adds "Was that you?", only a tap answers yes, and with no voice
// taught, or no answer from the check, every line does what it does without it.
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { DOUBT_WAIT_MS, Session, WHOSE_HELD_MS, WHOSE_MS, type SessionDeps } from '../src/engine/session';
import { CHECK_MS } from '../src/engine/voice';
import type { SocketLike } from '../src/stt/scribe';
import { NOW, fakeAnthropic, fakeClock, flush, jevFetch, recorder, recordingInbox, type JevScript, type RecordingInbox } from './fakes';

const HELLO = JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [], arrived: true });
const HELLO_ALL = JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: 'all', arrived: true });
// Anna writes 8 s after the session is ready.
const NEWS = { chat: 's_anna', text: 'Are we still on for six?', afterMs: 8_000 };
const SPEECH = 'https://api.elevenlabs.io/v1/speech-to-text';
const CLIP = `${'AQEB'.repeat(85_333)}AQ==`;   // 256,000 bytes of 1: eight seconds

const TELL_MIA: JevScript['judge'] = { for_fidget: 0.97, verb: 'tell', person: 's_mia' };
const SEND_IT: JevScript['judge'] = { for_fidget: 0.89, verb: 'tell', person: 'none', sends: 0.89, drops: 0.01, edits: 0.03, new_message: 0.02 };
const OFF: JevScript['judge'] = { for_fidget: 0.95, verb: 'off_record', person: 'none' };
const WROTE = 'Running ten minutes late, sorry!';

/** The speech service's words for the clip and a line: the line on the clip's speaker (like) or on another (unlike). */
function words(sounds: 'like' | 'unlike') {
  const clip = [{ text: 'The', start: 0.5, end: 0.8, type: 'word', speaker_id: 'speaker_0' }, { text: 'wind', start: 4, end: 4.4, type: 'word', speaker_id: 'speaker_0' }];
  const line = ['Tell', 'Mia'].map((text, i) => ({ text, start: 8.6 + i * 0.3, end: 8.8 + i * 0.3, type: 'word', speaker_id: sounds === 'like' ? 'speaker_0' : 'speaker_1' }));
  return { words: [...clip, ...line] };
}

type Answer = 'like' | 'unlike' | 'hangs' | 'fails';

function quietSocket(): SocketLike {
  return { send() {}, close() {}, addEventListener() {} };
}

async function rig(o: { checks?: Answer[]; rescue?: boolean; confirm?: string; slow?: boolean; news?: boolean } = {}) {
  const script: JevScript = { judge: TELL_MIA };
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const checks = [...(o.checks ?? [])];
  const asked: FormData[] = [];
  const speech = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url !== SPEECH) throw new Error(`unexpected ${url}`);
    asked.push(init?.body as FormData);
    const a = checks.shift();
    if (a === 'hangs') return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
    if (a === undefined || a === 'fails') return new Response(null, { status: 500 });
    return new Response(JSON.stringify(words(a)), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const fetch = jevFetch(script, speech);
  const confirm = { said: o.confirm };
  const anthropic = fakeAnthropic([{ words: [WROTE], ...(o.slow ? { hold: true } : {}) }], () => confirm.said);
  let inbox: RecordingInbox | null = null;
  let n = 0;
  const deps: SessionDeps = {
    anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 1000, hedgeMs: 60_000, earlyCatch: false, jevAllowed: async () => true,
    makeInbox: () => { inbox = recordingInbox(clock.now, {}, { arrived: true, ...(o.news ? { arrive: NEWS } : {}) }); return inbox; },
    connect: async () => quietSocket(), sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.3 },
    ...(o.rescue !== undefined ? { voiceRescue: o.rescue } : {}),
  };
  const session = new Session(deps);
  await session.onText(o.news ? HELLO_ALL : HELLO);
  /** A line spoken in this voice: a second of its sound, then speech to text's whole line. */
  const speak = async (text: string, who: 'self' | 'other' = 'self') => {
    await session.onText(JSON.stringify({ t: 'voice', who }));
    for (let i = 0; i < 10; i += 1) {
      session.onAudio(new Uint8Array(3200).fill(who === 'self' ? 2 : 3));
      await clock.advance(100);
    }
    void session.heard(text, true, who);
    await flush();
  };
  const judged = () => fetch.jevCalls.filter((c) => 'verb' in c.questions).length;
  return {
    session, events, clock, script, asked, speak, judged, confirm, anthropic,
    teach: () => session.onText(JSON.stringify({ t: 'clip', pcm: CLIP })),
    mine: (id: string, yes: boolean) => session.onText(JSON.stringify({ t: 'mine', id, yes })),
    shows: (id: string) => session.onText(JSON.stringify({ t: 'asked', id })),
    send: (id: string) => session.onText(JSON.stringify({ t: 'send', draft: id })),
    get sends() { return inbox?.sends ?? []; },
  };
}

const kinds = (events: ServerEvent[]) => events.map((e) => (e.t === 'dismiss' ? `dismiss:${e.why}` : e.t));
const draftOf = (events: ServerEvent[]) => events.find((e): e is Extract<ServerEvent, { t: 'draft' }> => e.t === 'draft')!;
const whoseOf = (events: ServerEvent[]) => events.filter((e): e is Extract<ServerEvent, { t: 'whose' }> => e.t === 'whose');

describe('with no voice taught', () => {
  it('a spoken message, and a send by voice, go as they do without the check, and nothing goes to the speech service', async () => {
    const s = await rig({ checks: ['unlike', 'unlike'], confirm: 'Send.' });
    await s.speak("Tell Mia I'm ten minutes late.");
    const d = draftOf(s.events);
    expect(d.text).toBe(WROTE);
    await s.clock.advance(3_000);
    s.script.judge = SEND_IT;
    const mark = s.events.length;
    await s.speak('Send it.');
    expect(s.events.slice(mark)).toEqual([{ t: 'sendit', id: d.id }]);
    expect(whoseOf(s.events)).toEqual([]);
    expect(s.asked).toEqual([]);
  });
});

describe('a line in the wearer\'s voice, with his voice taught', () => {
  it('that sounds like him: the draft, and no question; the check was one request, beside the judge', async () => {
    const s = await rig({ checks: ['like'] });
    await s.teach();
    await s.speak("Tell Mia I'm ten minutes late.");
    await s.clock.advance(1_000);
    expect(kinds(s.events)).toContain('draft');
    expect(whoseOf(s.events)).toEqual([]);
    expect(s.asked).toHaveLength(1);
    const file = s.asked[0].get('file') as Blob;
    expect(file.size).toBe(256_000 + 16_000 + 10 * 3200 + 6_400);
  });

  it('a message that does not sound like him: the draft at once, then "Was that you?" over it; until a tap says yes no tap or voice sends it', async () => {
    const s = await rig({ checks: ['unlike', 'like'], confirm: 'Send.' });
    await s.teach();
    await s.speak("Tell Mia I'm ten minutes late.");
    await s.clock.advance(500);
    const d = draftOf(s.events);
    const [q] = whoseOf(s.events);
    expect(q).toEqual({ t: 'whose', id: expect.any(String), heard: "Tell Mia I'm ten minutes late.", does: 'write', draft: d.id });
    expect(kinds(s.events).indexOf('draft')).toBeLessThan(kinds(s.events).indexOf('whose'));
    // A tap that crossed the question sends nothing; nor does "Send it." in his voice.
    await s.send(d.id);
    expect(s.sends).toEqual([]);
    expect(s.events.at(-1)).toEqual({ t: 'failed', id: d.id, certain: true });
    s.script.judge = SEND_IT;
    const mark = s.events.length;
    await s.speak('Send it.');
    await s.clock.advance(DOUBT_WAIT_MS);
    expect(kinds(s.events.slice(mark))).not.toContain('sendit');
    // His tap says yes: the draft may be sent.
    await s.mine(q.id, true);
    await s.send(d.id);
    expect(s.sends).toEqual([{ chat: 's_mia', text: WROTE, key: d.id }]);
  });

  it(`no answer for ${WHOSE_MS / 1000} seconds is a no: nothing was done, and the draft cannot be sent`, async () => {
    const s = await rig({ checks: ['unlike'] });
    await s.teach();
    await s.speak("Tell Mia I'm ten minutes late.");
    await s.clock.advance(500);
    const d = draftOf(s.events);
    await s.shows(whoseOf(s.events)[0].id);   // the lens shows it under the draft at once
    await s.clock.advance(WHOSE_MS);
    await s.send(d.id);
    expect(s.sends).toEqual([]);
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
  });

  it('a swipe is a no, the same', async () => {
    const s = await rig({ checks: ['unlike'] });
    await s.teach();
    await s.speak("Tell Mia I'm ten minutes late.");
    await s.clock.advance(500);
    const d = draftOf(s.events);
    await s.mine(whoseOf(s.events)[0].id, false);
    await s.send(d.id);
    expect(s.sends).toEqual([]);
  });

  it('a doubt that comes before the draft is written waits for the draft, then asks over it', async () => {
    const s = await rig({ checks: ['unlike'], slow: true });
    await s.teach();
    await s.speak("Tell Mia I'm ten minutes late.");
    await s.clock.advance(1_000);
    expect(whoseOf(s.events)).toEqual([]);
    expect(kinds(s.events)).not.toContain('draft');
    s.anthropic.release();
    await s.clock.advance(100);
    const ks = kinds(s.events);
    expect(ks.indexOf('whose')).toBe(ks.indexOf('draft') + 1);
    expect(whoseOf(s.events)[0].draft).toBe(draftOf(s.events).id);
  });

  it('"Send it." that does not sound like him: the lens asks over the draft, and only after his tap does the send window start', async () => {
    const s = await rig({ checks: ['unlike'], confirm: 'Send.' });
    await s.session.onText(JSON.stringify({ t: 'say', text: "Tell Mia I'm ten minutes late." }));   // typed: never checked
    const d = draftOf(s.events);
    await s.teach();
    await s.clock.advance(3_000);
    s.script.judge = SEND_IT;
    const mark = s.events.length;
    await s.speak('Send it.');
    await s.clock.advance(100);
    const [q] = whoseOf(s.events.slice(mark));
    expect(s.events.slice(mark)).toEqual([{ t: 'whose', id: q.id, heard: 'Send it.', does: 'send', draft: d.id }]);
    await s.mine(q.id, true);
    await flush();
    expect(s.events.slice(mark).map((e) => e.t)).toEqual(['whose', 'sendit']);
    expect(s.events.at(-1)).toEqual({ t: 'sendit', id: d.id });
  });

  it('"Send it." denied does nothing: the draft waits on, and a tap still sends it', async () => {
    const s = await rig({ checks: ['unlike'], confirm: 'Send.' });
    await s.session.onText(JSON.stringify({ t: 'say', text: "Tell Mia I'm ten minutes late." }));
    const d = draftOf(s.events);
    await s.teach();
    await s.clock.advance(3_000);
    s.script.judge = SEND_IT;
    const mark = s.events.length;
    await s.speak('Send it.');
    await s.clock.advance(100);
    await s.mine(whoseOf(s.events.slice(mark))[0].id, false);
    await s.clock.advance(5_000);
    expect(s.events.slice(mark).map((e) => e.t)).toEqual(['whose']);
    await s.send(d.id);
    expect(s.sends).toHaveLength(1);
  });

  it(`a send by voice waits for the check at most ${DOUBT_WAIT_MS} ms after its line, then goes by the tag alone`, async () => {
    for (const answer of ['hangs', 'fails'] as const) {
      const s = await rig({ checks: [answer], confirm: 'Send.' });
      await s.session.onText(JSON.stringify({ t: 'say', text: "Tell Mia I'm ten minutes late." }));
      const d = draftOf(s.events);
      await s.teach();
      await s.clock.advance(3_000);
      s.script.judge = SEND_IT;
      const mark = s.events.length;
      await s.speak('Send it.');
      if (answer === 'hangs') {
        await s.clock.advance(DOUBT_WAIT_MS - 1);
        expect(s.events.slice(mark), answer).toEqual([]);
        await s.clock.advance(1);
      }
      await flush();
      expect(s.events.slice(mark), answer).toEqual([{ t: 'sendit', id: d.id }]);
    }
  });

  it('going off the record by voice, doubted, asks on a card of its own; a no keeps him on the record', async () => {
    const s = await rig({ checks: ['unlike'] });
    await s.teach();
    s.script.judge = OFF;
    await s.speak('Go off the record.');
    await s.clock.advance(100);
    const [q] = whoseOf(s.events);
    expect(q).toEqual({ t: 'whose', id: q.id, heard: 'Go off the record.', does: 'stop' });
    await s.mine(q.id, false);
    await s.clock.advance(1_000);
    expect(kinds(s.events)).not.toContain('offrecord');
  });

  it('a held line is the wearer\'s by his finger: never checked', async () => {
    const s = await rig({ checks: ['unlike'] });
    await s.teach();
    await s.session.onText('{"t":"hold","on":true}');
    await s.speak("Tell Mia I'm ten minutes late.");
    await s.session.onText('{"t":"hold","on":false}');
    await s.clock.advance(1_000);
    expect(s.asked).toEqual([]);
    expect(whoseOf(s.events)).toEqual([]);
  });

  it('a forgotten voice is checked no more', async () => {
    const s = await rig({ checks: ['unlike'] });
    await s.teach();
    await s.session.onText('{"t":"clip"}');
    await s.speak("Tell Mia I'm ten minutes late.");
    await s.clock.advance(CHECK_MS);
    expect(s.asked).toEqual([]);
    expect(whoseOf(s.events)).toEqual([]);
  });
});

describe('another voice\'s line that sounds like the wearer\'s (rescue)', () => {
  it('a message: "Was that you?" with its words, and only after his tap does the draft come', async () => {
    const s = await rig({ checks: ['like'] });
    await s.teach();
    await s.speak("Tell Mia I'm ten minutes late.", 'other');
    await s.clock.advance(500);
    const [q] = whoseOf(s.events);
    expect(q).toEqual({ t: 'whose', id: q.id, heard: "Tell Mia I'm ten minutes late.", does: 'write' });
    expect(kinds(s.events)).not.toContain('draft');
    await s.mine(q.id, true);
    await s.clock.advance(500);
    const d = draftOf(s.events);
    expect(d).toMatchObject({ text: WROTE, person: { chat: 's_mia' } });
    expect(whoseOf(s.events)).toHaveLength(1);
  });

  it(`with no tap, nothing: held unseen ${WHOSE_HELD_MS / 1000} s at most, or ${WHOSE_MS / 1000} s once the lens shows it`, async () => {
    const held = await rig({ checks: ['like'] });
    await held.teach();
    await held.speak("Tell Mia I'm ten minutes late.", 'other');
    await held.clock.advance(WHOSE_HELD_MS - 1_000);
    await held.mine(whoseOf(held.events)[0].id, true);   // still open: a tap on the dark lens may yet bring it up
    await held.clock.advance(500);
    expect(kinds(held.events)).toContain('draft');
    const late = await rig({ checks: ['like'] });
    await late.teach();
    await late.speak("Tell Mia I'm ten minutes late.", 'other');
    await late.clock.advance(WHOSE_HELD_MS + 100);
    await late.mine(whoseOf(late.events)[0].id, true);
    await late.clock.advance(500);
    expect(kinds(late.events)).not.toContain('draft');
    const shown = await rig({ checks: ['like'] });
    await shown.teach();
    await shown.speak("Tell Mia I'm ten minutes late.", 'other');
    await shown.clock.advance(3_000);
    await shown.shows(whoseOf(shown.events)[0].id);
    await shown.clock.advance(WHOSE_MS);
    await shown.mine(whoseOf(shown.events)[0].id, true);
    await shown.clock.advance(500);
    expect(kinds(shown.events)).not.toContain('draft');
  });

  it('held unseen, it keeps nothing waiting: a new message comes at its time; once shown, the new message waits for the answer', async () => {
    const held = await rig({ checks: ['like'], news: true });
    await held.teach();
    await held.speak("Tell Mia I'm ten minutes late.", 'other');
    await held.clock.advance(9_000);
    expect(kinds(held.events)).toContain('incoming');
    const shown = await rig({ checks: ['like'], news: true });
    await shown.teach();
    await shown.speak("Tell Mia I'm ten minutes late.", 'other');
    await shown.clock.advance(500);
    const [q] = whoseOf(shown.events);
    await shown.shows(q.id);
    await shown.clock.advance(7_000);   // Anna's message is in, the question is still up
    expect(kinds(shown.events)).not.toContain('incoming');
    await shown.mine(q.id, false);
    await shown.clock.advance(1_000);
    expect(kinds(shown.events)).toContain('incoming');
  });

  it('that does not sound like him: nothing, and the judge is asked nothing more', async () => {
    const plain = await rig();
    await plain.speak("Tell Mia I'm ten minutes late.", 'other');
    await plain.clock.advance(1_000);
    const s = await rig({ checks: ['unlike'] });
    await s.teach();
    await s.speak("Tell Mia I'm ten minutes late.", 'other');
    await s.clock.advance(1_000);
    expect(whoseOf(s.events)).toEqual([]);
    expect(s.judged()).toBe(plain.judged());
    expect(kinds(s.events)).toEqual(kinds(plain.events));
  });

  it('with VOICE_RESCUE "0": nothing goes to the speech service, and nothing is asked', async () => {
    const s = await rig({ checks: ['like'], rescue: false });
    await s.teach();
    await s.speak("Tell Mia I'm ten minutes late.", 'other');
    await s.clock.advance(1_000);
    expect(s.asked).toEqual([]);
    expect(whoseOf(s.events)).toEqual([]);
  });

  it('a question that sounds like him is left to its own voice: nothing more lights', async () => {
    const plain = await rig();
    plain.script.judge = { for_fidget: 0.95, verb: 'ask', person: 'none', about: 'world', answerable: 0.95 };
    await plain.speak('How far away is the moon?', 'other');
    await plain.clock.advance(2_000);
    const s = await rig({ checks: ['like'] });
    s.script.judge = plain.script.judge;
    await s.teach();
    await s.speak('How far away is the moon?', 'other');
    await s.clock.advance(2_000);
    expect(whoseOf(s.events)).toEqual([]);
    expect(kinds(s.events)).toEqual(kinds(plain.events));
  });
});

describe('the question\'s life', () => {
  it('a newer question answers the open one no; closing the session answers it no', async () => {
    const s = await rig({ checks: ['like', 'like'] });
    await s.teach();
    await s.speak("Tell Mia I'm ten minutes late.", 'other');
    await s.clock.advance(500);
    await s.speak('Tell Anna I am on my way.', 'other');
    await s.clock.advance(500);
    const qs = whoseOf(s.events);
    expect(qs).toHaveLength(2);
    await s.mine(qs[0].id, true);   // too late: it was answered no
    await s.clock.advance(500);
    expect(kinds(s.events)).not.toContain('draft');
    s.session.close();
    await s.mine(qs[1].id, true);
    await s.clock.advance(500);
    expect(kinds(s.events)).not.toContain('draft');
  });
});
