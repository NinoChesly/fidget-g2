// One mark for the site and the app in a browser: the site's top bar and favicon are the same pixel squirrel, in the same
// greens, as the browser app's bar and tab icon, shown at the size it was drawn.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..', '..');
const read = (path: string): string => readFileSync(join(root, path), 'utf8');

describe('the site\'s mark', () => {
  it('is the browser app\'s own squirrel, byte for byte', () => {
    expect(read('site/public/fidget.svg')).toBe(read('glasses/src/tour-art/fidget.svg'));
  });

  it('is the top bar\'s picture and the favicon, at the size it was drawn', () => {
    const html = read('site/index.html');
    const box = /viewBox="0 0 (\d+) (\d+)"/.exec(read('glasses/src/tour-art/fidget.svg'));
    expect(box).not.toBeNull();
    expect(html).toContain('<link rel="icon" href="/fidget.svg" type="image/svg+xml" />');
    expect(html).toContain(`<img src="/fidget.svg" alt="" width="${box?.[1]}" height="${box?.[2]}" />`);
    expect(read('site/src/style.css')).toMatch(/\.brand img \{[^}]*height: 31px;[^}]*image-rendering: pixelated;/);
    expect(read('glasses/src/web/web.css')).toMatch(/\.w-mark \{[^}]*height: 31px;[^}]*image-rendering: pixelated;/);
  });

  it('is drawn in the lens\'s greens only', () => {
    const fills = [...read('site/public/fidget.svg').matchAll(/fill="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(fills)).toEqual(new Set(['#006000', '#009d00', '#00ff00']));
  });
});
