// The voices bench: how often a voice he knows is named right, and how often a name is wrong, with the server's own matcher
// (server/src/engine/voiceprint.ts) through a running embedder (--embed <url>: server/embedder/server.py, or the container).
// Day one is a conversation at a table: each person says who they are ("Hi, I'm Leo, nice to meet you.", about 2.5 s), then their
// first two lines, in turn; each line joins a voice of the conversation or starts one (tell, with the conversation's voices present),
// and a voice that grows takes in another it now matches (foldsInto), as a session does. The voice that holds a person's introduction
// is theirs (one that holds two introductions names nobody). Day two, with nobody present: every person's last two lines, and every
// line of four voices nobody knows (three like Jonas, Leo and the wearer), against the voices kept. Two tables: two people, and four.
// Writes results/voices/<UTC date>-voices-prints[-<n>].json and prints the rates. `npm run voices -w bench -- --embed <url>` bundles
// it with the server's matcher and runs it.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { FOLD_BAR, JOIN_BAR, JOIN_GAP, NAME_BAR, NAME_GAP, PRINT_MIN_SECS, foldsInto, joined, printOf, tell, trimmed, type Printed } from '../server/src/engine/voiceprint.ts';
import { BENCH_VOICES } from './voices-data.ts';

/** The people at each table. */
export const TABLES: readonly (readonly string[])[] = [['leo', 'mia'], ['leo', 'mia', 'jonas', 'sophia']];

export interface Row { known: string[]; who: string; line: number; named: string | null; ms: number; day: 1 | 2; voice?: string | null }

/** The rates of day two: a known voice's lines named right and named wrong, and lines of voices not at the table given a name. */
export function rates(rows: Row[]): { knownLines: number; right: number; wrongKnown: number; otherLines: number; wrongOther: number } {
  const two = rows.filter((r) => r.day === 2);
  const known = two.filter((r) => r.known.includes(r.who));
  const other = two.filter((r) => !r.known.includes(r.who));
  return {
    knownLines: known.length,
    right: known.filter((r) => r.named === r.who).length,
    wrongKnown: known.filter((r) => r.named !== null && r.named !== r.who).length,
    otherLines: other.length,
    wrongOther: other.filter((r) => r.named !== null).length,
  };
}

/** Day one: of a person's lines after their introduction, how many joined their own voice, and how many another person's. */
export function joins(rows: Row[]): { lines: number; own: number; others: number } {
  const one = rows.filter((r) => r.day === 1 && r.line > 0);
  return { lines: one.length, own: one.filter((r) => r.voice === r.who).length, others: one.filter((r) => r.voice !== null && r.voice !== undefined && r.voice !== r.who).length };
}

function pcmOf(path: string): Uint8Array {
  return new Uint8Array(readFileSync(new URL(path, import.meta.url))).subarray(44);
}

async function main(): Promise<void> {
  const at = process.argv.indexOf('--embed');
  const url = at > 0 ? process.argv[at + 1] : undefined;
  if (url === undefined) {
    console.error('voices: give --embed <the embedder\'s url>');
    process.exit(1);
  }
  const printOfFile = async (file: string): Promise<{ print: Float32Array; secs: number; ms: number }> => {
    const sound = trimmed(pcmOf(file));
    const t0 = performance.now();
    const res = await fetch(new URL('/embed', url), { method: 'POST', body: sound.slice().buffer as ArrayBuffer });
    const print = res.ok ? printOf(await res.json()) : null;
    if (print === null) throw new Error(`voices: no print for ${file}`);
    return { print, secs: sound.length / 32_000, ms: Math.round(performance.now() - t0) };
  };
  const rows: Row[] = [];
  for (const table of TABLES) {
    // Day one: the conversation. kept: every voice made; holds: the introductions each voice holds.
    let kept: (Printed & { intros: string[] })[] = [];
    const present = new Set<string>();
    let made = 0;
    const said = [...table.map((who) => ({ who, line: 0, file: `./fixtures/voices/${who}-intro.wav` })),
      ...[1, 2].flatMap((n) => table.map((who) => ({ who, line: n, file: `./fixtures/voices/${who}-${n}.wav` })))];
    for (const s of said) {
      const p = await printOfFile(s.file);
      const heard = tell(p.print, p.secs, kept, present);
      let voice: string | null = null;
      if (heard.kind === 'new') {
        voice = `v${(made += 1)}`;
        kept = [{ id: voice, print: p.print, secs: p.secs, intros: [] }, ...kept];
      } else if (heard.kind === 'voice') {
        voice = heard.id;
        let k = kept.find((x) => x.id === voice)!;
        if (heard.joins) {
          k = { ...k, ...joined(k.print, k.secs, p.print, p.secs) };
          for (const o of foldsInto(k, kept.filter((x) => x.id !== k.id && present.has(x.id)))) {
            k = { ...k, ...joined(k.print, k.secs, o.print, o.secs), intros: [...k.intros, ...(o as typeof k).intros] };
            kept = kept.filter((x) => x.id !== o.id);
            for (const r of rows) if (r.voice === o.id) r.voice = k.id;
          }
          kept = [k, ...kept.filter((x) => x.id !== k.id)];
        }
      }
      if (voice !== null) {
        present.add(voice);
        if (s.line === 0) kept = kept.map((x) => (x.id === voice ? { ...x, intros: [...x.intros, s.who] } : x));
      }
      rows.push({ known: [...table], who: s.who, line: s.line, named: null, ms: p.ms, day: 1, voice });
    }
    // Each voice is its introduction's person; one with two introductions is nobody.
    const owner = (id: string | null | undefined) => { const k = kept.find((x) => x.id === id); return k !== undefined && k.intros.length === 1 ? k.intros[0] : null; };
    for (const r of rows) if (r.day === 1 && r.known.join() === table.join()) r.voice = owner(r.voice) ?? (r.voice === null ? null : 'held');
    // Day two: nobody present.
    const day2 = BENCH_VOICES.flatMap((v) => v.lines.map((_, i) => ({ who: v.who, line: i + 1 })))
      .filter((j) => !table.includes(j.who) || j.line > 2);
    for (const j of day2) {
      const p = await printOfFile(`./fixtures/voices/${j.who}-${j.line}.wav`);
      const heard = tell(p.print, p.secs, kept, new Set());
      rows.push({ known: [...table], ...j, named: heard.kind === 'voice' ? owner(heard.id) : null, ms: p.ms, day: 2 });
    }
    const mine = rows.filter((x) => x.known.join() === table.join());
    const j = joins(mine);
    const r = rates(mine);
    console.log(`${table.length} at the table (${table.join(', ')}): day one ${j.own}/${j.lines} lines in their own voice, ${j.others} in another's; day two named right ${r.right}/${r.knownLines}, named wrong ${r.wrongKnown}/${r.knownLines}; voices not known given a name ${r.wrongOther}/${r.otherLines}`);
  }
  const day = new Date().toISOString().slice(0, 10);
  mkdirSync(new URL('./results/voices/', import.meta.url), { recursive: true });
  let file = `./results/voices/${day}-voices-prints.json`;
  for (let n = 2; existsSync(new URL(file, import.meta.url)); n += 1) file = `./results/voices/${day}-voices-prints-${n}.json`;
  const how = { by: 'print', bar: NAME_BAR, gap: NAME_GAP, join: JOIN_BAR, joinGap: JOIN_GAP, fold: FOLD_BAR, printMin: PRINT_MIN_SECS };
  writeFileSync(new URL(file, import.meta.url), `${JSON.stringify({ at: new Date().toISOString(), ...how, tables: TABLES, rows }, null, 1)}\n`);
  console.log(`voices: wrote ${file}`);
}

if (process.argv[1]?.endsWith('voices.mjs') || process.argv[1]?.endsWith('voices.ts')) await main();
