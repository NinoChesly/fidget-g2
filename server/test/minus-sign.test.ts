// A temperature below zero came to the lens with a minus sign in some answers and a hyphen in others ("−2 °C", "-2 °C"). The
// weather data writes it with a hyphen, and so does every text the writer hands over: the minus of a number is a hyphen.
import { describe, expect, it } from 'vitest';
import { readPledge } from '../src/engine/pledges';
import { createWriter } from '../src/writer/claude';
import { clean, type WriteJob } from '../src/writer/prompts';
import { claudeStreams, type ClaudeScript } from './fake-stream';

const MINUS = '\u2212';
const NOW = '2026-11-26T13:00:00Z';
const pieces = (text: string): ClaudeScript => ({ steps: text.split(/(?<= )/u).map((t) => ({ text: t })) });

async function write(job: WriteJob, text: string) {
  const seen: string[] = [];
  const result = await createWriter({ client: claudeStreams([pieces(text)]), zone: 'UTC', hedgeMs: 0 }).write(job, (w) => seen.push(w));
  return { result, seen };
}

describe('the minus of a number', () => {
  it('is a hyphen, at the start of a text and inside it', () => {
    expect(clean(`${MINUS}2 °C and clear.`)).toBe('-2 °C and clear.');
    expect(clean(`Between ${MINUS}4 and ${MINUS}1 °C, with light snow.`)).toBe('Between -4 and -1 °C, with light snow.');
    expect(clean(`Yes: ${MINUS}12 °C by morning.`)).toBe('Yes: -12 °C by morning.');
    expect(clean('-2 °C and clear.')).toBe('-2 °C and clear.');
  });

  it('stays as written where it stands before no number', () => {
    expect(clean(`5 ${MINUS} 3 is 2.`)).toBe(`5 ${MINUS} 3 is 2.`);
    expect(clean(`A ${MINUS} sign.`)).toBe(`A ${MINUS} sign.`);
  });

  it('is a hyphen in a whisper and in an answer about anything, as they come and whole', async () => {
    for (const kind of ['whisper', 'chat'] as const) {
      const { result, seen } = await write({ kind, question: 'How cold is it?', now: NOW }, `${MINUS}2 °C and clear.`);
      expect(result, kind).toEqual({ ok: true, text: '-2 °C and clear.' });
      expect(seen.at(-1), kind).toBe('-2 °C and clear.');
      for (const w of seen) expect(w, kind).not.toContain(MINUS);
    }
  });

  it('is a hyphen in a message to send and in the line of a promise', async () => {
    const tell: WriteJob = { kind: 'tell', said: 'Tell Mia it is minus five here.', to: 'Mia Korhonen', network: 'telegram', chat: [] };
    expect((await write(tell, `answers: none\nIt's ${MINUS}5 here.`)).result).toEqual({ ok: true, text: "It's -5 here." });
    expect(readPledge(`Check the pipes if it drops to ${MINUS}10.\nwho: none\ndue: none\nowed: them`, new Date(NOW), 'UTC')?.text).toBe('Check the pipes if it drops to -10.');
  });
});
