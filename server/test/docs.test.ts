// The docs say what the code does: what they state of the writer, of the runs and of the licence is checked here against the
// code and the result files, and the part on what existed before 23 November stays as it was written.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TALK_KEEP_MS } from '../src/engine/talk';
import { writerChat } from '../src/engine/turn';
import type { InboxMessage } from '../src/inbox/types';
import { BAR } from '../src/jev/questions';
import { MET_URL } from '../src/live/weather';
import { MAX_LOOKS } from '../src/writer/claude';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** A file of the repository, as text. */
function doc(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8');
}

/** A part of a markdown text: its heading and what follows, up to the next heading of the same level or a higher one. */
function part(text: string, heading: string): string {
  const level = (line: string) => /^(#+) /.exec(line)?.[1].length ?? 0;
  const lines = text.split('\n');
  const start = lines.indexOf(heading);
  if (start < 0) throw new Error(`no heading: ${heading}`);
  const end = lines.findIndex((line, i) => i > start && level(line) > 0 && level(line) <= level(heading));
  return lines.slice(start, end < 0 ? undefined : end).join('\n');
}

/** A count a scenes report gives, as in "Lit the lens: 4 of 38 he should leave alone". */
function counted(report: string, label: string): string {
  const found = new RegExp(`${label}: (\\d+ of \\d+)`).exec(report);
  if (!found) throw new Error(`no count: ${label}`);
  return found[1];
}

interface AudioTotals { runs: number; right: number; firstWords: { p50: number; p90: number } }
interface SceneRun { results: { id: string; lines: { ok: boolean; scores?: (Record<string, number | null> | null)[] }[] }[] }

/** The lowest and the highest of some scores, as the docs write them: "0.43 to 0.48". */
function range(scores: number[]): string {
  return `${Math.min(...scores).toFixed(2)} to ${Math.max(...scores).toFixed(2)}`;
}

const SPELLED = ['no', 'one', 'two', 'three', 'four', 'five'];
const DOCS = ['README.md', 'bench/README.md', 'glasses/e2e/README.md', 'LICENSE'];

const BEFORE_23 = `## What existed before 23 November

- **The Chesly API** (https://agents.chesly.app). Fidget reads and sends messages through it. It is a public API made by the same author.
- **A few sketches.** The squirrel's pixel drawings and some sketches of the lens were made before the hackathon, by 22 November. They were pictures only: no app and no code.

Everything else was made during the hackathon: all of the code (the server, the plugin, the bench and the tests) and the two speech bubbles on the lens. The commit history shows the work as it happened.
`;

describe('the docs', () => {
  const readme = doc('README.md');

  it('keep the part on what existed before 23 November byte for byte', () => {
    expect(part(readme, '## What existed before 23 November')).toBe(BEFORE_23);
  });

  it('hold no em dash', () => {
    for (const path of DOCS) expect(doc(path), path).not.toContain('\u2014');
  });

  it('say the writer has one tool, a read-only look in another chat, at most as many looks a message as it may make', () => {
    const how = part(readme, '## How it works');
    expect(how).not.toMatch(/no tools/i);
    expect(how).toContain('Claude, one read-only tool (a look in another chat): one line');
    expect(how).toContain(`It has one tool, a read-only look that searches one other chat of yours for what a message needs, at most ${SPELLED[MAX_LOOKS]} looks for a message, and what comes back is quoted as data.`);
    expect(how).toContain('No tool sends, changes or drops anything, and nothing goes out until you tap or tell him to send it.');
  });

  it('give a message\'s writer the chat as the code reads it, and the talk the session keeps', () => {
    const now = new Date('2026-11-25T15:00:00Z');
    const ago = (days: number, i: number) => new Date(now.getTime() - days * 86_400_000 - i * 1_000).toISOString();
    const read = (n: number, days: number, text?: string): InboxMessage[] =>   // newest first, as the inbox reads a chat
      Array.from({ length: n }, (_, i) => ({ id: `m${i}`, mine: i % 2 === 1, from: 'Mia Korhonen', text: text ?? `line ${i}`, at: ago(days, i) }));
    const most = writerChat(read(100, 0), now).length;
    const days = Array.from({ length: 60 }, (_, d) => d + 1)
      .find((d) => writerChat(read(1, d - 0.01), now).length === 1 && writerChat(read(1, d + 0.01), now).length === 0);
    const chars = (writerChat(read(20, 0, 'x'.repeat(1_000)), now).length * 1_000).toLocaleString('en-GB');
    const reply = part(readme, '## How it works').split('\n').find((line) => line.startsWith('- **A reply he suggests.**')) ?? '';
    expect(reply).toContain(`its messages of the last ${days} days, at most ${most}, cut from the oldest past about ${chars} characters`);
    expect(reply).toContain(`the last ${TALK_KEEP_MS / 1_000} seconds of talk, the open promises with her, and a look in another chat`);
    expect(reply).toContain('Claude names which of their messages each draft answers: the lens shows those above it.');
    expect(reply).not.toMatch(/last six messages|their newest message/);
  });

  it('give the counts of the runs they quote as the result files have them', () => {
    const decides = part(doc('bench/results/2026-11-25-scenes-held-decides.md'), '## Held back');
    const lit = counted(decides, 'Lit the lens');
    const handled = counted(decides, 'About messages, handled');
    const model = part(readme, '### The model decides, never a phrase (25 November 2026)');
    expect(model).toContain(`| Lit, of the lines to leave dark (bar: 1 in 20) | ${lit} |`);
    expect(model).toContain(`| About messages, handled | ${handled} |`);
    expect(model).toContain(`The same run missed the bar for lighting the lens too, ${lit} against at most 1 in 20`);
    expect(model).toContain(`Of ${handled.split(' of ')[1]} lines about messages, ${handled.split(' of ')[0]} were handled`);

    const [before, after] = ['before', 'after'].map((when) => (JSON.parse(doc(`bench/results/2026-11-25-audio-${when}-rules.json`)) as { totals: AudioTotals }).totals);
    expect(after.right).toBe(before.right);
    const spoken = part(readme, '### Spoken, end to end (24 and 25 November 2026)');
    expect(spoken).toContain(`${before.right} of ${before.runs} right both times`);
    expect(spoken).toContain(`the first word ${before.firstWords.p50} and ${after.firstWords.p50} ms after the end of speech at the median, ${Math.round(before.firstWords.p90)} and ${Math.round(after.firstWords.p90)} ms for the slowest in ten`);
  });

  it('give the scores of the friend\'s follow-up that the bar for another voice keeps dark as the tuning runs have them', () => {
    const runs = ['tune6', 'tune7', 'fix-tune-wide', 'short-tune1', 'short-tune2', 'tune-join-regress'];
    const asked = runs.map((run) => (JSON.parse(doc(`bench/results/2026-11-25-scenes-${run}.json`)) as SceneRun).results.find((s) => s.id === 'followup2')?.lines[1]);
    for (const line of asked) expect(line?.ok).toBe(false);
    const judged = asked.map((line) => (line?.scores ?? []).filter((s) => s !== null).at(-1)).filter((s) => typeof s?.same_talk === 'number');
    expect(judged.length).toBeGreaterThan(0);
    const sameTalk = range(judged.map((s) => s!.same_talk!));
    const follows = range(judged.map((s) => s!.follows!));
    expect(part(readme, '### The whole conversation, with no wake word (25 November 2026)')).toContain(`reads as part of the conversation at only ${sameTalk}, under the ${BAR.same_talk} another voice needs`);
    expect(part(doc('bench/README.md'), '### Tuning `same_talk` again')).toContain(`at \`same_talk\` ${sameTalk} with \`follows\` ${follows} where the scores were kept`);
  });

  it('quote the phone page\'s lines on what he hears and keeps with no AI and no Claude in them', () => {
    const quoted = part(readme, '## What he hears and keeps').split('\n').filter((line) => line.startsWith('- '));
    expect(quoted).toContain("- Words go to a speech service, and to the services that read them and write his answers. Fidget's server stores none of them.");
    for (const line of quoted) expect(line, line).not.toMatch(/\bAI\b|Claude|Anthropic/);
  });

  it('credit the weather to MET Norway, with links to its licence and to MET Norway\'s terms, where they say what goes where', () => {
    const keeps = part(readme, '## What he hears and keeps');
    expect(keeps).toContain(`the weather service (MET Norway, ${new URL(MET_URL).host}) gets that place to two decimals`);
    expect(keeps).toContain('Weather data: MET Norway, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and [MET Norway\'s terms](https://api.met.no/doc/License), summarised by Fidget.');
  });

  it('reserve the same picture folders in the licence and in the README, and every picture of the app lies in one of them', () => {
    const folders = (text: string) => [...text.matchAll(/glasses\/src\/[\w-]+\//g)].map((m) => m[0]).sort();
    const reserved = folders(doc('LICENSE').split('\n')[0]);
    expect(reserved).toEqual(['glasses/src/art/', 'glasses/src/tour-art/']);
    expect(folders(part(readme, '## Licence'))).toEqual(reserved);
    const pictures = readdirSync(join(ROOT, 'glasses', 'src'), { recursive: true, encoding: 'utf8' })
      .map((path) => `glasses/src/${path.split('\\').join('/')}`)
      .filter((path) => /\.(png|jpe?g|gif|webp|svg|bmp|ico)$/i.test(path));
    expect(pictures.length).toBeGreaterThan(0);
    for (const path of pictures) expect(reserved.some((folder) => path.startsWith(folder)), path).toBe(true);
  });
});
