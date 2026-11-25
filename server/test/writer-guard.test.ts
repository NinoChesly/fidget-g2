// The writer's guard on its own reply format: nothing but the message reaches the lens or the draft. Every case here is the
// shape of the writer's own output (head lines, set replies, a look, the stream's events), never a reading of anyone's words.

import { describe, expect, it } from 'vitest';
import { createWriter, splitHead, type HeadKey, type WriteHooks } from '../src/writer/claude';
import type { WriteJob } from '../src/writer/prompts';
import { claudeStreams, wrote, type ClaudeScript } from './fake-stream';

const NOW = '2026-11-25T15:00:00Z';
const JONAS_CHAT = [{ from: 'Jonas Berg', text: 'Is Leo still doing game night on Sunday? What time?', at: '2026-11-25T14:54:00Z', mine: false }];
const TELL: WriteJob = { kind: 'tell', said: 'Tell Jonas yes, Sunday at six.', to: 'Jonas Berg', network: 'slack', chat: JONAS_CHAT };
const REPLY: WriteJob = { kind: 'reply', said: 'Reply to Jonas.', to: 'Jonas Berg', network: 'slack', chat: JONAS_CHAT, talk: [], now: NOW };
const ASK: WriteJob = {
  kind: 'ask', question: 'Where did Jonas say to meet?', who: 'Jonas Berg', network: 'slack',
  messages: [{ from: 'Jonas Berg', text: 'Meet by the station clock at 17:40', at: '2026-11-24T21:14:00Z', mine: false }],
};

/** One write through the real writer, with no hedge: what it returned, the words it handed over and the head lines. */
async function write(job: WriteJob, scripts: ClaudeScript[], hooks: WriteHooks = {}) {
  const client = claudeStreams(scripts);
  const seen: string[] = [];
  const heads: [HeadKey, string][] = [];
  const result = await createWriter({ client, zone: 'UTC', hedgeMs: 0 }).write(job, (w) => seen.push(w), undefined, {
    head: (k, v) => { heads.push([k, v]); }, ...hooks,
  });
  return { result, seen, heads, client };
}

describe('head lines, wherever they sit', () => {
  it('drops the note after a head value when the message follows on the next line', async () => {
    const r = await write(TELL, [wrote('answers: 1 (his game night question)\nYes, Sunday at six.')]);
    expect(r.result).toEqual({ ok: true, text: 'Yes, Sunday at six.' });
    expect(r.heads).toEqual([['answers', '1']]);
  });

  it('reads "answers: none" followed by words as none, and the words as a note', async () => {
    const r = await write(TELL, [wrote('answers: none, a new message\nI found your gloves.')]);
    expect(r.result).toEqual({ ok: true, text: 'I found your gloves.' });
    expect(r.heads).toEqual([['answers', 'none']]);
  });

  it('keeps the numbers of a head value that runs on, and its words are the message when nothing follows them', async () => {
    const r = await write(TELL, [wrote('answers: 4 Yes, see you there.')]);
    expect(r.result).toEqual({ ok: true, text: 'Yes, see you there.' });
    expect(r.heads).toEqual([['answers', '4']]);
  });

  it('reads a from: line written last, and never shows it', async () => {
    const r = await write(ASK, [{ steps: [{ text: 'By the station clock, at 17:40.' }, { text: '\nfrom: 1' }] }]);
    expect(r.result).toEqual({ ok: true, text: 'By the station clock, at 17:40.' });
    expect(r.heads).toEqual([['from', '1']]);
    expect(r.seen.filter((w) => /from/i.test(w))).toEqual([]);
  });

  it('reads an answers: line written last, and keeps the message', async () => {
    const r = await write(TELL, [wrote('Yes, Sunday at six.\nanswers: 1')]);
    expect(r.result).toEqual({ ok: true, text: 'Yes, Sunday at six.' });
    expect(r.heads).toEqual([['answers', '1']]);
  });

  it('reads "Not found." with its from: line after it as nothing found', async () => {
    const r = await write(ASK, [wrote('Not found.\nfrom: none')]);
    expect(r.result).toEqual({ ok: false, why: 'notfound' });
    expect(r.heads).toEqual([['from', 'none']]);
  });

  it('drops what the writer wrote before its first head line when the message follows the head lines', async () => {
    const r = await write(TELL, [wrote('Message 1 asks about game night, so the answer is yes.\n\nanswers: 1\nYes, Sunday at six.')]);
    expect(r.result).toEqual({ ok: true, text: 'Yes, Sunday at six.' });
    expect(r.heads).toEqual([['answers', '1']]);
  });

  it('reads reasoning, then the head line, then "Nothing to suggest" as nothing to suggest', async () => {
    const r = await write(REPLY, [wrote('Message 1 asks whether Leo hosts on Sunday, and nothing in the chat or the talk says.\n\nanswers: 1\nNothing to suggest')]);
    expect(r.result).toEqual({ ok: false, why: 'empty' });
    expect(r.heads).toEqual([['answers', '1']]);
    expect(r.seen).toEqual([]);
  });

  it('takes the message from between the head lines when the last one comes after it', async () => {
    const r = await write(REPLY, [wrote("answers: 1\nYes, Sunday at six at Leo's.\nuses: L1")]);
    expect(r.result).toEqual({ ok: true, text: "Yes, Sunday at six at Leo's." });
    expect(r.heads).toEqual([['answers', '1'], ['uses', 'L1']]);
  });

  it('drops a note between head lines when the message follows the last one', async () => {
    const r = await write(REPLY, [wrote("answers: 1\nI will look in Leo's chat.\nuses: none\nYes, Sunday at six.")]);
    expect(r.result).toEqual({ ok: true, text: 'Yes, Sunday at six.' });
    expect(r.heads).toEqual([['answers', '1'], ['uses', 'none']]);
  });

  it('never shows the note on a head line while the message streams', async () => {
    const r = await write(TELL, [{ steps: [{ text: 'answers: 1 (his game night question)\n' }, { text: 'Yes, Sunday' }, { text: ' at six.' }] }]);
    expect(r.result).toEqual({ ok: true, text: 'Yes, Sunday at six.' });
    expect(r.seen).toEqual(['Yes, Sunday', 'Yes, Sunday at six.']);
  });

  it('holds back the words after a head value until it is known whether they are a note, and a line that may yet be a head line', () => {
    expect(splitHead('answers: 1 (his game night question)\nYes.', true)).toEqual({ heads: [['answers', '1']], body: 'Yes.', pending: false });
    expect(splitHead('answers: 1 (his game night question)\n', false)).toEqual({ heads: [['answers', '1']], body: '', pending: true });
    expect(splitHead('answers: 1 (his game night question)', true)).toEqual({ heads: [['answers', '1']], body: '(his game night question)', pending: false });
    expect(splitHead('By the clock.\nfrom: 1', true)).toEqual({ heads: [['from', '1']], body: 'By the clock.', pending: false });
    expect(splitHead('By the clock.\nfr', false)).toEqual({ heads: [], body: 'By the clock.', pending: true });
    expect(splitHead('from: 1\nBy the clock.\nfrom', false)).toEqual({ heads: [['from', '1']], body: 'By the clock.', pending: true });
  });
});

const WHISPER: WriteJob = { kind: 'whisper', question: 'How far away is the moon?', now: NOW };

describe('a set reply on any line', () => {
  it('reads "Nothing to suggest." on a later line of a reply as nothing to suggest', async () => {
    const r = await write(REPLY, [wrote('answers: 1\nMessage 1 asks whether Leo hosts, and nothing in the chat says.\nNothing to suggest.')]);
    expect(r.result).toEqual({ ok: false, why: 'empty' });
    expect(r.heads).toEqual([['answers', '1']]);
  });

  it('reads "Nothing to send." on a later line of a message to send as nothing to send', async () => {
    const r = await write(TELL, [wrote('answers: none\nThe wearer gave no words to pass on.\nNothing to send.')]);
    expect(r.result).toEqual({ ok: false, why: 'empty' });
  });

  it('reads "Not found." on a later line of an answer about messages as nothing found', async () => {
    const r = await write(ASK, [wrote('from: none\nNo message says where to meet.\nNot found.')]);
    expect(r.result).toEqual({ ok: false, why: 'notfound' });
  });

  it('reads "Skip." on a later line of a whisper as skipped, and shows nothing of it', async () => {
    const r = await write(WHISPER, [{ steps: [{ text: 'It depends on where it is in its orbit.' }, { text: '\nSkip.' }] }]);
    expect(r.result).toEqual({ ok: false, why: 'skipped' });
    const after = await write(WHISPER, [{ steps: [{ text: 'Skip.\n' }, { text: 'About 384,000 km.' }] }]);
    expect(after.result).toEqual({ ok: false, why: 'skipped' });
    expect(after.seen).toEqual([]);
  });

  it('holds back a last line that may still become a set reply, and shows the lines before it', async () => {
    const r = await write(ASK, [{ steps: [{ text: 'from: 1\nBy the station clock, at 17:40.\n' }, { text: 'Not' }, { text: ' bad.' }] }]);
    expect(r.result).toEqual({ ok: true, text: 'By the station clock, at 17:40. Not bad.' });
    expect(r.seen).toEqual(['By the station clock, at 17:40.', 'By the station clock, at 17:40. Not bad.']);
  });

  it('keeps a set reply as words for a job not asked for it, and ignores one only as part of a line', async () => {
    expect((await write(TELL, [wrote('answers: 1\nNothing to send them but love, see you Sunday at six.')])).result).toEqual({ ok: true, text: 'Nothing to send them but love, see you Sunday at six.' });
    expect((await write(TELL, [wrote('answers: none\nNot found.')])).result).toEqual({ ok: true, text: 'Not found.' });
    expect((await write({ kind: 'chat', question: 'What do you say to a dog that sits?', now: NOW }, [wrote('Good dog.\nSkip.')])).result).toEqual({ ok: true, text: 'Good dog. Skip.' });
  });
});

/** The reply to a new message nobody asked about, as Turn.write sends it. */
const ARRIVED: WriteJob = { ...REPLY, said: '', arrived: true };

describe('no answers line, no suggestion', () => {
  it('gives no suggestion for a new message when the writer named nothing it answers, and shows nothing', async () => {
    // Seen live: the writer's reasoning about the chat, alone, would have been the suggestion one tap sends.
    const r = await write(ARRIVED, [wrote('Message 1 asks if Leo still hosts, and nothing in the chat or the talk gives that, so there is no answer to give.')]);
    expect(r.result).toEqual({ ok: false, why: 'empty' });
  });

  it('takes an unasked reply only from after its head lines, never from before them', async () => {
    expect((await write(ARRIVED, [wrote('Yes, Sunday at six.\nanswers: 1')])).result).toEqual({ ok: false, why: 'failed' });
    expect((await write(ARRIVED, [wrote("Message 1 is still open, Leo's chat has it.\nanswers: 1")])).result).toEqual({ ok: false, why: 'failed' });
    expect((await write(ARRIVED, [wrote('answers: 1\nYes, Sunday at six.')])).result).toEqual({ ok: true, text: 'Yes, Sunday at six.' });
    expect((await write(ARRIVED, [wrote('answers: none\nSee you Sunday!')])).result).toEqual({ ok: true, text: 'See you Sunday!' });
    expect((await write(ARRIVED, [wrote('answers: 1 Yes, Sunday at six.')])).result).toEqual({ ok: true, text: 'Yes, Sunday at six.' });
  });

  it('takes the answers line from any request of the write: the one before a look counts for the message after it', async () => {
    const r = await write(ARRIVED, [
      { steps: [{ text: 'answers: 1\n' }, { tool: { id: 't1', input: { name: 'Leo Salminen', what: 'When is game night?' } } }] },
      wrote('Yes, Sunday at six at his place.'),
    ], { look: async () => 'L1. «Leo Salminen»: «Game night moved to Sunday, my place at six»' });
    expect(r.result).toEqual({ ok: true, text: 'Yes, Sunday at six at his place.' });
    expect(r.heads).toEqual([['answers', '1']]);
  });

  it('keeps a reply the wearer asked for with no head line, as written', async () => {
    expect((await write(REPLY, [wrote('Yes, Sunday at six.')])).result).toEqual({ ok: true, text: 'Yes, Sunday at six.' });
    expect((await write(TELL, [wrote('Yes, Sunday at six.')])).result).toEqual({ ok: true, text: 'Yes, Sunday at six.' });
  });
});
