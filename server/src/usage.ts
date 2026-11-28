// What a server's models were used for, as running totals since its storage was made: Jev's answers and their tokens, and the
// requests sent to the writer with their tokens as the provider counts them, by the speed each was sent at. Kept only by a
// server started with the var USAGE set to "1" (a test server), which answers GET /usage with them; any other server keeps
// none and answers that path as it answers any path it does not know. Plain code, so it is tested in Node; the meter object
// keeps the totals in its storage.

/** The speed a writer request is sent at: fast mode, or the provider's standard speed. */
export type Speed = 'standard' | 'fast';

/**
 * One writer request's tokens as the provider reports them: input read fresh, output (thinking is inside it), input read from
 * the cache and input written to it.
 */
export interface WriterUse { input: number; output: number; cacheRead: number; cacheWrite: number }

/** What GET /usage answers. requests: every request sent to the writer, second ones included. */
export interface Usage {
  jev: { calls: number; tokens: number };
  writer: Record<Speed, { requests: number } & WriterUse>;
}

/** What a session tells a server that keeps its usage: each answer of Jev's, and each writer request once it is over. */
export interface UsageSink {
  jev(tokens: number): void;
  writer(speed: Speed, use: WriterUse): void;
}

/** A total's name in storage and its new value. */
export type UsageRow = [name: string, total: number];

const PARTS = ['input', 'output', 'cacheRead', 'cacheWrite'] as const;

/** Whether a server keeps its usage: only one started with USAGE set to "1". */
export function keepsUsage(value: string | undefined): boolean {
  return value === '1';
}

/** Whether every writer request goes at standard speed: only on a server started with WRITER_SPEED set to "standard". */
export function standardSpeed(value: string | undefined): boolean {
  return value === 'standard';
}

/** The speed a request's params ask for: fast mode only when they say so. */
export function speedOf(params: Record<string, unknown>): Speed {
  return params.speed === 'fast' ? 'fast' : 'standard';
}

const whole = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : 0);

/** The running totals, by name. Each add returns the totals it changed, for storage. */
export class UsageTotals {
  private readonly totals = new Map<string, number>();

  /** What storage held when the object woke. */
  restore(rows: Iterable<{ name: string; total: number }>): void {
    this.totals.clear();
    for (const row of rows) this.totals.set(row.name, whole(Number(row.total)));
  }

  /** One answer of Jev's and the tokens it reported. */
  jev(tokens: number): UsageRow[] {
    return [this.add('jev.calls', 1), this.add('jev.tokens', tokens)];
  }

  /** One request sent to the writer, at the speed it was sent at, with the tokens it reported (none when it reported nothing). */
  writer(speed: Speed, use: WriterUse): UsageRow[] {
    const at: Speed = speed === 'fast' ? 'fast' : 'standard';
    return [this.add(`writer.${at}.requests`, 1), ...PARTS.map((part) => this.add(`writer.${at}.${part}`, use[part]))];
  }

  read(): Usage {
    const of = (name: string): number => this.totals.get(name) ?? 0;
    const at = (speed: Speed): Usage['writer'][Speed] => ({
      requests: of(`writer.${speed}.requests`), input: of(`writer.${speed}.input`), output: of(`writer.${speed}.output`),
      cacheRead: of(`writer.${speed}.cacheRead`), cacheWrite: of(`writer.${speed}.cacheWrite`),
    });
    return { jev: { calls: of('jev.calls'), tokens: of('jev.tokens') }, writer: { standard: at('standard'), fast: at('fast') } };
  }

  private add(name: string, amount: unknown): UsageRow {
    const total = (this.totals.get(name) ?? 0) + whole(amount);
    this.totals.set(name, total);
    return [name, total];
  }
}

/** The answer to GET /usage: the totals as JSON, never kept by a cache. */
export function usageAnswer(usage: Usage): Response {
  return new Response(JSON.stringify(usage), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
