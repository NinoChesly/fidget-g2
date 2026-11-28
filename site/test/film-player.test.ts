// The film once it is asked for: the poster stands in the player until its first picture, the hero's lens rests while it
// plays, and its last frame offers the demo.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const site = join(import.meta.dirname, '..');
const script = readFileSync(join(site, 'src', 'main.ts'), 'utf8');
const css = readFileSync(join(site, 'src', 'style.css'), 'utf8');

describe('the film\'s player', () => {
  it('keeps the page\'s poster until the film\'s first picture', () => {
    expect(script).toContain("const poster = frame.querySelector<HTMLImageElement>('.film-poster');");
    expect(script).toContain('if (poster !== null) video.poster = poster.currentSrc || poster.src;');
    // set before the player is on the page, so its frame is never empty
    expect(script.indexOf('video.poster =')).toBeLessThan(script.indexOf('frame.append(video)'));
  });

  it('rests the hero\'s lens while the film plays, and lets it go on when the film stops and the hero is in view', () => {
    expect(script).toContain('const restHero = (): void => heroLens?.pause(heroCovered || filmPlaying);');
    expect(script).toMatch(/video\.addEventListener\('play', \(\) => \{[^}]*playing\(true\);/);
    expect(script).toContain("video.addEventListener('pause', () => playing(false));");
    expect(script).toMatch(/video\.addEventListener\('ended', \(\) => \{[^}]*playing\(false\);/);
    // the lens is never let go by anything but that one rule
    expect(script.match(/\.pause\(/g)).toHaveLength(1);
  });

  it('offers the demo on its last frame, and takes the offer away as soon as the film moves again', () => {
    expect(script).toContain("next.className = 'pill film-next';");
    expect(script).toContain("next.href = '/app/';");
    expect(script).toContain("next.textContent = 'Try it live';");
    expect(script).toContain('next.hidden = true;');
    expect(script).toMatch(/video\.addEventListener\('ended', \(\) => \{\s*next\.hidden = false;/);
    expect(script).toMatch(/video\.addEventListener\('play', \(\) => \{\s*next\.hidden = true;/);
    expect(script).toContain("video.addEventListener('seeking', () => (next.hidden = true));");
  });

  it('stands the offer in the frame\'s upper corner, clear of the film\'s last words and the player\'s bar, and hides it whole', () => {
    expect(css).toMatch(/\.film-next \{\s*position: absolute;\s*top: clamp\(12px, 2\.6vw, 36px\);\s*right: clamp\(12px, 2\.6vw, 36px\);\s*\}/);
    expect(css).toMatch(/\.film-next\[hidden\] \{\s*display: none;\s*\}/);
  });
});
