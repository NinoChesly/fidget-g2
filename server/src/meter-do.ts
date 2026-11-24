// The one meter object: wraps MeterCore and keeps each UTC day's Jev total in its SQLite storage,
// so the sample inbox's daily cap survives the object going to sleep.

import { DurableObject } from 'cloudflare:workers';
import { numberVar, utcDay, type Env } from './env';
import { MeterCore } from './meter';

export class MeterDO extends DurableObject<Env> {
  private readonly core: MeterCore;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.core = new MeterCore({
      opensPerMinute: numberVar(env.OPENS_PER_MINUTE, 60),
      jevPerDay: numberVar(env.JEV_SAMPLE_TOKENS_PER_DAY, 25_000_000),
    });
    const sql = ctx.storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS jev (day TEXT PRIMARY KEY, total INTEGER NOT NULL)');
    const day = utcDay(Date.now());
    const row = sql.exec<{ total: number }>('SELECT total FROM jev WHERE day = ?', day).toArray()[0];
    this.core.restore(day, row ? Number(row.total) : 0);
  }

  /** May this address open one more session now? */
  open(address: string): boolean {
    return this.core.open(address, Date.now());
  }

  /** Adds the sample inbox's Jev tokens to today's total and says whether it is still within the cap. */
  jev(tokens: number): boolean {
    const day = utcDay(Date.now());
    const { allowed, total } = this.core.jev(tokens, day);
    this.ctx.storage.sql.exec(
      'INSERT INTO jev (day, total) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET total = excluded.total',
      day,
      total,
    );
    return allowed;
  }
}
