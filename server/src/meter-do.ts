// The one meter object: wraps MeterCore and keeps each UTC day's Jev total, writer total and audio total in its SQLite
// storage, so the sample inbox's daily caps survive the object going to sleep. What each address used is kept in memory only.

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
      audioPerAddress: numberVar(env.SAMPLE_AUDIO_SECS_PER_ADDRESS, 10_800),
      audioPerDay: numberVar(env.SAMPLE_AUDIO_SECS_PER_DAY, 360_000),
      claudePerDay: numberVar(env.CLAUDE_SAMPLE_TOKENS_PER_DAY, 75_000_000),
      claudePerAddress: numberVar(env.CLAUDE_SAMPLE_TOKENS_PER_ADDRESS, 15_000_000),
    });
    const sql = ctx.storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS jev (day TEXT PRIMARY KEY, total INTEGER NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS audio (day TEXT PRIMARY KEY, total INTEGER NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS claude (day TEXT PRIMARY KEY, total INTEGER NOT NULL)');
    const day = utcDay(Date.now());
    const row = sql.exec<{ total: number }>('SELECT total FROM jev WHERE day = ?', day).toArray()[0];
    this.core.restore(day, row ? Number(row.total) : 0);
    const heard = sql.exec<{ total: number }>('SELECT total FROM audio WHERE day = ?', day).toArray()[0];
    this.core.restoreAudio(day, heard ? Number(heard.total) : 0);
    const wrote = sql.exec<{ total: number }>('SELECT total FROM claude WHERE day = ?', day).toArray()[0];
    this.core.restoreClaude(day, wrote ? Number(wrote.total) : 0);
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

  /** Adds seconds of the sample inbox's audio from an address to today's totals and says whether both are still within their caps. */
  audio(address: string, secs: number): boolean {
    const day = utcDay(Date.now());
    const { allowed, total } = this.core.audio(address, secs, day);
    this.ctx.storage.sql.exec(
      'INSERT INTO audio (day, total) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET total = excluded.total',
      day,
      total,
    );
    return allowed;
  }

  /** Adds the tokens the sample inbox's writer spent for an address to today's totals and says whether both are still within their caps. */
  claude(address: string, tokens: number): boolean {
    const day = utcDay(Date.now());
    const { allowed, total } = this.core.claude(address, tokens, day);
    this.ctx.storage.sql.exec(
      'INSERT INTO claude (day, total) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET total = excluded.total',
      day,
      total,
    );
    return allowed;
  }
}
