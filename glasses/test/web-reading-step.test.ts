// Beside the big lens, which shows the text to read in large letters, the tour's reading step leaves its own copy of the text
// out, so the step's buttons stand in view on a short window too. Where the tour covers the lens, the phone keeps the text.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/web/web.css', import.meta.url), 'utf8');
const WIDE = /@media \(min-width: 901px\) \{([\s\S]*?)\n\}/;

describe('the reading step on the wide page', () => {
  it('leaves the text to read to the big lens, and only where the lens stands beside the phone', () => {
    const wide = WIDE.exec(css)?.[1] ?? '';
    expect(wide).toMatch(/\.w-phone \[data-screen='G4b'\] \.tp-field \{\s*display: none;\s*\}/);
    expect(css.replace(WIDE, '')).not.toMatch(/\[data-screen='G4b'\] \.tp-field/);
  });
});
