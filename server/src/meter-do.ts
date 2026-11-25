// The one meter object: wraps MeterCore and keeps each UTC day's totals (Jev tokens, the writer's tokens, seconds of
// audio) and each address's share of them in its SQLite storage, so the sample inbox's daily caps survive the object
// going to sleep. How often an address opened sessions, and those it holds open, are kept in memory only: a deploy
// restarts the object along with every session.

import { DurableObject } from 'cloudflare:workers';
import { numberVar, utcDay, type Env } from './env';
import { MeterCore, addressKey, onThisMachine, type Spend } from './meter';

const SPENDS: readonly Spend[] = ['jev', 'audio', 'claude'];

export class MeterDO extends DurableObject<Env> {
  private readonly core: MeterCore;
  private today: string;   // the day whose shares storage holds

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.core = new MeterCore({
      opensPerMinute: numberVar(env.OPENS_PER_MINUTE, 60),
      sessionsPerAddress: numberVar(env.OPEN_SESSIONS_PER_ADDRESS, 6),
      jevPerDay: numberVar(env.JEV_SAMPLE_TOKENS_PER_DAY, 25_000_000),
      jevPerAddress: numberVar(env.JEV_SAMPLE_TOKENS_PER_ADDRESS, 5_000_000),
      audioPerAddress: numberVar(env.SAMPLE_AUDIO_SECS_PER_ADDRESS, 10_800),
      audioPerDay: numberVar(env.SAMPLE_AUDIO_SECS_PER_DAY, 360_000),
      claudePerDay: numberVar(env.CLAUDE_SAMPLE_TOKENS_PER_DAY, 75_000_000),
      claudePerAddress: numberVar(env.CLAUDE_SAMPLE_TOKENS_PER_ADDRESS, 15_000_000),
    });
    const sql = ctx.storage.sql;
    for (const spend of SPENDS) sql.exec(`CREATE TABLE IF NOT EXISTS ${spend} (day TEXT PRIMARY KEY, total INTEGER NOT NULL)`);
    sql.exec('CREATE TABLE IF NOT EXISTS shares (day TEXT NOT NULL, spend TEXT NOT NULL, address TEXT NOT NULL, total INTEGER NOT NULL, PRIMARY KEY (day, spend, address))');
    const day = utcDay(Date.now());
    this.today = day;
    const totalOf = (spend: Spend): number => Number(sql.exec<{ total: number }>(`SELECT total FROM ${spend} WHERE day = ?`, day).toArray()[0]?.total ?? 0);
    this.core.restore(day, totalOf('jev'));
    this.core.restoreAudio(day, totalOf('audio'));
    this.core.restoreClaude(day, totalOf('claude'));
    for (const row of sql.exec<{ spend: string; address: string; total: number }>('SELECT spend, address, total FROM shares WHERE day = ?', day).toArray()) {
      const spend = SPENDS.find((s) => s === row.spend);
      if (spend) this.core.restoreShare(spend, day, row.address, Number(row.total));
    }
    sql.exec('DELETE FROM shares WHERE day <> ?', day);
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

  /** Adds what an address spent to today's total and to its share, keeps both, and says whether both are still within their caps. */
  private spend(spend: Spend, address: string, amount: number): boolean {
    const day = utcDay(Date.now());
    const { allowed, total } = this.core.add(spend, address, amount, day);
    const sql = this.ctx.storage.sql;
    if (day !== this.today) {
      sql.exec('DELETE FROM shares WHERE day <> ?', day);   // a new day: the last one's shares are done with
      this.today = day;
    }
    sql.exec(`INSERT INTO ${spend} (day, total) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET total = excluded.total`, day, total);
    if (onThisMachine(address)) return allowed;   // it takes no share of the day
    sql.exec(
      'INSERT INTO shares (day, spend, address, total) VALUES (?, ?, ?, ?) ON CONFLICT(day, spend, address) DO UPDATE SET total = excluded.total',
      day,
      spend,
      addressKey(address),
      this.core.share(spend, address),
    );
    return allowed;
  }
}
