// What a run cost. A server started with the var USAGE set to 1 answers GET /usage with its meter's totals since its state folder
// was made, so the difference between two readings is what was spent between them, also across midnight UTC. The bench prices
// that difference, keeps it in a ledger file, and holds a run under a cap.
//
// The difference holds everything that server metered in between: two benches on one server at once each count the other's lines.

import { mkdirSync, readFileSync, renameSync, rmdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** One speed's use of the writer: requests sent (a hedged second one counts) and the provider's own token numbers (thinking is inside output). */
export interface WriterUse { requests: number; input: number; output: number; cacheRead: number; cacheWrite: number }

/** The meter's totals, as GET /usage gives them. */
export interface Usage { jev: { calls: number; tokens: number }; writer: { standard: WriterUse; fast: WriterUse } }

/** What a run spent: the lines the bench said, the meter's difference over the run, and its price in USD. */
export interface Spend extends Usage { lines: number; usd: { claude: number; jev: number } }

/** USD per million tokens: the writer at each speed, and Jev. */
export const PRICES = {
  standard: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  fast: { input: 8, output: 40, cacheRead: 0.4, cacheWrite: 10 },
  jev: 0.042,
} as const;

const SPEEDS = ['standard', 'fast'] as const;
const TOKENS = ['input', 'output', 'cacheRead', 'cacheWrite'] as const;
const WRITER_FIELDS = ['requests', ...TOKENS] as const;

/** The least a reader of /usage needs of fetch, so a test can stand in for the server. */
export type Get = (url: string) => Promise<{ status: number; json(): Promise<unknown> }>;

// ---------- reading the meter ----------

/** Where a server's meter is, from the address of its sessions: ws://host/session gives http://host/usage. */
export function usageUrl(session: string): string {
  const u = new URL(session);
  u.protocol = u.protocol === 'wss:' ? 'https:' : u.protocol === 'ws:' ? 'http:' : u.protocol;
  u.pathname = '/usage';
  u.search = '';
  u.hash = '';
  return u.toString();
}

const count = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** The meter's totals out of an answer's body, or null when the body is not the meter. */
export function readUsage(body: unknown): Usage | null {
  const b = body as { jev?: Record<string, unknown>; writer?: Record<string, Record<string, unknown> | undefined> } | null;
  if (typeof b !== 'object' || b === null || typeof b.jev !== 'object' || b.jev === null || typeof b.writer !== 'object' || b.writer === null) return null;
  if (!count(b.jev.calls) || !count(b.jev.tokens)) return null;
  const speed = (s: Record<string, unknown> | undefined): WriterUse | null => {
    if (typeof s !== 'object' || s === null || !WRITER_FIELDS.every((f) => count(s[f]))) return null;
    return { requests: s.requests as number, input: s.input as number, output: s.output as number, cacheRead: s.cacheRead as number, cacheWrite: s.cacheWrite as number };
  };
  const standard = speed(b.writer.standard);
  const fast = speed(b.writer.fast);
  if (standard === null || fast === null) return null;
  return { jev: { calls: b.jev.calls, tokens: b.jev.tokens }, writer: { standard, fast } };
}

/**
 * The meter's totals of the server whose sessions open at `session`, or null for a server that does not meter: a 404, any answer
 * that is not the meter's. A server that cannot be reached throws.
 */
export async function usage(session: string, get: Get = fetch): Promise<Usage | null> {
  const res = await get(usageUrl(session));
  if (res.status !== 200) return null;
  return readUsage(await res.json().catch(() => null));
}

// ---------- the price ----------

const usd = (n: number) => Math.round(n * 1e6) / 1e6;

/** The price of a use in USD: the writer's tokens at each speed's prices, and Jev's. */
export function cost(u: Usage): Spend['usd'] {
  let claude = 0;
  for (const s of SPEEDS) for (const f of TOKENS) claude += (u.writer[s][f] * PRICES[s][f]) / 1e6;
  return { claude: usd(claude), jev: usd((u.jev.tokens * PRICES.jev) / 1e6) };
}

function flat(u: Usage): number[] {
  return [u.jev.calls, u.jev.tokens, ...SPEEDS.flatMap((s) => WRITER_FIELDS.map((f) => u.writer[s][f]))];
}

/**
 * What was spent between two readings, with the lines said meanwhile. A later reading that is below the earlier one anywhere means
 * the server's state folder was made anew in between: then the later reading alone is the spend, which is the least it can be.
 */
export function spendOf(before: Usage, after: Usage, lines: number): Spend {
  const b = flat(before);
  const anew = flat(after).some((n, i) => n < b[i]);
  const less = (x: number, y: number) => (anew ? x : x - y);
  const speed = (s: (typeof SPEEDS)[number]): WriterUse => ({
    requests: less(after.writer[s].requests, before.writer[s].requests),
    input: less(after.writer[s].input, before.writer[s].input),
    output: less(after.writer[s].output, before.writer[s].output),
    cacheRead: less(after.writer[s].cacheRead, before.writer[s].cacheRead),
    cacheWrite: less(after.writer[s].cacheWrite, before.writer[s].cacheWrite),
  });
  const u: Usage = { jev: { calls: less(after.jev.calls, before.jev.calls), tokens: less(after.jev.tokens, before.jev.tokens) }, writer: { standard: speed('standard'), fast: speed('fast') } };
  return { lines, ...u, usd: cost(u) };
}

const num = (n: number) => n.toLocaleString('en-US');
const money = (n: number) => `$${n.toFixed(4)}`;

/** A run's spend as one line; "spend: not metered" for a server with no meter. */
export function spendLine(s: Spend | null): string {
  if (s === null) return 'spend: not metered';
  const speed = (name: (typeof SPEEDS)[number]) => {
    const w = s.writer[name];
    const cache = w.cacheRead + w.cacheWrite > 0 ? `, cache ${num(w.cacheRead)} read and ${num(w.cacheWrite)} written` : '';
    return `${num(w.requests)} ${name}: ${num(w.input)} in, ${num(w.output)} out${cache}`;
  };
  const requests = s.writer.standard.requests + s.writer.fast.requests;
  return `spend: ${num(s.lines)} lines said. Jev: ${num(s.jev.calls)} calls, ${num(s.jev.tokens)} tokens, ${money(s.usd.jev)}. `
    + `Writer: ${num(requests)} requests (${speed('standard')}; ${speed('fast')}), ${money(s.usd.claude)} for Claude.`;
}

// ---------- the ledger ----------

/** The most a campaign may spend, in USD; null for no cap. */
export interface Caps { claude: number | null; jev: number | null }

/**
 * One run in the ledger: when it began, its tag and mode, where it ran, and its spend (with the lines said). running: the run has
 * not ended, and the spend is what it had at its last check. stopped: why it ended early.
 */
export interface LedgerEntry { id: string; at: string; tag: string | null; mode: string; url: string; spend: Spend; running?: true; stopped?: string; caps?: Caps }

export interface LedgerTotal { runs: number; lines: number; claude: number; jev: number }

const LOCK_TRIES = 200;
const LOCK_WAIT_MS = 25;

/** Every run in a ledger file; none for a file that is not there. A file that is not a ledger throws, so nothing writes over it. */
export function readLedger(file: string): LedgerEntry[] {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as { code?: string }).code === 'ENOENT') return [];
    throw err;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    raw = null;
  }
  const ok = (e: unknown) => typeof e === 'object' && e !== null && typeof (e as LedgerEntry).id === 'string' && readUsage((e as LedgerEntry).spend) !== null
    && count((e as LedgerEntry).spend.usd?.claude) && count((e as LedgerEntry).spend.usd?.jev) && count((e as LedgerEntry).spend.lines);
  if (!Array.isArray(raw) || !raw.every(ok)) throw new Error(`${file} is not a ledger: a JSON list of runs, each with its spend`);
  return raw as LedgerEntry[];
}

/** Runs `fn` while holding the ledger's lock (a folder beside it), so two benches writing one ledger lose no run. */
function locked<T>(file: string, fn: () => T): T {
  const lock = `${file}.lock`;
  mkdirSync(dirname(file), { recursive: true });
  for (let i = 0; ; i += 1) {
    try {
      mkdirSync(lock);
      break;
    } catch {
      if (i >= LOCK_TRIES) throw new Error(`the ledger ${file} is locked: remove the folder ${lock} if no bench is writing it`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, LOCK_WAIT_MS);
    }
  }
  try {
    return fn();
  } finally {
    rmdirSync(lock);
  }
}

/** Writes a run into the ledger: in the place of the entry with its id, or at the end. Every run the ledger holds after it. */
export function record(file: string, entry: LedgerEntry): LedgerEntry[] {
  return locked(file, () => {
    const all = readLedger(file);
    const at = all.findIndex((e) => e.id === entry.id);
    if (at < 0) all.push(entry);
    else all[at] = entry;
    writeFileSync(`${file}.tmp`, `${JSON.stringify(all, null, 2)}\n`);
    renameSync(`${file}.tmp`, file);
    return all;
  });
}

export function ledgerTotal(entries: LedgerEntry[]): LedgerTotal {
  const t = { runs: entries.length, lines: 0, claude: 0, jev: 0 };
  for (const e of entries) {
    t.lines += e.spend.lines;
    t.claude += e.spend.usd.claude;
    t.jev += e.spend.usd.jev;
  }
  return { ...t, claude: usd(t.claude), jev: usd(t.jev) };
}

/** Which cap a total has reached, in words, or null while it is under both. */
export function reached(total: { claude: number; jev: number }, caps: Caps): string | null {
  if (caps.claude !== null && total.claude >= caps.claude) return `the cap for Claude is reached: ${money(total.claude)} of ${money(caps.claude)}`;
  if (caps.jev !== null && total.jev >= caps.jev) return `the cap for Jev is reached: ${money(total.jev)} of ${money(caps.jev)}`;
  return null;
}

/** A ledger's total and what is left under the caps: the caps given, else the ones the newest run that had any ran under. */
export function ledgerText(entries: LedgerEntry[], given: Caps): string[] {
  const t = ledgerTotal(entries);
  const kept = entries.findLast((e) => e.caps !== undefined)?.caps;
  const caps: Caps = { claude: given.claude ?? kept?.claude ?? null, jev: given.jev ?? kept?.jev ?? null };
  const running = entries.filter((e) => e.running).length;
  const left = (spent: number, cap: number | null) => (cap === null ? 'no cap' : `${money(Math.max(cap - spent, 0))} left of ${money(cap)}`);
  return [
    `${num(t.runs)} runs, ${num(t.lines)} lines said${running > 0 ? ` (${num(running)} not ended, counted as far as their last check)` : ''}.`,
    `Claude: ${money(t.claude)} spent, ${left(t.claude, caps.claude)}.`,
    `Jev: ${money(t.jev)} spent, ${left(t.jev, caps.jev)}.`,
  ];
}

// ---------- one run's meter ----------

export interface MeterOptions {
  url: string;            // where the server's sessions open
  mode: string;
  tag: string | null;
  ledger?: string;        // the ledger file; without one the caps hold this run alone
  caps: Caps;
  get?: Get;
  now?: () => Date;
  pause?: (ms: number) => Promise<void>;   // between two tries of a reading
}

export interface Meter {
  /** False for a server with no meter: nothing is counted, and no cap could be held. */
  readonly metered: boolean;
  /** After a scene or a line, with the lines said so far: writes the spend so far into the ledger, and says why the run must stop, or null. */
  check(lines: number): Promise<string | null>;
  /** At the run's end: the spend, written into the ledger with why the run stopped early, if it did. Null when not metered. */
  end(lines: number, stopped: string | null): Promise<Spend | null>;
}

const READ_TRIES = 3;
const READ_PAUSE_MS = 500;

/**
 * Reads the meter before a run. Refuses (throws) when the ledger's total has already reached a cap, and when a cap is asked of a
 * server with no meter, since no cap can be held there.
 */
export async function openMeter(o: MeterOptions): Promise<Meter> {
  const get = o.get ?? fetch;
  const now = o.now ?? (() => new Date());
  const pause = o.pause ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const capped = o.caps.claude !== null || o.caps.jev !== null;
  if (o.ledger !== undefined) {
    const full = reached(ledgerTotal(readLedger(o.ledger)), o.caps);
    if (full !== null) throw new Error(`no run starts: in the ledger ${o.ledger}, ${full}`);
  }
  const before = await usage(o.url, get);
  if (before === null && capped) throw new Error(`a cap needs a server that meters, and ${usageUrl(o.url)} gave no meter: start the server with the var USAGE set to 1, or run with no cap`);
  const began = now().toISOString();
  const id = `${began}-${o.mode}-${process.pid}`;
  let last: Usage | null = before;

  /** The meter, tried a few times; null when it cannot be read. */
  async function read(): Promise<Usage | null> {
    for (let i = 0; i < READ_TRIES; i += 1) {
      if (i > 0) await pause(READ_PAUSE_MS);
      const u = await usage(o.url, get).catch(() => null);
      if (u !== null) return u;
    }
    return null;
  }

  /** Writes the spend into the ledger. The total the caps count: the ledger's with this run in it, or this run's alone. */
  function write(spend: Spend, more: Pick<LedgerEntry, 'running' | 'stopped'>): { claude: number; jev: number } {
    if (o.ledger === undefined) return spend.usd;
    return ledgerTotal(record(o.ledger, { id, at: began, tag: o.tag, mode: o.mode, url: o.url, spend, ...(capped ? { caps: o.caps } : {}), ...more }));
  }

  return {
    metered: before !== null,
    async check(lines) {
      if (before === null || (!capped && o.ledger === undefined)) return null;
      const u = await read();
      if (u === null) return capped ? 'the spend could not be read, so the cap cannot be held' : null;
      last = u;
      try {
        return reached(write(spendOf(before, u, lines), { running: true }), o.caps);
      } catch (err) {
        return capped ? `the ledger could not be written, so the cap cannot be held (${err instanceof Error ? err.message : String(err)})` : null;
      }
    },
    async end(lines, stopped) {
      if (before === null) return null;
      const spend = spendOf(before, (await read()) ?? last ?? before, lines);
      write(spend, stopped === null ? {} : { stopped });
      return spend;
    },
  };
}
