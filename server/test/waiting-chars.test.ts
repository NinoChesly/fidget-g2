// The answer to who is waiting is held to its characters as well as its words, so long words never carry it onto a third row of
// the home card: it is cut after the last clause that ends within both, or failing one, after its last comma within them.
import { describe, expect, it } from 'vitest';
import { WAITING } from '../src/engine/turn';
import { createWriter } from '../src/writer/claude';
import { WAITING_CHARS, WAITING_WORDS, type WriteJob } from '../src/writer/prompts';
import { claudeStreams, wrote, type ClaudeScript } from './fake-stream';

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

const ASKED: Extract<WriteJob, { kind: 'inbox' }> = {
  kind: 'inbox', question: 'What did I miss?', now: '2026-11-24T16:00:00Z',
  chats: [{ name: 'Jonas Berg', network: 'telegram', lastAt: '2026-11-24T15:10:00Z', unread: 1, messages: [{ from: 'Jonas Berg', text: 'What time on Sunday?', at: '2026-11-24T15:10:00Z', mine: false }] }],
};
const TAPPED: Extract<WriteJob, { kind: 'inbox' }> = { ...ASKED, question: WAITING.question, waiting: true };

// 22 words each, past the characters.
const TWO = "Jonas wants to know what time game night starts on Sunday, and Leo asks what you're bringing. Mia and Anna wrote too.";
const TWO_KEPT = "Jonas wants to know what time game night starts on Sunday, and Leo asks what you're bringing.";
const WORDY = "Sophia wants to confirm which platform her train arrives tomorrow, and Jonas asks whether Leo's game night is happening. Anna wrote too.";
const WORDY_KEPT = 'Sophia wants to confirm which platform her train arrives tomorrow.';
// Within both.
const WHOLE = "Mia asks if you're on your way, and Anna asks if you're still on for 6 tonight. Jonas and Leo wrote too.";

async function write(job: WriteJob, script: ClaudeScript) {
  const seen: string[] = [];
  const result = await createWriter({ client: claudeStreams([script]), zone: 'UTC', hedgeMs: 0 }).write(job, (w) => seen.push(w));
  return { result, seen };
}

describe('the answer to who is waiting, held to its characters', () => {
  it('has two rows of the lens font: 110 characters', () => {
    expect(WAITING_CHARS).toBe(110);
    for (const text of [TWO, WORDY]) {
      expect(words(text), text).toBe(WAITING_WORDS);
      expect(text.length, text).toBeGreaterThan(WAITING_CHARS);
    }
    expect(WHOLE.length).toBeLessThanOrEqual(WAITING_CHARS);
  });

  it('is shown whole within its words and characters', async () => {
    expect(await write(TAPPED, wrote(`${WHOLE}\nfrom: 1`))).toMatchObject({ result: { ok: true, text: WHOLE }, seen: [WHOLE] });
  });

  it('is cut after the last clause that ends within its characters, though all its words are within their cap', async () => {
    expect(TWO_KEPT.length).toBeLessThanOrEqual(WAITING_CHARS);
    expect(await write(TAPPED, wrote(`${TWO}\nfrom: 1`))).toMatchObject({ result: { ok: true, text: TWO_KEPT }, seen: [TWO_KEPT] });
  });

  it('with no clause ending within them, is cut after its last comma within them, which becomes a full stop', async () => {
    expect(await write(TAPPED, wrote(`${WORDY}\nfrom: 1`))).toMatchObject({ result: { ok: true, text: WORDY_KEPT } });
  });

  it('types only whole clauses within its characters while it comes', async () => {
    const pieces: ClaudeScript = { steps: `from: 1\n${TWO}`.split(/(?<= )/u).map((text) => ({ text })) };
    const { result, seen } = await write(TAPPED, pieces);
    expect(seen).toEqual([TWO_KEPT]);
    expect(result).toMatchObject({ ok: true, text: TWO_KEPT });
  });

  it('leaves any other answer about the inbox to its words alone', async () => {
    const long = 'Sophia wants confirmation about which platform her overnight international train from Helsinki arrives at, tomorrow morning.';
    expect(words(long)).toBe(16);
    expect(long.length).toBeGreaterThan(WAITING_CHARS);
    expect(await write(ASKED, wrote(`${long}\nfrom: 1`))).toMatchObject({ result: { ok: true, text: long }, seen: [long] });
  });
});
