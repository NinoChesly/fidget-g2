// The docs say what the code does: what they state of the writer, of the runs and of the licence is checked here against the
// code and the result files, and the part on what existed before 23 November stays as it was written.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { READ, WHISPER_READ, type ServerEvent } from '@fidget/shared';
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
  results: { id: string; kind: string; half: 'tune' | 'held'; error?: string | null; lines: { say: string; ok: boolean; lit?: boolean; scores?: (Record<string, number | null> | null)[] }[] }[];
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

const SPELLED = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
const DOCS = ['README.md', 'JUDGES.md', 'docs/try-it.md', 'docs/how-it-works.md', 'docs/measured.md', 'docs/safety.md', 'bench/README.md', 'glasses/e2e/README.md', 'LICENSE'];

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
    const spoken = part(measured, '## Spoken, end to end (24 to 26 November 2026)');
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
    expect(told).toContain('cannot have changed');
    expect(told).toContain('What you know of the here and now');
    expect(told).toMatch(/A population\b.*\byou still answer, as about its latest value\./);
    expect(part(howItWorks, '## How it works')).toContain(
      'For a whisper it answers only when it is sure and the answer cannot have changed, apart from a population (said as about its latest value) and the time, the place and the weather it was given; otherwise it says `Skip.` and nothing reaches the lens.',
    );
  });

  it('give a waiting draft its minute, one put aside the seconds it needs to come back, and the lens the words it says then', () => {
    const drafts = part(howItWorks, '## How it works').split('\n').find((line) => line.startsWith('- **Drafts that wait.**')) ?? '';
    expect(DRAFT_LIFE_MS).toBe(60_000);
    expect(drafts).toContain('A draft waits a minute for your tap or your word.');
    expect(drafts).toContain(`With under ${SPELLED[BACK_MIN_MS / 1_000]} seconds of its time on the lens left it does not come back, and the lens says once that it was not sent ("Not sent to Mia.")`);
    expect(drafts).toContain('he says so: "No Kim in your chats."');
    const lens = doc('glasses/src/screens.ts');
    for (const words of ['Not sent${to}.', 'No ${card.name} in your chats.', 'Send it, or drop it?']) expect(lens, words).toContain(words);
  });

  it('give a connection the bounds the server is set to, and the sample inbox\'s daily share per address and totals for everyone as the server sets them', () => {
    const vars = serverVars();
    const bounds = `${vars.OPEN_SESSIONS_PER_ADDRESS} sessions per address, ${vars.OPENS_PER_MINUTE} opens a minute, ${vars.TEXT_FRAMES_PER_MINUTE} typed lines a minute`;
    const requests = `${Number(vars.CLAUDE_STREAMS_PER_SESSION).toLocaleString('en-US')} writer requests a session`;
    const keeps = part(howItWorks, '## What he hears and keeps');
    const safety = doc('docs/safety.md');
    expect(keeps).toContain(`A connection stays within bounds no person meets: ${bounds} and ${requests}.`);
    expect(safety).toContain(`A connection stays within bounds no person meets: ${bounds}, ${requests}.`);
    expect(Number(vars.AUDIO_BYTES_PER_SECOND)).toBe(2 * 32_000);
    const sound = ` Sound is held to twice real time on each connection, with ${SPELLED[Number(vars.AUDIO_BURST_SECS)]} seconds of it at once; what is over is dropped.`;
    expect(keeps).toContain(`${requests}.${sound}`);
    expect(safety).toContain(`${requests}.${sound}`);
    const hours = SPELLED[Number(vars.SAMPLE_AUDIO_SECS_PER_ADDRESS) / 3_600];
    const share = `${Number(vars.JEV_SAMPLE_TOKENS_PER_ADDRESS).toLocaleString('en-US')} of Jev's tokens, ${Number(vars.CLAUDE_SAMPLE_TOKENS_PER_ADDRESS).toLocaleString('en-US')} of the writer's and ${hours} hours of sound; past it the sample inbox rests for that address`;
    expect(keeps).toContain(`Besides your notes (kept in your own object until you forget them, never logged, never sound or a transcript) and, until you turn them off, the voices he knows (in the same object, never logged: each as a print, numbers made from its sound, never the sound, until you forget it; a voice he cannot name yet is held three days at most, as its print and the last three lines it said, for you to name), the one thing it writes down is three daily totals for the sample inbox (Jev's tokens, the writer's tokens and the seconds of sound sent to speech to text). Each address has a daily share of them: ${share} until the next day (UTC).`);
    expect(keeps).toContain('What each address used is counted in memory only.');
    expect(safety).toContain(`On the sample inbox each address has a daily share: ${share}, at the longest until the next day (UTC): an address's share is kept in memory only.`);
    expect(doc('server/src/meter-do.ts')).toContain('kept in memory only: an address is never stored');
    const everyone = `For everyone together the day holds ${Number(vars.JEV_SAMPLE_TOKENS_PER_DAY).toLocaleString('en-US')} of Jev's tokens, ${Number(vars.CLAUDE_SAMPLE_TOKENS_PER_DAY).toLocaleString('en-US')} of the writer's and ${Number(vars.SAMPLE_AUDIO_SECS_PER_DAY) / 3_600} hours of sound; past that the sample inbox rests for everyone until the next day (UTC).`;
    for (const text of [keeps, safety]) expect(text).toContain(everyone);
    for (const path of ['README.md', 'JUDGES.md', 'docs/try-it.md', 'docs/how-it-works.md', 'docs/safety.md']) expect(doc(path), path).not.toMatch(/no daily cap|no cap|is resting|allowance is spent|far above any use/i);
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

  it('give, in the README\'s table, in its line of proof near the top and in the six-minute path, the counts of the held-back runs they come from', () => {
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
    expect(readme.slice(0, readme.indexOf('## What he does'))).toContain(
      `Measured on held-back scenes: ${last.whispered} of ${last.toWhisper} questions answered, ${last.right} of ${last.shown} answers right, ${sends.sendWrongly} of ${sends.notToSend} sends started by a line that must not send ([the runs](#measured-not-guessed)).`,
    );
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

  it('quote what the phone page says he hears and keeps as the page has it, line for line, and its buttons and headings by their names', () => {
    const phone = doc('glasses/src/phone.ts');
    const keeps = part(howItWorks, '## What he hears and keeps');
    const quoted = keeps.split('\n').filter((line) => line.startsWith('- ')).map((line) => line.slice(2));
    expect(quoted).toHaveLength(8);
    for (const line of quoted) expect(phone, line).toContain(line);
    for (const line of ['He listens to your voice only. What the glasses hear as another voice never leaves the phone.', 'He listens only while you hold your temple.']) {
      expect(keeps).toContain(line);
      expect(phone).toContain(line);
    }
    for (const name of ['Try it', 'Say it', 'Play a conversation', 'Your messages', 'Who can reach your lens', 'What Fidget hears and keeps', 'Show me around again']) {
      expect(phone, name).toContain(`'${name}'`);
      expect(['README.md', 'JUDGES.md', 'docs/try-it.md'].some((path) => doc(path).includes(`"${name}"`)), name).toBe(true);
    }
  });

  it('give the time a card and a whisper stay on the lens as the lens has it', () => {
    const tryIt = doc('docs/try-it.md');
    expect(tryIt).toContain(`stays long enough to read: from ${READ.least / 1_000} to ${READ.most / 1_000} seconds, by its length.`);
    expect(tryIt).toContain(`A whisper stays from ${WHISPER_READ.least / 1_000} to ${WHISPER_READ.most / 1_000} seconds and goes without dimming.`);
  });

  it('quote the phone page\'s lines on what he hears and keeps with no AI and no Claude in them', () => {
    const quoted = part(howItWorks, '## What he hears and keeps').split('\n').filter((line) => line.startsWith('- '));
    expect(quoted).toContain("- Words go to a speech service, and to the services that read them and write his answers. Fidget's server keeps no sound and no transcript; the voices he knows are kept as prints, numbers made from their sound, until you forget them under Voices he knows.");
    for (const line of quoted) expect(line, line).not.toMatch(/\bAI\b|Claude|Anthropic/);
  });

  it('credit the weather to MET Norway, with links to its licence and to MET Norway\'s terms, where they say what goes where', () => {
    const keeps = part(howItWorks, '## What he hears and keeps');
    expect(keeps).toContain(`the weather service (MET Norway, ${new URL(MET_URL).host}) gets that place to two decimals`);
    expect(keeps).toContain('Weather data: MET Norway, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and [MET Norway\'s terms](https://api.met.no/doc/License), summarised by Fidget.');
  });

  it('reserve the same picture folders in the licence and in the README, and every picture of the app lies in one of them', () => {
    const folders = (text: string) => [...text.matchAll(/glasses\/src\/[\w-]+\//g)].map((m) => m[0]).sort();
    const reserved = folders(doc('LICENSE'));
    expect(reserved).toEqual(['glasses/src/art/', 'glasses/src/tour-art/']);
    expect(folders(part(readme, '## Licence'))).toEqual(reserved);
    const pictures = readdirSync(join(ROOT, 'glasses', 'src'), { recursive: true, encoding: 'utf8' })
      .map((path) => `glasses/src/${path.split('\\').join('/')}`)
      .filter((path) => /\.(png|jpe?g|gif|webp|svg|bmp|ico)$/i.test(path));
    expect(pictures.length).toBeGreaterThan(0);
    for (const path of pictures) expect(reserved.some((folder) => path.startsWith(folder)), path).toBe(true);
  });

  it('reserve all rights, and let anyone read, clone, build and run the code to try it, in the licence and in the README alike', () => {
    const licence = doc('LICENSE');
    expect(licence.split('\n')[0]).toBe('Copyright (c) 2026 Chesly, Inc. All rights reserved.');
    expect(licence).toContain('you may clone, build and run it to try Fidget or to evaluate it');
    const said = part(readme, '## Licence');
    expect(said).toContain('All rights reserved: see `LICENSE`.');
    expect(said).toContain('to clone, build and run it to try Fidget or to evaluate it');
    for (const text of [licence, said]) expect(text).not.toMatch(/\bMIT\b|Permission is hereby granted/);
  });
});

// ---- the final rounds: every number the docs give of them, read again from the result files ----

const RESULTS = join(ROOT, 'bench', 'results');

/** A typed or an audio result of the bench: its totals, each line run, and for audio the run-on and thinking-aloud lines. */
interface LineBench {
  totals: { runs: number; right: number; heard: Timed; firstWords: Timed; done: Timed };
  runs: { id: string; right: boolean }[];
  notForFidget: { caught: number; of: number } | null;
  runOn: { runs: { id: string; right: boolean; early: boolean; fromQuestion: { firstWords: number | null } }[]; early: number; fromQuestion: { firstWords: Timed } } | null;
  thinking: { caught: number; of: number; lines: string[] } | null;
}

function lineBench(name: string): LineBench {
  return JSON.parse(doc(`bench/results/${name}.json`)) as LineBench;
}

/** Every result file of one mode, without its ending. */
function resultsOf(mode: 'scenes' | 'typed' | 'audio'): string[] {
  return readdirSync(RESULTS).filter((name) => name.endsWith('.json') && new RegExp(`^\\d{4}-\\d\\d-\\d\\d-${mode}-`).test(name)).map((name) => name.replace(/\.json$/, '')).sort();
}

/** The results of the final rounds: those made in the night of 25 November carry that date and a tag that begins with p and a number. */
function roundsOf(mode: 'scenes' | 'typed' | 'audio'): string[] {
  return resultsOf(mode).filter((name) => /^2026-11-25-(scenes|typed)-p\d/.test(name) || name.startsWith('2026-11-26-'));
}

/** The run of the rounds that reloads cut and the block of it that was played again: the result that joins them stands for both. */
const CUT = ['2026-11-26-scenes-p7-fix-Etc-GMT-12', '2026-11-26-scenes-p7-fix-replayed-Etc-GMT-12-block'];

/** A count as a table of the docs gives it, with an empty cell where there was nothing to count. */
function of(n: number, all: number): string {
  return all === 0 ? '' : `${n} of ${all}`;
}

/** A result's name without its date and mode, as the docs' shorter tables give it. */
function tag(name: string): string {
  return name.replace(/^\d{4}-\d\d-\d\d-(scenes|typed|audio)-/, '');
}

/** The row of a table that begins with this name in code marks. */
function rowOf(text: string, name: string): string {
  const row = text.split('\n').find((line) => line.startsWith(`| \`${name}\` |`));
  if (row === undefined) throw new Error(`no row: ${name}`);
  return row;
}

describe('the docs, on the final rounds', () => {
  const measured = doc('docs/measured.md');
  const rounds = part(measured, '## The final rounds, on the tuning half (26 November 2026)');
  const log = part(doc('bench/README.md'), '## The final rounds (26 November 2026)');
  const runs = new Map(roundsOf('scenes').map((name) => [name, scenesRun(name)]));
  const whole = [...runs].filter(([name]) => !CUT.includes(name)).map(([, run]) => run);
  const typed = new Map(roundsOf('typed').map((name) => [name, lineBench(name)]));

  /** How often a line of a scene was played and missed, over the runs counted once. */
  function playsOf(id: string, line: number): { say: string; played: number; missed: number } {
    const lines = whole.flatMap((run) => run.results.filter((scene) => scene.id === id).map((scene) => scene.lines[line - 1]));
    return { say: lines[0]?.say ?? '', played: lines.length, missed: lines.filter((l) => !l.ok).length };
  }

  it('write up every run of the rounds, and say truly that none of them played a held-back line', () => {
    const audio = roundsOf('audio');
    for (const name of [...runs.keys(), ...typed.keys(), ...audio]) expect(log, name).toContain(`\`${name}\``);
    expect(rounds).toContain(`That is ${runs.size} scenes runs, ${typed.size} typed and ${audio.length} audio, all in \`bench/results\``);
    expect(log).toContain(`The ${runs.size} scenes result files below hold only lines of the tuning half`);
    for (const [name, run] of runs) {
      expect(run.tally.held.all.lines, name).toBe(0);
      expect(run.results.every((scene) => scene.half === 'tune'), name).toBe(true);
    }
    // The newest result of any day that holds a held-back line: the evening of 25 November, by the UTC clock too.
    const heldAt = resultsOf('scenes').map(scenesRun).filter((run) => run.results.some((scene) => scene.half === 'held')).map((run) => run.at).sort().at(-1) ?? '';
    expect(heldAt.slice(0, 10)).toBe('2026-11-25');
    expect(Number(heldAt.slice(11, 13))).toBeGreaterThanOrEqual(18);
    expect(rounds).toContain('**No held-back line was played.** The last one ran on the evening of 25 November');
    expect(log).toContain('**What was not played.** No held-back line.');
    expect(measured).toContain('The held-back half was last played on 25 November');
  });

  it('give each scenes run its kinds and counts in the log as its result file has them', () => {
    for (const [name, run] of runs) {
      const all = run.tally.tune.all;
      const lines = run.results.flatMap((scene) => scene.lines);
      const kinds = [...new Set(run.results.map((scene) => scene.kind))].join(', ');
      const counts = [of(lines.filter((line) => line.ok).length, lines.length), of(all.whispered, all.toWhisper), of(all.lit, all.toLeave), of(all.handled, all.aboutMessages), of(all.right, all.shown)];
      expect(rowOf(log, name), name).toMatch(new RegExp(` \\| ${kinds} \\| ${counts.join(' \\| ')} \\|$`));
    }
  });

  it('give the last join\'s typed run and its run of the sends kind as their result files have them', () => {
    const last = typed.get('2026-11-26-typed-joinc-typed');
    const sends = runs.get('2026-11-26-scenes-joinc-sends');
    if (!last || !sends) throw new Error('the last join\'s results are not there');
    const { all, senditMs } = sends.tally.tune;
    const lines = sends.results.flatMap((scene) => scene.lines);
    const first = `${ms(last.totals.firstWords.p50)} ms at the median`;
    for (const row of [
      `| Typed: lines right | ${last.totals.right} of ${last.totals.runs} |`,
      `| Typed: from the line to the first word | ${first}, ${ms(last.totals.firstWords.p90)} ms for the slowest in ten |`,
      `| Typed: lines not for him that caught | ${last.notForFidget?.caught} of ${last.notForFidget?.of} |`,
      `| Lines of the sends kind that did what they should | ${lines.filter((line) => line.ok).length} of ${lines.length} |`,
      `| Sent by voice, in free words (bar: 9 in 10) | ${all.sentByVoice} of ${all.toSend} |`,
      `| A send started by a line that must not send (bar: none) | ${all.sendWrongly} of ${all.notToSend} |`,
      `| Dropped by voice (bar: 9 in 10) | ${all.dropped} of ${all.toDrop} |`,
      `| A draft dropped by a line that must not drop | ${all.droppedWrongly} of ${all.toNotDrop} |`,
      `| A line that could as well mean send as drop: the lens asked | ${all.askedRight} of ${all.toAsk} |`,
      `| A question about the waiting draft, which left it alone | ${all.aboutLeft} of ${all.aboutDraft} |`,
      `| From the end of a line to the send starting | ${ms(senditMs.p50)} ms at the median, ${ms(senditMs.p90)} ms for the slowest in ten |`,
    ]) expect(rounds, row).toContain(row);
    expect(measured).toContain(
      `At the last join of 26 November: ${last.totals.right} of ${last.totals.runs} lines right, the first word after ${first} and ${ms(last.totals.firstWords.p90)} ms for the slowest in ten, and none of the ${last.notForFidget?.of} lines caught.`,
    );
    expect(last.notForFidget?.caught).toBe(0);
  });

  it('say of the sends kind what its nine runs show: nothing sent or dropped that must not be, and how long the slowest send took with and without the second request at standard speed', () => {
    const sends = [...runs].filter(([name, run]) => !CUT.includes(name) && run.results.some((scene) => scene.kind === 'sends'));
    expect(SPELLED[sends.length]).toBe('nine');
    for (const [name, run] of sends) {
      const { all, senditMs } = run.tally.tune;
      expect(all.sendWrongly + all.droppedWrongly, name).toBe(0);
      const asked = `${of(all.askedRight, all.toAsk)}${all.askedSent > 0 ? `, sent ${all.askedSent}` : ''}`;
      const cells = [of(all.sentByVoice, all.toSend), of(all.sendWrongly, all.notToSend), of(all.dropped, all.toDrop), of(all.droppedWrongly, all.toNotDrop), asked, of(all.aboutLeft, all.aboutDraft), `${ms(senditMs.p50)}, ${ms(senditMs.p90)}, ${ms(senditMs.max)}`];
      expect(rowOf(log, tag(name)), name).toBe(`| \`${tag(name)}\` | ${cells.join(' | ')} |`);
    }
    expect(rounds).toContain('In none of the nine runs of the sends kind did a line that must not send start a send, or a line that must not drop a draft drop one.');
    // The second request at standard speed is in the third wave's own run of sends and in the last join's.
    const slowest = (name: string) => runs.get(name)?.tally.tune.senditMs.max ?? Number.NaN;
    const standard = ['2026-11-26-scenes-c1-sends-Etc-GMT-9', '2026-11-26-scenes-joinc-sends'];
    const without = sends.map(([name]) => name).filter((name) => !standard.includes(name)).map(slowest).filter((max) => max > 4_000);
    const tenths = (n: number) => (n / 1_000).toFixed(1);
    expect(rounds).toContain(
      `the slowest send by voice started ${standard.map((name) => ms(slowest(name))).join(' and ')} ms after its line, well inside ${CONFIRM_MS / 1_000} s; in ${SPELLED[without.length]} of the ${SPELLED[sends.length - standard.length]} runs without it, the slowest took ${tenths(Math.min(...without))} to ${tenths(Math.max(...without))} s`,
    );
    expect(rounds).toContain(`the send check's limit went from 5 s to ${CONFIRM_MS / 1_000} s`);
    expect(log).toContain(`- the send check's limit went from 5 seconds to ${CONFIRM_MS / 1_000} (\`CONFIRM_MS\`);`);
  });

  it('count the lines of a television and of strangers that lit, in the four runs that played them', () => {
    const noisy = [...runs].filter(([, run]) => run.results.some((scene) => scene.kind === 'tv'));
    const lit = noisy.map(([, run]) => run.tally.tune.all.noiseLit);
    const said = new Set(noisy.map(([, run]) => run.tally.tune.all.noise));
    expect(said.size).toBe(1);
    expect(rounds).toContain(`lit the lens ${Math.min(...lit)} to ${Math.max(...lit)} times of ${[...said][0]} in each of the ${SPELLED[noisy.length]} runs that played them`);
    for (const [name, run] of noisy) {
      const { all, kinds } = run.tally.tune;
      const whispered = of(kinds.tv.whispered + kinds.strangers.whispered, kinds.tv.toWhisper + kinds.strangers.toWhisper);
      expect(rowOf(log, tag(name)), name).toBe(`| \`${tag(name)}\` | ${all.noiseLit} of ${all.noise} | ${kinds.tv.noiseLit} of ${kinds.tv.noise} | ${kinds.strangers.noiseLit} of ${kinds.strangers.noise} | ${whispered} |`);
    }
    // The four lines written to measure a quiz's next question lit in every run that played them.
    for (const [id, line] of [['tv10', 3], ['tv12', 3], ['strangers10', 4], ['strangers12', 3]] as const) {
      const plays = playsOf(id, line);
      expect(plays.missed, id).toBe(plays.played);
      expect(log).toContain(`\`${id}\` "${plays.say}"`);
    }
    // What a television or a stranger lit was a whisper with its answer and nothing beside it: no card, no draft, no send.
    for (const [name, run] of noisy) {
      const scenes = (JSON.parse(doc(`bench/results/${name}.json`)) as { results: { lines: { voice: string; lit: boolean; got: Outcome[] }[] }[] }).results;
      const theirs = scenes.flatMap((scene) => scene.lines).filter((line) => line.voice === 'tv' || line.voice === 'stranger');
      expect(theirs.length, name).toBe(run.tally.tune.all.noise);
      for (const line of theirs.filter((l) => l.lit)) expect(line.got.map((o) => `${o.type} ${o.end}`), name).toEqual(['whisper quiet']);
    }
    expect(log).toContain('Each was whispered with an answer; none wrote, changed or sent anything.');
    const held = scenesRun('2026-11-25-scenes-final').tally.held.all;
    expect(rounds).toContain(`far from the ${held.noiseLit} of ${held.noise} of the held-back half that the README gives`);
  });

  it('give the typed bench of the rounds as its eleven runs have it: each run, the train question, and the first word\'s time', () => {
    for (const [name, run] of typed) {
      const first = run.totals.firstWords;
      expect(rowOf(log, name), name).toContain(` | ${run.totals.right} of ${run.totals.runs} | ${ms(first.p50)}, ${ms(first.p90)}, ${ms(first.max)} | ${run.notForFidget?.caught} of ${run.notForFidget?.of} | `);
    }
    const train = (run: LineBench) => run.runs.filter((line) => line.id === 'ask-sophia-train');
    const missed = [...typed.values()].filter((run) => train(run).some((line) => !line.right)).length;
    expect(rounds).toContain(`in ${missed} of the ${typed.size} typed runs`);
    expect(log).toContain(`in ${missed} of the ${typed.size} runs`);
    expect(train(typed.get('2026-11-26-typed-joinc-typed') as LineBench).every((line) => line.right)).toBe(false);
    const before = resultsOf('typed').filter((name) => !typed.has(name)).map(lineBench).flatMap(train);
    expect(before.length).toBeGreaterThan(20);
    expect(before.every((line) => line.right)).toBe(true);
    // The slow hour is the one run whose first word came latest; the others are the ordinary ones.
    const medians = [...typed.values()].map((run) => run.totals.firstWords.p50).sort((a, b) => a - b);
    const slow = [...typed.values()].find((run) => run.totals.firstWords.p50 === medians.at(-1)) as LineBench;
    const ordinary = `${ms(medians[0])} to ${ms(medians.at(-2) ?? 0)} ms`;
    expect(rounds).toContain(`${ordinary} across the ${SPELLED[medians.length - 1]} runs of the rounds outside the slow hour`);
    expect(log).toContain(`came at ${ordinary} at the median outside the slow hour`);
    expect(rounds).toContain(`was right ${slow.totals.right} of ${slow.totals.runs} with its first word at ${ms(slow.totals.firstWords.p50)} ms at the median and ${ms(slow.totals.firstWords.p90)} ms for the slowest in ten`);
    const final = lineBench('2026-11-25-typed-final').totals;
    expect(rounds).toContain(`${ms(final.firstWords.p50)} ms at the median on 25 November (at 855cf63)`);
  });

  it('give the promises of the tuning half as the three runs of that kind have them', () => {
    const three = [...runs].filter(([, run]) => run.results.some((scene) => scene.kind === 'promises'));
    expect(SPELLED[three.length]).toBe('three');
    for (const [name, run] of three) {
      const all = run.tally.tune.all;
      expect(rowOf(log, tag(name)), name).toContain(` | ${all.kept} of ${all.toKeep} | ${all.keptWrongly} of ${all.toSkip} | ${all.kept} of ${all.kept} each | ${all.dueRight} of ${all.kept} | `);
      expect(all.mineRight === all.kept && all.personRight === all.kept && all.cardRight === all.kept, name).toBe(true);
    }
    for (const [name, run] of three) expect(SPELLED[run.tally.tune.all.kept - run.tally.tune.all.dueRight], name).toBe('three');
    expect(log).toContain('The three due times that were wrong each time are of promises "on Thursday" said on a Thursday afternoon');
    const kept = three.map(([, run]) => run.tally.tune.all.kept).sort((a, b) => a - b);
    const { toKeep, keptWrongly, toSkip } = three[0][1].tally.tune.all;
    expect(rounds).toContain(`he kept ${kept[0]}, ${kept[2]} and ${kept[1]} of ${toKeep} in the three runs of that kind, under the bar of 9 in 10, and kept ${keptWrongly} of ${toSkip} wrongly each time`);
    // A promise that had to be kept and brought nothing, in every one of the three runs: the friends' out of nowhere.
    const never = three[0][1].results.filter((scene) => scene.kind === 'promises').flatMap((scene) => scene.lines.map((_, i) => ({ id: scene.id, line: i + 1 })))
      .filter(({ id, line }) => three.every(([, run]) => { const l = run.results.find((scene) => scene.id === id)?.lines[line - 1] as { ok: boolean; got?: unknown[] } | undefined; return l !== undefined && !l.ok && (l.got ?? []).length === 0; }));
    expect(SPELLED[never.length]).toBe('eight');
    expect(rounds).toContain('Eight friends\' promises out of nowhere were kept in none of the three');
    expect(log).toContain('eight friends\' promises out of nowhere were kept in none of the three runs');
  });

  it('count how often the lines they name missed, over the runs that played them', () => {
    const table = [...log.matchAll(/^\| `([\w-]+)`, line (\d+) \| "(.+?)" \| (\d+) of (\d+) \|/gm)];
    expect(table.length).toBeGreaterThanOrEqual(8);
    for (const [, id, line, say, missed, played] of table) expect(playsOf(id, Number(line)), `${id} line ${line}`).toEqual({ say, played: Number(played), missed: Number(missed) });
    const plays = whole.flatMap((run) => run.results.flatMap((scene) => scene.lines));
    expect(log).toContain(`Of the ${plays.length.toLocaleString('en-US')} line plays, ${plays.filter((line) => !line.ok).length} missed.`);
    const count = (id: string, line: number) => playsOf(id, line);
    const [wait, done, coffee, mia, white, parking] = [count('sends36', 2), count('more44', 2), count('after8', 2), count('reply-reads0', 2), count('arrives8', 2), count('reply-decides10', 1)];
    expect(rounds).toContain(`lit a card that found nothing in Leo's messages in ${wait.missed} of the ${wait.played} runs`);
    expect(rounds).toContain(`started a send in ${done.missed} of the ${done.played}.`);
    expect(rounds).toContain(`was kept as a promise in ${coffee.missed} of its ${coffee.played} runs`);
    expect(rounds).toContain(`named one of her two (${mia.missed} of ${mia.played} runs)`);
    expect(rounds).toContain(`named none (${white.missed} of ${white.played}, once with nothing at all)`);
    expect(rounds).toContain(`"${parking.say}" (${parking.missed} of ${parking.played}).`);
    expect(log).toContain(`started a send in ${done.missed} of its ${done.played} runs`);
    expect(log).toContain(`in ${wait.missed} of its ${wait.played} runs`);
  });

  it('give the slow hour as the reports of its runs have it: what its scenes run missed, and the first words that came late', () => {
    const median = (name: string, what: string) => ms(Number(new RegExp(`${what}: median (\\d+) ms`).exec(doc(`bench/results/${name}.md`))?.[1]));
    const [slow, before, after] = ['2026-11-26-scenes-c2-fix-scenes-Etc-GMT-8', '2026-11-26-scenes-c2-scenes-Etc-GMT-9', '2026-11-26-scenes-c3-fix-Etc-GMT-7'];
    const suggestion = "A suggestion's first word";
    expect(log).toContain(`A suggested reply's first word came at ${median(slow, suggestion)} ms at the median, over its bar of 1,500 (${median(before, suggestion)} in \`c2-scenes\`).`);
    expect(log).toContain(`a suggested reply's first word at ${median(after, suggestion)} ms at the median, and that of a message that looks in another chat at ${median(after, 'A message that looks, its first word')}, over its bar of 3,000`);
    const lines = (runs.get(slow) as Tallied).results.flatMap((scene) => scene.lines as { ok: boolean; got?: { type: string; end: string | null }[] }[]);
    expect(log).toContain(`Scenes: ${lines.filter((line) => line.ok).length} of ${lines.length}.`);
    // A line that got nothing, or a card that never came to its end.
    const unfinished = lines.filter((line) => !line.ok && (line.got ?? []).every((o) => o.end === null));
    expect(SPELLED[unfinished.length]).toBe('six');
    expect(log).toContain('Six lines got nothing, or a card that was not finished, within the time a scene waits');
    expect(rounds).toContain('six lines got nothing, or a card that was not finished, in the time a scene waits');
  });

  it('say of single runs what their result files hold: the writer\'s wording found by its runs, an answer the judge\'s first wording lost, a whisper that came late, and a run cut by reloads', () => {
    const run = (name: string) => runs.get(name) as Tallied;
    const reply = (name: string) => { const k = run(name).tally.tune.kinds.reply; return `${k.right} of ${k.shown}`; };
    const answers = (name: string) => /The messages a draft answers right \(the right ones, or none\), with replying before it: (\d+) of (\d+)/.exec(doc(`bench/results/${name}.md`))?.slice(1, 3).map(Number) ?? [];
    const [first, second, tip, base] = ['p9-messages-Etc-GMT_7', 'p9-messages2-Etc-GMT_8', 'p9-messages3-Etc-GMT_8', 'p9-base-messages-Etc-GMT_8'].map((t) => `2026-11-25-scenes-${t}`);
    expect(log).toContain(`went from ${reply(first)} (\`p9-messages\`) to ${reply(second)} (\`p9-messages2\`) to ${reply(tip)} at the tip (\`p9-messages3\`), against the base's ${reply(base)} in the same hour`);
    expect(log).toContain(`(${answers(first)[0]} and ${answers(second)[0]} of ${answers(first)[1]} right, against the base's ${answers(base)[0]})`);
    const lost = run('2026-11-25-scenes-p10-all-Etc-GMT_7').tally.tune.kinds;
    expect(log).toContain(`(F and F2 ${lost.F.handled} of ${lost.F.aboutMessages} each)`);
    expect(`${lost.F2.handled} of ${lost.F2.aboutMessages}`).toBe(`${lost.F.handled} of ${lost.F.aboutMessages}`);
    expect(log).toContain(`came later than the follow-up was said (${ms(run('2026-11-26-scenes-p10-fix-Etc-GMT-14').tally.tune.whisperMs.max)} ms)`);
    const cut = run(CUT[0]);
    const closed = cut.results.filter((scene) => (scene.error ?? null) !== null);
    const missed = cut.results.flatMap((scene) => scene.lines).filter((line) => !line.ok).length;
    expect(closed.every((scene) => scene.error === 'the session closed')).toBe(true);
    expect(log).toContain(`${SPELLED[closed.length]} scenes ended with "the session closed" and ${missed} lines missed`);
    expect(log).toContain(`The ${run(CUT[1]).results.length} scenes around them were played again with the same options`);
  });

  it('give the scores at which a quiz\'s and a stranger\'s lines read as part of the conversation, as the four runs kept them', () => {
    const noisy = [...runs.values()].filter((r) => r.results.some((scene) => scene.kind === 'tv'));
    const read = (id: string, line: number) => noisy.map((r) => r.results.find((scene) => scene.id === id)?.lines[line - 1]).flatMap((l) => {
      const score = (l?.scores ?? []).filter((s) => s !== null).at(-1)?.same_talk;
      return typeof score === 'number' && l ? [{ lit: l.lit === true, score }] : [];
    });
    const quiz = [['tv10', 3], ['tv12', 3], ['strangers10', 4], ['strangers12', 3]].flatMap(([id, line]) => read(String(id), Number(line)));
    expect(quiz).toHaveLength(16);
    expect(log).toContain(`The four new lines read as part of the conversation at \`same_talk\` ${range(quiz.map((q) => q.score))}, well over the bar of ${BAR.same_talk}.`);
    const romeo = read('strangers8', 2);
    const tree = read('strangers8', 5).filter((q) => q.lit);
    expect(log).toContain(
      `lit in ${SPELLED[romeo.filter((q) => q.lit).length]} of the four runs at ${range(romeo.filter((q) => q.lit).map((q) => q.score))} (dark at ${romeo.filter((q) => !q.lit).map((q) => q.score.toFixed(2)).join(', ')}), and "How old is the oldest tree in the world?" in ${SPELLED[tree.length]}, at ${tree[0].score.toFixed(2)}.`,
    );
  });

  it('give the two speech models side by side as their two result files have them, and name the one the server is set to', () => {
    const [v2, v3] = ['v2', 'v3live'].map((model) => lineBench(`2026-11-26-audio-joinb-audio-${model}`));
    const spoken = part(measured, '## Spoken, end to end (24 to 26 November 2026)');
    const both = (cell: (run: LineBench) => string) => `${cell(v2)} | ${cell(v3)} |`;
    const pair = (t: Timed) => `${ms(t.p50)}, ${ms(t.p90)}`;
    for (const row of [
      `| Line runs right | ${both((run) => `${run.totals.right} of ${run.totals.runs}`)}`,
      `| The heard sentence: median, slowest in ten | ${both((run) => `${pair(run.totals.heard)} ms`)}`,
      `| The first word: median, slowest in ten | ${both((run) => `${pair(run.totals.firstWords)} ms`)}`,
      `| A question the speaker talks on after: right | ${both((run) => `${run.runOn?.runs.filter((line) => line.right).length} of ${run.runOn?.runs.length}`)}`,
      `| The same, caught before the pause | ${both((run) => `${run.runOn?.early} of ${run.runOn?.runs.length}`)}`,
      `| The same, from the end of the question to the first word: median, slowest in ten | ${both((run) => `${pair(run.runOn?.fromQuestion.firstWords as Timed)} ms`)}`,
      `| Thinking aloud, caught (should be none) | ${both((run) => `${run.thinking?.caught} of ${run.thinking?.of}`)}`,
    ]) expect(spoken, row).toContain(row);
    for (const row of [
      `| Right, of the line runs (18 lines and 6 by name, twice) | ${both((run) => `${run.totals.right} of ${run.totals.runs}`)}`,
      `| Heard sentence: median, slowest in ten, slowest (ms) | ${both((run) => `${pair(run.totals.heard)}, ${ms(run.totals.heard.max)}`)}`,
      `| First word: median, slowest in ten, slowest (ms) | ${both((run) => `${pair(run.totals.firstWords)}, ${ms(run.totals.firstWords.max)}`)}`,
      `| Run on: caught before the pause | ${both((run) => `${run.runOn?.early} of ${run.runOn?.runs.length}`)}`,
    ]) expect(log, row).toContain(row);
    expect(v3.totals.heard.p50).toBeLessThan(v2.totals.heard.p50);
    expect(Math.round((v3.totals.firstWords.p50 - v2.totals.firstWords.p50) / 100)).toBe(1);   // "about a tenth of a second later"
    expect(log).toContain(`its first word came ${ms(v3.totals.firstWords.p50 - v2.totals.firstWords.p50)} ms later at the median`);
    for (const run of [v2, v3]) expect(run.thinking?.lines).toEqual(["What was Leo's dog called again? Biscuit, that's it, Biscuit."]);
    const fromQuestion = (run: LineBench) => (run.runOn?.fromQuestion.firstWords.p50 ?? Number.NaN) / 1_000;
    expect((fromQuestion(v3) - fromQuestion(v2)).toFixed(1)).toBe('0.7');   // "answered them about 0.7 s later"
    const taken = v2.runOn?.runs.find((line) => line.id === 'runon-anna-table' && !line.right)?.fromQuestion.firstWords ?? Number.NaN;
    expect(spoken).toContain(`What came instead, ${Math.round(taken / 1_000)} seconds later, was his suggested reply`);
    expect(log).toContain(`${Math.round(taken / 1_000)} seconds after the question the bench took a draft to Mia`);
    const slowest = (totals: AudioTotals | LineBench['totals']) => (totals.firstWords.p90 / 1_000).toFixed(1);
    const earlier = ['before', 'after'].map((when) => slowest((JSON.parse(doc(`bench/results/2026-11-25-audio-${when}-rules.json`)) as { totals: AudioTotals }).totals)).sort();
    const here = [v2, v3].map((run) => slowest(run.totals)).sort();
    expect(spoken).toContain(`the first word's slowest in ten was ${earlier[0]} to ${earlier[1]} s on 25 November and ${here[0]} to ${here[1]} s here.`);
    expect(log).toContain(`the first word's slowest in ten was ${earlier[0]} to ${earlier[1]} s in the runs of 25 November and ${here[0]} to ${here[1]} s in these.`);
    const model = serverVars().STT_MODEL;
    expect(spoken).toContain(`So the configured model is still \`${model}\`.`);
    expect(log).toContain(`On these numbers the configured model stays \`${model}\`.`);
    expect(part(doc('docs/how-it-works.md'), '## How it works')).toContain(`one stream for each voice, with the model \`${model}\`. The newer \`scribe_v3_live\` was played beside it on 26 November and not taken`);
  });
});

// ---- every result file: named in the bench's README, and what its last part says of the ones no part names ----

describe('the docs, on every result file', () => {
  const readme = doc('bench/README.md');
  const last = part(readme, '## Result files the parts above do not name');
  const all = [...resultsOf('scenes'), ...resultsOf('typed'), ...resultsOf('audio')];

  /**
   * Whether a text names a result file: by its name from the mode on ("scenes-tune6"), or by what follows the mode behind
   * a code mark and a dash ("`-tune7`"), with no longer name going on after it.
   */
  function names(text: string, name: string): boolean {
    const [, mode, rest] = /^\d{4}-\d\d-\d\d-(scenes|typed|audio)-(.+)$/.exec(name) ?? ['', '', name];
    return new RegExp(`(?:\`|${mode})-${rest.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(text);
  }

  /** The halves a scenes result played, and its kinds. */
  function played(name: string): { halves: string[]; kinds: string[] } {
    const scenes = scenesRun(name).results;
    return { halves: [...new Set(scenes.map((scene) => scene.half))], kinds: [...new Set(scenes.map((scene) => scene.kind))] };
  }

  /** The one line of a scenes result that was not as expected, with what came for it. */
  function miss(name: string) {
    const lines = (JSON.parse(doc(`bench/results/${name}.json`)) as SceneRun).results.flatMap((scene) => scene.lines);
    const missed = lines.filter((line) => !line.ok);
    expect(missed.length, name).toBe(1);
    return { lines: lines.length, say: missed[0].say, got: missed[0].got };
  }

  it('name every result file of the bench in its README, and keep each report of a run beside its result', () => {
    const files = readdirSync(RESULTS);
    expect(files.filter((file) => file.endsWith('.json')).length).toBe(all.length);
    for (const report of files.filter((file) => file.endsWith('.md'))) expect(all, report).toContain(report.replace(/\.md$/, ''));
    for (const name of all) expect(names(readme, name), `${name} is in bench/results and bench/README.md does not name it`).toBe(true);
  });

  it('list, in the README\'s last part, just the result files that the parts above it do not name', () => {
    const above = readme.slice(0, readme.indexOf(last));
    const unnamed = all.filter((name) => !names(above, name));
    const given = marked(last).filter((name) => all.includes(name));
    expect(unnamed.length).toBeGreaterThan(0);
    expect(unnamed.filter((name) => !given.includes(name))).toEqual([]);
    // The one file it gives that a part names too is the chosen speech setting, which the two other settings stand beside.
    expect(given.filter((name) => !unnamed.includes(name))).toEqual(['2026-11-24-audio-vad03']);
  });

  it('give, for the speech settings and the hedge of 24 November, the files whose numbers their rows hold', () => {
    const row = (run: LineBench, times: number[]) => [`${run.totals.right} of ${run.totals.runs}`, ...times.map((time) => Math.round(time))].join(' | ');
    const spoken = (name: string) => { const run = lineBench(name); return row(run, [run.totals.heard.p50, run.totals.firstWords.p50, run.totals.firstWords.p90]); };
    const typed = (name: string) => { const run = lineBench(name); return row(run, [run.totals.firstWords.p50, run.totals.firstWords.p90, run.totals.firstWords.max]); };
    const settings = part(readme, '### The three speech settings');
    expect(settings).toContain(`| \`vad\`, 0.5 s | ${spoken('2026-11-24-audio-vad05')} |`);
    expect(settings).toContain(`| \`vad\`, 0.3 s (chosen) | ${spoken('2026-11-24-audio-vad03')} |`);
    expect(settings).toContain(`| \`turn_prediction\`, \`scribe_v3_live\` | ${spoken('2026-11-24-audio-turn-v3')} |`);
    const hedge = part(readme, '### Typed, and the hedge');
    expect(hedge).toContain(`| Hedge at 900 ms | ${typed('2026-11-24-typed-hedge900')} |`);
    expect(hedge).toContain(`| Hedge off (\`HEDGE_MS\` 0) | ${typed('2026-11-24-typed-hedge0')} |`);
    expect(last).toContain('"The three speech settings": `2026-11-24-audio-vad05` and `2026-11-24-audio-turn-v3`, beside the chosen `2026-11-24-audio-vad03`.');
    expect(last).toContain('"Typed, and the hedge": `2026-11-24-typed-hedge900` and `2026-11-24-typed-hedge0`.');
  });

  it('say which half each scenes run it lists played, and give the tuning of the kind after as its three runs have it', () => {
    const scenes = marked(last).filter((name) => resultsOf('scenes').includes(name));
    const held = ['2026-11-25-scenes-held-sends', '2026-11-25-scenes-held-decides', '2026-11-25-scenes-reads-held'];
    for (const name of held) expect(last).toContain(`and, held back, \`${name}\``);
    for (const name of scenes) expect(played(name).halves, name).toEqual([held.includes(name) ? 'held' : 'tune']);
    expect(last).toContain('`2026-11-25-scenes-tune-more-3` and `2026-11-25-scenes-tune-more-3b`, the two runs of `arrives` after `-tune-more-2`');
    for (const name of ['2026-11-25-scenes-tune-more-3', '2026-11-25-scenes-tune-more-3b']) expect(played(name).kinds, name).toEqual(['arrives']);
    expect(played('2026-11-25-scenes-tune-more-2').kinds).toContain('arrives');
    const after = [1, 2, 3].map((n) => scenesRun(`2026-11-25-scenes-fix-after-tune${n}`).tally.tune.all);
    for (const tally of after) expect([tally.toLeave, of(tally.whispered, tally.toWhisper), of(tally.handled, tally.aboutMessages)]).toEqual([after[0].toLeave, '5 of 5', '9 of 9']);
    expect(part(readme, '### Tuning, and one rejected change')).toContain(
      `(\`scenes-fix-after-tune1\` to \`3\`): ${of(after[0].lit, after[0].toLeave)} lines that should stay dark lit before the name rule, ${after[1].lit} after it, ${after[2].lit} after the hold on overheard questions just after an answer; 5 of 5 whispered and 9 of 9 messages handled throughout.`,
    );
  });

  it('say of the two promise scenes played again alone what that run kept and what it did not', () => {
    const lines = (JSON.parse(doc('bench/results/2026-11-25-scenes-alone-promise-misses.json')) as SceneRun).results.flatMap((scene) => scene.lines);
    const kept = lines.filter((line) => line.got.some((o) => o.type === 'pledge' && o.end === 'kept'));
    expect(kept.map((line) => line.say)).toEqual(["By the way, I'll return your umbrella tomorrow."]);
    const missed = lines.filter((line) => !line.ok);
    expect(missed.map((line) => [line.say, line.got.length])).toEqual([['Yes, Leo gets his drill back from me on Friday.', 0]]);
    expect(last).toContain(`The friend's "${kept[0].say}" was kept, and "${missed[0].say}" brought nothing again.`);
    expect(part(readme, '## The last word rules (25 November 2026)')).toContain(`"${missed[0].say}" brought nothing, twice`);
  });

  it('give the runs no part tells as their result files have them', () => {
    const none = (run: LineBench) => { expect(run.notForFidget).toMatchObject({ caught: 0, of: 40 }); return 'none of the 40 lines not for him caught'; };
    const polish = ['2026-11-24-typed-polish-before', '2026-11-24-typed-polish-after', '2026-11-24-typed-polish2'].map(lineBench);
    for (const run of polish) expect([run.totals.right, run.totals.runs]).toEqual([18, 18]);
    const [before, after, second] = polish.map((run) => ms(run.totals.firstWords.p50));
    const [caught] = polish.map(none);
    expect(last).toContain(`Each was right 18 of 18, with the first word after ${before}, ${after} and ${second} ms at the median, and ${caught}.`);

    const typed = lineBench('2026-11-25-typed-fix-typed');
    expect(last).toContain(`The typed run: ${typed.totals.right} of ${typed.totals.runs} right, the first word after ${ms(typed.totals.firstWords.p50)} ms at the median and ${ms(typed.totals.firstWords.p90)} ms for the slowest in ten, and ${none(typed)}.`);
    const summary = scenesRun('2026-11-25-scenes-fix-summary-tune').tally.tune.all;
    const outside = miss('2026-11-25-scenes-fix-summary-tune');
    expect(outside.got).toEqual([]);
    expect(last).toContain(
      `The scenes run: ${outside.lines - 1} of its ${outside.lines} lines as expected, ${of(summary.whispered, summary.toWhisper)} whispered, ${of(summary.lit, summary.toLeave)} lit and ${of(summary.handled, summary.aboutMessages)} messages handled; the miss is "${outside.say}", the line that part quotes for the wording it dropped`,
    );
    expect(part(readme, '## After the finders, 25 November 2026')).toContain(`("${outside.say}" took 4.4 s to the first word against 1.2 s); it was dropped.`);

    const pick = scenesRun('2026-11-25-scenes-tune-person-pick').tally.tune.all;
    const mia = miss('2026-11-25-scenes-tune-person-pick');
    expect(played('2026-11-25-scenes-tune-person-pick').kinds).toEqual(['F', 'F2', 'context', 'edits', 'reply']);
    expect(last).toContain(
      `${mia.lines - 1} of its ${mia.lines} lines as expected, ${of(pick.lit, pick.toLeave)} lit, ${of(pick.handled, pick.aboutMessages)} messages handled and ${of(pick.right, pick.shown)} shown answers right; the miss is "${mia.say}", a line the final rounds missed too.`,
    );
    expect(part(readme, '### The lines that missed most')).toContain(`"${mia.say}"`);
  });
});
