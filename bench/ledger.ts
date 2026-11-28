// Prints a ledger's total and what is left under the caps.
//
//   node bench/ledger.ts --ledger <file.json> [--cap-claude-usd 40] [--cap-jev-usd 5]     (from the repository's root)
//
// With no cap given, the caps of the newest run in the ledger that had any are used. See spend.ts.

import { parseArgs } from 'node:util';
import { ledgerText, readLedger } from './spend.ts';

const { values } = parseArgs({ options: { ledger: { type: 'string' }, 'cap-claude-usd': { type: 'string' }, 'cap-jev-usd': { type: 'string' } } });

try {
  if (values.ledger === undefined) throw new Error('give the ledger file: --ledger <file.json>');
  const cap = (given: string | undefined): number | null => {
    if (given === undefined) return null;
    const n = Number(given);
    if (given.trim() === '' || !Number.isFinite(n) || n <= 0) throw new Error('a cap takes an amount in USD above 0');
    return n;
  };
  console.log(ledgerText(readLedger(values.ledger), { claude: cap(values['cap-claude-usd']), jev: cap(values['cap-jev-usd']) }).join('\n'));
} catch (err) {
  console.error(`ledger: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
