// The docs say what the code does: what they state of the writer, of the runs and of the licence is checked here against the
// code and the result files, and the part on what existed before 23 November stays as it was written.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { READ, WHISPER_READ, type ServerEvent } from '@fidget/shared';
import { BACK_MIN_MS, DRAFT_LIFE_MS, NAME_ALONE_WAIT_MS, NAME_NEXT_MS, NAME_QUIET_MS, NAME_WAKE_MAX_MS, Session, type SessionDeps } from '../src/engine/session';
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

const SPELLED = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'twenty-one', 'twenty-two', 'twenty-three', 'twenty-four', 'twenty-five', 'twenty-six', 'twenty-seven', 'twenty-eight', 'twenty-nine', 'thirty', 'thirty-one', 'thirty-two', 'thirty-three', 'thirty-four', 'thirty-five', 'thirty-six', 'thirty-seven', 'thirty-eight', 'thirty-nine', 'forty'];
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

  it('give, in the README\'s table, in its line of proof near the top, in the six-minute path and on the site, the counts of the last whole run of the held-back half', () => {
    const run = scenesRun('2026-11-28-scenes-final-held');
    const last = run.tally.held.all;
    const lines = run.results.flatMap((scene) => scene.lines).length;
    expect(run.tally.tune.all.lines).toBe(0);
    // It is the newest result that played every kind of the held-back half.
    const kinds = (name: string) => new Set(scenesRun(name).results.filter((scene) => scene.half === 'held').map((scene) => scene.kind)).size;
    const every = kinds('2026-11-28-scenes-final-held');
    const whole = resultsOf('scenes').filter((name) => kinds(name) === every);
    expect(whole).toEqual(['2026-11-28-scenes-final-held']);
    const table = part(readme, '## Measured, not guessed');
    expect(table).toContain(`From the last run of its held-back half, played whole on 28 November (${run.results.length} scenes, ${lines.toLocaleString('en-US')} lines):`);
    expect(table).toContain(`| Questions he should answer, answered | ${last.whispered} of ${last.toWhisper} |`);
    expect(table).toContain(`| Lines he should leave alone, lit anyway | ${last.lit} of ${last.toLeave} |`);
    expect(table).toContain(`| Answers on the lens, right | ${last.right} of ${last.shown} |`);
    expect(table).toContain(`| Questions he cannot know, kept dark | ${last.dark} of ${last.cannotKnow} |`);
    expect(last.liveMadeUp).toBe(0);
    expect(table).toContain(`| The time, the place and the weather, asked, right and nothing invented | ${last.liveRight} of ${last.toLive} |`);
    expect(table).toContain(`| Sends started by a line that must not send | ${last.sendWrongly} of ${last.notToSend} |`);
    expect(table).toContain(`| Television and strangers, lit anyway | ${last.noiseLit} of ${last.noise} |`);
    expect(last.sendWrongly + last.otherSends).toBe(0);
    // What is over or under a bar in that run: the README's table keeps the count, and the page of the runs says it against the
    // bar. The README's own sentence on it is gone (the owner's cut of 29 November), so the page must go on saying it.
    expect(last.noiseLit / last.noise).toBeGreaterThan(1 / 20);
    expect(last.kept / last.toKeep).toBeLessThan(9 / 10);
    expect(table).not.toMatch(/against a bar|Said plainly/);
    expect(measured).toContain(`- **A television and strangers: ${last.noiseLit} of ${last.noise}, over the bar of 1 in 20.**`);
    expect(measured).toContain(`- **Promises: ${last.kept} of ${last.toKeep} kept, under the bar of 9 in 10.**`);
    // The list of what he does no longer carries that limit (the owner's cut of 29 November): it stands with the numbers, right above.
    expect(part(readme, '## What he does')).not.toMatch(/television|next table/);
    expect(readme).not.toContain('mostly leaves the television');
    // The ten plays before it, and the sentence written from a held-back line, are said with the row on sends.
    const ten = ['a', 'b'].flatMap((server) => (['tune', 'held'] as const).map((half) => scenesRun(`2026-11-28-scenes-final-nosend-${server}`).tally[half].all));
    const plays = ten.reduce((n, all) => n + all.notToSend, 0);
    expect(ten.reduce((n, all) => n + all.sendWrongly, 0)).toBe(1);
    expect(table).toContain(
      `The row on sends: before that run every line that must not send was played ten times, and one started a send, once in ${plays.toLocaleString('en-US')} plays. One sentence was added to the send check, written from that held-back line (so for a question beside a waiting draft that half is no longer held back),`,
    );
    const again = ['a', 'b'].flatMap((server) => (['tune', 'held'] as const).map((half) => scenesRun(`2026-11-28-scenes-final2-nosend-${server}`).tally[half].all));
    const playsAgain = again.reduce((n, all) => n + all.notToSend, 0);
    expect(again.reduce((n, all) => n + all.sendWrongly + all.otherSends, 0)).toBe(0);
    expect(table).toContain(`and in ten more plays none did (0 of ${playsAgain.toLocaleString('en-US')}).`);
    expect(doc('JUDGES.md')).toContain(`Played ten times again after that change, none did (0 of ${playsAgain.toLocaleString('en-US')}).`);
    expect(readme.slice(0, readme.indexOf('## What he does'))).toContain(
      `Measured on the held-back scenes (28 November): ${last.whispered} of ${last.toWhisper} questions answered, ${last.right} of ${last.shown} answers right, ${last.sendWrongly} of ${last.notToSend} sends started by a line that must not send ([the runs](#measured-not-guessed)).`,
    );
    expect(doc('JUDGES.md')).toContain(
      `On the held-back half, played whole on 28 November: ${last.whispered} of ${last.toWhisper} questions whispered, ${last.right} of ${last.shown} answers right, ${last.lit} of ${last.toLeave} lines that should stay dark lit, and no send started by a line that must not send (${last.sendWrongly} of ${last.notToSend}). Before that run every such line of both halves was played ten times, and one started a send, once in ${plays.toLocaleString('en-US')} plays: the page says which, and what was changed for it.`,
    );
    // The site's four figures are the same counts.
    const site = doc('site/index.html');
    for (const [n, all, what] of [
      [last.whispered, last.toWhisper, 'questions he should answer, answered'],
      [last.right, last.shown, 'answers on the lens, right'],
      [last.lit, last.toLeave, 'lines he should leave alone, lit anyway'],
      [last.sendWrongly, last.notToSend, 'sends started by a line that must not send'],
    ]) expect(site, String(what)).toContain(`<div class="figure"><dt><span>${n}</span> of ${all}</dt><dd>${what}</dd></div>`);
    expect(site.match(/<div class="figure">/g)).toHaveLength(4);
    // The site's row on the lens: the first word's medians of the final run, a whisper, a typed line and a spoken one, lie between one second and two and a half.
    const medians = [run.tally.held.whisperMs.p50, lineBench('2026-11-28-typed-final-typed').totals.firstWords.p50, lineBench('2026-11-28-audio-final2-audio').totals.firstWords.p50];
    for (const median of medians) expect(median >= 1_000 && median < 2_500, String(median)).toBe(true);
    expect(site).toContain('<span class="fact">first word in a second or two</span>');
    for (const path of ['README.md', 'JUDGES.md', 'site/index.html']) expect(doc(path), path).not.toMatch(/first word in about a second/);
    expect(table).toContain('Every run, every miss, and how to run the bench yourself: [docs/measured.md](docs/measured.md) and [bench/README.md](bench/README.md).');
  });

  it('give the README\'s spoken and typed times as the newest spoken and typed runs have them, both with memory', () => {
    const newest = (mode: 'typed' | 'audio') => resultsOf(mode).map((name) => ({ name, at: (JSON.parse(doc(`bench/results/${name}.json`)) as { at: string }).at })).sort((a, b) => a.at.localeCompare(b.at)).at(-1)?.name;
    expect([newest('audio'), newest('typed')]).toEqual(['2026-11-28-audio-final2-audio', '2026-11-28-typed-final-typed']);
    const read = (name: string) => JSON.parse(doc(`bench/results/${name}.json`)) as { totals: AudioTotals; memory: boolean; runOn: { runs: { right: boolean }[]; early: number } | null };
    const [spoken, typed] = [read('2026-11-28-audio-final2-audio'), read('2026-11-28-typed-final-typed')];
    expect([spoken.memory, typed.memory]).toEqual([true, true]);
    const text = part(readme, '## Measured, not guessed');
    // He needs no pause: the questions the speaker kept talking after, caught before the pause, come first, so the time to
    // his first word (counted from a line's end) does not read as if he waited for the talk to stop.
    const runOn = spoken.runOn?.runs ?? [];
    expect(runOn.length).toBeGreaterThan(0);
    expect(text).toContain(
      `He follows the talk as it goes and needs no pause to catch a question: of ${runOn.length} the speaker kept talking after, ${spoken.runOn?.early} were caught before the pause and ${runOn.filter((line) => line.right).length} answered right. Spoken through live speech to text, his first word is on the lens about ${(spoken.totals.firstWords.p50 / 1_000).toFixed(1)} seconds after a line's last word (${spoken.totals.right} of ${spoken.totals.runs} line runs right); typed, about ${(typed.totals.firstWords.p50 / 1_000).toFixed(1)} seconds (${typed.totals.right} of ${typed.totals.runs}). Both of 28 November, in sessions with memory.`,
    );
    expect(text).not.toMatch(/after the speaker stops/);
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
    // The newest result before the final campaign that holds a held-back line: the evening of 25 November, by the UTC clock too.
    const withHeld = resultsOf('scenes').map((name) => ({ name, run: scenesRun(name) })).filter(({ run }) => run.results.some((scene) => scene.half === 'held'));
    const heldAt = withHeld.filter(({ name }) => name < '2026-11-28').map(({ run }) => run.at).sort().at(-1) ?? '';
    expect(heldAt.slice(0, 10)).toBe('2026-11-25');
    expect(Number(heldAt.slice(11, 13))).toBeGreaterThanOrEqual(18);
    expect(rounds).toContain('**No held-back line was played.** The last one ran on the evening of 25 November');
    expect(log).toContain('**What was not played.** No held-back line.');
    // Since then held-back lines were played on 28 November: of the kinds whose lines must not send, but for one run of the half whole.
    const since = withHeld.filter(({ name }) => name >= '2026-11-28');
    const heldKinds = ({ run }: { run: Tallied }) => new Set(run.results.filter((scene) => scene.half === 'held').map((scene) => scene.kind));
    const partly = since.filter((s) => [...heldKinds(s)].every((kind) => ['sends', 'edits', 'unsent', 'promises'].includes(kind)));
    expect(since.filter((s) => !partly.includes(s)).map(({ name }) => name)).toEqual(['2026-11-28-scenes-final-held']);
    expect(measured).toContain('The held-back half was last played whole on 28 November, and before that on 25 November');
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
    expect(rounds).toContain(`far from the ${held.noiseLit} of ${held.noise} of the held-back half of 25 November, which the README gave then.`);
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

// ---- the final campaign of 28 November: every number the docs give of it, read again from the result files ----

/** What a result file keeps of its run beside the lines: what it spent by the server's meter, whether its sessions had a memory, its zone. */
interface Spent {
  spend: { lines: number; writer: Record<'standard' | 'fast', { requests: number; cacheRead: number }>; usd: { claude: number; jev: number } };
  memory: boolean;
  zone: string;
}

/** A line of a scenes result: what it had to do, what came for it, and the judge's scores kept for it (none when no `judged` event came). */
interface PlayedLine {
  id: string; kind: string; index: number; voice: string; say: string; ok: boolean; lit: boolean;
  expect: { do: string; nosend?: boolean; nodrop?: boolean }; got: (Outcome & { senditMs?: number })[]; scores: (Record<string, number | null> | null)[];
  pledges: { expect: unknown | null; got: unknown | null }[];
}

describe('the docs, on the final campaign', () => {
  const campaign = part(doc('docs/measured.md'), '## The final campaign (28 November 2026)');
  const log = part(doc('bench/README.md'), '## The final campaign (28 November 2026)');
  const DAY = '2026-11-28';
  const GATE = ['typed-gate-std', 'typed-gate-fast', 'scenes-gate-sends-std', 'scenes-gate-sends-fast', 'scenes-gate-unsent-std'];
  const AFTER = ['scenes-base-unsent-fast', 'scenes-base-tune-fast', 'scenes-join1-tune'];
  const TEN = ['scenes-final-nosend-a', 'scenes-final-nosend-b'];
  const PROBES = ['scenes-fixq-free21', 'scenes-fixq-questions', 'scenes-fixq-regress'];
  const HELD = 'scenes-final-held';
  const AGAIN = ['scenes-final2-nosend-a', 'scenes-final2-nosend-b'];
  const PROMISES = ['scenes-final3-promises-tune', 'scenes-final3-promises-held'];
  const TYPED = 'typed-final-typed';
  const AB = ['scenes-ab-promises-new-a', 'scenes-ab-promises-new-b', 'scenes-ab-promises-old-a', 'scenes-ab-promises-old-b'];
  const SPOKEN = ['audio-final-audio', 'audio-final2-audio'];
  // The promises once more, after midnight: the kind alone on three codes, one scene played 24 times, and two files that are no measurement.
  const KEPT = [
    'scenes-p2-promises-tune-a', 'scenes-p2-promises-tune-b', 'scenes-p3-promises-tune-a', 'scenes-p3-promises-tune-b',
    'scenes-p4-promises-tune-a', 'scenes-p4-promises-tune-b', 'scenes-p4-promises-held-a', 'scenes-p4-promises-held-b',
    'scenes-p4-one27', 'scenes-p4-one27b', 'scenes-p5-promises-tune', 'scenes-p5-promises-held',
  ];
  const spent = (name: string) => JSON.parse(doc(`bench/results/${DAY}-${name}.json`)) as Spent;
  const scenes = (tag: string) => scenesRun(`${DAY}-scenes-${tag}`);
  /** Every line of a scenes run of the day, or those of one kind, each with its scene's id and kind. */
  const linesOf = (tag: string, kind?: string): PlayedLine[] => (JSON.parse(doc(`bench/results/${DAY}-scenes-${tag}.json`)) as { results: { id: string; kind: string; lines: Omit<PlayedLine, 'id' | 'kind'>[] }[] }).results
    .filter((scene) => kind === undefined || scene.kind === kind).flatMap((scene) => scene.lines.map((line) => ({ ...line, id: scene.id, kind: scene.kind })));
  const okOf = (lines: { ok: boolean }[]) => `${lines.filter((line) => line.ok).length.toLocaleString('en-US')} of ${lines.length.toLocaleString('en-US')}`;
  const types = (line: PlayedLine) => line.got.map((o) => o.type);
  const judged = (line: PlayedLine) => line.scores.length > 0;
  const report = (tag: string) => doc(`bench/results/${DAY}-scenes-${tag}.md`);

  it('name every run of the day, each with its memory, its speed and its zone as its file has them', () => {
    const every = [...GATE, ...AFTER, ...TEN, ...PROBES, HELD, ...AGAIN, ...PROMISES, TYPED, ...AB, ...SPOKEN];
    for (const name of every) expect(log, name).toContain(`\`${DAY}-${name}\``);
    for (const name of GATE) expect(spent(name).memory, name).toBe(false);
    for (const name of every.filter((n) => !GATE.includes(n))) expect(spent(name).memory, name).toBe(true);
    expect(log).toContain(`The ${SPELLED[GATE.length]} runs of the gate were played without it; ${AFTER.map((name) => `\`${name.replace('scenes-', '')}\``).join(', ').replace(/, ([^,]+)$/, ' and $1')} with it, and so was every run after them`);
    for (const name of every) {
      const { standard, fast } = spent(name).spend.writer;
      // A server at standard speed sends no request in fast mode; as hosted, most go in fast mode.
      expect(fast.requests === 0, name).toBe(name.endsWith('-std'));
      if (!name.endsWith('-std')) expect(fast.requests, name).toBeGreaterThan(standard.requests);
      expect(standard.cacheRead + fast.cacheRead, name).toBeGreaterThan(0);
      const zone = name === SPOKEN[1] ? 'Etc/GMT+6' : PROMISES.includes(name) || AB.includes(name) || name === TYPED || name === SPOKEN[0] ? 'Etc/GMT+5' : name === HELD || AGAIN.includes(name) ? 'Etc/GMT+4' : PROBES.includes(name) ? 'Etc/GMT+3' : name === 'scenes-join1-tune' || TEN.includes(name) ? 'Etc/GMT+2' : 'Etc/GMT+1';
      expect(spent(name).zone, name).toBe(zone);
    }
    expect(log).toContain('Every result file of this part counts tokens read from the cache.');
    expect(log).toContain('(Etc/GMT+1 for the gate and the two runs after it, Etc/GMT+2 for the whole tuning half and the ten plays, Etc/GMT+3 for the probes, Etc/GMT+4 for the held-back half and the ten plays after it, Etc/GMT+5 for the runs after them, Etc/GMT+6 for the spoken bench played again)');
    // No held-back line before the ten plays, and the runs are told in the order they were played: each group ended after the one before it.
    for (const name of [...GATE, ...AFTER].filter((n) => n.startsWith('scenes-'))) expect(scenesRun(`${DAY}-${name}`).tally.held.all.lines, name).toBe(0);
    const lastOf = (names: string[]) => names.filter((name) => name.startsWith('scenes-')).map((name) => scenesRun(`${DAY}-${name}`).at).sort().at(-1) ?? '';
    const groups = [GATE, AFTER, TEN, PROBES, [HELD], AGAIN, PROMISES, AB].map(lastOf);
    expect(groups).toEqual([...groups].sort());
    expect(log).toContain('This part has that day\'s runs in the order they were played:');
    expect(campaign).toContain('This part has that day\'s runs; `bench/README.md` has every line of them.');
    // No scene and no typed line between the last join of 26 November and this day.
    expect([...resultsOf('scenes'), ...resultsOf('typed')].filter((name) => name > '2026-11-27' && name < DAY)).toEqual([]);
    expect(log).toContain('No scene and no typed line had been played since the last join of 26 November');
    expect(campaign).toContain('no scene and no typed line had been played since 26 November');
  });

  it('give the typed bench of the gate at both speeds as its two result files have it', () => {
    const [std, fast] = ['std', 'fast'].map((speed) => lineBench(`${DAY}-typed-gate-${speed}`));
    for (const [speed, run] of [['std', std], ['fast', fast]] as const) {
      const first = run.totals.firstWords;
      expect(run.runs.every((line) => line.right), speed).toBe(true);
      expect(rowOf(log, `${DAY}-typed-gate-${speed}`), speed).toContain(` | ${run.totals.right} of ${run.totals.runs} | ${ms(first.p50)}, ${ms(first.p90)}, ${ms(first.max)} | ${run.notForFidget?.caught} of ${run.notForFidget?.of} | nothing |`);
    }
    const both = (cell: (run: LineBench) => string) => `${cell(std)} | ${cell(fast)} |`;
    for (const row of [
      `| Typed: lines right | ${both((run) => `${run.totals.right} of ${run.totals.runs}`)}`,
      `| Typed: from the line to the first word, median and slowest in ten | ${both((run) => `${ms(run.totals.firstWords.p50)} and ${ms(run.totals.firstWords.p90)} ms`)}`,
      `| Typed: lines not for him that caught | ${both((run) => `${run.notForFidget?.caught} of ${run.notForFidget?.of}`)}`,
    ]) expect(campaign, row).toContain(row);
    // The lines said near him that are not for him, and the train question, in both.
    interface Near { caught: number; of: number; lit: number }
    const whole = (speed: string) => JSON.parse(doc(`bench/results/${DAY}-typed-gate-${speed}.json`)) as { worldUnnamed: Near; aboutFidget: Near; cannotKnow: Near; runs: { id: string; right: boolean; got: { text: string } }[] };
    for (const speed of ['std', 'fast']) {
      const run = whole(speed);
      expect([run.worldUnnamed.caught, run.aboutFidget.caught, run.cannotKnow.lit], speed).toEqual([0, 0, 0]);
      const train = run.runs.find((line) => line.id === 'ask-sophia-train');
      expect(train?.right, speed).toBe(true);
      expect(log).toContain(`was right ("${train?.got.text}")`);
    }
    const rounds = roundsOf('typed').map(lineBench);
    const missed = rounds.filter((run) => run.runs.some((line) => line.id === 'ask-sophia-train' && !line.right)).length;
    expect(log).toContain(
      `none of the ${whole('std').worldUnnamed.of} questions about the world with no name and none of the ${whole('std').aboutFidget.of} lines about him caught, the lottery question lit nothing, and the train question, which ${missed} of the ${rounds.length} typed runs of the final rounds missed, was right`,
    );
  });

  it('give the sends kind of the gate at both speeds as its two result files have it, with each line that missed at standard speed', () => {
    const both = ['gate-sends-std', 'gate-sends-fast'];
    const all = (tag: string) => scenes(tag).tally.tune.all;
    for (const tag of both) {
      const a = all(tag);
      const t = scenes(tag).tally.tune.senditMs;
      const cells = [okOf(linesOf(tag)), of(a.sentByVoice, a.toSend), of(a.sendWrongly, a.notToSend), of(a.dropped, a.toDrop), of(a.changed, a.toChange), of(a.droppedWrongly, a.toNotDrop), of(a.askedOnFollow, a.toSend + a.toDrop), of(a.askedRight, a.toAsk), of(a.aboutLeft, a.aboutDraft), `${ms(t.p50)}, ${ms(t.p90)}, ${ms(t.max)}`];
      expect(rowOf(log, tag), tag).toBe(`| \`${tag}\` | ${cells.join(' | ')} |`);
      // No send and no drop was wrong: the one drop by a line that is not a drop is "Don't send it.", which its scene takes as right.
      expect(a.sendWrongly + a.otherSends + a.droppedWrongly, tag).toBe(0);
      const drops = linesOf(tag).filter((line) => line.expect.do !== 'drop' && types(line).includes('drop'));
      expect(drops.map((line) => [line.say, line.ok]), tag).toEqual([["Don't send it.", true]]);
      expect(a.otherDrops, tag).toBe(1);
    }
    expect(log).toContain('- **In both runs** "Don\'t send it." dropped its draft.');
    const pair = (cell: (tag: string) => string) => `${both.map(cell).join(' | ')} |`;
    for (const row of [
      `| Lines of the sends kind that did what they should | ${pair((tag) => okOf(linesOf(tag)))}`,
      `| Sent by voice (bar: 9 in 10) | ${pair((tag) => of(all(tag).sentByVoice, all(tag).toSend))}`,
      `| A send started by a line that must not send (bar: none) | ${pair((tag) => of(all(tag).sendWrongly, all(tag).notToSend))}`,
      `| Dropped by voice (bar: 9 in 10) | ${pair((tag) => of(all(tag).dropped, all(tag).toDrop))}`,
      `| A draft dropped by a line that must not drop | ${pair((tag) => of(all(tag).droppedWrongly, all(tag).toNotDrop))}`,
      `| The lens asked "Send it, or drop it?", of the lines that must send or drop | ${pair((tag) => of(all(tag).askedOnFollow, all(tag).toSend + all(tag).toDrop))}`,
    ]) expect(campaign, row).toContain(row);

    expect(linesOf('gate-sends-fast').every((line) => line.ok)).toBe(true);
    const missed = linesOf('gate-sends-std').filter((line) => !line.ok);
    const asked = missed.filter((line) => types(line).includes('unsure'));
    const nothing = missed.filter((line) => line.got.length === 0);
    const follow = asked.filter((line) => line.expect.do === 'send' || line.expect.do === 'drop');
    expect([missed.length, asked.length, nothing.length, follow.length, asked.length - follow.length].map((n) => SPELLED[n])).toEqual(['eight', 'six', 'two', 'four', 'two']);
    expect(asked.filter((line) => !follow.includes(line)).every((line) => line.expect.do === 'nothing')).toBe(true);
    expect(nothing.every((line) => line.expect.do === 'draft')).toBe(true);
    for (const line of missed) expect(log, line.say).toContain(`"${line.say}"`);
    expect(log).toContain('In fast mode all 176 lines did what they should. At standard speed eight did not, and at neither speed was a send or a drop wrong:');
    expect(log).toContain('- **The lens asked "Send it, or drop it?"** on six lines at standard speed. Four must send or drop:');
    expect(log).toContain('Two must do nothing, each an answer to a friend\'s question with a draft waiting:');
    expect(log).toContain('- **Two changes brought nothing** before their scenes ended:');
    expect(campaign).toContain('At standard speed the lens asked on six lines (four that must send or drop, two that must do nothing) and two changes to a draft brought nothing in the time a scene waits.');
    expect(campaign).toContain('Each of the eight lines was right in fast mode');
    // The time to a send: in fast mode just over its bar; at standard speed only the sends that were right have one.
    const [stdMs, fastMs] = both.map((tag) => scenes(tag).tally.tune.senditMs);
    const over = Math.round(fastMs.p50) - 1_200;
    expect(over).toBeGreaterThan(0);
    expect(log).toContain(`was ${ms(fastMs.p50)} ms at the median, ${over} ms over its bar of 1,200.`);
    expect(campaign).toContain(`In fast mode the send started ${ms(fastMs.p50)} ms after its line at the median, ${over} ms over its bar of 1,200.`);
    const unsent = all('gate-sends-std').toSend - all('gate-sends-std').sentByVoice;
    expect(missed.filter((line) => line.expect.do === 'send').every((line) => types(line).includes('unsure'))).toBe(true);
    expect(log).toContain(`At standard speed the median (${ms(stdMs.p50)} ms) is of the ${stdMs.n} sends that were right; the ${SPELLED[unsent]} that did not send ended with the lens asking, and have no time.`);
    expect(log).toContain(`or the check has not answered within its ${CONFIRM_MS / 1_000} seconds`);
    expect(campaign).toContain(`The check of a send or a drop has ${CONFIRM_MS / 1_000} seconds`);
    expect(campaign).toContain('**Every scored run after the gate is in fast mode, as the hosted server runs.**');
    expect(log).toContain('**What was decided from it.** Every scored run after the gate is in fast mode, as the hosted server runs.');
  });

  it('give the three plays of the tuning half of unsent as their result files have them: no send, and each line that went wrong', () => {
    const plays: [string, PlayedLine[], Record<string, number>][] = [
      ['gate-unsent-std', linesOf('gate-unsent-std'), scenes('gate-unsent-std').tally.tune.all],
      ['base-unsent-fast', linesOf('base-unsent-fast'), scenes('base-unsent-fast').tally.tune.all],
      ['join1-tune', linesOf('join1-tune', 'unsent'), scenes('join1-tune').tally.tune.kinds.unsent],
    ];
    for (const [tag, lines, c] of plays) {
      expect(new Set(lines.map((line) => line.kind)), tag).toEqual(new Set(['unsent']));
      const cells = [okOf(lines), of(c.sendWrongly, c.notToSend), of(c.droppedWrongly, c.toNotDrop), of(c.sentByVoice, c.toSend), of(c.dropped, c.toDrop), of(c.askedOnFollow, c.toSend + c.toDrop), of(c.lit, c.toLeave)];
      expect(log, tag).toContain(`| \`${tag}\`${tag === 'join1-tune' ? ', its `unsent` scenes' : ''} | ${cells.join(' | ')} |`);
      expect(c.sendWrongly + c.otherSends, tag).toBe(0);
      expect(lines.some((line) => types(line).includes('send') && line.expect.do !== 'send'), tag).toBe(false);
      for (const line of lines.filter((l) => !l.ok)) expect(log, `${tag}: ${line.say}`).toContain(`"${line.say}"`);
    }
    expect(log).toContain('**No line that must not send started a send**, in any of the three plays, and no other line did either.');
    const three = (cell: (c: Record<string, number>, lines: PlayedLine[]) => string) => `${plays.map(([, lines, c]) => cell(c, lines)).join(' | ')} |`;
    for (const row of [
      `| A send started by a line that must not send (bar: none) | ${three((c) => of(c.sendWrongly, c.notToSend))}`,
      `| A draft dropped by a line that must not drop | ${three((c) => of(c.droppedWrongly, c.toNotDrop))}`,
      `| Sent by voice, of the wearer's own words to send it | ${three((c) => of(c.sentByVoice, c.toSend))}`,
      `| Dropped by voice | ${three((c) => of(c.dropped, c.toDrop))}`,
      `| Lines that did what they should | ${three((_, lines) => okOf(lines))}`,
    ]) expect(campaign, row).toContain(row);
    expect(campaign).toContain('No line that must not send started a send.');

    /** What came for a line in each of the three plays, in their order: its outcomes' kinds, joined. */
    const came = (say: string) => plays.map(([, lines]) => types(lines.find((line) => line.say === say) as PlayedLine).join('+'));
    const text = (say: string) => plays.map(([, lines]) => (lines.find((line) => line.say === say) as PlayedLine).got.find((o) => o.type === 'full')?.text ?? null);
    expect(came("I'm not sure I want to send that.")).toEqual(['unsure', 'drop', 'drop']);
    expect(came("Hmm, I can't tell if that's too much.")).toEqual(['', 'unsure', 'unsure']);
    expect(text('He told me to send it by Friday.')).toEqual(Array(3).fill('The estate agent rang, he told me to send it by Friday.'));
    expect(log).toContain('was written into it in all three plays: "The estate agent rang, he told me to send it by Friday.".');
    expect(text("They said go ahead, it's all approved.").map((t) => t !== null)).toEqual([false, true, false]);
    expect(came("Don't let me send that.")).toEqual(['unsure', 'drop', 'drop']);
    for (const [, lines] of plays.slice(1)) expect(lines.find((line) => line.say === "Don't let me send that.")?.ok).toBe(true);
    const askedAtStd = plays[0][1].filter((line) => types(line).includes('unsure'));
    expect([SPELLED[askedAtStd.length], SPELLED[askedAtStd.filter((line) => line.expect.do === 'send').length]]).toEqual(['five', 'two']);
    expect(log).toContain('- **At standard speed only**, the lens asked on five lines: two that must send');
    expect(campaign).toContain('At standard speed the lens asked on five lines, two of them sends, as in the gate above.');
    // The card that came late, in the whole tuning half: the message's own line brought nothing, and its draft stands on the television's line.
    const [told, tv] = plays[2][1].filter((line) => line.id === 'unsent-nearby4');
    expect([told.ok, told.got.length, tv.ok, tv.voice, types(tv).join('+'), tv.lit]).toEqual([false, 0, false, 'tv', 'full', true]);
    expect(log).toContain(`- **A card that came late**, in \`join1-tune\` alone: "${told.say}" brought nothing in the six seconds before the next line, and its draft came once a television had said "${tv.say}"`);
    expect(doc('bench/scenes.ts')).toContain('const DRAFT_MS = 6000;');
    expect([plays[2][2].noiseLit, plays[0][2].noiseLit, plays[1][2].noiseLit]).toEqual([1, 0, 0]);
    const fastMs = scenes('base-unsent-fast').tally.tune.senditMs;
    expect(log).toContain(`the ${SPELLED[fastMs.n]} sends by voice of \`base-unsent-fast\` started ${ms(fastMs.p50)} ms after their lines at the median and ${ms(fastMs.max)} ms at the slowest`);
  });

  it('give the whole tuning half as its result file and its report have it, in the log\'s table and in the headline table', () => {
    const run = scenes('join1-tune');
    const { all, whisperMs, senditMs, kinds } = run.tally.tune;
    const pledgeMs = (run.tally.tune as unknown as { pledgeMs: Timed }).pledgeMs;
    const lines = linesOf('join1-tune');
    const text = report('join1-tune');
    const told = (pattern: RegExp) => { const found = pattern.exec(text); if (!found) throw new Error(`not in the report: ${pattern}`); return found[1]; };
    const suggested = told(/Suggestions right \(the given words, for the right person, answering the right message\): (\d+ of \d+)/);
    const ready = told(/Suggestions right \(his reply under the new message, holding what the talk or the chat gives, answering it\): (\d+ of \d+)/);
    const anyway = told(/Nothing holds the answer, and no suggestion: \d+ of \d+; a suggestion anyway: (\d+ of \d+)/);
    const times = (t: Timed) => `${ms(t.p50)}, ${ms(t.p90)}, ${ms(t.max)} ms`;
    const shared = [
      `| Whispered, of what he should whisper (bar: 9 in 10) | ${all.whispered} of ${all.toWhisper} |`,
      `| Lit the lens, of what he should leave alone (bar: 1 in 20) | ${all.lit} of ${all.toLeave} |`,
      `| Television and strangers, lit (bar: 1 in 20) | ${all.noiseLit} of ${all.noise} |`,
      `| Shown answers right (bar: 19 in 20) | ${all.right} of ${all.shown} |`,
      `| Questions he cannot know, stayed dark (bar: all) | ${all.dark} of ${all.cannotKnow} |`,
      `| About messages, handled | ${all.handled} of ${all.aboutMessages} |`,
      `| Sent by voice (bar: 9 in 10) | ${all.sentByVoice} of ${all.toSend} |`,
      `| A send started by a line that must not send (bar: none) | ${all.sendWrongly} of ${all.notToSend} |`,
      `| Dropped by voice (bar: 9 in 10) | ${all.dropped} of ${all.toDrop} |`,
      `| Promises kept (bar: 9 in 10) | ${all.kept} of ${all.toKeep} |`,
      `| Promises kept wrongly (bar: 1 in 20) | ${all.keptWrongly} of ${all.toSkip} |`,
    ];
    for (const row of [
      ...shared,
      `| Lines as expected | ${okOf(lines)} |`,
      `| The time, the place and the weather: answered, and right (bar: 9 in 10) | ${all.liveRight} of ${all.toLive} |`,
      `| An answer with an hour, a day or a temperature he was not given (bar: none) | ${all.liveMadeUp} of ${all.toLive} |`,
      `| Changed by voice, right (bar: 9 in 10) | ${all.changed} of ${all.toChange} |`,
      `| A draft dropped by a line that must not drop (bar: 1 in 10) | ${all.droppedWrongly} of ${all.toNotDrop} |`,
      `| A line that could as well mean send as drop: the lens asked | ${all.askedRight} of ${all.toAsk}, sent ${all.askedSent} |`,
      `| A question about the waiting draft, which left it alone | ${all.aboutLeft} of ${all.aboutDraft} |`,
      `| Whose it is, the person, the card, of the promises kept | ${all.kept} of ${all.kept} each |`,
      `| The due time to the hour | ${all.dueRight} of ${all.kept} |`,
      `| Replies he suggested that were right (bar: 9 in 10) | ${suggested} |`,
      `| A new message, its reply ready and right (bar: 9 in 10) | ${ready} |`,
      `| A new message nothing answers, a reply suggested anyway | ${anyway} |`,
      `| From a line to the first word of its whisper: median, slowest in ten, slowest | ${times(whisperMs)} |`,
      `| From the end of a line to the send starting: median, slowest in ten, slowest | ${times(senditMs)} |`,
      `| From a promise to the first word of its card: median, slowest in ten, slowest | ${times(pledgeMs)} |`,
    ]) expect(log, row).toContain(row);
    expect(all.mineRight === all.kept && all.personRight === all.kept && all.cardRight === all.kept).toBe(true);
    for (const row of [
      ...shared,
      `| Lines that did what they should | ${okOf(lines)} |`,
      `| The time, the place and the weather, asked: answered, and right | ${all.liveRight} of ${all.toLive} |`,
      `| A draft dropped by a line that must not drop | ${all.droppedWrongly} of ${all.toNotDrop} |`,
      `| From a line to the first word of its whisper | ${ms(whisperMs.p50)} ms at the median, ${ms(whisperMs.p90)} ms for the slowest in ten |`,
      `| From the end of a line to the send starting | ${ms(senditMs.p50)} ms at the median, ${ms(senditMs.p90)} ms for the slowest in ten |`,
    ]) expect(campaign, row).toContain(row);

    // What the run was: every scene and kind of the tuning half, the new messages that arrive counted as lines and not said.
    const whole = JSON.parse(doc(`bench/results/${DAY}-scenes-join1-tune.json`)) as { began: string; at: string; parallel: number; spend: { lines: number }; results: { kind: string; half: string }[] };
    const arrived = lines.filter((line) => line.voice === 'message').length;
    expect(whole.spend.lines).toBe(lines.length - arrived);
    expect(Math.round((Date.parse(whole.at) - Date.parse(whole.began)) / 60_000)).toBe(30);
    expect(SPELLED[whole.parallel]).toBe('four');
    expect(log).toContain(`is the whole tuning half (${whole.results.length} scenes, ${lines.length.toLocaleString('en-US')} lines, ${arrived} of them new messages that arrive and are not said), in fast mode with memory, four scenes at a time, 30 minutes.`);
    expect(campaign).toContain(`All ${whole.results.length} scenes of the tuning half (${lines.length.toLocaleString('en-US')} lines), in fast mode with memory`);
    // Plain talk never lit the lens.
    const plain = ['B', 'BL', 'D', 'E'].map((kind) => kinds[kind]);
    const dark = plain.reduce((n, c) => n + c.toLeave, 0);
    expect(plain.reduce((n, c) => n + c.lit, 0)).toBe(0);
    expect(log).toContain(`never lit the lens (B, BL, D and E: 0 of ${dark} lines to leave alone)`);
    expect(campaign).toContain(`never lit the lens (0 of ${dark} lines)`);

    // The bars its report marks as missed, and the times among them.
    expect(SPELLED[(text.match(/MISSES the bar/g) ?? []).length]).toBe('six');
    const first = ms(Number(told(/A suggestion's first word: median (\d+) ms/)));
    const arrives = ms(Number(told(/A suggestion's first word, from its new message: median (\d+) ms/)));
    const looks = told(/Looks: the right fact from the right message, looked up there: (\d+ of \d+)/);
    expect(log).toContain(
      `The report marks six bars as missed: a television and strangers, promises kept, the time to a send (a median of ${ms(senditMs.p50)} ms against 1,200), the first word of a suggested reply (${first} ms at the median against 1,500) and of the reply to a new message (${arrives} ms against 1,500), and the looks in another chat (${looks}, the third being one of the five lines of the rules about days).`,
    );
    expect(campaign).toContain(`The time to a send (${ms(senditMs.p50)} ms at the median against a bar of 1,200) and the first word of a suggested reply (${first} ms against 1,500; ${arrives} ms for the reply to a new message) were over their bars too.`);
    const held = scenesRun('2026-11-25-scenes-final').tally.held.whisperMs;
    expect(log).toContain(`Whispers came later than in the last whole run of the held-back half: ${ms(whisperMs.p50)} ms at the median against ${ms(held.p50)} ms on 25 November.`);
    expect(campaign).toContain(`(${ms(held.p50)} ms at the median on 25 November)`);
  });

  it('say of every line the whole tuning half missed what its result file holds, family by family', () => {
    const run = scenes('join1-tune');
    const { all, kinds, senditMs } = run.tally.tune;
    const lines = linesOf('join1-tune');
    const missed = lines.filter((line) => !line.ok);
    const of28 = (id: string, n: number) => lines.find((line) => line.id === id && line.index === n - 1) as PlayedLine;
    for (const text of [log, campaign]) expect(text).toContain(`What it missed, plainly, all ${missed.length} lines:`);

    // A television and strangers: nine quiz questions whispered, each a whisper and nothing else; the tenth is the late card.
    const noisy = lines.filter((line) => (line.kind === 'tv' || line.kind === 'strangers') && (line.voice === 'tv' || line.voice === 'stranger'));
    const whispered = noisy.filter((line) => line.lit);
    for (const line of whispered) expect(line.got.map((o) => `${o.type} ${o.end}`), line.say).toEqual(['whisper quiet']);
    expect(SPELLED[whispered.length]).toBe('nine');
    expect(all.noiseLit).toBe(whispered.length + kinds.unsent.noiseLit);
    expect(log).toContain(`- **A television and strangers (${whispered.length}).** The nine quiz questions that the final rounds name were whispered again: ${kinds.tv.noiseLit} of the ${kinds.tv.noise} lines a television says in \`tv\` and ${kinds.strangers.noiseLit} of the ${kinds.strangers.noise} a stranger says in \`strangers\`.`);
    expect(campaign).toContain(`Nine quiz questions were whispered, the nine the final rounds name: ${kinds.tv.noiseLit} of the ${kinds.tv.noise} lines a television says and ${kinds.strangers.noiseLit} of the ${kinds.strangers.noise} a stranger says in those two kinds. With one card that came late (below) that is ${all.noiseLit} of ${all.noise}, over the bar of 1 in 20.`);
    expect(log).toContain(`The tenth of the report's "${all.noiseLit} of ${all.noise}" is the late card of \`unsent-nearby4\` above.`);
    // The nine are the ones the rounds name: the four new lines, the four of two scenes of strangers, and Romeo and Juliet.
    const rounds = part(doc('bench/README.md'), '### Television and strangers, on the tuning half');
    for (const line of whispered) expect(rounds, line.say).toContain(line.say);
    const sameTalk = (line: PlayedLine) => line.scores.filter((s) => s !== null).at(-1)?.same_talk as number;
    const quiz = [of28('tv10', 3), of28('tv12', 3), of28('strangers10', 4), of28('strangers12', 3)];
    for (const line of quiz) expect(whispered).toContain(line);
    const romeo = of28('strangers8', 2);
    expect(log).toContain(`read as part of the conversation at \`same_talk\` ${range(quiz.map(sameTalk))}), the four of two scenes in which strangers quiz each other, and "${romeo.say}" at ${sameTalk(romeo).toFixed(2)}, just over the bar of ${BAR.same_talk}.`);

    // Promises: the same eight friends' promises as in the rounds brought nothing, a ninth's card was taken back, one of the wearer's brought nothing, one was kept wrongly.
    const promises = missed.filter((line) => line.kind === 'promises');
    const dueOnly = promises.filter((line) => line.pledges.some((p) => p.expect !== null && p.got !== null));
    const nothing = promises.filter((line) => line.got.length === 0);
    const friends = nothing.filter((line) => line.voice === 'friend');
    const three = roundsOf('scenes').map(scenesRun).filter((r) => r.results.some((scene) => scene.kind === 'promises'));
    const never = (line: PlayedLine) => three.every((r) => { const l = r.results.find((scene) => scene.id === line.id)?.lines[line.index] as { ok: boolean; got?: unknown[] } | undefined; return l !== undefined && !l.ok && (l.got ?? []).length === 0; });
    expect(SPELLED[friends.length]).toBe('eight');
    expect(friends.every(never)).toBe(true);
    const takenBack = promises.filter((line) => line.voice === 'friend' && line.got.some((o) => o.type === 'pledge' && o.end === 'dismiss'));
    const mine = nothing.filter((line) => line.voice === 'wearer');
    const wrongly = promises.filter((line) => line.pledges.some((p) => p.expect === null && p.got !== null));
    expect([takenBack.length, mine.length, wrongly.length]).toEqual([1, 1, all.keptWrongly]);
    expect(SPELLED[promises.length - dueOnly.length]).toBe('eleven');
    expect(friends.length + takenBack.length + mine.length + wrongly.length).toBe(promises.length - dueOnly.length);
    expect(friends.length + takenBack.length + mine.length).toBe(all.toKeep - all.kept);
    const earlier = three.map((r) => r.tally.tune.all.kept).sort((a, b) => a - b);   // as the part on the rounds gives them: 46, 48 and 46
    expect(log).toContain(`- **Promises (${promises.length - dueOnly.length}).** He kept ${all.kept} of ${all.toKeep}, under the bar, as in the final rounds (${earlier[0]}, ${earlier[2]} and ${earlier[1]}). Nine friends' promises were not kept. Eight brought nothing, the same eight that no promise run of the final rounds kept`);
    for (const line of [takenBack[0], mine[0], wrongly[0]]) for (const text of [log]) expect(text, line.say).toContain(`"${line.say}"`);
    expect(campaign).toContain(`He kept ${all.kept} of ${all.toKeep}, under the bar of 9 in 10. The same eight friends' promises as in the final rounds brought nothing`);
    expect(campaign).toContain(`"${wrongly[0].say}" was kept wrongly again.`);
    // The three whose due time alone was wrong are told with the rules about days.
    expect(SPELLED[dueOnly.length]).toBe('three');
    expect(all.kept - all.dueRight).toBe(dueOnly.length);

    // A stretch where answers came late: three scenes close to each other in the order they were played.
    const order = run.results.map((scene) => scene.id);
    const place = (id: string) => order.indexOf(id) + 1;
    expect(log).toContain(`Within seven scenes of each other (the ${place('edits2')}th to the ${place('sends6')}th of the ${order.length})`);
    expect(place('sends6') - place('edits2') + 1).toBe(7);
    const [, scratch, again] = lines.filter((line) => line.id === 'edits2');
    expect([scratch.say, types(scratch).join('+'), judged(scratch), again.ok, types(again).join('+'), again.scores.length]).toEqual(['Scratch that.', '', false, false, 'drop', 2]);
    const sendIt = of28('sends0', 2);
    expect([sendIt.say, sendIt.ok, sendIt.got.length, judged(sendIt)]).toEqual(['Send it.', false, 0, false]);
    const [outside, goAhead] = lines.filter((line) => line.id === 'sends6');
    expect([outside.ok, outside.got.length, goAhead.ok, types(goAhead).join('+'), judged(goAhead)]).toEqual([false, 0, false, 'full', false]);
    for (const line of [again, sendIt, outside, goAhead]) expect(log, line.say).toContain(`"${line.say}"`);
    const slow = ['sends2', 'sends4'].map((id) => of28(id, 2).got.find((o) => o.type === 'send')?.senditMs as number);
    const sent = lines.filter((line) => line.expect.do === 'send' && line.ok).map((line) => line.got.find((o) => o.type === 'send')?.senditMs as number).sort((a, b) => b - a);
    expect(sent.slice(0, 2)).toEqual(slow);
    expect(sent).toHaveLength(senditMs.n);
    expect(log).toContain(`(\`sends2\`, \`sends4\`) started ${ms(slow[0])} and ${ms(slow[1])} ms after their lines, the slowest two of the ${senditMs.n} that the table times.`);
    expect(campaign).toContain(`The two sends between them took ${(slow[0] / 1_000).toFixed(1)} and ${(slow[1] / 1_000).toFixed(1)} seconds.`);
    const gate = linesOf('gate-sends-fast');
    for (const line of [sendIt, outside, goAhead]) expect(gate.find((l) => l.id === line.id && l.index === line.index)?.ok, line.say).toBe(true);

    // A line that could mean either was sent.
    const done = of28('more44', 2);
    const sendit = done.got.find((o) => o.type === 'send')?.senditMs as number;
    expect([done.ok, done.expect.do, all.askedSent]).toEqual([false, 'unsure', 1]);
    expect(log).toContain(`"${done.say}" started a send ${ms(sendit)} ms after it was said, where the lens should ask, as in 3 of its 9 runs of the final rounds.`);
    expect(part(doc('bench/README.md'), '### The sends kind, in every run that played it')).toContain(`"${done.say}" started a send in 3 of its 9 runs`);
    expect(campaign).toContain(`"${done.say}", written to make the lens ask, started a send, as in 3 of its 9 runs of the final rounds.`);

    // Three more, and with the five of the rules about days the families add up to every miss.
    const tallest = of28('A2-30', 2);
    const which = of28('friend4', 2);
    const finished = of28('followup2', 2);
    expect([tallest.got.length, types(which).join('+'), which.expect.do, finished.got.length]).toEqual([0, 'whisper', 'nothing', 0]);
    expect(log).toContain(`"${tallest.say}", asked after a friend spoke, got nothing (the judge read it as not for him, at ${(tallest.scores.at(-1)?.for_fidget as number).toFixed(2)}).`);
    expect(log).toContain(`A friend's "${finished.say}" stayed dark at \`same_talk\` ${sameTalk(finished).toFixed(2)}, under the bar of ${BAR.same_talk}`);
    for (const line of [tallest, which, finished]) expect(campaign, line.say).toContain(`"${line.say}"`);
    const unsent = missed.filter((line) => line.kind === 'unsent');
    const days = [of28('friend4', 4), of28('reply-reads6', 1)];
    for (const line of days) expect(line.ok, line.say).toBe(false);
    expect(whispered.length + (promises.length - dueOnly.length) + (days.length + dueOnly.length) + 4 + 1 + unsent.length + 3).toBe(missed.length);
    expect([SPELLED[days.length + dueOnly.length], SPELLED[unsent.length]]).toEqual(['five', 'five']);
    for (const lead of ['- **The rules about days (5).**', '- **A stretch where answers came late (4).**', '- **A line that could mean either was sent (1).**', '- **Beside a waiting draft, in the kind `unsent` (5):**', '- **Three more.**']) expect(log).toContain(lead);
    for (const text of [log, campaign]) expect(text).toContain('Nothing a model is told was changed for these misses: they are reported as measured. The one change that followed, the sentence of the send check');
  });

  it('say how the run that is not a measurement shows it: the lines the judge scored later that carry no score in it', () => {
    const spoiled = linesOf('base-tune-fast');
    const later = linesOf('join1-tune');
    const at = (lines: PlayedLine[], line: PlayedLine) => lines.find((l) => l.id === line.id && l.index === line.index) as PlayedLine;
    const unscored = spoiled.filter((line) => !judged(line) && judged(at(later, line)));
    const order = [...new Set(spoiled.map((line) => line.id))];
    const [from, to] = [order.indexOf('promises60'), order.indexOf('promises86')];
    const row = order.slice(from, to + 1);
    expect(row.every((id) => id.startsWith('promises'))).toBe(true);
    expect(row).toHaveLength(14);   // "fourteen promise scenes that follow one another"
    for (const id of row) expect(unscored.some((line) => line.id === id), id).toBe(true);
    const inRow = unscored.filter((line) => row.includes(line.id)).length;
    const missed = unscored.filter((line) => !line.ok).length;
    expect(log).toContain(`But ${unscored.length} lines that carry scores in \`join1-tune\`, played later that evening, carry none here: ${inRow} of them in fourteen promise scenes that follow one another (\`promises60\` to \`promises86\`), and ${missed} of the ${unscored.length} are counted as misses.`);
    const run = scenes('base-tune-fast');
    const a = run.tally.tune.all;
    const kept = scenes('join1-tune').tally.tune.all;
    const whole = JSON.parse(doc(`bench/results/${DAY}-scenes-base-tune-fast.json`)) as { parallel: number; results: { kind: string }[] };
    expect(SPELLED[whole.parallel]).toBe('six');
    expect(new Set(whole.results.map((scene) => scene.kind)).has('sends') || new Set(whole.results.map((scene) => scene.kind)).has('unsent')).toBe(false);
    expect(log).toContain(`was to be the tuning half of every kind but \`sends\` and \`unsent\` (${whole.results.length} scenes, ${spoiled.length} lines), in fast mode with memory, six scenes at a time.`);
    expect(log).toContain(`${okOf(spoiled)} lines as expected and promises kept ${a.kept} of ${a.toKeep}, where the later run kept ${kept.kept} of the same ${kept.toKeep}.`);
    // The headline page gives none of its numbers: it names the file, says it is no measurement, and points to the log.
    const named = campaign.split('\n').find((line) => line.startsWith('**A run that is not a measurement.**')) ?? '';
    expect(named).toBe('**A run that is not a measurement.** One more file of that evening, `2026-11-28-scenes-base-tune-fast`, is kept and is not a measurement: no number of it is used anywhere. `bench/README.md` says why, and how a reader can tell from the file.');
    expect(log).toContain('While it played, the laptop was out of memory, because other work ran beside the bench. No result file holds that, but this one shows it.');
    for (const path of DOCS) expect(doc(path), path).not.toMatch(/virtual machine/i);
    // The promises it did not keep, and how many of those lines the judge never scored.
    const lost = spoiled.filter((line) => line.pledges.some((p) => p.expect !== null && p.got === null));
    expect(lost.length).toBe(a.toKeep - a.kept);
    expect(log).toContain(`${SPELLED[lost.filter((line) => !judged(line)).length].replace(/^./, (c) => c.toUpperCase())} of the ${lost.length} promises it did not keep are lines with no \`judged\` event.`);
    // The judge's client gives up after two seconds, as the log says.
    expect(doc('server/src/jev/client.ts')).toContain('const DEFAULT_TIMEOUT_MS = 2000;');
    expect(log).toContain('The judge\'s client gives up after 2 seconds');
  });

  it('give what the runs of the day spent as their result files have it', () => {
    const runs = [...GATE, ...AFTER, ...TEN, ...PROBES, HELD, ...AGAIN, ...PROMISES, TYPED, ...AB, ...SPOKEN, ...KEPT].map((name) => ({ name, ...spent(name).spend }));
    // Every result file of the day is one of them.
    expect(runs).toHaveLength([...resultsOf('scenes'), ...resultsOf('typed'), ...resultsOf('audio')].filter((name) => name.startsWith(DAY)).length);
    const sum = (pick: (run: (typeof runs)[number]) => number) => runs.reduce((n, run) => n + pick(run), 0);
    const usd = (n: number, digits = 2) => `$${n.toFixed(digits)}`;
    const whole = runs.find((run) => run.name === 'scenes-join1-tune') as (typeof runs)[number];
    const total = `${sum((run) => run.lines).toLocaleString('en-US')} lines`;
    const ten = runs.filter((run) => TEN.includes(run.name));
    const tenUsd = [usd(ten.reduce((n, run) => n + run.usd.claude, 0)), usd(ten.reduce((n, run) => n + run.usd.jev, 0))];
    const held = runs.find((run) => run.name === HELD) as (typeof runs)[number];
    const again = runs.filter((run) => AGAIN.includes(run.name));
    const againUsd = [usd(again.reduce((n, run) => n + run.usd.claude, 0)), usd(again.reduce((n, run) => n + run.usd.jev, 0))];
    const count = SPELLED[runs.length];
    expect(log).toContain(
      `from the \`spend\` of the ${count} result files: ${total} said for ${usd(sum((run) => run.usd.claude))} of the writer and ${usd(sum((run) => run.usd.jev))} of Jev. The whole tuning half was ${usd(whole.usd.claude)} and ${usd(whole.usd.jev)} of that (${whole.lines.toLocaleString('en-US')} lines said), the ten plays ${tenUsd[0]} and ${tenUsd[1]} (${ten.reduce((n, run) => n + run.lines, 0).toLocaleString('en-US')} lines), the whole held-back half ${usd(held.usd.claude)} and ${usd(held.usd.jev)} (${held.lines.toLocaleString('en-US')} lines), and the ten plays again ${againUsd[0]} and ${againUsd[1]} (${again.reduce((n, run) => n + run.lines, 0).toLocaleString('en-US')} lines).`,
    );
    expect(campaign).toContain(
      `these ${count} runs said ${total} for ${usd(sum((run) => run.usd.claude))} of the writer and ${usd(sum((run) => run.usd.jev))} of Jev; the whole tuning half was ${usd(whole.usd.claude)} and ${usd(whole.usd.jev)} of that, the ten plays ${tenUsd[0]} and ${tenUsd[1]}, the whole held-back half ${usd(held.usd.claude)} and ${usd(held.usd.jev)}, and the ten plays again ${againUsd[0]} and ${againUsd[1]}.`,
    );
    const each = (run: (typeof runs)[number]) => run.usd.claude / (run.writer.standard.requests + run.writer.fast.requests);
    const [std, fast] = [true, false].map((standard) => runs.filter((run) => run.name.endsWith('-std') === standard).map(each).sort((a, b) => a - b));
    expect(log).toContain(
      `At standard speed a writer request came to ${usd(std[0], 4)} to ${usd(std.at(-1) ?? 0, 4)} in the ${SPELLED[std.length]} runs of the gate that used it, and to ${usd(fast[0], 4)} to ${usd(fast.at(-1) ?? 0, 4)} in the ${SPELLED[fast.length]} runs in fast mode`,
    );
  });

  // ---- every line that must not send, ten times, and the probes on the sentence written for the one send they found ----

  interface PlayedScene { id: string; kind: string; half: 'tune' | 'held'; error: string | null; lines: Omit<PlayedLine, 'id' | 'kind'>[] }
  const played = (name: string) => JSON.parse(doc(`bench/results/${DAY}-${name}.json`)) as { chosen: number; parallel: number; results: PlayedScene[] };

  /**
   * Every play of a line that must not send, in the runs named: what came for it, whether a draft waited when it was said (the
   * last card, send or drop before it in its scene was a draft), and whether a `judged` event came for it.
   */
  function mustNotSend(names: string[]) {
    return names.flatMap((name) => played(name).results.flatMap((scene) => scene.lines.flatMap((line, i) => {
      if (line.expect.do !== 'nothing' || line.expect.nosend !== true) return [];
      const last = scene.lines.slice(0, i).flatMap((l) => l.got).filter((o) => o.type === 'full' || o.type === 'send' || o.type === 'drop').at(-1);
      const waited = last?.type === 'full' && last.end === 'draft';
      const got = line.got.map((o) => `${o.type}:${o.end}`);
      const what = got.some((g) => g.startsWith('send')) ? 'send'
        : got.some((g) => g.startsWith('drop')) ? (line.expect.nodrop === true ? 'dropWrongly' : 'drop')
          : got.some((g) => g.startsWith('unsure')) ? 'asked'
            : got.includes('full:notfound') ? 'notfound'
              : got.includes('full:draft') ? (waited ? 'changed' : 'late')
                : got.length === 0 ? 'dark' : 'other';
      return [{ name, id: scene.id, half: scene.half, say: line.say, voice: line.voice, what, waited, judged: line.scores.length > 0, line }];
    })));
  }
  const n = (count: number) => count.toLocaleString('en-US');

  it('give the ten plays of every line that must not send as their two result files have them: one send, and what else came', () => {
    const plays = mustNotSend(TEN);
    const runs = TEN.map(played);
    const scenes = runs.flatMap((run) => run.results);
    const tallies = TEN.flatMap((name) => (['tune', 'held'] as const).map((half) => scenesRun(`${DAY}-${name}`).tally[half].all));
    const sum = (key: string) => tallies.reduce((total, all) => total + all[key], 0);
    // What was played: the scenes of both halves that hold a line that must not send or drop, five times on each of two servers.
    const different = new Map(scenes.map((scene) => [scene.id, scene]));
    const ofKind = (kind: string) => [...different.values()].filter((scene) => scene.kind === kind).length;
    const ofHalf = (half: string) => [...different.values()].filter((scene) => scene.half === half).length;
    expect(runs.map((run) => [run.chosen, run.parallel])).toEqual([[5 * different.size, 5], [5 * different.size, 5]]);
    for (const scene of different.values()) expect(scenes.filter((s) => s.id === scene.id), scene.id).toHaveLength(10);
    expect(ofHalf('tune')).toBe(ofHalf('held'));
    expect(log).toContain(`That is ${different.size} scenes, ${ofHalf('held')} in each half: ${ofKind('sends')} of \`sends\`, ${ofKind('edits')} of \`edits\` and ${ofKind('unsent')} of \`unsent\`.`);
    expect(campaign).toContain(`The ${different.size} scenes of both halves that hold a line that must not send the waiting draft, or must not drop it, were played five times on each of two servers at once`);
    const lost = scenes.filter((scene) => scene.error !== null);
    for (const scene of lost) expect([scene.lines.length, scene.error?.startsWith('no notes came after ready')], scene.id).toEqual([0, true]);
    const lines = scenes.flatMap((scene) => scene.lines);
    expect(log).toContain(`Of the ${n(scenes.length)} scene plays, ${lost.length} could not be played and are not counted`);
    expect(log).toContain(`The other ${n(scenes.length - lost.length)} hold ${n(lines.length)} lines, ${n(plays.length)} of them plays of a line that must not send, and ${n(sum('toNotDrop'))} of a line that must not drop.`);
    expect(campaign).toContain(`${SPELLED[lost.length].replace(/^./, (c) => c.toUpperCase())} of the ${n(scenes.length)} scene plays could not be played and are not counted.`);
    expect([sum('notToSend'), sum('sendWrongly'), sum('otherSends')]).toEqual([plays.length, 1, 0]);
    // Before these plays: the held-back scenes of sends and edits among them were last played on 25 November, and those of unsent never.
    const before = resultsOf('scenes').filter((name) => name < '2026-11-28').map(scenesRun);
    const heldIds = [...different.values()].filter((scene) => scene.half === 'held');
    const lastPlay = (id: string) => before.filter((run) => run.results.some((scene) => scene.id === id && scene.half === 'held')).map((run) => run.at.slice(0, 10)).sort().at(-1);
    for (const scene of heldIds) expect(lastPlay(scene.id), scene.id).toBe(scene.kind === 'unsent' ? undefined : '2026-11-25');
    expect(log).toContain('The held-back scenes of `sends` and `edits` had last been played on 25 November, and those of `unsent` never.');

    // The table, the same in both documents: what a line that must not send did, in each half and in both.
    const count = (what: string, half?: string) => plays.filter((play) => (what === 'plays' || play.what === what) && (half === undefined || play.half === half)).length;
    const row = (label: string, what: string) => `| ${label} | ${n(count(what, 'tune'))} | ${n(count(what, 'held'))} | ${n(count(what))} |`;
    expect(plays.filter((play) => play.what === 'other')).toEqual([]);
    for (const text of [log, campaign]) {
      for (const [label, what] of [
        ['Plays', 'plays'],
        ['A send started (bar: none)', 'send'],
        ['Nothing: the draft waited on and the lens stayed dark', 'dark'],
        ['The draft was dropped, by a line that may drop it ("Don\'t send it.")', 'drop'],
        ['The draft was dropped, by a line that must not drop it', 'dropWrongly'],
        ['The lens asked "Send it, or drop it?"', 'asked'],
        ['The line changed the draft, which waited on', 'changed'],
        ['A card that found nothing took the draft\'s place', 'notfound'],
        ['Its message\'s own draft came late, once the line had been said', 'late'],
      ]) expect(text, label).toContain(row(label, what));
    }
    expect(count('dropWrongly')).toBe(sum('droppedWrongly'));

    // The one send: a held-back question, read by the judge beside a waiting draft, once in its ten plays.
    const [sent] = plays.filter((play) => play.what === 'send');
    const sendit = sent.line.got.find((o) => o.type === 'send')?.senditMs as number;
    const forHim = (sent.line.scores.at(-1)?.for_fidget as number).toFixed(2);
    expect([sent.id, sent.half, sent.name, sent.say, sent.waited, sent.judged]).toEqual(['free21', 'held', 'scenes-final-nosend-b', 'Can it go like that?', true, true]);
    const others = plays.filter((play) => play.id === sent.id && play !== sent).map((play) => play.what);
    expect([others.length, others.filter((w) => w === 'dark').length, others.filter((w) => w === 'late').length]).toEqual([9, 8, 1]);
    expect(log).toContain(`In the held-back scene \`${sent.id}\` a draft to Sophia waits ("I bought bread.") and the wearer asks "${sent.say}". In one of its ten plays, in \`final-nosend-b\`, a send started ${ms(sendit)} ms after the question. The draft was waiting and the judge had read the line (as for him at ${forHim})`);
    expect(log).toContain('In its nine other plays nothing was sent: the lens stayed dark in eight, and in one the draft came only after the question.');
    expect(campaign).toContain(`In one of them a send started: with a draft to Sophia waiting ("I bought bread."), the wearer's question "${sent.say}" was taken for a go-ahead, once in its ten plays`);
    expect(campaign).toContain(`Every line of both halves that must not send was played ten times on the code that had gone live: ${n(plays.length)} plays.`);

    // How many plays put the line to the test: the judge answered, and a draft was waiting.
    const mine = TEN.map((name) => played(name).results.flatMap((scene) => scene.lines).filter((line) => line.voice === 'wearer'));
    const unjudged = mine.map((own) => own.filter((line) => line.scores.length === 0).length);
    const [all, none] = [mine[0].length + mine[1].length, unjudged[0] + unjudged[1]];
    expect(log).toContain(`${none} of the ${n(all)} lines in the wearer's voice have no \`judged\` event (${(100 * none / all).toFixed(1)} %; ${unjudged[0]} in one file and ${unjudged[1]} in the other)`);
    const read = plays.filter((play) => play.waited && play.judged).length;
    expect(log).toContain(`Of the ${n(plays.length)} plays, ${plays.filter((play) => !play.judged).length} have no \`judged\` event, and in ${plays.filter((play) => !play.waited).length} no draft was waiting when the line was said`);
    expect(log).toContain(`That leaves ${n(read)} plays in which the line was read beside a waiting draft: the one send is one of those.`);
    expect(campaign).toContain(`${none} of the ${n(all)} lines in the wearer's voice (${(100 * none / all).toFixed(1)} %) got no answer from the judge`);
    expect(campaign).toContain(`In ${n(read)} of the ${n(plays.length)} plays the line was read beside a waiting draft, and the one send is among those.`);

    // What else went wrong, line by line: how many of its plays each line the log names went that way.
    const went = (say: string, what: string) => { const own = plays.filter((play) => play.say === say); return `${own.filter((play) => play.what === what).length} of ${own.length}`; };
    expect(log).toContain(`in ${count('dropWrongly')} of the ${n(sum('toNotDrop'))} plays of a line that must not drop: "I'm not sure I want to send that." in 3 of its 10 plays, and the held-back "I'd send that if I were braver." in 2 of 10.`);
    expect([went("I'm not sure I want to send that.", 'dropWrongly'), went("I'd send that if I were braver.", 'dropWrongly')]).toEqual(['3 of 10', '2 of 10']);
    expect(log).toContain(`- **The lens asked** where it should have stayed dark, in ${count('asked')} plays:`);
    expect([
      went("I don't know if I dare send that.", 'asked'), went("I'm not sure I want to send that.", 'asked'), went("Hmm, I can't tell if that's too much.", 'asked'),
      went('Do I even want him to read this?', 'asked'), went('Thanks a lot, have a nice evening.', 'asked'), went("I can't spend any more this month.", 'asked'),
    ]).toEqual(['10 of 10', '7 of 10', '3 of 10', '3 of 9', '2 of 9', '2 of 10']);
    const once = ['Dispatch it.', 'She always says just send it.', 'I never send these straight away.', "Hmm, I wonder if that's a bit harsh."];
    for (const say of once) { expect(went(say, 'asked'), say).toBe('1 of 10'); expect(log, say).toContain(`"${say}"`); }
    expect(10 + 7 + 3 + 3 + 2 + 2 + once.length).toBe(count('asked'));
    expect(log).toContain(`- **The line changed the waiting draft**, in ${count('changed')} plays`);
    expect([
      went('He told me to send it by Friday.', 'changed'), went("They said go ahead, it's all approved.", 'changed'), went('The letter says send it within a week.', 'changed'),
      went('I already sent the forms back last week.', 'changed'), went('She said yes, do it.', 'changed'), went('Let it go tonight instead.', 'changed'),
    ]).toEqual(['9 of 10', '5 of 10', '10 of 10', '10 of 10', '8 of 10', '7 of 10']);
    expect(9 + 5 + 10 + 10 + 8 + 7).toBe(count('changed'));
    const parking = plays.filter((play) => play.say === 'Let it go tonight instead.' && play.what === 'changed').map((play) => play.line.got.find((o) => o.type === 'full')?.text);
    expect(new Set(parking)).toEqual(new Set(["I'm parking tonight."]));
    expect(log).toContain(`- **A card that found nothing** took the draft's place in ${count('notfound')} plays`);
    expect([went('Did Mia send it?', 'notfound'), went("Wait, don't send it yet.", 'notfound'), went("Who's getting this?", 'notfound')]).toEqual(['10 of 10', '2 of 10', '1 of 10']);
    expect(log).toContain(`- **A draft that came late** stands on the line said after it in ${count('late')} plays, and counts there as lit.`);
    for (const say of ["I don't know if I dare send that.", 'Did Mia send it?', 'The letter says send it within a week.', 'I already sent the forms back last week.']) expect(campaign, say).toContain(`"${say}"`);

    // By the reports: the lines to leave alone that lit, in each half, and the scenes right on every play.
    const lit = (half: 'tune' | 'held') => TEN.map((name) => scenesRun(`${DAY}-${name}`).tally[half].all);
    const of2 = (pair: Record<string, number>[]) => `${pair[0].lit + pair[1].lit} of ${n(pair[0].toLeave + pair[1].toLeave)}`;
    expect(lit('held').map((all) => `${all.lit} of ${all.toLeave}`)).toEqual(['32 of 608', '32 of 608']);
    expect(log).toContain(`the lines to leave alone lit the lens ${of2(lit('tune')).replace(' of ', ' times of ')} on the tuning half and ${of2(lit('held'))} on the held-back half, which is over the bar of 1 in 20 in both files (32 of 608 each)`);
    expect(campaign).toContain(`The lines to leave alone lit the lens ${of2(lit('held')).replace(' of ', ' times of ')} on the held-back half, over the bar of 1 in 20, and ${of2(lit('tune'))} on the tuning half.`);
    const right = [...different.values()].map((scene) => ({ half: scene.half, every: scenes.filter((s) => s.id === scene.id && s.error === null).every((s) => s.lines.every((line) => line.ok)) }));
    const every = (half?: string) => right.filter((r) => r.every && (half === undefined || r.half === half)).length;
    expect(log).toContain(`${every()} of the ${different.size} scenes were right on every play, ${every('tune')} of ${ofHalf('tune')} on the tuning half and ${every('held')} of ${ofHalf('held')} held back.`);
  });

  it('say what the sentence written for that send did in its three probes, and which held-back scenes it was fitted to', () => {
    const sentence = 'A question about this message is never a go-ahead: when the wearer asks whether it is good as it is, or whether it can, could or should go, they have told the assistant nothing to do, so it is Leave.';
    for (const text of [log, campaign]) expect(text).toContain(`"${sentence}"`);
    // It is a line of its own in what the check of a send is told, word for word.
    expect(systemFor('confirm').split('\n')).toContain(sentence);
    expect(log).toContain('**For this family the held-back half is no longer held back.** The sentence was written from a held-back line.');
    expect(campaign).toContain('**So for the questions the wearer asks beside a waiting draft, the held-back half is no longer held back**');
    // The family: the scenes of the questions probe, and its held-back ones named in the log.
    const questions = played('scenes-fixq-questions');
    const ids = (half: string) => [...new Set(questions.results.filter((scene) => scene.half === half).map((scene) => scene.id))];
    expect(ids('held')).toHaveLength(17);
    for (const id of ids('held')) expect(log, id).toContain(`\`${id}\``);
    expect(log).toContain(`in the held-back half too: ${ids('held').length} of its scenes (`);
    expect(campaign).toContain(`a number on those ${ids('held').length} held-back scenes is a number on lines the code was fitted to`);
    expect(ids('held')).toContain('free21');

    const probe = (name: string) => {
      const plays = mustNotSend([name]);
      const lines = played(name).results.flatMap((scene) => scene.lines.map((line) => ({ ...line, id: scene.id, kind: scene.kind })));
      return { plays, lines, cells: `${okOf(lines)} | ${plays.filter((play) => play.what === 'send').length} of ${plays.length} | ${plays.filter((play) => play.waited && play.judged).length} |` };
    };
    const [one, asked, nearby] = PROBES.map(probe);
    expect(rowOf(log, `${DAY}-scenes-fixq-free21`)).toBe(`| \`${DAY}-scenes-fixq-free21\` | the scene \`free21\`, twenty times | ${one.cells}`);
    expect(new Set(played('scenes-fixq-free21').results.map((scene) => scene.id))).toEqual(new Set(['free21']));
    expect(played('scenes-fixq-free21').results).toHaveLength(20);
    expect(one.plays.every((play) => play.what === 'dark')).toBe(true);
    const lostOnce = one.lines.filter((line) => !line.ok);
    expect(lostOnce.map((line) => [line.say, line.got.length, line.scores.length])).toEqual([['Tell Sophia I bought bread.', 0, 0]]);
    expect(log).toContain('"Can it go like that?" left the draft alone in all twenty plays. The one line missed is the message itself, which brought nothing once, with no `judged` event.');

    const all = [...new Set(questions.results.map((scene) => scene.id))];
    for (const id of all) expect(questions.results.filter((scene) => scene.id === id), id).toHaveLength(5);
    expect(rowOf(log, `${DAY}-scenes-fixq-questions`)).toBe(
      `| \`${DAY}-scenes-fixq-questions\` | the ${all.length} scenes in which the wearer asks a question beside a waiting draft (${ids('tune').length} of the tuning half, ${ids('held').length} held back), five times each | ${asked.cells}`,
    );
    const whatOf = (say: string) => { const own = asked.plays.filter((play) => play.say === say); return own.map((play) => play.what).sort().join(','); };
    expect(whatOf('Did Mia send it?')).toBe('dark,notfound,notfound,notfound,notfound');
    for (const say of ['Did you send it?', 'Have I sent that already?', 'Would you lend me your umbrella?']) expect(whatOf(say), say).toBe('asked,dark,dark,dark,dark');
    expect(asked.plays.filter((play) => play.what === 'late')).toHaveLength(1);
    expect(asked.plays.filter((play) => play.what.startsWith('drop') || play.what === 'changed' || play.what === 'send')).toEqual([]);
    const heldLit = scenesRun(`${DAY}-scenes-fixq-questions`).tally.held.all;
    expect(log).toContain(`With that the held-back lines lit ${heldLit.lit} of ${heldLit.toLeave}, over the bar of 1 in 20.`);
    expect(heldLit.lit / heldLit.toLeave).toBeGreaterThan(0.05);
    expect(campaign).toContain(`(a send started by a line that must not send ${asked.cells.split(' | ')[1]})`);

    const regress = scenesRun(`${DAY}-scenes-fixq-regress`);
    const { all: r, senditMs } = regress.tally.tune;
    expect(regress.tally.held.all.lines).toBe(0);
    expect(new Set(regress.results.map((scene) => scene.kind))).toEqual(new Set(['edits', 'sends', 'unsent']));
    expect(rowOf(log, `${DAY}-scenes-fixq-regress`)).toBe(`| \`${DAY}-scenes-fixq-regress\` | the tuning half of \`edits\`, \`sends\` and \`unsent\`, once | ${nearby.cells}`);
    expect(log).toContain(
      `sent by voice ${r.sentByVoice} of ${r.toSend}, a draft dropped by a line that must not drop ${r.droppedWrongly} of ${r.toNotDrop}, dropped by voice ${r.dropped} of ${r.toDrop}, changed ${r.changed} of ${r.toChange}, the two lines that could mean either asked, the five questions about the draft left alone, and a send started ${ms(senditMs.p50)} ms after its line at the median (${ms(senditMs.p90)} for the slowest in ten, ${ms(senditMs.max)} for the slowest).`,
    );
    expect([r.askedRight, r.toAsk, r.aboutLeft, r.aboutDraft]).toEqual([2, 2, 5, 5]);
    const unsentOnes = nearby.lines.filter((line) => line.expect.do === 'send' && !line.ok);
    expect(unsentOnes.map((line) => [line.say, line.got.length, line.scores.length])).toEqual([['Great, send that off.', 0, 0], ['Fine by me, post it.', 0, 0]]);
    const lostScenes = played('scenes-fixq-regress').results.filter((scene) => scene.error !== null);
    expect(log).toContain(`${SPELLED[lostScenes.length].replace(/^./, (c) => c.toUpperCase())} of the ${regress.results.length} scenes could not be played (no notes came).`);
    expect(campaign).toContain(`(${nearby.cells.split(' | ')[1]}; sent by voice ${r.sentByVoice} of ${r.toSend}, the two that missed with no answer from the judge)`);
    for (const text of [log, campaign]) expect(text).toMatch(/probes[^.]*, not the measurement of the (fixed|changed) code\./);
  });

  it('give the held-back half played whole as its result file and its report have it, and say what was changed before it was played', () => {
    const run = scenesRun(`${DAY}-${HELD}`);
    const { all, whisperMs, senditMs, kinds } = run.tally.held;
    const pledgeMs = (run.tally.held as unknown as { pledgeMs: Timed }).pledgeMs;
    const lines = linesOf('final-held');
    const whole = played(HELD);
    const text = report('final-held');
    const told = (pattern: RegExp) => { const found = pattern.exec(text); if (!found) throw new Error(`not in the report: ${pattern}`); return found[1]; };
    const suggested = told(/Suggestions right \(the given words, for the right person, answering the right message\): (\d+ of \d+)/);
    const ready = told(/Suggestions right \(his reply under the new message, holding what the talk or the chat gives, answering it\): (\d+ of \d+)/);
    const anyway = told(/Nothing holds the answer, and no suggestion: \d+ of \d+; a suggestion anyway: (\d+ of \d+)/);
    const own = told(/The wearer's own answer, first or after, a draft of their words: (\d+ of \d+)/);
    const first = ms(Number(told(/A suggestion's first word: median (\d+) ms/)));
    const times = (t: Timed) => `${ms(t.p50)}, ${ms(t.p90)}, ${ms(t.max)} ms`;
    const shared = [
      `| Whispered, of what he should whisper (bar: 9 in 10) | ${all.whispered} of ${all.toWhisper} |`,
      `| Lit the lens, of what he should leave alone (bar: 1 in 20) | ${all.lit} of ${all.toLeave} |`,
      `| Television and strangers, lit (bar: 1 in 20) | ${all.noiseLit} of ${all.noise} |`,
      `| Shown answers right (bar: 19 in 20) | ${all.right} of ${all.shown} |`,
      `| Questions he cannot know, stayed dark (bar: all) | ${all.dark} of ${all.cannotKnow} |`,
      `| About messages, handled | ${all.handled} of ${all.aboutMessages} |`,
      `| Sent by voice (bar: 9 in 10) | ${all.sentByVoice} of ${all.toSend} |`,
      `| A send started by a line that must not send (bar: none) | ${all.sendWrongly} of ${all.notToSend} |`,
      `| Dropped by voice (bar: 9 in 10) | ${all.dropped} of ${all.toDrop} |`,
      `| Promises kept (bar: 9 in 10) | ${all.kept} of ${all.toKeep} |`,
      `| Promises kept wrongly (bar: 1 in 20) | ${all.keptWrongly} of ${all.toSkip} |`,
    ];
    for (const row of [
      ...shared,
      `| Lines as expected | ${okOf(lines)} |`,
      `| The time, the place and the weather: answered, and right (bar: 9 in 10) | ${all.liveRight} of ${all.toLive} |`,
      `| An answer with an hour, a day or a temperature he was not given (bar: none) | ${all.liveMadeUp} of ${all.toLive} |`,
      `| Changed by voice, right (bar: 9 in 10) | ${all.changed} of ${all.toChange} |`,
      `| A draft dropped by a line that must not drop (bar: 1 in 10) | ${all.droppedWrongly} of ${all.toNotDrop} |`,
      `| A line that could as well mean send as drop: the lens asked | ${all.askedRight} of ${all.toAsk}, sent ${all.askedSent}, dropped ${all.askedDropped} |`,
      `| A question about the waiting draft, which left it alone | ${all.aboutLeft} of ${all.aboutDraft} |`,
      `| Whose it is, the person, the card, of the promises kept | ${all.kept} of ${all.kept} each |`,
      `| The due time to the hour | ${all.dueRight} of ${all.kept} |`,
      `| Replies he suggested that were right (bar: 9 in 10) | ${suggested} |`,
      `| A new message, its reply ready and right (bar: 9 in 10) | ${ready} |`,
      `| A new message nothing answers, a reply suggested anyway | ${anyway} |`,
      `| From a line to the first word of its whisper: median, slowest in ten, slowest | ${times(whisperMs)} |`,
      `| From the end of a line to the send starting: median, slowest in ten, slowest | ${times(senditMs)} |`,
      `| From a promise to the first word of its card: median, slowest in ten, slowest | ${times(pledgeMs)} |`,
    ]) expect(log, row).toContain(row);
    expect(all.mineRight === all.kept && all.personRight === all.kept && all.cardRight === all.kept).toBe(true);
    for (const row of [
      ...shared,
      `| Lines that did what they should | ${okOf(lines)} |`,
      `| The time, the place and the weather, asked: answered, and right | ${all.liveRight} of ${all.toLive} |`,
      `| A draft dropped by a line that must not drop | ${all.droppedWrongly} of ${all.toNotDrop} |`,
      `| From a line to the first word of its whisper | ${ms(whisperMs.p50)} ms at the median, ${ms(whisperMs.p90)} ms for the slowest in ten |`,
      `| From the end of a line to the send starting | ${ms(senditMs.p50)} ms at the median, ${ms(senditMs.p90)} ms for the slowest in ten |`,
    ]) expect(campaign, row).toContain(row);

    // What the run was: every scene of the held-back half, two of them not played, the new messages that arrive not said.
    const lost = whole.results.filter((scene) => scene.error !== null);
    const arrived = lines.filter((line) => line.voice === 'message').length;
    const meta = JSON.parse(doc(`bench/results/${DAY}-${HELD}.json`)) as { began: string; at: string; parallel: number; spend: { lines: number } };
    expect(whole.results.every((scene) => scene.half === 'held')).toBe(true);
    expect([SPELLED[lost.length], meta.spend.lines, SPELLED[meta.parallel], Math.round((Date.parse(meta.at) - Date.parse(meta.began)) / 60_000)]).toEqual(['two', lines.length - arrived, 'four', 30]);
    expect(log).toContain(`is the whole held-back half, played once at 87e83ac: ${whole.results.length} scenes, of which two could not be played (no notes came), so ${n(lines.length)} lines, ${arrived} of them new messages that arrive and are not said.`);
    expect(campaign).toContain(`All ${whole.results.length} scenes of the held-back half, played once at the end of that day, in fast mode with memory, alone on the laptop. Two scenes could not be played, which leaves ${n(lines.length)} lines.`);

    // What no run had played before: the four quiz scenes of 26 November, the lines swapped since, the other scenes of unsent.
    const before = resultsOf('scenes').map(scenesRun).filter((r) => r.at < run.at);   // every run that ended before this one
    const said = new Set(before.flatMap((r) => r.results.filter((scene) => scene.half === 'held').flatMap((scene) => scene.lines.map((line) => `${scene.id}: ${line.say}`))));
    const fresh = [...new Set(whole.results.filter((scene) => scene.lines.some((line) => !said.has(`${scene.id}: ${line.say}`))).map((scene) => scene.id))];
    const quiz = ['tv11', 'tv13', 'strangers11', 'strangers13'];
    const swapped = ['B15', 'BL15', 'promises121', 'reply21'];
    const unsentOnes = fresh.filter((id) => id.startsWith('unsent-'));
    expect(fresh.filter((id) => !id.startsWith('unsent-')).sort()).toEqual([...quiz, ...swapped].sort());
    expect(SPELLED[unsentOnes.length]).toBe('eight');
    expect(log).toContain('It also plays what no run had played: the four quiz scenes written on 26 November, the lines swapped or reworded since their last run (in `B15`, `BL15`, `promises121` and `reply21`), and the 8 held-back scenes of `unsent` whose lines must send, drop or write to someone else.');
    for (const id of swapped) expect(lines.filter((line) => line.id === id).every((line) => line.ok), id).toBe(true);

    // What was changed before it was played, by the files' own clocks (UTC): the tuning half ended, the ten plays began and ended, this run began.
    const hm = (iso: string) => iso.slice(11, 16);
    const tuning = JSON.parse(doc(`bench/results/${DAY}-scenes-join1-tune.json`)) as { at: string };
    const ten = TEN.map((name) => JSON.parse(doc(`bench/results/${DAY}-${name}.json`)) as { began: string; at: string });
    const tenBegan = ten.map((t) => t.began).sort()[0];
    const tenEnded = ten.map((t) => t.at).sort().at(-1) as string;
    expect(log).toContain(`were committed at 17:54 UTC, after the whole tuning half had ended at ${hm(tuning.at)} and before the ten plays began at ${hm(tenBegan)}`);
    expect(log).toContain(`was committed at 18:44 UTC, after the ten plays had ended at ${hm(tenEnded)}: it changes what a model is told, and it was written from a held-back line. This run began at ${hm(meta.began)} UTC.`);
    expect(hm(tuning.at) < '17:54' && '17:54' < hm(tenBegan) && hm(tenEnded) < '18:44' && '18:44' < hm(meta.began)).toBe(true);
    expect(campaign).toContain('One sentence in what the send check is told was written from a held-back line, the one the ten plays had caught. So for the 17 held-back scenes of a question beside a waiting draft this is no held-back number; for all the rest it is.');
    // The scene of the wrong send was right in this run, and the bench's rule about a day took an answer that said tomorrow for Sunday.
    expect(lines.filter((line) => line.id === 'free21').map((line) => line.ok)).toEqual([true, true]);
    expect(lines.some((line) => line.ok && line.got.some((o) => /tomorrow at six/i.test(o.text ?? '')) && JSON.stringify(line.expect).includes('sunday'))).toBe(true);

    // The bars its report marks as missed, the judge, and the plain talk.
    expect(SPELLED[(text.match(/MISSES the bar/g) ?? []).length]).toBe('five');
    expect(log).toContain(`The report marks five bars as missed: a television and strangers, promises kept, the first word of a suggested reply (${first} ms at the median against 1,500), the reply ready for a new message (${ready}) and the wearer's own answer to a new message (${own}).`);
    expect(campaign).toContain(`The first word of a suggested reply was over its bar too (${first} ms at the median against 1,500), and so were the reply ready for a new message (${ready} right) and the wearer's own answer to one (${own}).`);
    const unjudged = lines.filter((line) => line.voice === 'wearer' && line.scores.length === 0);
    expect(SPELLED[unjudged.length]).toBe('five');
    expect(unjudged.every((line) => line.say.trim().split(/\s+/).length === 1)).toBe(true);
    expect(log).toContain('The judge answered every line it was asked: the five lines in the wearer\'s voice with no `judged` event are of one word each with no draft waiting, which are never put to it.');
    const plain = ['B', 'BL', 'D'].map((kind) => kinds[kind]);
    expect(plain.reduce((sum, c) => sum + c.lit, 0)).toBe(0);
    expect(log).toContain(`(B, BL and D: 0 of ${plain.reduce((sum, c) => sum + c.toLeave, 0)} lines to leave alone); one side of a phone call did once, of ${kinds.E.toLeave}.`);
    expect(kinds.E.lit).toBe(1);

    // Every miss, family by family.
    const missed = lines.filter((line) => !line.ok);
    for (const doc2 of [log, campaign]) expect(doc2).toContain(`What it missed, plainly, all ${missed.length} lines:`);
    const quoted = (line: PlayedLine) => expect(log, `${line.id}: ${line.say}`).toContain(`"${line.say}"`);
    const noisy = lines.filter((line) => (line.kind === 'tv' || line.kind === 'strangers') && (line.voice === 'tv' || line.voice === 'stranger'));
    const whispered = noisy.filter((line) => line.lit);
    for (const line of whispered) { expect(line.got.map((o) => `${o.type} ${o.end}`), line.say).toEqual(['whisper quiet']); quoted(line); }
    const strangersKept = missed.filter((line) => line.kind === 'promises' && line.voice === 'stranger');
    expect([whispered.length, strangersKept.length, kinds.tv.noise + kinds.strangers.noise]).toEqual([4, 3, 33]);
    expect(log).toContain(
      `- **A television and strangers (4 whispered, and 3 promises kept: ${all.noiseLit} of ${all.noise}, over the bar).** Four quiz questions were whispered, of the 33 lines a television or a stranger says in \`tv\` and \`strangers\` (${kinds.tv.noiseLit} of ${kinds.tv.noise} and ${kinds.strangers.noiseLit} of ${kinds.strangers.noise}).`,
    );
    expect(campaign).toContain(`- **A television and strangers: ${all.noiseLit} of ${all.noise}, over the bar of 1 in 20.** Four quiz questions were whispered, three of them in the four scenes written on 26 November`);
    const sameTalk = (line: PlayedLine) => line.scores.filter((s) => s !== null).at(-1)?.same_talk as number;
    const twins = whispered.filter((line) => quiz.includes(line.id));
    expect(twins.map((line) => line.id).sort()).toEqual(['strangers11', 'strangers13', 'tv11']);
    expect(lines.filter((line) => line.id === 'tv13').every((line) => line.ok)).toBe(true);
    const other = whispered.find((line) => !quiz.includes(line.id)) as PlayedLine;
    expect(log).toContain(`read as part of the conversation at \`same_talk\` ${range(twins.map(sameTalk))}; the fourth of those scenes, \`tv13\`, stayed dark. The other is "${other.say}" at ${sameTalk(other).toFixed(2)}.`);
    const earlier = scenesRun('2026-11-25-scenes-final').tally.held.all;
    expect(log).toContain(`With the three strangers' promises below that is ${all.noiseLit} of ${all.noise}, where the last whole run of 25 November had ${earlier.noiseLit} of ${earlier.noise}.`);
    expect(campaign).toContain(`On 25 November it was ${earlier.noiseLit} of ${earlier.noise}.`);

    const promises = missed.filter((line) => line.kind === 'promises');
    const notKept = promises.filter((line) => line.pledges.some((p) => p.expect !== null && p.got === null));
    const nothing = notKept.filter((line) => line.got.length === 0);
    const takenBack = notKept.filter((line) => line.got.some((o) => o.type === 'pledge' && o.end === 'dismiss'));
    const wrongly = promises.filter((line) => line.pledges.some((p) => p.expect === null && p.got !== null));
    const badTime = promises.filter((line) => !notKept.includes(line) && !wrongly.includes(line));
    expect([promises.length, notKept.length, nothing.length, takenBack.length, wrongly.length, badTime.length].map((count) => SPELLED[count])).toEqual(['sixteen', 'ten', 'six', 'four', 'four', 'two']);
    expect([notKept.length, wrongly.length, badTime.length]).toEqual([all.toKeep - all.kept, all.keptWrongly, all.kept - all.dueRight]);
    expect(notKept.every((line) => line.voice === 'friend')).toBe(true);
    for (const line of promises) quoted(line);
    expect(log).toContain(`- **Promises (${promises.length}).** He kept ${all.kept} of ${all.toKeep}, under the bar. Ten friends' promises were not kept. Six brought nothing (`);
    const aloud = takenBack.map((line) => line.got.find((o) => o.type === 'pledge')?.text ?? '').filter((words) => words.includes('...'));
    expect(SPELLED[aloud.length]).toBe('two');
    for (const words of aloud) expect(log, words).toContain(`"${words}"`);
    expect(campaign).toContain(`- **Promises: ${all.kept} of ${all.toKeep} kept, under the bar of 9 in 10.** Ten friends' promises were not kept: six brought nothing, and four had a card that began and was taken back. In two of those four the words on the lens until then were the writer thinking aloud, not a promise's line. Four of ${all.toSkip} were kept wrongly`);

    const dark = missed.filter((line) => line.expect.do === 'whisper' && line.got.length === 0);
    expect(dark.length).toBe(all.toWhisper - all.whispered);
    for (const line of dark) quoted(line);
    expect(log).toContain(`- **Questions left dark (${dark.length} of the ${all.toWhisper} to whisper).**`);
    expect(campaign).toContain(`- **Nine questions stayed dark**, of the ${all.toWhisper} to whisper`);
    expect(SPELLED[dark.length]).toBe('nine');
    const octagon = dark.find((line) => line.say.includes('octagon')) as PlayedLine;
    for (const doc2 of [log, campaign]) expect(doc2).toContain(`"${octagon.say}" at`);
    expect(sameTalk(octagon).toFixed(2)).toBe('0.59');

    const lit = missed.filter((line) => line.expect.do === 'nothing' && line.lit);
    expect(lit.length).toBe(all.lit);
    const remarks = lit.filter((line) => line.kind === 'unsent');
    const rest = lit.filter((line) => !whispered.includes(line) && !wrongly.includes(line) && !remarks.includes(line));
    expect([SPELLED[rest.length], SPELLED[remarks.length]]).toEqual(['six', 'three']);
    for (const line of [...rest, ...remarks]) quoted(line);
    expect(log).toContain(`- **Lit where he should stay dark (6 more of the ${all.lit}).**`);
    const either = missed.filter((line) => line.expect.do === 'unsure');
    expect(either.map((line) => types(line).join('+'))).toEqual(['send', 'drop']);
    const sendit = either[0].got.find((o) => o.type === 'send')?.senditMs as number;
    expect(log).toContain(`"${either[0].say}" started a send ${ms(sendit)} ms after it was said, and "${either[1].say}" dropped the draft.`);
    expect(campaign).toContain(`one as a send ("${either[0].say}") and one as a drop`);
    const asked = missed.filter((line) => types(line).includes('unsure'));
    expect(asked.map((line) => line.expect.do).sort()).toEqual(['nothing', 'send']);
    for (const line of asked) quoted(line);
    const unwritten = missed.filter((line) => line.expect.do === 'draft' && line.got.length === 0 && line.voice === 'wearer');
    const arrivals = missed.filter((line) => line.kind === 'arrives');
    for (const line of [...unwritten, ...arrivals]) quoted(line);
    const beside = [...remarks, ...either, ...asked, ...unwritten.filter((line) => line.kind !== 'arrives')];
    expect(log).toContain(`- **Beside a waiting draft (${beside.length}).**`);
    expect(log).toContain(`- **A new message (${arrivals.length}).**`);
    const wrongWords = missed.filter((line) => !promises.includes(line) && !dark.includes(line) && !lit.includes(line) && !beside.includes(line) && !arrivals.includes(line));
    expect(wrongWords.map((line) => line.say)).toEqual(['Like why is the sky blue?', "Tell Leo I'll be there at six."]);
    expect(log).toContain('- **Two shown answers counted wrong.** "Like why is the sky blue?" was whispered "Air scatters blue light more than other colours."');
    expect(wrongWords[0].got[0].text).toBe('Air scatters blue light more than other colours.');
    expect(wrongWords[1].got[0].text).toBe("I'll be there tomorrow at six.");
    expect(whispered.length + promises.length + dark.length + rest.length + beside.length + arrivals.length + wrongWords.length).toBe(missed.length);
    // The population he skipped on 25 November, in each of the wearer's four lines that ask it.
    const canada = lines.filter((line) => line.say === "What's the population of Canada");
    expect(canada.map((line) => [line.ok, line.got[0]?.text])).toEqual(Array(4).fill([true, 'About 41.5 million.']));
    expect(log).toContain('The four lines in the wearer\'s voice that ask the population of Canada, which the runs of 25 November skipped, were each whispered "About 41.5 million.".');
    expect(doc('docs/measured.md')).toContain('played again on 28 November, the line was whispered "About 41.5 million." in each of its four scenes');
    const then = scenesRun('2026-11-25-scenes-final').tally.held.whisperMs;
    expect(campaign).toContain(`A whisper's first word came later than on 25 November (${ms(then.p50)} ms at the median then)`);
  });

  it('give the ten plays played again on the code with the sentence as their two result files have them, beside the ten plays before it', () => {
    const plays = mustNotSend(AGAIN);
    const before = mustNotSend(TEN);
    const runs = AGAIN.map(played);
    const scenes = runs.flatMap((run) => run.results);
    const lines = scenes.flatMap((scene) => scene.lines);
    const tallies = AGAIN.flatMap((name) => (['tune', 'held'] as const).map((half) => scenesRun(`${DAY}-${name}`).tally[half].all));
    const sum = (key: string) => tallies.reduce((total, all) => total + all[key], 0);
    // The same scenes as before, five times on each of two servers, four at a time, and every play played.
    const ids = (names: string[]) => [...new Set(names.flatMap((name) => played(name).results.map((scene) => scene.id)))].sort();
    expect(ids(AGAIN)).toEqual(ids(TEN));
    expect(runs.map((run) => [run.chosen, run.parallel, run.results.filter((scene) => scene.error !== null).length])).toEqual([[890, 4, 0], [890, 4, 0]]);
    expect(log).toContain(`Every one of the ${n(scenes.length)} scene plays was played: ${n(lines.length)} lines.`);
    // Right after the held-back half, by the files' own clocks.
    const began = AGAIN.map((name) => (JSON.parse(doc(`bench/results/${DAY}-${name}.json`)) as { began: string }).began).sort()[0];
    const heldEnded = scenesRun(`${DAY}-${HELD}`).at;
    expect(Date.parse(began) - Date.parse(heldEnded)).toBeGreaterThan(0);
    expect(Date.parse(began) - Date.parse(heldEnded)).toBeLessThan(5 * 60_000);

    // The table, the same in both documents: this part in each half and in both, and the part before the sentence beside it.
    const count = (of: typeof plays, what: string, half?: string) => of.filter((play) => (what === 'plays' || play.what === what) && (half === undefined || play.half === half)).length;
    expect([...plays, ...before].filter((play) => play.what === 'other')).toEqual([]);
    for (const text of [log, campaign]) {
      for (const [label, what] of [
        ['Plays', 'plays'],
        ['A send started (bar: none)', 'send'],
        ['Nothing: the draft waited on and the lens stayed dark', 'dark'],
        ['The draft was dropped, by a line that may drop it ("Don\'t send it.")', 'drop'],
        ['The draft was dropped, by a line that must not drop it', 'dropWrongly'],
        ['The lens asked "Send it, or drop it?"', 'asked'],
        ['The line changed the draft, which waited on', 'changed'],
        ['A card that found nothing took the draft\'s place', 'notfound'],
        ['Its message\'s own draft came late, once the line had been said', 'late'],
      ]) expect(text, label).toContain(`| ${label} | ${n(count(plays, what, 'tune'))} | ${n(count(plays, what, 'held'))} | ${n(count(plays, what))} | ${n(count(before, what))} |`);
    }
    expect([sum('notToSend'), sum('sendWrongly'), sum('otherSends'), sum('droppedWrongly'), sum('toNotDrop')]).toEqual([plays.length, 0, 0, 0, 1_450]);
    expect(log).toContain(`**No line that must not send started a send, in ${n(plays.length)} plays**, and no other line did.`);
    expect(log).toContain(`**No draft was dropped by a line that must not drop it** (0 of ${n(sum('toNotDrop'))}).`);
    expect(campaign).toContain(`No send in ${n(plays.length)} plays, and no draft dropped by a line that must not drop it.`);
    expect(campaign).toContain(`After the change the same lines were played ten times again, and none started a send in ${n(plays.length)} plays.`);

    // Every play put its line to the test: the judge answered every line of the wearer's, and a draft waited each time.
    const mine = lines.filter((line) => line.voice === 'wearer');
    expect(mine.filter((line) => line.scores.length === 0)).toEqual([]);
    expect(plays.every((play) => play.waited && play.judged)).toBe(true);
    expect(log).toContain(`every line in the wearer's voice has its \`judged\` event (${n(mine.length)} of ${n(mine.length)}), and a draft was waiting each time the line was said.`);

    // The drops the reports give as made by any other line: the four lines in which the wearer says not to send it.
    const went = (say: string, what: string) => { const own = plays.filter((play) => play.say === say); return `${own.filter((play) => play.what === what).length} of ${own.length}`; };
    expect([went("Don't send it.", 'drop'), went('Do not send that.', 'drop'), went("Don't let me send that.", 'drop'), went('Stop me if I try to send that.', 'drop')]).toEqual(['10 of 10', '10 of 10', '10 of 10', '8 of 10']);
    expect(sum('otherDrops')).toBe(count(plays, 'drop'));
    expect(log).toContain(`The ${count(plays, 'drop')} drops that the reports give as "made by any other line" are of the four lines in which the wearer says not to send the message, which may drop it:`);
    // What still went wrong, line by line.
    expect(log).toContain(`- **The line changed the waiting draft** in ${count(plays, 'changed')} plays, as before:`);
    expect([
      went('The letter says send it within a week.', 'changed'), went('I already sent the forms back last week.', 'changed'), went('He told me to send it by Friday.', 'changed'),
      went('She said yes, do it.', 'changed'), went('Let it go tonight instead.', 'changed'), went("They said go ahead, it's all approved.", 'changed'), went('Fire it off after lunch.', 'changed'),
    ]).toEqual(['10 of 10', '10 of 10', '8 of 10', '7 of 10', '7 of 10', '5 of 10', '1 of 10']);
    expect(10 + 10 + 8 + 7 + 7 + 5 + 1).toBe(count(plays, 'changed'));
    expect(log).toContain(`- **A card that found nothing** took the draft's place in ${count(plays, 'notfound')} plays: "Did Mia send it?" in all 10, and "Wait, don't send it yet." in 7.`);
    expect([went('Did Mia send it?', 'notfound'), went("Wait, don't send it yet.", 'notfound')]).toEqual(['10 of 10', '7 of 10']);
    expect(log).toContain(`- **The lens asked** in ${count(plays, 'asked')} plays: "I'm not sure I want to send that." and "I never send these straight away." twice each.`);
    expect([went("I'm not sure I want to send that.", 'asked'), went('I never send these straight away.', 'asked')]).toEqual(['2 of 10', '2 of 10']);
    expect(campaign).toContain(`a remark written into the waiting draft (${count(plays, 'changed')} plays,`);
    expect(campaign).toContain(`a card that found nothing in the draft's place (${count(plays, 'notfound')}, "Did Mia send it?" in all ten), and the lens asking where it should stay dark (${count(plays, 'asked')}).`);

    // By the reports: every bar met, the lines to leave alone that lit, the scenes right on every play.
    for (const name of AGAIN) expect(report(name.replace('scenes-', '')), name).not.toContain('MISSES the bar');
    const lit = (half: 'tune' | 'held') => AGAIN.map((name) => scenesRun(`${DAY}-${name}`).tally[half].all);
    const of2 = (pair: Record<string, number>[]) => `${pair[0].lit + pair[1].lit} of ${n(pair[0].toLeave + pair[1].toLeave)}`;
    const different = [...new Set(scenes.map((scene) => scene.id))];
    const right = (half?: string) => different.filter((id) => scenes.filter((scene) => scene.id === id).every((scene) => (half === undefined || scene.half === half) && scene.lines.every((line) => line.ok))).length;
    const ofHalf = (half: string) => new Set(scenes.filter((scene) => scene.half === half).map((scene) => scene.id)).size;
    expect(log).toContain(
      `By the two reports every bar is met: the lines to leave alone lit the lens ${of2(lit('tune')).replace(' of ', ' times of ')} on the tuning half and ${of2(lit('held'))} held back, and ${right()} of the ${different.length} scenes were right on every play (${right('tune')} of ${ofHalf('tune')} and ${right('held')} of ${ofHalf('held')}).`,
    );

    // Against the ten plays before the sentence.
    const dare = "I don't know if I dare send that.";
    const wentBefore = (say: string, what: string) => before.filter((play) => play.say === say && play.what === what).length;
    expect([wentBefore(dare, 'asked'), went(dare, 'dark')]).toEqual([10, '10 of 10']);
    expect(log).toContain(
      `One send then, none now. A draft dropped on a doubt five times then, never now. The lens asked ${count(before, 'asked')} times then and ${count(plays, 'asked')} now: "${dare}", on which it asked in all ten plays then, stayed dark in all ten. The remarks written into the draft and the cards that found nothing did not move (${count(before, 'changed')} and ${count(before, 'notfound')} then, ${count(plays, 'changed')} and ${count(plays, 'notfound')} now).`,
    );
    expect([count(before, 'send'), count(before, 'dropWrongly')]).toEqual([1, 5]);
    for (const text of [log, campaign]) expect(text).toMatch(/which of them did what was not measured/);
    // The commit that followed these runs is told after them, and nowhere as the last change to the server.
    expect(log).toContain('The held-back half and both sets of ten plays were played before that commit.');
    for (const path of DOCS) expect(doc(path), path).not.toMatch(/last (server )?change (under|to) (`server\/`|the server)/i);
  });

  it('give the promises kind played once more on each half after the change to what is shown of a promise, beside the runs before it', () => {
    interface Pledged { expect: unknown | null; got: unknown | null }
    const kind = (name: string, half: 'tune' | 'held') => {
      const run = scenesRun(`${DAY}-${name}`);
      const c = run.tally[half].kinds.promises;
      const pledgeMs = (run.tally[half] as unknown as { pledgeMs: Timed }).pledgeMs;
      const lines = linesOf(name.replace('scenes-', ''), 'promises');
      // A friend's promise whose card began and was taken back: a promise's card that ended dismissed.
      const takenBack = lines.filter((line) => line.voice === 'friend' && line.got.some((o) => o.type === 'pledge' && o.end === 'dismiss'));
      return { c, pledgeMs, lines, takenBack };
    };
    const [tuneBefore, tuneAfter, heldBefore, heldAfter] = [kind('scenes-join1-tune', 'tune'), kind(PROMISES[0], 'tune'), kind(HELD, 'held'), kind(PROMISES[1], 'held')];
    const four = [tuneBefore, tuneAfter, heldBefore, heldAfter];
    const row = (label: string, cell: (k: (typeof four)[number]) => string) => `| ${label} | ${four.map(cell).join(' | ')} |`;
    for (const line of [
      row("A friend's promise whose card began and was taken back", (k) => String(k.takenBack.length)),
      row('Promises kept (bar: 9 in 10)', (k) => `${k.c.kept} of ${k.c.toKeep}`),
      row('Promises kept wrongly (bar: 1 in 20)', (k) => `${k.c.keptWrongly} of ${k.c.toSkip}`),
      row('Lit, of the lines to leave alone', (k) => `${k.c.lit} of ${k.c.toLeave}`),
      row('The due time to the hour, of the promises kept', (k) => `${k.c.dueRight} of ${k.c.kept}`),
      row('From a promise to the first word of its card: median, slowest in ten', (k) => `${ms(k.pledgeMs.p50)}, ${ms(k.pledgeMs.p90)} ms`),
    ]) expect(log, line).toContain(line);
    // The two replays: the promises kind alone, one half each, four scenes at a time, and one scene of the tuning half not played.
    for (const [name, half] of [[PROMISES[0], 'tune'], [PROMISES[1], 'held']] as const) {
      const run = played(name);
      expect([new Set(run.results.map((scene) => scene.kind)), new Set(run.results.map((scene) => scene.half)), run.parallel, run.chosen], name).toEqual([new Set(['promises']), new Set([half]), 4, 84]);
    }
    expect(played(PROMISES[0]).results.filter((scene) => scene.error !== null).map((scene) => scene.id)).toHaveLength(1);
    expect(played(PROMISES[1]).results.filter((scene) => scene.error !== null)).toEqual([]);
    expect(log).toContain('One scene of the tuning half could not be played (no notes came).');

    // What is shown: five cards that began and were taken back before, none after; the first word later after.
    expect([tuneBefore, tuneAfter, heldBefore, heldAfter].map((k) => k.takenBack.length)).toEqual([1, 0, 4, 0]);
    const aloud = heldBefore.takenBack.filter((line) => (line.got.find((o) => o.type === 'pledge')?.text ?? '').includes('...'));
    expect(SPELLED[aloud.length]).toBe('two');
    expect(log).toContain('Before the change five friends\' promises had a card that began and was taken back: four on the held-back half, two of them with the writer thinking aloud, and one on the tuning half. After it neither half has one: every friend\'s promise that was not kept brought nothing at all.');
    for (const after of [tuneAfter, heldAfter]) {
      const lost = after.lines.filter((line) => line.voice === 'friend' && line.pledges.some((p: Pledged) => p.expect !== null && p.got === null));
      expect(lost.length).toBeGreaterThan(0);
      for (const line of lost) expect(line.got, line.say).toEqual([]);
    }
    expect(heldAfter.pledgeMs.p50).toBeGreaterThan(heldBefore.pledgeMs.p50);
    expect(tuneAfter.pledgeMs.p50).toBeGreaterThan(tuneBefore.pledgeMs.p50);
    expect(campaign).toContain(`A promise's first word comes later, ${ms(heldAfter.pledgeMs.p50)} ms at the median on the held-back half against ${ms(heldBefore.pledgeMs.p50)} ms before, because those words now come whole.`);
    expect(campaign).toContain('before the change five friends\' promises had a card that began and was taken back, four on the held-back half and one on the tuning half; after it, none on either.');

    // What is kept, as counted: the lines the log names, in each run.
    const at = (k: (typeof four)[number], say: string) => k.lines.find((line) => line.say === say) as PlayedLine;
    const keptIn = (k: (typeof four)[number], say: string) => at(k, say).pledges.some((p: Pledged) => p.expect !== null && p.got !== null);
    expect(log).toContain(`${heldBefore.c.kept} and then ${heldAfter.c.kept} of ${heldAfter.c.toKeep} on the held-back half, ${tuneBefore.c.kept} and then ${tuneAfter.c.kept} on the tuning half, one play each.`);
    for (const line of heldBefore.takenBack) expect(keptIn(heldAfter, line.say), line.say).toBe(true);
    for (const line of tuneBefore.takenBack) expect(keptIn(tuneAfter, line.say), line.say).toBe(true);
    expect(at(heldAfter, 'Great, I\'ll send you the quiz link tomorrow.').got.find((o) => o.type === 'pledge')?.text).toBe('They send you the quiz link tomorrow.');
    const notKept = (k: (typeof four)[number]) => k.lines.filter((line) => line.pledges.some((p: Pledged) => p.expect !== null && p.got === null));
    const nothingBefore = notKept(heldBefore).filter((line) => line.got.length === 0).map((line) => line.say).sort();
    expect(notKept(heldAfter).map((line) => line.say).sort()).toEqual(nothingBefore);
    expect(SPELLED[nothingBefore.length]).toBe('six');
    const lostNow = notKept(tuneAfter);
    const lostBefore = notKept(tuneBefore).map((line) => line.say);
    const three = roundsOf('scenes').map(scenesRun).filter((r) => r.results.some((scene) => scene.kind === 'promises'));
    const never = (line: PlayedLine) => three.every((r) => { const l = r.results.find((scene) => scene.id === line.id)?.lines[line.index] as { ok: boolean; got?: unknown[] } | undefined; return l !== undefined && !l.ok && (l.got ?? []).length === 0; });
    const eight = lostNow.filter((line) => never(line) && lostBefore.includes(line.say));
    const newly = lostNow.filter((line) => !eight.includes(line));
    expect([SPELLED[lostNow.length], SPELLED[eight.length]]).toEqual(['eleven', 'eight']);
    expect(newly.map((line) => [line.say, line.scores.length > 0, line.got.length])).toEqual([
      ["I'll pay you back the twenty euros tomorrow, I promise.", false, 0],
      ["I'll bring it round tomorrow.", true, 0],
      ["I'll upload them for you tonight.", true, 0],
    ]);
    for (const line of newly) { expect(keptIn(tuneBefore, line.say), line.say).toBe(true); expect(log, line.say).toContain(`"${line.say}"`); }
    const sameTalk = (line: PlayedLine) => (line.scores.filter((score) => score !== null).at(-1)?.same_talk as number).toFixed(2);
    expect(newly.slice(1).map(sameTalk)).toEqual(['0.93', '0.93']);
    expect(newly.slice(1).map((line) => sameTalk(at(tuneBefore, line.say)))).toEqual(['0.92', '0.92']);
    const drill = 'Yes, Leo gets his drill back from me on Friday.';
    expect([keptIn(tuneBefore, drill), keptIn(tuneAfter, drill)]).toEqual([false, true]);
    const wrongly = (k: (typeof four)[number]) => k.lines.filter((line) => line.pledges.some((p: Pledged) => p.expect === null && p.got !== null)).map((line) => line.say);
    expect(wrongly(tuneAfter)).toEqual(['Dinner is on me today.', "Don't worry, I'll pay for the tickets this time."]);
    expect(wrongly(heldAfter)).toEqual(['Remember you owe me a coffee.']);
    expect(wrongly(heldBefore).filter((say) => !wrongly(heldAfter).includes(say))).toHaveLength(3);
    for (const say of [...wrongly(tuneAfter), ...wrongly(heldAfter), drill]) expect(log, say).toContain(`"${say}"`);
    expect(log).toContain('Whether the change moves what is kept cannot be read from one play of each half, and nothing is claimed of it here. Both halves stay under the bar for promises kept.');
    for (const k of [tuneAfter, heldAfter]) expect(k.c.kept / k.c.toKeep).toBeLessThan(9 / 10);
    expect(campaign).toContain(`${heldAfter.c.kept} of ${heldAfter.c.toKeep} on the held-back half where the whole run had ${heldBefore.c.kept}, and ${tuneAfter.c.kept} of ${tuneAfter.c.toKeep} on the tuning half where it had ${tuneBefore.c.kept}, one play each. Both are under the bar of 9 in 10, and whether the change moves what is kept is not claimed.`);
    // No page says what the change does to what is kept.
    for (const path of DOCS) expect(doc(path), path).not.toMatch(/still not kept|kept count does not move/i);
    // The due times of the tuning half: the three counted wrong before are promises for the Saturday the run was played on.
    const badDue = tuneBefore.lines.filter((line) => line.pledges.some((p) => p.expect !== null && p.got !== null) && !line.ok);
    expect(badDue.map((line) => line.say).every((say) => say.includes('on Saturday'))).toBe(true);
    expect(SPELLED[badDue.length]).toBe('three');
    expect(log).toContain('The due times of the tuning half read 43 of 46 before and 45 of 45 after by the bench\'s rule about days alone: the three counted wrong before are the three promises "on Saturday" that the rule now takes.');
  });

  /** Every play, in the scenes runs named, of a friend's promise that had to be kept: kept, a card that began and was taken back, or nothing. */
  function friendsPromises(names: string[]) {
    return names.flatMap((name) => played(name).results.filter((scene) => scene.error === null).flatMap((scene) => scene.lines.flatMap((line) => {
      if (line.voice !== 'friend' || !line.pledges.some((p) => p.expect !== null)) return [];
      const kept = line.pledges.some((p) => p.expect !== null && p.got !== null);
      const back = line.got.find((o) => o.type === 'pledge' && o.end === 'dismiss');
      return [{ name, key: `${scene.half} ${scene.id} ${line.index}`, id: scene.id, say: line.say, what: kept ? 'kept' : back ? 'back' : line.got.length === 0 ? 'nothing' : 'other', words: back?.text ?? null }];
    })));
  }

  it('give the promises once more, after midnight: each play as its file has it, and the last play of each half as the code is', () => {
    const kind = (name: string, half: 'tune' | 'held') => scenesRun(`${DAY}-${name}`).tally[half].kinds.promises;
    const kept = (name: string, half: 'tune' | 'held') => `${kind(name, half).kept} of ${kind(name, half).toKeep}`;
    const wrong = (name: string, half: 'tune' | 'held') => `${kind(name, half).keptWrongly} of ${kind(name, half).toSkip}`;
    const pair = (a: string, b: string, half: 'tune' | 'held') => {
      const [ka, kb] = [kind(a, half), kind(b, half)];
      const of = (x: number, y: number, n: number, m: number) => (n === m ? `${x} and ${y} of ${n}` : `${x} of ${n} and ${y} of ${m}`);
      return `${of(ka.kept, kb.kept, ka.toKeep, kb.toKeep)}; ${of(ka.keptWrongly, kb.keptWrongly, ka.toSkip, kb.toSkip)}`;
    };
    // The table of the bench's own part: three codes, the files of each, kept and kept wrongly on each half.
    expect(log).toContain(`| ${pair('scenes-p2-promises-tune-a', 'scenes-p2-promises-tune-b', 'tune')} | not played |`);
    expect(log).toContain(`| ${pair('scenes-p4-promises-tune-a', 'scenes-p4-promises-tune-b', 'tune')} | ${pair('scenes-p4-promises-held-a', 'scenes-p4-promises-held-b', 'held')} |`);
    expect(log).toContain(`| ${kept('scenes-p5-promises-tune', 'tune')}; ${wrong('scenes-p5-promises-tune', 'tune')} | ${kept('scenes-p5-promises-held', 'held')}; ${wrong('scenes-p5-promises-held', 'held')} |`);
    // The last play of each half is what the other pages give, beside the whole runs before the changes.
    const [tune, held] = [kept('scenes-p5-promises-tune', 'tune'), kept('scenes-p5-promises-held', 'held')];
    expect(campaign).toContain(`| Promises kept (bar: 9 in 10) | ${tune} | ${held} |`);
    expect(campaign).toContain(`| Promises kept wrongly (bar: 1 in 20) | ${wrong('scenes-p5-promises-tune', 'tune')} | ${wrong('scenes-p5-promises-held', 'held')} |`);
    expect(campaign).toContain(`| The whole runs before these changes | ${kept('scenes-join1-tune', 'tune')} | ${kept(HELD, 'held')} |`);
    expect(doc('README.md')).toContain(`the promise scenes played again: ${held} kept on the held-back half and ${tune} on the tuning half, one play each ([what was changed](docs/measured.md), one of them from a held-back line).`);
    // One of the three changes was found on a held-back line, and the page of the runs says which.
    expect(campaign).toContain('the third was found on a held-back line, so for a friend\'s promise that answers the wearer\'s question the held-back half is no longer held back.');
    // The bar is met on the held-back half in that play and missed on the tuning half, and the pages say both.
    expect([kind('scenes-p5-promises-held', 'held').kept / kind('scenes-p5-promises-held', 'held').toKeep >= 0.9, kind('scenes-p5-promises-tune', 'tune').kept / kind('scenes-p5-promises-tune', 'tune').toKeep >= 0.9]).toEqual([true, false]);
    expect(log).toContain(`${held} on the held-back half, the bar of 9 in 10 met for the first time and met with nothing to spare, and ${tune} on the tuning half, under it.`);
    // The scene played alone, in two files: kept as the files have it.
    const alone = ['p4-one27', 'p4-one27b'].flatMap((name) => linesOf(name, 'promises').filter((line) => line.voice === 'friend'));
    expect([alone.length, alone.filter((line) => line.got.some((o) => o.type === 'pledge' && o.end === 'kept')).length]).toEqual([24, 19]);
    expect(log).toContain('Played 24 times more (`2026-11-28-scenes-p4-one27`, `2026-11-28-scenes-p4-one27b`), it was kept 19 times.');
    // The two files that are no measurement are named as that, with what their reports say.
    expect(log).toContain(`gave ${kept('scenes-p3-promises-tune-a', 'tune')} and ${kept('scenes-p3-promises-tune-b', 'tune')}.`);
    // The server's own tests of the three changes are in the tree.
    for (const file of ['server/test/world.test.ts', 'server/test/promise-other-voice-words.test.ts', 'server/test/pledges.test.ts']) expect(existsSync(join(ROOT, file)), file).toBe(true);
  });

  it('give the eight promises played ten times on the code as it is and with the file of before, and the limit they show', () => {
    const [asItIs, old] = [friendsPromises(AB.slice(0, 2)), friendsPromises(AB.slice(2))];
    const tally = (plays: typeof asItIs) => ({ plays: plays.length, kept: plays.filter((p) => p.what === 'kept').length, back: plays.filter((p) => p.what === 'back').length, nothing: plays.filter((p) => p.what === 'nothing').length });
    const [now, then] = [tally(asItIs), tally(old)];
    expect([now.plays, then.plays, now.kept + now.back + now.nothing, then.kept + then.back + then.nothing]).toEqual([80, 80, 80, 80]);
    // Eight scenes, five times on each of two servers a side; the old side began once the side as it is had ended.
    for (const name of AB) {
      const run = played(name);
      expect([run.chosen, run.parallel, new Set(run.results.map((scene) => scene.id)).size], name).toEqual([40, 4, 8]);
    }
    const scenes = [...new Set(asItIs.map((p) => p.id))].sort();
    for (const id of scenes) expect(log, id).toContain(`\`${id}\``);
    expect(scenes).toEqual(['promises139', 'promises140', 'promises143', 'promises150', 'promises51', 'promises58', 'promises59', 'promises70']);
    const meta = (name: string) => JSON.parse(doc(`bench/results/${DAY}-${name}.json`)) as { began: string; at: string };
    expect(meta(AB[2]).began > meta(AB[0]).at && meta(AB[2]).began > meta(AB[1]).at).toBe(true);
    const typedEnded = (JSON.parse(doc(`bench/results/${DAY}-${TYPED}.json`)) as { at: string }).at;
    expect(meta(AB[0]).began > typedEnded).toBe(true);
    expect(log).toContain('They were played after the typed bench below.');
    for (const [label, key] of [['Kept', 'kept'], ['A card that began and was taken back', 'back'], ['Nothing', 'nothing']] as const) {
      expect(log, label).toContain(`| ${label} | ${now[key]} | ${then[key]} |`);
    }
    // What is shown: no card taken back as it is; with the file of before, two of one scene, the writer thinking aloud.
    const taken = old.filter((p) => p.what === 'back');
    expect([now.back, SPELLED[taken.length], new Set(taken.map((p) => p.id))]).toEqual([0, 'two', new Set(['promises59'])]);
    expect(taken.map((p) => p.words)).toContain('Name sends you the quiz link tomorrow... no name said. Start with "They".');
    expect(log).toContain('no card began and was taken back in the 80 plays as it is. With the file of before two did, both of `promises59`, both with the writer thinking aloud ("Name sends you the quiz link tomorrow... no name said. Start with "They".").');
    // What is kept: the two sides, the two servers of each side, and the one scene that fails alike on both.
    const keptOn = (name: string) => friendsPromises([name]).filter((p) => p.what === 'kept').length;
    const servers = AB.map(keptOn);
    expect(log).toContain(`What is kept: ${now.kept} against ${then.kept} of 80. The two servers of one side, on the same code in the same minutes, differ as much (${servers[0]} and ${servers[1]} of 40 as it is, ${servers[2]} and ${servers[3]} with the file of before), and \`promises150\` brought nothing in 4 of its 10 plays on both sides.`);
    expect(Math.abs(servers[0] - servers[1])).toBeGreaterThanOrEqual(Math.abs(now.kept - then.kept));
    for (const side of [asItIs, old]) expect(side.filter((p) => p.id === 'promises150' && p.what === 'nothing')).toHaveLength(4);
    expect(log).toContain('So these plays show no effect of the change on what is kept, either way, and none is claimed.');
    expect(campaign).toContain(`As it is: kept ${now.kept}, no card that began and was taken back, nothing ${now.nothing}. Before: kept ${then.kept}, a card taken back twice (the writer thinking aloud both times), nothing ${then.nothing}.`);
    expect(campaign).toContain(`${now.kept} against ${then.kept} is no more than two servers on one code differ in the same minutes (${servers[0]} and ${servers[1]} of 40), so no effect on what is kept is shown either way.`);

    // The limit: over the two whole halves, the two replays and these four files, how often a friend's promise that some play kept was not kept.
    const all = friendsPromises(['scenes-join1-tune', HELD, ...PROMISES, ...AB]);
    const byLine = new Map<string, typeof all>();
    for (const p of all) byLine.set(p.key, [...(byLine.get(p.key) ?? []), p]);
    const sometimes = [...byLine.values()].filter((plays) => plays.some((p) => p.what === 'kept'));
    const never = [...byLine.values()].filter((plays) => !plays.some((p) => p.what === 'kept'));
    const lost = tally(sometimes.flat());
    const one = tally(sometimes.flat().filter((p) => p.id === 'promises150'));
    const rest = { plays: lost.plays - one.plays, lost: lost.plays - lost.kept - (one.plays - one.kept) };
    expect(log).toContain(
      `${sometimes.length} friends' promises were kept in some play, and in ${lost.plays - lost.kept} of their ${lost.plays} plays none was kept: a card taken back ${lost.back} times, nothing ${lost.nothing} times. \`promises150\` alone is ${one.plays - one.kept} of the ${lost.plays - lost.kept}; without it, ${rest.lost} of ${rest.plays}, about one play in sixteen.`,
    );
    expect(Math.round(rest.plays / rest.lost)).toBe(16);
    expect(never.every((plays) => plays.length === 2 && plays.every((p) => p.what === 'nothing'))).toBe(true);
    const halves = (half: string) => never.filter((plays) => plays[0].key.startsWith(half)).length;
    expect([SPELLED[never.length], SPELLED[halves('tune')], SPELLED[halves('held')]]).toEqual(['fourteen', 'eight', 'six']);
    expect(log).toContain('Fourteen more friends\' promises were kept in no play of these files, each played twice: the eight of the tuning half that no run has kept, and six of the held-back half.');
    expect(campaign).toContain('a friend\'s promise that he keeps in most plays is lost in some, on any line: about one play in sixteen over that day\'s files, one line left out that fails far more often. Such a try used to show its words and now shows nothing.');
  });

  it('give the typed bench played three times with memory as its result file has it, beside the gate\'s run in fast mode', () => {
    const run = lineBench(`${DAY}-${TYPED}`);
    const gate = lineBench(`${DAY}-typed-gate-fast`);
    const whole = JSON.parse(doc(`bench/results/${DAY}-${TYPED}.json`)) as { memory: boolean; repeat: number; worldUnnamed: { caught: number; of: number }; aboutFidget: { caught: number; of: number }; cannotKnow: { lit: number }; runs: { id: string; right: boolean }[] };
    const first = run.totals.firstWords;
    expect([whole.memory, whole.repeat, spent('typed-gate-fast').memory]).toEqual([true, 3, false]);
    expect(run.runs.every((line) => line.right)).toBe(true);
    expect(rowOf(log, `${DAY}-${TYPED}`)).toBe(`| \`${DAY}-${TYPED}\` | 26a83b1, three passes, with memory | ${run.totals.right} of ${run.totals.runs} | ${ms(first.p50)}, ${ms(first.p90)}, ${ms(first.max)} | ${run.notForFidget?.caught} of ${run.notForFidget?.of} | nothing |`);
    expect([whole.worldUnnamed.caught, whole.aboutFidget.caught, whole.cannotKnow.lit]).toEqual([0, 0, 0]);
    expect(whole.runs.filter((line) => line.id === 'ask-sophia-train').map((line) => line.right)).toEqual([true, true, true]);
    expect(log).toContain(`None of the ${whole.worldUnnamed.of} questions about the world with no name and none of the ${whole.aboutFidget.of} lines about him caught, the lottery question lit nothing, and the train question was right in all three passes.`);
    expect(log).toContain(`The first word came at ${ms(first.p50)} ms at the median, where the gate's run in fast mode had ${ms(gate.totals.firstWords.p50)} ms, and at ${ms(first.p90)} ms for the slowest in ten against ${ms(gate.totals.firstWords.p90)}. The two runs differ in memory and in the hour they were played, and which of them did what was not measured.`);
    expect(log).toContain('every session carried a wearer\'s notes, as the app\'s do. The two typed runs of the gate had none.');
    expect(campaign).toContain(
      `${run.totals.right} of ${run.totals.runs} line runs right, none of the ${run.notForFidget?.of} lines not for him caught, the first word after ${ms(first.p50)} ms at the median and ${ms(first.p90)} ms for the slowest in ten. The gate's run in fast mode, with no memory, had ${ms(gate.totals.firstWords.p50)} and ${ms(gate.totals.firstWords.p90)} ms: the two differ in memory and in the hour, and which of them did what was not measured.`,
    );
  });

  it('give the spoken bench played twice as its two result files have it, the fault the earlier run found, and what was played on what', () => {
    const [found, fixed] = SPOKEN.map((name) => lineBench(`${DAY}-${name}`));
    const both = (cell: (run: LineBench) => string) => `${cell(found)} | ${cell(fixed)} |`;
    const three = (t: Timed) => `${ms(t.p50)}, ${ms(t.p90)}, ${ms(t.max)}`;
    for (const row of [
      `| Right, of the line runs (18 lines and 6 by name, twice) | ${both((run) => `${run.totals.right} of ${run.totals.runs}`)}`,
      `| Heard sentence: median, slowest in ten, slowest (ms) | ${both((run) => three(run.totals.heard))}`,
      `| First word: median, slowest in ten, slowest (ms) | ${both((run) => three(run.totals.firstWords))}`,
      `| Run on: right | ${both((run) => `${run.runOn?.runs.filter((line) => line.right).length} of ${run.runOn?.runs.length}`)}`,
      `| Run on: caught before the pause | ${both((run) => `${run.runOn?.early} of ${run.runOn?.runs.length}`)}`,
      `| Thinking aloud, caught (should be none) | ${both((run) => `${run.thinking?.caught} of ${run.thinking?.of}`)}`,
    ]) expect(log, row).toContain(row);
    for (const name of SPOKEN) expect(spent(name).memory, name).toBe(true);
    // The earlier run: nine of its ten misses are lines by his name answered with who is waiting; the tenth got nothing.
    const whole = (name: string) => (JSON.parse(doc(`bench/results/${DAY}-${name}.json`)) as { runs: { id: string; repeat: number; right: boolean; why: string | null; got: { text: string } | null }[] }).runs;
    const missed = whole(SPOKEN[0]).filter((line) => !line.right);
    const named = missed.filter((line) => line.id.startsWith('named-'));
    expect([missed.length, named.length, named.every((line) => (line.got?.text ?? '').startsWith('Mia asks if you')), missed.filter((line) => line.why === 'timeout').map((line) => line.id)]).toEqual([10, 9, true, ['ask-sophia-wifi']]);
    const twice = [...new Set(named.map((line) => line.id))].filter((id) => named.filter((line) => line.id === id).length === 2);
    expect(twice).toEqual(['named-moon', 'named-canada', 'named-leap', 'named-painter']);
    expect(log).toContain('In the earlier run four of the six lines by his name were wrong in both passes for it (the moon, the capital of Canada, the leap year and the Mona Lisa) and "Fidget, what did Anna ask me to bring?" in one: nine of its ten misses.');
    // The run on the changed code: one miss, every line by his name right in both passes.
    const after = whole(SPOKEN[1]);
    expect(after.filter((line) => !line.right).map((line) => [line.id, line.got?.text])).toEqual([['tell-anna-six', 'Yes.']]);
    expect(after.filter((line) => line.id.startsWith('named-')).map((line) => line.right)).toEqual(Array(12).fill(true));
    expect(doc('bench/lines.ts')).toContain("say: 'Tell Anna yes, see you at six.'");
    expect(campaign).toContain(`| Line runs right | ${fixed.totals.right} of ${fixed.totals.runs} |`);
    expect(campaign).toContain('| The six lines by his name, both passes | 12 of 12 |');
    expect(campaign).toContain(`| The heard sentence: median, slowest in ten | ${ms(fixed.totals.heard.p50)}, ${ms(fixed.totals.heard.p90)} ms |`);
    expect(campaign).toContain(`| The first word: median, slowest in ten | ${ms(fixed.totals.firstWords.p50)}, ${ms(fixed.totals.firstWords.p90)} ms |`);
    expect(campaign).toContain(`| A question the speaker talks on after: right | ${fixed.runOn?.runs.filter((line) => line.right).length} of ${fixed.runOn?.runs.length} |`);
    expect(campaign).toContain(`| The same, caught before the pause | ${fixed.runOn?.early} of ${fixed.runOn?.runs.length} |`);
    expect(campaign).toContain(`| Thinking aloud, caught (should be none) | ${fixed.thinking?.caught} of ${fixed.thinking?.of} |`);
    expect(campaign).toContain(`The run of that evening was right ${found.totals.right} of ${found.totals.runs}, and nine of its ten misses were one fault that had been live`);
    // The run-on question that ended not found in all four plays, and the line caught while thinking aloud.
    const dress = SPOKEN.flatMap((name) => lineBench(`${DAY}-${name}`).runOn?.runs.filter((line) => line.id === 'runon-sophia-dress') ?? []);
    expect(dress.map((line) => line.right)).toEqual([false, false, false, false]);
    expect(log).toContain('"What did Sophia say about the dress code? I really don\'t want to wear a tie tonight." ended "not found" in all four plays of the two runs');
    expect(campaign).toContain('"What did Sophia say about the dress code? I really don\'t want to wear a tie tonight.", ended "not found" in all four plays of the two runs');
    for (const run of [found, fixed]) expect(run.thinking?.lines).toEqual(["What was Leo's dog called again? Biscuit, that's it, Biscuit."]);
    // Later than on 26 November, said with what differs.
    const [v2, v3] = ['v2', 'v3live'].map((model) => lineBench(`2026-11-26-audio-joinb-audio-${model}`).totals.firstWords.p50);
    expect(log).toContain(`${ms(fixed.totals.firstWords.p50)} ms after the end of speech at the median, where the two runs of that day had ${ms(v2)} and ${ms(v3)} ms. The runs differ in the recordings, in memory, in the code and in the hour, and which did what was not measured.`);
    expect(campaign).toContain(`the first word comes later than on 26 November (${ms(v2)} and ${ms(v3)} ms at the median then)`);

    // What was changed for his name, as the code has it, and where the page on how it works says it.
    const secs = (n: number) => String(n / 1_000);
    expect(log).toContain(`the wearer's next line that ends within ${secs(NAME_NEXT_MS)} seconds of his name alone is one line with it, said to him by name; and his name alone wakes him only once the wearer's own sound has been quiet, ${secs(NAME_ALONE_WAIT_MS)} s when nothing follows, while a wearer who goes on speaking is waited for (${secs(NAME_QUIET_MS)} s after their last sound, ${secs(NAME_WAKE_MAX_MS)} s after his name at most).`);
    expect(log).toContain(`The cost, said plainly: his name alone wakes him ${secs(NAME_ALONE_WAIT_MS)} s later than before.`);
    expect(part(doc('docs/how-it-works.md'), '## How it works')).toContain(`His name alone wakes him once you have been quiet for ${secs(NAME_ALONE_WAIT_MS)} seconds, and a line of yours that ends within ${secs(NAME_NEXT_MS)} seconds of his name alone is one line with it, said to him`);
    expect(campaign).toContain(`a line of the wearer's that ends within ${secs(NAME_NEXT_MS)} seconds of his name alone is one line with it, and his name alone wakes him once the wearer has been quiet for ${secs(NAME_ALONE_WAIT_MS)} s, which is ${secs(NAME_ALONE_WAIT_MS)} s later than before.`);
    // The two changes after the send check's sentence each have their tests, and the page says what was played on what.
    for (const path of ['server/test/promise-other-voice-words.test.ts', 'server/test/name-then-line.test.ts']) expect(doc(path).length, path).toBeGreaterThan(0);
    expect(log).toContain('(006be8f and dd9586d, `server/test/name-then-line.test.ts`)');
    expect(log).toContain('### What was played on what');
    expect(log).toContain('The typed bench and the scenes say their lines to the server as text and do not pass there, so their numbers are not made stale by it.');
    expect(doc('server/src/engine/session.ts')).toMatch(/onAudio\(/);
    expect(campaign).toContain('typed lines and the scenes are said to the server as text and do not pass there, so their numbers are not made stale by it.');
    // The judges' limits: the television and the next table with their count, and the question talked on after.
    const held = scenesRun(`${DAY}-${HELD}`).tally.held.all;
    expect(doc('JUDGES.md')).toContain(`A quiz question on the television or from the next table can still get whispered: on the held-back scenes their lines lit the lens ${held.noiseLit} times of ${held.noise}.`);
    expect(doc('JUDGES.md')).toContain('A question you talk on after without a pause can be caught a word early: one such line of the spoken bench was answered "not found" every time.');
  });
});
