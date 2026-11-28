// The one meter object: wraps MeterCore and keeps each UTC day's totals (Jev tokens, the writer's tokens, seconds of
// audio) in its SQLite storage, so the sample inbox's daily caps survive the object going to sleep. What each address
// used, how often it opened sessions and those it holds open are kept in memory only: an address is never stored. On a server
// started with USAGE set to "1" it also keeps, in a table of their own, the running totals of what the models were used for.

import { DurableObject } from 'cloudflare:workers';
import { numberVar, utcDay, type Env } from './env';
import { MeterCore, type Spend } from './meter';
import { UsageTotals, keepsUsage, type Speed, type Usage, type UsageRow, type WriterUse } from './usage';

const SPENDS: readonly Spend[] = ['jev', 'audio', 'claude'];

export class MeterDO extends DurableObject<Env> {
  private readonly core: MeterCore;
  /** The running totals of what the models were used for; none on a server that keeps no usage. */
  private readonly usageTotals: UsageTotals | null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.core = new MeterCore({
      opensPerMinute: numberVar(env.OPENS_PER_MINUTE, 60),
      sessionsPerAddress: numberVar(env.OPEN_SESSIONS_PER_ADDRESS, 40),
      jevPerDay: numberVar(env.JEV_SAMPLE_TOKENS_PER_DAY, 25_000_000),
      jevPerAddress: numberVar(env.JEV_SAMPLE_TOKENS_PER_ADDRESS, 5_000_000),
      audioPerAddress: numberVar(env.SAMPLE_AUDIO_SECS_PER_ADDRESS, 10_800),
      audioPerDay: numberVar(env.SAMPLE_AUDIO_SECS_PER_DAY, 360_000),
      claudePerDay: numberVar(env.CLAUDE_SAMPLE_TOKENS_PER_DAY, 25_000_000),
      claudePerAddress: numberVar(env.CLAUDE_SAMPLE_TOKENS_PER_ADDRESS, 5_000_000),
    });
    const sql = ctx.storage.sql;
    for (const spend of SPENDS) sql.exec(`CREATE TABLE IF NOT EXISTS ${spend} (day TEXT PRIMARY KEY, total INTEGER NOT NULL)`);
    const day = utcDay(Date.now());
    const totalOf = (spend: Spend): number => Number(sql.exec<{ total: number }>(`SELECT total FROM ${spend} WHERE day = ?`, day).toArray()[0]?.total ?? 0);
    this.core.restore(day, totalOf('jev'));
    this.core.restoreAudio(day, totalOf('audio'));
    this.core.restoreClaude(day, totalOf('claude'));
    this.usageTotals = keepsUsage(env.USAGE) ? new UsageTotals() : null;
    if (this.usageTotals) {
      sql.exec('CREATE TABLE IF NOT EXISTS usage (name TEXT PRIMARY KEY, total INTEGER NOT NULL)');
      this.usageTotals.restore(sql.exec<{ name: string; total: number }>('SELECT name, total FROM usage').toArray());
    }
  }

  /** May this address open one more session now? If so, its place is held under the ticket until closed() with it. */
  open(address: string, ticket: string): boolean {
    return this.core.open(address, Date.now(), ticket);
  }

  /** The session let open under this ticket has closed. */
  closed(ticket: string): void {
    this.core.closed(ticket);
  }

  /** Is the sample inbox's day spent for this address, by everyone or by the address itself? */
  spent(address: string): boolean {
    return this.core.spent(address, utcDay(Date.now()));
  }

  /** Adds the sample inbox's Jev tokens for an address to today's totals and says whether both are still within their caps. */
  jev(address: string, tokens: number): boolean {
    return this.spend('jev', address, tokens);
  }

  /** Adds seconds of the sample inbox's audio from an address to today's totals and says whether both are still within their caps. */
  audio(address: string, secs: number): boolean {
    return this.spend('audio', address, secs);
  }

  /** Adds the tokens the sample inbox's writer spent for an address to today's totals and says whether both are still within their caps. */
  claude(address: string, tokens: number): boolean {
    return this.spend('claude', address, tokens);
  }

  /** One answer of Jev's and its tokens, added to the usage this server keeps; nothing on a server that keeps none. */
  usedJev(tokens: number): void {
    if (this.usageTotals) this.keep(this.usageTotals.jev(tokens));
  }

  /** One request sent to the writer, with its speed and its tokens, added to the usage this server keeps; nothing on a server that keeps none. */
  usedWriter(speed: Speed, use: WriterUse): void {
    if (this.usageTotals) this.keep(this.usageTotals.writer(speed, use));
  }

  /** The usage this server has kept since its storage was made, over all days; none on a server that keeps none. */
  usage(): Usage | null {
    return this.usageTotals ? this.usageTotals.read() : null;
  }

  private keep(rows: UsageRow[]): void {
    for (const [name, total] of rows) {
      this.ctx.storage.sql.exec('INSERT INTO usage (name, total) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET total = excluded.total', name, total);
    }
  }

  /** Adds what an address spent to today's total and to its share, keeps the total, and says whether both are still within their caps. */
  private spend(spend: Spend, address: string, amount: number): boolean {
    const day = utcDay(Date.now());
    const { allowed, total } = this.core.add(spend, address, amount, day);
    this.ctx.storage.sql.exec(`INSERT INTO ${spend} (day, total) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET total = excluded.total`, day, total);
    return allowed;
  }
}
