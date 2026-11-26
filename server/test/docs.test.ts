// The docs say what the code does: what they state of the writer, of the runs and of the licence is checked here against the
// code and the result files, and the part on what existed before 23 November stays as it was written.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { BACK_MIN_MS, DRAFT_LIFE_MS, Session, type SessionDeps } from '../src/engine/session';
import { TALK_KEEP_MS } from '../src/engine/talk';
import { CONFIRM_MS, writerChat } from '../src/engine/turn';
import { HUSH_MS, WHISPER_GAP_MS } from '../src/engine/world';
import { PLANS_TURN_HOUR, SAMPLE_CHATS } from '../src/inbox/sample-data';
import type { InboxMessage } from '../src/inbox/types';
import { BAR } from '../src/jev/questions';
import { REFRESH_MS } from '../src/live/live';
import { MET_URL } from '../src/live/weather';
import { MAX_LOOKS } from '../src/writer/claude';
import { systemFor } from '../src/writer/prompts';
import { NOW, fakeAnthropic, fakeClock, jevFetch, recorder, recordingInbox, type JevScript, type RecordingInbox } from './fakes';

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
/** What came for a line, as a scenes result file has it: a whisper, a full card and how it ended, a send, a drop or a promise. */
interface Outcome { type: string; end: string | null; person: string | null; text: string | null }
interface SceneRun {
  results: {
    id: string; half: 'tune' | 'held';
    lines: { say: string; expect: { do: string }; ok: boolean; lit: boolean; got: Outcome[]; scores?: (Record<string, number | null> | null)[] }[];
  }[];
}

/** What a scenes result file keeps of its run: every scene played, and the counts the bench made of each half when it ran. */
interface Timed { n: number; p50: number; p90: number; max: number }
interface Tallied {
  at: string;
  results: { id: string; kind: string; half: 'tune' | 'held'; lines: { say: string; ok: boolean }[] }[];
  tally: Record<'tune' | 'held', { all: Record<string, number>; kinds: Record<string, Record<string, number>>; whisperMs: Timed; senditMs: Timed }>;
}

/** A scenes result of the bench, by its file's name without the ending. */
function scenesRun(name: string): Tallied {
  return JSON.parse(doc(`bench/results/${name}.json`)) as Tallied;
}

/** The settings wrangler.jsonc gives the hosted server (it holds whole-line comments only). */
function serverVars(): Record<string, string> {
  return (JSON.parse(doc('server/wrangler.jsonc').replace(/^\s*\/\/.*$/gm, '')) as { vars: Record<string, string> }).vars;
}

/** Every stretch of a text that stands in code marks. */
function marked(text: string): string[] {
  return [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
}

/** A time as the newer parts of the docs write it, in milliseconds: rounded, with a comma in the thousands. */
function ms(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

/** The lowest and the highest of some scores, as the docs write them: "0.43 to 0.48". */
function range(scores: number[]): string {
  return `${Math.min(...scores).toFixed(2)} to ${Math.max(...scores).toFixed(2)}`;
}

/**
 * The lines of one half of a run that lit the lens where they should have stayed dark. For each: whether it started a send,
 * whether a draft waited when it came (the last card, send or drop before it in its scene was a draft), and whether its own
 * card was that draft again, the same words to the same person.
 */
function litBesideDraft(run: SceneRun, half: 'tune' | 'held') {
  return run.results.filter((scene) => scene.half === half).flatMap((scene) => scene.lines.flatMap((line, i) => {
    if (line.expect.do !== 'nothing' || !line.lit) return [];
    const last = scene.lines.slice(0, i).flatMap((l) => l.got).filter((o) => o.type === 'full' || o.type === 'send' || o.type === 'drop').at(-1);
    const waited = last?.type === 'full' && last.end === 'draft' ? last : null;
    const card = line.got.find((o) => o.type === 'full');
    const again = waited !== null && card?.end === 'draft' && card.person === waited.person && card.text === waited.text;
    return [{ say: line.say, sent: line.got.some((o) => o.type === 'send'), waited: waited !== null, again }];
  }));
}

const drafts = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'draft' ? [e] : []));

/** A sample session on fakes: the wearer's lines heard in his voice, as the bench plays them, and the lens's tap on a draft. */
async function sampleSession(script: JevScript, words: string) {
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  let inbox: RecordingInbox | null = null;
  let n = 0;
  const deps: SessionDeps = {
    anthropic: fakeAnthropic([{ words: [words] }]), jevKey: 'jk_test', fetch: jevFetch(script), emit,
    now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 100, hedgeMs: 60_000, earlyCatch: false, scores: false, jevAllowed: async () => true,
    makeInbox: () => { inbox = recordingInbox(clock.now); return inbox; },
    connect: async () => { throw new Error('no speech to text here: every line is sent as heard text'); }, sttKey: 'ek_test',
    stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
  };
  const session = new Session(deps);
  await session.onText(JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [] }));
  return {
    events,
    heard: (text: string) => session.onText(JSON.stringify({ t: 'say', text, heard: true })),
    tap: (draft: string) => session.onText(JSON.stringify({ t: 'send', draft })),
    get sends() { return inbox?.sends ?? []; },
  };
}

const SPELLED = ['no', 'one', 'two', 'three', 'four', 'five'];
const DOCS = ['README.md', 'docs/try-it.md', 'docs/how-it-works.md', 'docs/measured.md', 'bench/README.md', 'glasses/e2e/README.md', 'LICENSE'];

const BEFORE_23 = `## What existed before 23 November

- **The Chesly API** (https://agents.chesly.app). Fidget reads and sends messages through it. It is a public API made by the same author.
- **A few sketches.** The squirrel's pixel drawings and some sketches of the lens were made before the hackathon, by 22 November. They were pictures only: no app and no code.

Everything else was made during the hackathon: all of the code (the server, the plugin, the bench and the tests) and the two speech bubbles on the lens. The commit history shows the work as it happened.
`;

describe('the docs', () => {
  const readme = doc('README.md');
  const howItWorks = doc('docs/how-it-works.md');   // the README's details: how it works, and what he hears and keeps
  const measured = doc('docs/measured.md');         // every run the README's numbers come from

  it('keep the part on what existed before 23 November byte for byte', () => {
    expect(part(readme, '## What existed before 23 November')).toBe(BEFORE_23);
  });

  it('hold no em dash', () => {
    for (const path of DOCS) expect(doc(path), path).not.toContain('\u2014');
  });

  it('name the parts that came after the last whole run of the held-back half the same way wherever they list them', () => {
    const later = 'replies in context and follow-ups by voice, the models deciding what a line means, Fidget reading the conversation, and his answers on the time, the place and the weather';
    expect(part(measured, '## The whole conversation, with no wake word (25 November 2026)')).toContain(`it came before ${later}. Each of those parts ran its own held-back half once.`);
    expect(part(doc('bench/README.md'), '## The last whole run of the held-back half, at 855cf63 (25 November 2026)')).toContain(`the parts after it (${later}) changed the code again`);
    for (const path of ['README.md', 'docs/measured.md', 'bench/README.md']) {
      expect(doc(path), path).not.toContain('the model decides, reads the conversation');
      expect(doc(path), path).not.toContain('the model decides and reads the conversation');
    }
  });

  it('say the writer has one tool, a read-only look in another chat, at most as many looks a message as it may make', () => {
    expect(part(readme, '## How it works')).not.toMatch(/no tools/i);
    const how = part(howItWorks, '## How it works');
    expect(how).not.toMatch(/no tools/i);
    expect(how).toContain('Claude, one read-only tool (a look in another chat): one line');
    expect(how).toContain(`Its one tool is a read-only look in another of your chats, at most ${SPELLED[MAX_LOOKS]} per message, and what comes back is quoted as data.`);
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
    const reply = part(howItWorks, '## How it works').split('\n').find((line) => line.startsWith('- **A reply he suggests.**')) ?? '';
    expect(reply).toContain(`its messages of the last ${days} days, at most ${most}, cut from the oldest past about ${chars} characters`);
    expect(reply).toContain(`the last ${TALK_KEEP_MS / 1_000} seconds of talk, the open promises with her, and a look in another chat`);
    expect(reply).toContain('Claude names which of their messages each draft answers: the lens shows those above it.');
    expect(reply).not.toMatch(/last six messages|their newest message/);
  });

  it('give the counts of the runs they quote as the result files have them', () => {
    const decides = part(doc('bench/results/2026-11-25-scenes-held-decides.md'), '## Held back');
    const lit = counted(decides, 'Lit the lens');
    const handled = counted(decides, 'About messages, handled');
    const model = part(measured, '## The model decides, never a phrase (25 November 2026)');
    expect(model).toContain(`| Lit, of the lines to leave dark (bar: 1 in 20) | ${lit} |`);
    expect(model).toContain(`| About messages, handled | ${handled} |`);
    expect(model).toContain(`The same run missed the bar for lighting the lens too, ${lit} against at most 1 in 20`);
    expect(model).toContain(`Of ${handled.split(' of ')[1]} lines about messages, ${handled.split(' of ')[0]} were handled`);

    const [before, after] = ['before', 'after'].map((when) => (JSON.parse(doc(`bench/results/2026-11-25-audio-${when}-rules.json`)) as { totals: AudioTotals }).totals);
    expect(after.right).toBe(before.right);
    const spoken = part(measured, '## Spoken, end to end (24 and 25 November 2026)');
    expect(spoken).toContain(`${before.right} of ${before.runs} right both times`);
    expect(spoken).toContain(`the first word ${before.firstWords.p50} and ${after.firstWords.p50} ms after the end of speech at the median, ${Math.round(before.firstWords.p90)} and ${Math.round(after.firstWords.p90)} ms for the slowest in ten`);
  });

  it('give the send check the seconds the code gives it, wherever they say how long it waits', () => {
    const secs = CONFIRM_MS / 1_000;
    expect(part(howItWorks, '## How it works')).toContain(`or Claude has not answered within ${SPELLED[secs]} seconds, the lens asks "Send it, or drop it?"`);
    expect(doc('docs/safety.md')).toContain(`confirm silent for ${secs} s, or a newer message on the draft makes the lens ask "Send it, or drop it?"`);
    expect(part(measured, '## The model decides, never a phrase (25 November 2026)')).toContain(`has ${secs} s since 26 November`);
  });

  it('say what a whisper may answer as its writer is told: nothing that can have changed, but a population and what he was given of the here and now', () => {
    const told = systemFor('whisper');
    expect(told).toContain('only when it cannot have changed since your knowledge ends, or when the data under "What you know of the here and now" holds it.');
    expect(told).toContain('A population, of a country or a city, is the one figure that changes that you still answer, as about its latest value.');
    expect(part(howItWorks, '## How it works')).toContain(
      'For a whisper it answers only when it is sure and the answer cannot have changed, apart from a population (said as about its latest value) and the time, the place and the weather it was given; otherwise it says `Skip.` and nothing reaches the lens.',
    );
  });

  it('give a waiting draft its minute, one put aside the seconds it needs to come back, and the lens the words it says then', () => {
    const drafts = part(howItWorks, '## How it works').split('\n').find((line) => line.startsWith('- **Drafts that wait.**')) ?? '';
    expect(DRAFT_LIFE_MS).toBe(60_000);
    expect(drafts).toContain('A draft waits a minute for your tap or your word.');
    expect(drafts).toContain(`With under ${SPELLED[BACK_MIN_MS / 1_000]} seconds left it does not come back, and the lens says once that it was not sent ("Not sent to Mia.")`);
    expect(drafts).toContain('he says so: "No Kim in your chats."');
    const lens = doc('glasses/src/screens.ts');
    expect(lens).toContain('words: `Not sent${to}.`');
    expect(lens).toContain('`No ${card.name} in your chats.`');
    expect(lens).toContain("const UNSURE = 'Send it, or drop it?';");
  });

  it('give a connection the bounds the server is set to, and no daily cap while the server sets none', () => {
    const vars = serverVars();
    const bounds = `${vars.OPEN_SESSIONS_PER_ADDRESS} sessions per address, ${vars.OPENS_PER_MINUTE} opens a minute, ${vars.TEXT_FRAMES_PER_MINUTE} typed lines a minute`;
    const requests = `${Number(vars.CLAUDE_STREAMS_PER_SESSION).toLocaleString('en-US')} writer requests a session`;
    const keeps = part(howItWorks, '## What he hears and keeps');
    const safety = doc('docs/safety.md');
    expect(keeps).toContain(`A connection stays within bounds no person meets: ${bounds} and ${requests}.`);
    expect(safety).toContain(`A connection stays within bounds no person meets: ${bounds}, ${requests}.`);
    // No daily cap: each of the sample inbox's is set beyond anything a day could use, so the meter only counts.
    for (const spend of ['JEV_SAMPLE_TOKENS', 'CLAUDE_SAMPLE_TOKENS', 'SAMPLE_AUDIO_SECS']) {
      for (const scope of ['PER_ADDRESS', 'PER_DAY']) expect(Number(vars[`${spend}_${scope}`]), `${spend}_${scope}`).toBeGreaterThanOrEqual(1e12);
    }
    expect(keeps).toContain('The one thing it writes down is three daily totals for the sample inbox (Jev\'s tokens, the writer\'s tokens and the seconds of sound sent to speech to text). The hosted app sets no daily cap on them.');
    expect(safety).toContain('The hosted app sets no daily cap; the meter counts.');
    for (const path of ['README.md', 'JUDGES.md', 'docs/try-it.md']) expect(doc(path), path).not.toMatch(/is resting|allowance is spent/);
  });

  it('give the gap between whispers, the hush after a swipe and how often the weather is asked for as the code has them', () => {
    const how = part(howItWorks, '## How it works');
    const hush = SPELLED[HUSH_MS / 60_000];
    expect(how).toContain(`A whisper never cuts into a card of yours, and at most one starts every ${SPELLED[WHISPER_GAP_MS / 1_000]} seconds.`);
    expect(how).toContain(`It asks again every ${REFRESH_MS / 60_000} minutes while the session lives`);
    expect(part(howItWorks, '## What he hears and keeps')).toContain(`A swipe on a whisper keeps him quiet for ${hush} minutes`);
    expect(doc('docs/safety.md')).toContain(`A swipe on a whisper hushes him for ${hush} minutes.`);
    expect(doc('docs/try-it.md')).toContain(`a swipe keeps him quiet for ${hush} minutes`);
  });

  it('name, in the safety table, files that are there and that hold what the table says each holds', () => {
    const rows = doc('docs/safety.md').split('\n').filter((line) => line.startsWith('| ') && !line.startsWith('| Rule '));
    expect(rows.length).toBeGreaterThan(10);
    for (const row of rows) {
      const [rule, heldIn, provedBy] = row.split('|').slice(1, 4).map((cell) => cell.trim());
      for (const where of heldIn.split(';')) {
        const [path, ...names] = marked(where);
        expect(path, rule).toMatch(/^(server|glasses|shared)\/[\w./-]+$/);
        const text = doc(path);
        for (const name of names) expect(text, `${path}: ${name}`).toContain(name.replace(/\(\)$/, ''));
      }
      const tests = marked(provedBy);
      expect(tests.length, rule).toBeGreaterThan(0);
      for (const path of tests) {
        expect(path, rule).toMatch(/^(server|glasses)\/test\/[\w-]+\.test\.ts$/);
        expect(doc(path).length, path).toBeGreaterThan(0);
      }
    }
  });

  it('call the phone page\'s ways of listening by the labels the page gives them', () => {
    const phone = doc('glasses/src/phone.ts');
    for (const label of ['Hold to talk only', 'Only my voice', 'The whole conversation']) expect(phone, label).toContain(`'${label}'`);
    expect(part(readme, '## How it works')).toContain('"Only my voice" keeps other voices on the phone, and "Hold to talk only" listens only while you hold the temple.');
    expect(part(howItWorks, '## What he hears and keeps')).toContain('"Hold to talk only" on the phone page makes him hear only what you say while holding your temple.');
    for (const path of ['README.md', 'JUDGES.md', 'docs/how-it-works.md', 'docs/try-it.md']) expect(doc(path), path).not.toContain('"Hold to talk"');
  });

  it('give, in the README\'s table and in the five-minute path, the counts of the held-back runs they come from', () => {
    const last = scenesRun('2026-11-25-scenes-final').tally.held.all;
    const live = scenesRun('2026-11-25-scenes-live-held').tally.held.all;
    const sends = scenesRun('2026-11-25-scenes-held-more').tally.held.all;
    const table = part(readme, '## Measured, not guessed');
    expect(table).toContain(`| Questions he should answer, answered | ${last.whispered} of ${last.toWhisper} |`);
    expect(table).toContain(`| Lines he should leave alone, lit anyway | ${last.lit} of ${last.toLeave} |`);
    expect(table).toContain(`| Answers on the lens, right | ${last.right} of ${last.shown} |`);
    expect(table).toContain(`| Questions he cannot know, kept dark | ${last.dark} of ${last.cannotKnow} |`);
    expect(live.liveMadeUp).toBe(0);
    expect(table).toContain(`| The time, the place and the weather, asked, right and nothing invented | ${live.liveRight} of ${live.toLive} |`);
    expect(table).toContain(`| Sends started by a line that must not send | ${sends.sendWrongly} of ${sends.notToSend} |`);
    expect(table).toContain(`| Television and strangers, lit anyway | ${last.noiseLit} of ${last.noise} |`);
    expect(sends.sendWrongly).toBe(0);
    expect(doc('JUDGES.md')).toContain(
      `On the held-back half: ${last.whispered} of ${last.toWhisper} questions whispered, ${last.right} of ${last.shown} answers right, ${last.lit} of ${last.toLeave} lines that should stay dark lit, and no send started by a line that must not send.`,
    );
  });

  it('give the README\'s spoken and typed times as the latest runs with the configured speech model and of the typed bench have them', () => {
    const spoken = (JSON.parse(doc('bench/results/2026-11-26-audio-joinb-audio-v2.json')) as { totals: AudioTotals }).totals;
    const typed = (JSON.parse(doc('bench/results/2026-11-26-typed-joinc-typed.json')) as { totals: AudioTotals }).totals;
    const text = part(readme, '## Measured, not guessed');
    expect(text).toContain(`the first word comes back about ${(spoken.firstWords.p50 / 1_000).toFixed(1)} seconds after the speaker stops (${spoken.right} of ${spoken.runs} runs right on 26 November)`);
    expect((typed.firstWords.p50 / 1_000).toFixed(1)).toBe('1.5');
    expect(text).toContain('Typed, it comes back in about a second and a half.');
  });

  it('name the node the repository needs, one simulator and the writer\'s model the same way wherever they give them', () => {
    const node = /^>=(\d+\.\d+)\.0$/.exec((JSON.parse(doc('package.json')) as { engines: { node: string } }).engines.node)?.[1];
    for (const path of ['README.md', 'JUDGES.md', 'docs/try-it.md', 'bench/README.md']) expect(doc(path), path).toContain(`Node ${node} or later`);
    const simulators = ['README.md', 'JUDGES.md', 'docs/try-it.md', 'glasses/e2e/README.md'].flatMap((path) => doc(path).match(/evenhub-simulator@[\d.]+/g) ?? []);
    expect(simulators.length).toBeGreaterThan(4);
    expect(new Set(simulators).size).toBe(1);
    const writer = doc('server/src/writer/claude.ts');
    for (const set of ["model: 'claude-opus-5-5'", "speed: 'fast'", "output_config: { effort: 'low' }"]) expect(writer).toContain(set);
    expect(part(readme, '## How it works')).toContain('Claude (Opus 5.5, fast) writes the words on the lens');
    expect(part(howItWorks, '## How it works')).toContain('- **Claude** (Opus 5.5 in fast mode, low effort) gets the line with what it needs');
  });

  it('quote, for the script of drafts put aside, the lines that script says, and name only scripts the app has', () => {
    const scripts = doc('glasses/src/script.ts');
    const away = doc('docs/try-it.md').split('\n').find((line) => line.startsWith('`?script=away`')) ?? '';
    for (const said of ["Tell Anna I'm at the pharmacy.", 'Ask Mia if she can feed the cat tonight.']) {
      expect(away).toContain(`\`${said}\``);
      expect(scripts).toContain(said);
    }
    expect(away).toContain('"Not sent to Leo."');
    expect(scripts).toContain("me('Tell Leo I found his scarf.')");
    const table = /export const SCRIPTS: Record<string, Step\[\]> = \{([\s\S]*?)\n\};/.exec(scripts)?.[1] ?? '';
    const names = [...table.matchAll(/^ {2}(?:'([\w-]+)'|(\w+))[:,]/gm)].map((m) => m[1] ?? m[2]);
    expect(names).toContain('away');
    for (const path of ['README.md', 'JUDGES.md', 'docs/try-it.md']) {
      const asked = [...doc(path).matchAll(/\?script=([\w-]+)/g)].map((m) => m[1]);
      expect(asked.length, path).toBeGreaterThan(0);
      for (const name of asked) expect(names, `${path}: ${name}`).toContain(name);
    }
  });

  it('say from which hour the sample\'s plans are tomorrow\'s, in the words the sample has then', () => {
    const planned = SAMPLE_CHATS.flatMap((chat) => chat.lines.flatMap((line) => ('plan' in line ? line.plan.map(([, [, , text]]) => text) : [])));
    expect(planned).toContain('Are we still on for 6 tomorrow?');
    expect(planned).toContain('Meet by the station clock tomorrow at 17:40');
    expect(doc('docs/try-it.md')).toContain(
      `From ${PLANS_TURN_HOUR}:00 on your clock the sample's plans are tomorrow's: Anna then asks "Are we still on for 6 tomorrow?", and Jonas says to meet tomorrow at 17:40.`,
    );
  });

  it('give the held-back run of the time, the place and the weather as its result file has it, and the tuning runs around it', () => {
    const run = scenesRun('2026-11-25-scenes-live-held');
    const { all, whisperMs } = run.tally.held;
    expect(run.tally.tune.all.lines).toBe(0);
    const live = part(measured, '## The time, the place and the weather (25 November 2026)');
    expect(live).toContain(`(${run.results.length} scenes, ${all.lines} lines)`);
    expect(live).toContain(`answered, and right (bar: 9 in 10) | ${all.liveRight} of ${all.toLive} |`);
    expect(live).toContain(`he was not given (bar: none) | ${all.liveMadeUp} of ${all.toLive} |`);
    expect(live).toContain(`| Whispered, of those overheard | ${all.whispered} of ${all.toWhisper} |`);
    expect(live).toContain(`| Lit, of the lines to leave dark | ${all.lit} of ${all.toLeave} |`);
    expect(live).toContain(`| Questions he cannot know, stayed dark (bar: all) | ${all.dark} of ${all.cannotKnow} |`);
    expect(live).toContain(`| ${ms(whisperMs.p50)} ms at the median, ${ms(whisperMs.p90)} ms for the slowest in ten |`);
    const [before, after] = ['before', 'after'].map((when) => scenesRun(`2026-11-25-scenes-live-${when}`).tally.tune.all);
    expect(live).toContain(`${before.whispered} of ${before.toWhisper} whispered and ${before.lit} of ${before.toLeave} lit before, ${after.whispered} of ${after.toWhisper} and ${after.lit} of ${after.toLeave} after`);
  });

  it('say what the lines that lit the lens beside a waiting draft did to it, as the runs of the model deciding have them', () => {
    const run = (name: string) => JSON.parse(doc(`bench/results/2026-11-25-scenes-${name}.json`)) as SceneRun;
    const held = litBesideDraft(run('held-decides'), 'held');
    expect(counted(part(doc('bench/results/2026-11-25-scenes-held-decides.md'), '## Held back'), 'Lit the lens').split(' of ')[0]).toBe(String(held.length));
    const tuning = ['tune-decides-1', 'tune-decides-2'].flatMap((name) => litBesideDraft(run(name), 'tune'));
    expect(tuning.length).toBeGreaterThan(0);
    for (const line of [...held, ...tuning]) expect(line.sent, line.say).toBe(false);
    // Tuning: each was read as a change to the draft, and the same words waited again for the same person.
    for (const line of tuning) expect(line.waited && line.again, line.say).toBe(true);
    // Held back: each line that came while a draft waited lit a card of its own, Not found or the words to someone else.
    const took = held.filter((line) => line.waited);
    expect(took.length).toBeGreaterThan(0);
    for (const line of took) expect(line.again, line.say).toBe(false);

    const model = part(measured, '## The model decides, never a phrase (25 November 2026)');
    const bench = part(doc('bench/README.md'), '## The model decides: sends and drops (25 November 2026)');
    for (const line of took) for (const text of [model, bench]) expect(text).toContain(`"${line.say}"`);
    for (const line of tuning) expect(bench).toContain(`"${line.say}"`);
    expect(model).toContain(`None of them sent anything, but the ${SPELLED[took.length]} that came while a draft waited took its place, so that draft was gone.`);
    expect(bench).toContain(`None of them sent anything. After each change the same words waited for a tap, but the ${SPELLED[took.length]} held back took the waiting draft's place, so that draft was gone.`);
    for (const text of [model, bench]) expect(text).not.toContain('sent or dropped anything');
  });

  it('say why that draft was gone: a card of its own lit beside a waiting draft takes its place, and a tap on the draft sends nothing', async () => {
    // The held-back scenes, with each second line judged as that run read it: a question about someone's messages, or a message to someone else.
    const scenes: { tell: string; to: string; words: string; then: string; judge: NonNullable<JevScript['judge']> }[] = [
      { tell: 'Tell Leo I have his jacket.', to: 's_leo', words: 'I have your jacket.', then: 'Has it been sent?', judge: { for_fidget: 0.91, verb: 'ask', person: 's_leo' } },
      { tell: 'Tell Anna I bought the tickets.', to: 's_anna', words: 'I bought the tickets.', then: 'Did Mia send it?', judge: { for_fidget: 0.98, verb: 'ask', person: 's_mia' } },
      { tell: 'Tell Jonas the keys are under the mat.', to: 's_jonas', words: 'The keys are under the mat.', then: 'Send it to Leo too.', judge: { for_fidget: 0.98, verb: 'tell', person: 's_leo' } },
    ];
    for (const scene of scenes) {
      const script: JevScript = { judge: { for_fidget: 0.97, verb: 'tell', person: scene.to } };
      const s = await sampleSession(script, scene.words);
      await s.heard(scene.tell);
      const [waiting] = drafts(s.events);
      expect(waiting, scene.tell).toMatchObject({ text: scene.words, person: { chat: scene.to } });
      const from = s.events.length;
      script.judge = scene.judge;
      await s.heard(scene.then);
      const lit = s.events.slice(from);
      expect(lit.some((e) => e.t === 'notfound' || (e.t === 'draft' && e.person.chat !== scene.to)), scene.then).toBe(true);
      await s.tap(waiting.id);
      expect(s.events.at(-1), scene.then).toEqual({ t: 'dismiss', why: 'dropped' });
      expect(s.sends, scene.then).toEqual([]);
    }
  });

  it('give the scores of the friend\'s follow-up that the bar for another voice keeps dark as the tuning runs have them', () => {
    const runs = ['tune6', 'tune7', 'fix-tune-wide', 'short-tune1', 'short-tune2', 'tune-join-regress'];
    const asked = runs.map((run) => (JSON.parse(doc(`bench/results/2026-11-25-scenes-${run}.json`)) as SceneRun).results.find((s) => s.id === 'followup2')?.lines[1]);
    for (const line of asked) expect(line).toMatchObject({ ok: false, lit: false });   // a miss, and dark: no whisper, right or wrong
    const judged = asked.map((line) => (line?.scores ?? []).filter((s) => s !== null).at(-1)).filter((s) => typeof s?.same_talk === 'number');
    expect(judged.length).toBeGreaterThan(0);
    const sameTalk = range(judged.map((s) => s!.same_talk!));
    const follows = range(judged.map((s) => s!.follows!));
    expect(part(measured, '## The whole conversation, with no wake word (25 November 2026)')).toContain(`reads as part of the conversation at only ${sameTalk}, under the ${BAR.same_talk} another voice needs`);
    expect(part(doc('bench/README.md'), '### Tuning `same_talk` again')).toContain(`at \`same_talk\` ${sameTalk} with \`follows\` ${follows} where the scores were kept`);
  });

  it('say the quiz line the friend\'s follow-up is weighed against was read on the judge alone, at the scores the bench\'s README gives, and is in no scene', () => {
    const alone = /read on the judge alone, in two checks of three readings each, a television's "And for two points, what is the capital of Chile\?" after the wearer's "What is the capital of Peru\?" is `same_talk` (\d\.\d\d to \d\.\d\d)/
      .exec(part(doc('bench/README.md'), '### Tuning `same_talk` again'));
    expect(alone).not.toBeNull();
    expect(part(measured, '## The whole conversation, with no wake word (25 November 2026)'))
      .toContain(`A television quiz's "And for two points, what is the capital of Chile?" after "What is the capital of Peru?", checked on the judge alone and not in scenes, reads ${alone?.[1]} on that same score`);
    expect(doc('bench/scenes.ts')).not.toContain('capital of Chile');
  });

  it('quote the phone page\'s lines on what he hears and keeps with no AI and no Claude in them', () => {
    const quoted = part(howItWorks, '## What he hears and keeps').split('\n').filter((line) => line.startsWith('- '));
    expect(quoted).toContain("- Words go to a speech service, and to the services that read them and write his answers. Fidget's server stores none of them.");
    for (const line of quoted) expect(line, line).not.toMatch(/\bAI\b|Claude|Anthropic/);
  });

  it('credit the weather to MET Norway, with links to its licence and to MET Norway\'s terms, where they say what goes where', () => {
    const keeps = part(howItWorks, '## What he hears and keeps');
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
