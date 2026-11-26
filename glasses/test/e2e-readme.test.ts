/// <reference types="node" />
// The scripted runs' README names every script the app can play and gives the runner's own bounds: the commands that play
// them, how many sends each may show, how long a run may take, and which cards log their state.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PLANS_TURN_HOUR } from '../../server/src/inbox/sample-data';
import { GALLERY_PARTS, SCRIPTS } from '../src/script';

/** A file of the app, as text, by its path from this folder. */
function read(path: string): string {
  return readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
}

const README = read('../e2e/README.md');
const RUNNER = read('../e2e/run.mjs');

/** Names as a sentence lists them, each in code marks: "`a`, `b` and `c`". */
function listed(names: string[], last = 'and'): string {
  const marked = names.map((name) => `\`${name}\``);
  return marked.length < 2 ? marked.join('') : `${marked.slice(0, -1).join(', ')} ${last} ${marked.at(-1)}`;
}

/** The minutes a constant of the runner gives, written there as `<n> * 60_000`. */
function minutes(name: string): string {
  const found = new RegExp(`const ${name} = (\\d+) \\* 60_000;`).exec(RUNNER);
  if (!found) throw new Error(`no ${name} in run.mjs`);
  return found[1];
}

describe('the README of the scripted runs', () => {
  const played = Object.keys(SCRIPTS).filter((name) => name !== 'gallery' && !name.startsWith('tour'));

  it('names every script the app can play, and every part of the gallery played alone', () => {
    for (const name of [...Object.keys(SCRIPTS), ...Object.keys(GALLERY_PARTS)]) expect(README, name).toContain(`\`${name}\``);
  });

  it('gives commands that between them play every script but the tour and the gallery, the ones that come by the clock alone', () => {
    const commands = [...README.matchAll(/^npm run e2e -w glasses -- --script (\S+)$/gm)].map((m) => m[1].split(','));
    expect(commands.flat().sort()).toEqual([...played].sort());
    expect(commands).toContainEqual(['arrives']);
    expect(commands.find((names) => names.includes('voices'))?.at(-1)).toBe('voices');
    expect(commands.find((names) => names.includes('incoming'))?.[0]).toBe('incoming');
  });

  it('gives each script the sends the runner lets it show, and the scripts that may show none', () => {
    const none = /const NO_SENDS = new Set\(\[([^\]]+)\]\);/.exec(RUNNER)?.[1].split(',').map((name) => name.trim().replace(/'/g, '')) ?? [];
    const table = /const SENDS_MOST = \{([^}]+)\};/.exec(RUNNER)?.[1] ?? '';
    const most = [...table.matchAll(/(\w+): (\d)/g)].map((m) => ({ name: m[1], sends: Number(m[2]) }));
    expect(none.length).toBeGreaterThan(0);
    expect([...none, ...most.map((s) => s.name)].sort()).toEqual([...played].sort());
    const one = most.filter((s) => s.sends === 1).map((s) => s.name);
    const two = most.filter((s) => s.sends === 2).map((s) => s.name);
    expect(one.length + two.length).toBe(most.length);
    expect(README).toContain(`when a \`sent\` card appeared in ${listed(none, 'or')}, when a script showed more \`sent\` cards than it sends (${listed(one)} one, ${listed(two)} two)`);
  });

  it('gives a run and the gallery the minutes the runner gives them', () => {
    const [run, gallery] = [minutes('LIMIT_MS'), minutes('GALLERY_LIMIT_MS')];
    expect(README).toContain(`or after ${run} minutes (${gallery} for the gallery), it stops the simulator`);
    expect(README).toContain(`The whole gallery may take ${gallery} minutes; a script run, ${run}.`);
  });

  it('names the cards whose line carries their state as the app logs them', () => {
    const line = /if \(([^)]+)\) return `fidget:card \$\{card\.k\} \$\{card\.state\}\$\{flags\}`;/.exec(read('../src/main.ts'))?.[1] ?? '';
    const kinds = [...line.matchAll(/card\.k === '(\w+)'/g)].map((m) => m[1]);
    expect(kinds.length).toBeGreaterThan(2);
    expect(README).toContain(`\`fidget:card <${kinds.slice(0, -1).join(', ')} or ${kinds.at(-1)}> <state>\``);
  });

  it('says from which hour the sample\'s plans are tomorrow\'s, where it quotes her question about tonight', () => {
    expect(README).toContain(`"Are we still on for 6 tonight?" above the draft (from ${PLANS_TURN_HOUR}:00 on the wearer's clock the sample's plans are tomorrow's`);
  });
});
