// The README, the six-minute path and the guide put the browser demo first and the simulator second, give the film, the
// live demo and the path for judges at the README's top, keep the path's steps inside the minutes its title gives, list
// every script the app has and every command of every workspace, and say no sentence twice.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..', '..');
const doc = (path: string): string => readFileSync(join(root, path), 'utf8');
const SITE = 'https://fidget.chesly.app';

describe('the docs a visitor reads first', () => {
  it('give the film on the site, the live demo and the path for judges at the README\'s top, before its picture', () => {
    const readme = doc('README.md');
    const top = readme.slice(0, readme.indexOf('!['));
    expect(top.split('\n').length).toBeLessThanOrEqual(10);
    expect(top).toContain(`- Watch the film (2:55): ${SITE}/#film\n- Try it now in your browser, no install: ${SITE}/app/\n- Judging? [Six minutes, step by step](JUDGES.md)\n`);
    // The site has the film at that place, and gives it that length.
    const site = doc('site/index.html');
    expect(site).toMatch(/<section id="film"/);
    expect(site).toContain('2:55');
  });

  it('call the path for judges by the minutes its steps take, in its title and in the README, with every step in order inside them', () => {
    const judges = doc('JUDGES.md');
    expect(judges.split('\n')[0]).toBe('# Fidget in six minutes');
    expect(doc('README.md')).toContain('[JUDGES.md](JUDGES.md) is a six-minute path through it.');
    const starts = [...judges.matchAll(/^## (\d):(\d\d) /gm)].map((m) => Number(m[1]) * 60 + Number(m[2]));
    expect(starts.length).toBeGreaterThanOrEqual(7);
    expect(starts[0]).toBe(0);
    for (let i = 1; i < starts.length; i += 1) expect(starts[i], `step ${i}`).toBeGreaterThan(starts[i - 1]);
    expect(starts.at(-1)).toBeLessThan(6 * 60);
    // What takes longer than the path stands after it, under a heading with no time.
    const more = judges.indexOf('\n## With five more minutes\n');
    expect(more).toBeGreaterThan(judges.lastIndexOf('\n## 5:30 '));
    for (const later of ['?script=voices', '?script=table', "Anna's new flat is on Mannerheimintie 12", '"Teach him my voice"']) expect(judges.indexOf(later), later).toBeGreaterThan(more);
    expect(judges.split('"Teach him my voice"').length - 1).toBe(1);
  });

  it('give the browser demo before the simulator, in the README, JUDGES.md and the guide', () => {
    for (const path of ['README.md', 'JUDGES.md', 'docs/try-it.md']) {
      const text = doc(path);
      const browser = text.indexOf(`${SITE}/app/`);
      const simulator = text.indexOf('evenhub-simulator@');
      expect(browser, path).toBeGreaterThan(-1);
      expect(browser, path).toBeLessThan(simulator);
    }
  });

  it('list, in the guide, every script the app has', () => {
    const table = /export const SCRIPTS: Record<string, Step\[\]> = \{([\s\S]*?)\n\};/.exec(doc('glasses/src/script.ts'))?.[1] ?? '';
    const names = [...table.matchAll(/^\s+'?([a-z-]+)'?(?:[:,]|$)/gm)].map((m) => m[1]);
    expect(names.length).toBeGreaterThanOrEqual(15);
    const tryIt = doc('docs/try-it.md');
    for (const name of names) expect(tryIt, name).toContain(`\`${name}\``);
  });

  it('give, in the guide, every command of every workspace and of the repository\'s scripts', () => {
    const tryIt = doc('docs/try-it.md');
    for (const ws of ['glasses', 'server', 'site', 'bench']) {
      const pkg = JSON.parse(doc(`${ws}/package.json`)) as { name: string; scripts: Record<string, string> };
      for (const script of Object.keys(pkg.scripts)) {
        const named = [`npm run ${script} -w ${ws}`, `npm run ${script} -w ${pkg.name}`];
        expect(named.some((cmd) => tryIt.includes(cmd)), `${ws}: ${script}`).toBe(true);
      }
    }
    for (const file of ['smoke.mjs', 'lens-art.mjs']) expect(tryIt).toContain(`node scripts/${file}`);
  });

  it('say no sentence twice in the README\'s part on trying it, or in JUDGES.md', () => {
    const tryIt = /## Try it in two minutes\n([\s\S]*?)\n## /.exec(doc('README.md'))?.[1] ?? '';
    for (const text of [tryIt, doc('JUDGES.md')]) {
      const sentences = text.replace(/```[\s\S]*?```/g, '').split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 30);
      const seen = new Set<string>();
      for (const s of sentences) {
        expect(seen.has(s), s).toBe(false);
        seen.add(s);
      }
    }
  });
});
