// The hero's lens: a shade inside the lens, between the render and the lens's light, so what is seen through the glass
// steps back behind the card; and the lens never smaller than a card can be read at.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, '..', 'src', 'style.css'), 'utf8');
const rule = (selector: string): string => {
  const at = css.indexOf(`\n${selector} {`);
  return at < 0 ? '' : css.slice(at, css.indexOf('}', at) + 1);
};

describe('the shade inside the hero\'s lens', () => {
  const shade = rule('.lensbox::before');

  it('lies inside the lens, kept there by the lens\'s own mask, and takes no pointer', () => {
    expect(shade).toContain("content: ''");
    expect(shade).toContain('position: absolute');
    expect(shade).toContain('inset: 0');
    expect(shade).toContain("-webkit-mask: url('/media/g2/lens-r.png') 0 0 / 100% 100% no-repeat;");
    expect(shade).toContain("mask: url('/media/g2/lens-r.png') 0 0 / 100% 100% no-repeat;");
    expect(shade).toContain('pointer-events: none');
  });

  it('is dark where the card is drawn and clear at the lens\'s foot, in plain black, never blended', () => {
    expect(shade).toMatch(/background: radial-gradient\(ellipse [\d.]+% [\d.]+% at 50% [\d.]+%, rgba\(0, 0, 0, 0\.\d+\) \d+%, transparent\);/);
    expect(shade).not.toContain('mix-blend-mode');
  });

  it('stands over the render and under the lens\'s light: the render is laid lowest, the light comes after the shade', () => {
    expect(rule('.lens-frame')).toContain('z-index: -1;');
    expect(shade).not.toContain('z-index');
    expect(rule('.lens-light')).not.toContain('z-index');
    expect(css.indexOf('\n.lensbox::before {')).toBeLessThan(css.indexOf('\n.lens-light {'));
    // the hero is its own layer, so the render laid lowest still stands on the hero's black
    expect(rule('.hero')).toMatch(/position: relative;\s*z-index: 1;/);
  });

  it('is left out with no render in this copy', () => {
    expect(css).toMatch(/html\[data-lens='off'\] \.lensbox::before \{\s*display: none;\s*\}/);
  });
});

describe('the hero\'s lens on a short window', () => {
  it('is never under 440 px wide, so a card on it can be read', () => {
    expect(rule('.hero')).toContain('--lens-w: clamp(440px, (100svh - var(--rest)) * 1.073, 613px);');
  });
});
