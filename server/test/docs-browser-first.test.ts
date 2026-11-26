// The README, the five-minute path and the guide put the browser demo first and the simulator second, name the site and
// the live demo near the README's top, list every script the app has and every command of every workspace, and say no
// sentence twice.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..', '..');
const doc = (path: string): string => readFileSync(join(root, path), 'utf8');
const SITE = 'https://fidget-g2.fidget-server.workers.dev';

describe('the docs a visitor reads first', () => {
  it('name the site and the live demo near the README\'s top', () => {
    const top = doc('README.md').split('\n').slice(0, 6).join('\n');
    expect(top).toContain(`The site and the live demo: ${SITE}`);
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
