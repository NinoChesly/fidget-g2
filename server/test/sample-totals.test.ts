// The sample inbox's daily totals for everyone, beside each address's share: what wrangler.jsonc sets, and what the meter
// does with those values when the day's total runs out before any one address's share.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MeterCore } from '../src/meter';

const server = join(import.meta.dirname, '..');
// wrangler.jsonc holds whole-line comments only
const vars = (JSON.parse(readFileSync(join(server, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, '')) as { vars: Record<string, string> }).vars;
const n = (name: string): number => Number(vars[name]);

describe('the sample inbox\'s daily totals for everyone', () => {
  it('are 25,000,000 of Jev\'s tokens, 25,000,000 of the writer\'s and 360,000 seconds of sound', () => {
    expect(n('JEV_SAMPLE_TOKENS_PER_DAY')).toBe(25_000_000);
    expect(n('CLAUDE_SAMPLE_TOKENS_PER_DAY')).toBe(25_000_000);
    expect(n('SAMPLE_AUDIO_SECS_PER_DAY')).toBe(360_000);
  });

  it('sit beside the shares per address, each total above its share', () => {
    expect(n('JEV_SAMPLE_TOKENS_PER_ADDRESS')).toBe(5_000_000);
    expect(n('CLAUDE_SAMPLE_TOKENS_PER_ADDRESS')).toBe(5_000_000);
    expect(n('SAMPLE_AUDIO_SECS_PER_ADDRESS')).toBe(36_000);   // ten hours: a microphone left on in a shared room does not rest its address within a working day
    for (const spend of ['JEV_SAMPLE_TOKENS', 'CLAUDE_SAMPLE_TOKENS', 'SAMPLE_AUDIO_SECS']) {
      expect(n(`${spend}_PER_DAY`), spend).toBeGreaterThan(n(`${spend}_PER_ADDRESS`));
    }
  });

  it('stop everyone once spent, though each address is within its share, and start over the next day', () => {
    const m = new MeterCore({
      opensPerMinute: 60,
      jevPerDay: n('JEV_SAMPLE_TOKENS_PER_DAY'), jevPerAddress: n('JEV_SAMPLE_TOKENS_PER_ADDRESS'),
      claudePerDay: n('CLAUDE_SAMPLE_TOKENS_PER_DAY'), claudePerAddress: n('CLAUDE_SAMPLE_TOKENS_PER_ADDRESS'),
      audioPerDay: n('SAMPLE_AUDIO_SECS_PER_DAY'), audioPerAddress: n('SAMPLE_AUDIO_SECS_PER_ADDRESS'),
    });
    const day = '2026-11-28';
    // Five addresses use 4,999,995 of the writer's tokens each: within their shares, 25 tokens short of the day's total, which a sixth then fills.
    for (let i = 1; i <= 5; i++) expect(m.claude(`198.51.100.${i}`, 4_999_995, day).allowed).toBe(true);
    expect(m.claude('198.51.100.6', 25, day).allowed).toBe(true);
    // A seventh address, far within its own share, finds the day's total spent.
    expect(m.claude('198.51.100.7', 1, day)).toEqual({ allowed: false, total: 25_000_001 });
    expect(m.claude('198.51.100.7', 1, '2026-11-29')).toEqual({ allowed: true, total: 1 });
  });
});
