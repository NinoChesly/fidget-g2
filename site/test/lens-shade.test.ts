// The hero's lens: a shade inside the lens, between the render and the lens's light, that fills the lens's whole opening
// right up to the rim, so the temple and what is engraved on it are not read through the card; and the lens never smaller
// than a card can be read at.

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

  it('fills the lens\'s opening to the rim: its mask is the opening with a hard edge, not the light\'s mask, which fades out inside the rim', () => {
    expect(shade).toContain("content: ''");
    expect(shade).toContain('position: absolute');
    expect(shade).toContain('inset: 0');
    expect(shade).toContain("-webkit-mask: url('/media/g2/lens-open.png') 0 0 / 100% 100% no-repeat;");
    expect(shade).toContain("mask: url('/media/g2/lens-open.png') 0 0 / 100% 100% no-repeat;");
    expect(shade).not.toContain('lens-r.png');
    expect(shade).toContain('pointer-events: none');
  });

  it('is dark all over, darkest where the card is drawn, in plain black, never blended and with no shape of its own', () => {
    const tint = /background: linear-gradient\(to bottom, rgba\(0, 0, 0, (0\.\d+)\) (\d+)%, rgba\(0, 0, 0, (0\.\d+)\)\);/.exec(shade);
    expect(tint).not.toBeNull();
    const [top, until, foot] = [Number(tint?.[1]), Number(tint?.[2]), Number(tint?.[3])];
    expect(top).toBeGreaterThanOrEqual(0.95);   // what is engraved on the temple is not read through it
    expect(until).toBeGreaterThanOrEqual(45);   // the temple crosses the lens above its middle
    expect(foot).toBeGreaterThanOrEqual(0.88);
    expect(foot).toBeLessThanOrEqual(top);
    expect(shade).not.toMatch(/radial-gradient|ellipse|transparent/);
    expect(shade).not.toContain('mix-blend-mode');
  });

  it('gets its mask with the owner\'s render, as it is: the opening is never worked out from the light\'s mask, which does not follow the rim', () => {
    const script = readFileSync(join(import.meta.dirname, '..', 'scripts', 'media.sh'), 'utf8');
    expect(script).toContain('g2/frame-hd.webp  g2/lens-r.png  g2/lens-open.png');
    expect(script).toContain('cp "$src/g2/lens-open.png" "$out/g2/"');
    expect(script.split('\n').filter((l) => l.includes('lens-open.png') && l.includes('ffmpeg'))).toEqual([]);
    const config = readFileSync(join(import.meta.dirname, '..', 'vite.config.ts'), 'utf8');
    expect(config).toContain("lens: has('g2/frame-hd.webp') && has('g2/lens-r.png') && has('g2/lens-open.png')");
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
