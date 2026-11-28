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

const rule = (selector: string): string => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim() === selector)?.[2] ?? '';

describe('the tour in the phone frame, on a window shorter than a screen of it', () => {
  it('keeps the screen\'s buttons in view at the frame\'s foot, on the page\'s own ground, and the rest scrolls under them', () => {
    const foot = rule('.w-tour .tp-foot');
    expect(foot).toMatch(/position:\s*sticky;/);
    expect(foot).toMatch(/bottom:\s*0;/);
    expect(foot).toMatch(/background:\s*var\(--ground, #ffffff\);/);
    // the space under the buttons moves from the page to the foot, so it is kept when the foot stands at the frame's edge
    expect(foot).toMatch(/padding:\s*8px 0 calc\(24px \+ env\(safe-area-inset-bottom\)\);/);
    expect(rule('.w-tour .tp-page')).toMatch(/padding-bottom:\s*0;/);
  });
});
