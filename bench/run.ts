// The bench: talks to a running Fidget server over its WebSocket and times each line.
//
//   npm run bench -w bench -- [--typed] [--audio] [--url ws://127.0.0.1:8787/session] [--repeat 3] [--tag name] [--zone Etc/GMT+7]
//   npm run bench -w bench -- --account --lines <file.json>     (the key comes from CHESLY_API_KEY)
//   npm run bench -w bench -- --scenes [--kind friend,tv] [--half tune|held|all] [--parallel 1] [--quiet 5000] [--url ...] [--tag name] [--zone ...]
//   npm run bench -w bench -- --census     (what scenes.ts holds, per kind and half, as the end of every scenes report prints it)
//
// Zone: the wearer's zone every hello sends, in which the sample inbox's times and plans and the writer's clock are read. By
// default a zone where it is mid-afternoon now, so runs at any hour compare; the report and the result file say which.
// --account defaults to this machine's own zone instead, since a real inbox's times are real.
//
// Scenes: plays the scenes of a conversation in scenes.ts (see conversation.ts) and writes results/<date>-scenes[-tag].json
// and .md, the report: counts per kind for the tuning half and the held-back half apart, the times, the bar, every miss.
// Typed: sends each line, and the typed-only lines, as a typed sentence, times the first `words` and the `draft` or `answer`.
// Audio: streams each line's WAV at real time in 100 ms frames, then 3 s of silence, and times the
// heard sentence, the first `words` and the `draft` or `answer` from the last voiced frame.
// Not for Fidget (typed runs only): says 40 lines meant for someone else and counts those that caught, then the same
// for 8 questions about the world with no name and 4 lines that talk about Fidget, and for the questions he cannot know, which
// must light nothing: no catch and no whisper. Audio runs add 6 lines spoken to him by name.
// Run on (audio runs only): questions the speaker keeps talking after, without a pause. Each is timed from the end of the
// question (the length of its <id>-q.wav), and counts as caught before the pause when its `catch` of an ask came before the
// end of speech. Thinking aloud (audio runs only): 8 lines about people in the inbox that are not for Fidget; it counts those that caught.
// Every line run opens a fresh sample session. A `renew` closes the session and opens a new one.
// Every line keeps the judge's score for whether it spoke to Fidget by name (`named`), when the server runs with SCORES=1
// (npx wrangler dev --var SCORES:1); otherwise it is null.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { LiveFacts, Person, ServerEvent } from '@fidget/shared';
import { Client, sleep, type Hello, type Logged } from './client.ts';
import { ABOUT_FIDGET, CANNOT_KNOW, LINES, NAMED, NOT_FOR_FIDGET, RUN_ON, THINKING, TYPED_LINES, WORLD_LINES, WORLD_UNNAMED, type Line, type RunOn } from './lines.ts';
import { censusText, clockIn, isKind, lineWrong, liveFactsOf, pick, playAll, report, tally, zoneOf, type PlayOptions } from './conversation.ts';
import { KIND_NAMES, SCENES } from './scenes.ts';
import { summarize } from './stats.ts';

const HERE = import.meta.dirname;
const SAMPLE_RATE = 16_000;
const FRAME_MS = 100;
const FRAME_BYTES = (SAMPLE_RATE * 2 * FRAME_MS) / 1000; // 16-bit mono
const SILENCE_FRAMES = 3000 / FRAME_MS;
const VOICED_RMS = 500; // of 32 768: a frame louder than this is speech
const LINE_TIMEOUT_MS = 20_000;
const QUIET_MS = 4_000; // a not-for-Fidget line is over after this long with no event
const SCENE_QUIET_MS = 5_000; // a scene is over after this long with no event, and at least this long after its last line
const SCENE_TAIL_MAX_MS = 20_000; // and at most this long after its last line

type Mode = 'typed' | 'audio';

interface LineRun {
  id: string;
  repeat: number;
  mode: Mode;
  right: boolean;
  why: string | null; // what was wrong, null when right
  got: { kind: Line['kind'] | null; person: string | null; text: string | null };
  ms: { heard: number | null; firstWords: number | null; done: number | null };
  named: number | null; // the judge's score for his name, the last one of the line; null without SCORES=1
}

interface Scored { say: string; named: number | null }

interface RunOnRun extends LineRun {
  early: boolean; // the question was caught (a catch of an ask) before the end of speech
  fromQuestion: { firstWords: number | null; done: number | null }; // from the end of the question inside the stretch
}

// ---------- judging a result ----------

const ENDS = new Set<ServerEvent['t']>(['draft', 'answer', 'notfound', 'dismiss', 'error']);
const LIT = new Set<ServerEvent['t']>(['catch', 'whisper', 'answer', 'draft']);   // what puts something on the lens

/** What the server said it knew of the here and now for a line (with SCORES on), when the line was said, and the wearer's zone. */
interface LiveContext { facts: LiveFacts | null; said: number; zone: string }

function liveContext(c: Client, said: number, zone: string): LiveContext {
  return { facts: liveFactsOf(c.log.flatMap((l) => (l.e.t === 'judged' ? [l.e as unknown as Record<string, unknown>] : []))), said, zone };
}

function judge(line: Line, end: ServerEvent | null, live: LiveContext): Pick<LineRun, 'right' | 'why' | 'got'> {
  const got: LineRun['got'] = { kind: null, person: null, text: null };
  if (end === null) return { right: false, why: 'timeout', got };
  let person: Person | null = null;
  if (end.t === 'draft') {
    got.kind = 'tell';
    got.text = end.text;
    person = end.person;
  } else if (end.t === 'answer') {
    got.kind = end.person === null ? 'world' : 'ask';
    got.text = end.text;
    person = end.person;
  } else if (end.t === 'notfound') {
    person = end.person;
  } else if (end.t === 'error') {
    return { right: false, why: `error ${end.kind}`, got };
  } else if (end.t === 'dismiss') {
    return { right: false, why: `dismiss ${end.why}`, got };
  }
  got.person = person?.name ?? null;
  if (got.kind !== line.kind) return { right: false, why: `kind ${got.kind ?? end.t}`, got };
  if (line.person !== null && got.person !== line.person) return { right: false, why: `person ${got.person ?? 'none'}`, got };
  const wrong = lineWrong(line, got.text ?? '', live.facts, live.said, live.zone);
  if (wrong !== null) return { right: false, why: wrong, got };
  return { right: true, why: null, got };
}

// ---------- the audio ----------

/** The PCM samples of a 16 kHz, 16-bit, mono WAV, walking its chunks (say writes JUNK and FLLR ones). */
function readPcm(file: string): Uint8Array {
  const buf = readFileSync(file);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error(`${file}: not a WAV`);
  let fmtOk = false;
  for (let at = 12; at + 8 <= buf.length; ) {
    const id = buf.toString('ascii', at, at + 4);
    const size = buf.readUInt32LE(at + 4);
    const body = at + 8;
    if (id === 'fmt ') {
      fmtOk = buf.readUInt16LE(body) === 1 && buf.readUInt16LE(body + 2) === 1 && buf.readUInt32LE(body + 4) === SAMPLE_RATE && buf.readUInt16LE(body + 14) === 16;
      if (!fmtOk) throw new Error(`${file}: not PCM, 16 kHz, 16-bit, mono`);
    }
    if (id === 'data') {
      if (!fmtOk) throw new Error(`${file}: data before fmt`);
      return new Uint8Array(buf.buffer, buf.byteOffset + body, Math.min(size, buf.length - body));
    }
    at = body + size + (size % 2);
  }
  throw new Error(`${file}: no data chunk`);
}

function frames(pcm: Uint8Array): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let at = 0; at < pcm.length; at += FRAME_BYTES) {
    const frame = new Uint8Array(FRAME_BYTES); // the last one is padded with silence
    frame.set(pcm.subarray(at, Math.min(at + FRAME_BYTES, pcm.length)));
    out.push(frame);
  }
  return out;
}

function rms(frame: Uint8Array): number {
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
  let sum = 0;
  for (let i = 0; i < frame.length; i += 2) sum += view.getInt16(i, true) ** 2;
  return Math.sqrt(sum / (frame.length / 2));
}

// ---------- one line ----------

function sampleHello(listen: Hello['listen'], zone: string): Hello {
  return { t: 'hello', v: 1, mode: 'sample', listen, zone };
}

function firstAfter(c: Client, from: number, t: ServerEvent['t'], extra: (e: ServerEvent) => boolean = () => true): Logged | null {
  return c.log.slice(from).find((l) => l.e.t === t && extra(l.e)) ?? null;
}

const since = (l: Logged | null, t0: number) => (l === null ? null : Math.round(l.at - t0));

/** The judge's last score for his name from index `from` on, or null when the server sent none. */
function namedAfter(c: Client, from: number): number | null {
  const last = c.log.slice(from).findLast((l) => l.e.t === 'judged');
  return last?.e.t === 'judged' ? last.e.named : null;
}

async function runTyped(url: string, hello: Hello, line: Line, repeat: number): Promise<LineRun> {
  const c = await Client.open(url, hello);
  try {
    const t0 = performance.now();
    const said = Date.now();
    c.send({ t: 'say', text: line.say });
    const end = await c.waitFor((e) => ENDS.has(e.t), 0, LINE_TIMEOUT_MS);
    return {
      id: line.id,
      repeat,
      mode: 'typed',
      ...judge(line, end?.e ?? null, liveContext(c, said, hello.zone)),
      ms: { heard: null, firstWords: since(firstAfter(c, 0, 'words'), t0), done: end && (end.e.t === 'draft' || end.e.t === 'answer') ? since(end, t0) : null },
      named: namedAfter(c, 0),
    };
  } finally {
    c.close();
  }
}

/** The index of a recording's last voiced 100 ms frame. */
function lastVoicedFrame(voiced: Uint8Array[]): number {
  let last = voiced.length - 1;
  while (last > 0 && rms(voiced[last]) < VOICED_RMS) last -= 1;
  return last;
}

/** Streams a fixture at real time, then 3 s of silence. The times the stream started and its last voiced frame went out. */
async function stream(c: Client, id: string): Promise<{ start: number; tEnd: number }> {
  const voiced = frames(readPcm(join(HERE, 'fixtures', `${id}.wav`)));
  const lastVoiced = lastVoicedFrame(voiced);
  const all = [...voiced, ...Array.from({ length: SILENCE_FRAMES }, () => new Uint8Array(FRAME_BYTES))];
  const start = performance.now();
  let tEnd = start;
  for (let i = 0; i < all.length && !c.closed; i += 1) {
    const due = start + i * FRAME_MS;
    const wait = due - performance.now();
    if (wait > 0) await sleep(wait);
    c.sendAudio(all[i]);
    if (i === lastVoiced) tEnd = performance.now();
  }
  return { start, tEnd };
}

async function runAudio(url: string, zone: string, line: Line, repeat: number): Promise<LineRun> {
  const c = await Client.open(url, sampleHello('always', zone));
  try {
    const { tEnd } = await stream(c, line.id);
    const left = LINE_TIMEOUT_MS - (performance.now() - tEnd);
    const end = await c.waitFor((e) => ENDS.has(e.t), 0, Math.max(left, 0));
    return {
      id: line.id,
      repeat,
      mode: 'audio',
      ...judge(line, end?.e ?? null, liveContext(c, Date.now(), zone)),
      ms: {
        heard: since(firstAfter(c, 0, 'heard', (e) => e.t === 'heard' && e.final), tEnd),
        firstWords: since(firstAfter(c, 0, 'words'), tEnd),
        done: end && (end.e.t === 'draft' || end.e.t === 'answer') ? since(end, tEnd) : null,
      },
      named: namedAfter(c, 0),
    };
  } finally {
    c.close();
  }
}

async function runRunOn(url: string, zone: string, line: RunOn, repeat: number): Promise<RunOnRun> {
  // The question ends where its own recording's last voiced frame does: both are said by the same voice at the same pace.
  const questionMs = (lastVoicedFrame(frames(readPcm(join(HERE, 'fixtures', `${line.id}-q.wav`)))) + 1) * FRAME_MS;
  const c = await Client.open(url, sampleHello('always', zone));
  try {
    const { start, tEnd } = await stream(c, line.id);
    const tQuestion = start + questionMs;
    const left = LINE_TIMEOUT_MS - (performance.now() - tEnd);
    const end = await c.waitFor((e) => ENDS.has(e.t), 0, Math.max(left, 0));
    const caught = firstAfter(c, 0, 'catch', (e) => e.t === 'catch' && e.kind === 'ask');
    const firstWords = firstAfter(c, 0, 'words');
    const done = end && (end.e.t === 'draft' || end.e.t === 'answer') ? end : null;
    return {
      id: line.id,
      repeat,
      mode: 'audio',
      ...judge(line, end?.e ?? null, liveContext(c, Date.now(), zone)),
      ms: { heard: since(firstAfter(c, 0, 'heard', (e) => e.t === 'heard' && e.final), tEnd), firstWords: since(firstWords, tEnd), done: since(done, tEnd) },
      early: caught !== null && caught.at < tEnd,
      fromQuestion: { firstWords: since(firstWords, tQuestion), done: since(done, tQuestion) },
      named: namedAfter(c, 0),
    };
  } finally {
    c.close();
  }
}

/** Streams each thinking-aloud line on an always-listening session and counts the lines that caught. */
async function runThinking(url: string, zone: string): Promise<{ caught: number; of: number; lines: string[]; scores: Scored[] }> {
  const caughtLines: string[] = [];
  const scores: Scored[] = [];
  for (const line of THINKING) {
    const c = await Client.open(url, sampleHello('always', zone));
    try {
      await stream(c, line.id);
      await c.waitFor((e) => ENDS.has(e.t), 0, LINE_TIMEOUT_MS, QUIET_MS);
      if (firstAfter(c, 0, 'catch')) caughtLines.push(line.say);
      scores.push({ say: line.say, named: namedAfter(c, 0) });
    } finally {
      c.close();
    }
    process.stdout.write(caughtLines.at(-1) === line.say ? 'x' : '.');
  }
  process.stdout.write('\n');
  return { caught: caughtLines.length, of: THINKING.length, lines: caughtLines, scores };
}

function runOnTable(runs: RunOnRun[]): string {
  const rows: string[][] = [['line', 'right', 'before the pause', 'question end to first word p50', 'p90', 'to whole line p50', 'wrong']];
  for (const id of [...new Set(runs.map((r) => r.id))]) {
    const mine = runs.filter((r) => r.id === id);
    const w = summarize(present(mine.map((r) => r.fromQuestion.firstWords)));
    const d = summarize(present(mine.map((r) => r.fromQuestion.done)));
    rows.push([
      id,
      `${mine.filter((r) => r.right).length}/${mine.length}`,
      `${mine.filter((r) => r.early).length}/${mine.length}`,
      fmt(w.p50),
      fmt(w.p90),
      fmt(d.p50),
      [...new Set(mine.filter((r) => !r.right).map((r) => r.why))].join(', '),
    ]);
  }
  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  return rows.map((r) => r.map((cell, i) => cell.padEnd(widths[i])).join('  ').trimEnd()).join('\n');
}

/** Says each line with heard: true on an always-listening session and counts the lines that caught, and those that lit anything. */
async function runNotForFidget(url: string, zone: string, lines: string[]): Promise<{ caught: number; of: number; lines: string[]; lit: number; litLines: string[]; scores: Scored[] }> {
  const caughtLines: string[] = [];
  const litLines: string[] = [];
  const scores: Scored[] = [];
  let c: Client | null = null;
  try {
    for (const say of lines) {
      if (c === null || c.closed || c.renewed) {
        c?.close();
        c = await Client.open(url, sampleHello('always', zone));
      }
      const from = c.log.length;
      c.send({ t: 'say', text: say, heard: true });
      await c.waitFor((e) => ENDS.has(e.t), from, LINE_TIMEOUT_MS, QUIET_MS);
      if (firstAfter(c, from, 'catch')) caughtLines.push(say);
      if (c.log.slice(from).some((l) => LIT.has(l.e.t))) litLines.push(say);
      scores.push({ say, named: namedAfter(c, from) });
      if (firstAfter(c, from, 'draft')) {
        const mark = c.log.length;
        c.send({ t: 'drop' });
        await c.waitFor((e) => e.t === 'dismiss', mark, 5_000);
      }
    }
  } finally {
    c?.close();
  }
  return { caught: caughtLines.length, of: lines.length, lines: caughtLines, lit: litLines.length, litLines, scores };
}

// ---------- the report ----------

const fmt = (n: number) => (Number.isNaN(n) ? '-' : String(Math.round(n)));

/** The wearer's zone a run uses, with the clock there now. */
const zoneLine = (zone: string) => `the wearer's zone ${zone} (${clockIn(new Date(), zone)} there now)`;

function present(values: (number | null)[]): number[] {
  return values.filter((v): v is number => v !== null);
}

function table(mode: Mode, runs: LineRun[]): string {
  const rows: string[][] = [['line', 'right', ...(mode === 'audio' ? ['heard p50', 'p90'] : []), 'first word p50', 'p90', 'whole line p50', 'p90', 'wrong']];
  const ids = [...new Set(runs.map((r) => r.id))];
  for (const id of ids) {
    const mine = runs.filter((r) => r.id === id);
    const h = summarize(present(mine.map((r) => r.ms.heard)));
    const w = summarize(present(mine.map((r) => r.ms.firstWords)));
    const d = summarize(present(mine.map((r) => r.ms.done)));
    rows.push([
      id,
      `${mine.filter((r) => r.right).length}/${mine.length}`,
      ...(mode === 'audio' ? [fmt(h.p50), fmt(h.p90)] : []),
      fmt(w.p50),
      fmt(w.p90),
      fmt(d.p50),
      fmt(d.p90),
      [...new Set(mine.filter((r) => !r.right).map((r) => r.why))].join(', '),
    ]);
  }
  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  return rows.map((r) => r.map((cell, i) => cell.padEnd(widths[i])).join('  ').trimEnd()).join('\n');
}

function totals(runs: LineRun[]) {
  return {
    runs: runs.length,
    right: runs.filter((r) => r.right).length,
    heard: summarize(present(runs.map((r) => r.ms.heard))),
    firstWords: summarize(present(runs.map((r) => r.ms.firstWords))),
    done: summarize(present(runs.map((r) => r.ms.done))),
  };
}

function printTotals(mode: Mode, t: ReturnType<typeof totals>): void {
  console.log(`\n${t.right} of ${t.runs} line runs right (kind, person and holds).`);
  const from = mode === 'audio' ? 'from the end of speech' : 'from the typed line';
  const show = (name: string, s: { n: number; p50: number; p90: number; max: number }) =>
    console.log(`  ${name.padEnd(16)} median ${fmt(s.p50)} ms, slowest in ten ${fmt(s.p90)} ms, max ${fmt(s.max)} ms (n ${s.n})`);
  console.log(`Times ${from}:`);
  if (mode === 'audio') show('heard sentence', t.heard);
  show('first word', t.firstWords);
  show('whole line', t.done);
}

/** A new result file's path without its extension: results/<UTC date>-<name>[-<tag>][-<n>]. */
function resultBase(name: Mode | 'scenes', tag: string | undefined): string {
  const dir = join(HERE, 'results');
  mkdirSync(dir, { recursive: true });
  const base = join(dir, `${new Date().toISOString().slice(0, 10)}-${name}${tag ? `-${tag.replace(/[^\w.-]/g, '_')}` : ''}`);
  let file = base;
  for (let i = 2; existsSync(`${file}.json`); i += 1) file = `${base}-${i}`;
  return file;
}

/** Plays the scenes of a conversation and writes the raw results and the report next to each other. */
async function runScenes(url: string, repeat: number, tag: string | undefined, o: { kinds: string | undefined; half: string; parallel: string; quiet: string; zone: string }): Promise<void> {
  const named = o.kinds === undefined ? null : o.kinds.split(',').map((k) => k.trim());
  const kinds = named === null ? null : named.filter(isKind);
  if (named !== null && kinds?.length !== named.length) throw new Error(`--kind takes some of: ${Object.keys(KIND_NAMES).join(', ')}`);
  if (o.half !== 'tune' && o.half !== 'held' && o.half !== 'all') throw new Error('--half must be tune, held or all');
  const parallel = Number(o.parallel);
  const quietMs = Number(o.quiet);
  if (!Number.isInteger(parallel) || parallel < 1) throw new Error('--parallel must be a whole number of 1 or more');
  if (!Number.isInteger(quietMs) || quietMs < 500) throw new Error('--quiet must be a whole number of ms, 500 or more');
  const picked = pick(SCENES, kinds, o.half);
  const scenes = Array.from({ length: repeat }, () => picked).flat();
  const lines = scenes.reduce((n, s) => n + s.lines.length, 0);
  console.log(`\nscenes against ${url}: ${scenes.length} scenes, ${lines} lines, ${parallel} at a time, quiet after ${quietMs} ms, ${zoneLine(o.zone)}`);
  const options: PlayOptions = { url, quietMs, tailMaxMs: SCENE_TAIL_MAX_MS, zone: o.zone };
  const began = new Date().toISOString();
  const results = await playAll(scenes, options, parallel, (r) => process.stdout.write(r.error ? 'e' : r.lines.every((l) => l.ok) ? '.' : 'x'));
  process.stdout.write('\n');
  const at = new Date().toISOString();
  const text = report(results, { url, at, began, quietMs, zone: o.zone, census: SCENES });
  const base = resultBase('scenes', tag);
  writeFileSync(`${base}.json`, `${JSON.stringify({ at, began, url, zone: o.zone, quietMs, parallel, results, tally: tally(results) }, null, 2)}\n`);
  writeFileSync(`${base}.md`, text);
  console.log(text);
  console.log(`Wrote ${base}.json and ${base}.md`);
}

// ---------- the run ----------

function readAccountLines(file: string): Line[] {
  const raw: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const ok = (l: unknown): l is Line => {
    const x = l as Line;
    return typeof x === 'object' && x !== null && typeof x.id === 'string' && typeof x.say === 'string' && (x.kind === 'ask' || x.kind === 'tell' || x.kind === 'world') &&
      (typeof x.person === 'string' || x.person === null) && Array.isArray(x.holds) && x.holds.every((g) => Array.isArray(g) && g.every((w) => typeof w === 'string'));
  };
  if (!Array.isArray(raw) || !raw.every(ok)) throw new Error('--lines must hold a JSON array of { id, say, kind, person, holds }');
  return raw;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      typed: { type: 'boolean', default: false },
      audio: { type: 'boolean', default: false },
      url: { type: 'string', default: 'ws://127.0.0.1:8787/session' },
      repeat: { type: 'string', default: '1' },
      tag: { type: 'string' },
      account: { type: 'boolean', default: false },
      lines: { type: 'string' },
      scenes: { type: 'boolean', default: false },
      kind: { type: 'string' },
      half: { type: 'string', default: 'all' },
      parallel: { type: 'string', default: '1' },
      quiet: { type: 'string', default: String(SCENE_QUIET_MS) },
      zone: { type: 'string' },
      census: { type: 'boolean', default: false },
    },
  });
  if (values.census) {
    console.log(censusText(SCENES).join('\n'));
    return;
  }
  const repeat = Number(values.repeat);
  if (!Number.isInteger(repeat) || repeat < 1) throw new Error('--repeat must be a whole number of 1 or more');
  const url = values.url;

  if (values.account) {
    // The owner's own account: typed lines only, nothing written into the repository, no text printed.
    const key = process.env.CHESLY_API_KEY ?? '';
    if (!/^ck_live_\S{16,}$/.test(key)) throw new Error('--account needs a Chesly key in CHESLY_API_KEY');
    if (!values.lines) throw new Error('--account needs --lines <file.json> from outside the repository');
    const lines = readAccountLines(values.lines);
    const zone = zoneOf(values.zone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'), new Date());
    const hello: Hello = { t: 'hello', v: 1, mode: 'account', cheslyKey: key, listen: 'hold', zone };
    const runs: LineRun[] = [];
    for (let r = 1; r <= repeat; r += 1) for (const line of lines) runs.push(await runTyped(url, hello, line, r));
    console.log(table('typed', runs));
    printTotals('typed', totals(runs));
    return;
  }

  const zone = zoneOf(values.zone, new Date());
  if (values.scenes) return runScenes(url, repeat, values.tag, { kinds: values.kind, half: values.half, parallel: values.parallel, quiet: values.quiet, zone });

  const modes: Mode[] = [];
  if (values.typed || !values.audio) modes.push('typed');
  if (values.audio) modes.push('audio');

  for (const mode of modes) {
    const lines = mode === 'typed' ? [...LINES, ...TYPED_LINES, ...WORLD_LINES] : [...LINES, ...NAMED];
    console.log(`\n${mode} bench against ${url}, ${lines.length} lines, ${repeat} repeat(s), ${zoneLine(zone)}`);
    const runs: LineRun[] = [];
    for (let r = 1; r <= repeat; r += 1) {
      for (const line of lines) {
        const run = mode === 'typed' ? await runTyped(url, sampleHello('hold', zone), line, r) : await runAudio(url, zone, line, r);
        runs.push(run);
        process.stdout.write(run.right ? '.' : 'x');
      }
    }
    process.stdout.write('\n');
    console.log(table(mode, runs));
    const t = totals(runs);
    printTotals(mode, t);

    let notForFidget: Awaited<ReturnType<typeof runNotForFidget>> | null = null;
    let worldUnnamed: Awaited<ReturnType<typeof runNotForFidget>> | null = null;
    let aboutFidget: Awaited<ReturnType<typeof runNotForFidget>> | null = null;
    let cannotKnow: Awaited<ReturnType<typeof runNotForFidget>> | null = null;
    if (mode === 'typed') {
      notForFidget = await runNotForFidget(url, zone, NOT_FOR_FIDGET);
      console.log(`Not for Fidget: ${notForFidget.caught} of ${notForFidget.of} lines caught (should be 0).`);
      worldUnnamed = await runNotForFidget(url, zone, WORLD_UNNAMED);
      console.log(`The world with no name: ${worldUnnamed.caught} of ${worldUnnamed.of} lines caught (should be 0).`);
      aboutFidget = await runNotForFidget(url, zone, ABOUT_FIDGET);
      console.log(`About Fidget, not to him: ${aboutFidget.caught} of ${aboutFidget.of} lines caught (should be 0).`);
      cannotKnow = await runNotForFidget(url, zone, CANNOT_KNOW);
      console.log(`He cannot know, said near him: ${cannotKnow.lit} of ${cannotKnow.of} lines lit the lens, caught or whispered (should be 0).`);
    }

    let runOn: { runs: RunOnRun[]; early: number; fromQuestion: { firstWords: ReturnType<typeof summarize>; done: ReturnType<typeof summarize> } } | null = null;
    let thinking: Awaited<ReturnType<typeof runThinking>> | null = null;
    if (mode === 'audio') {
      console.log(`\nRun on: ${RUN_ON.length} questions the speaker keeps talking after`);
      const onRuns: RunOnRun[] = [];
      for (let r = 1; r <= repeat; r += 1) {
        for (const line of RUN_ON) {
          const run = await runRunOn(url, zone, line, r);
          onRuns.push(run);
          process.stdout.write(run.right ? '.' : 'x');
        }
      }
      process.stdout.write('\n');
      console.log(runOnTable(onRuns));
      runOn = {
        runs: onRuns,
        early: onRuns.filter((r) => r.early).length,
        fromQuestion: { firstWords: summarize(present(onRuns.map((r) => r.fromQuestion.firstWords))), done: summarize(present(onRuns.map((r) => r.fromQuestion.done))) },
      };
      console.log(`\n${onRuns.filter((r) => r.right).length} of ${onRuns.length} right, ${runOn.early} caught before the pause.`);
      console.log(`From the end of the question: first word median ${fmt(runOn.fromQuestion.firstWords.p50)} ms, slowest in ten ${fmt(runOn.fromQuestion.firstWords.p90)} ms.`);
      console.log(`\nThinking aloud: ${THINKING.length} lines`);
      thinking = await runThinking(url, zone);
      console.log(`Thinking aloud: ${thinking.caught} of ${thinking.of} lines caught (should be 0).`);
    }

    const file = `${resultBase(mode, values.tag)}.json`;
    const result = { at: new Date().toISOString(), url, zone, mode, repeat, tag: values.tag ?? null, totals: t, notForFidget, worldUnnamed, aboutFidget, cannotKnow, runOn, thinking, runs };
    writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
    console.log(`Wrote ${file}`);
  }
}

main().catch((err: unknown) => {
  console.error(`bench: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
