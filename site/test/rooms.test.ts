// The page's rooms as they are laid out: one lens in the hero, the film played from the hero and from its own frame, the
// held lens beside the six statements, Fidget's own start in the close, and only the owner's media the page uses.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Window } from 'happy-dom';
import { describe, expect, it } from 'vitest';
import { cardsAt, pageNow } from '../src/cards';

const site = join(import.meta.dirname, '..');
const read = (path: string): string => readFileSync(join(site, path), 'utf8');
const html = read('index.html');
const window = new Window({ settings: { disableCSSFileLoading: true, disableJavaScriptFileLoading: true, disableJavaScriptEvaluation: true } });
const doc = new window.DOMParser().parseFromString(html, 'text/html') as unknown as Document;

describe('the hero', () => {
  it('holds one lens: the render laid around it, one display, nothing for a second lens', () => {
    expect(doc.querySelectorAll('.hero .lensbox')).toHaveLength(1);
    expect(doc.querySelectorAll('.hero [data-slot]')).toHaveLength(1);
    expect(doc.querySelector('.hero .lens-frame')?.getAttribute('src')).toBe('/media/g2/frame-hd.webp');
    expect(html).not.toMatch(/lens-l[ "]|lens-r[ "]|lens-alone|lens-shade|class="glasses/);
  });

  it('keeps the lens\'s light inside the lens, its display high in it and whole inside the rim', () => {
    const css = read('src/style.css');
    expect(css).toMatch(/\.lens-light \{[^}]*mask: url\('\/media\/g2\/lens-r\.png'\)[^}]*mix-blend-mode: screen;/);
    expect(css).toMatch(/\.lens-display \{[^}]*left: 13\.5%;[^}]*top: 17%;[^}]*width: 75%;[^}]*aspect-ratio: 2 \/ 1;/);
    expect(css).toMatch(/\.lensbox \{[^}]*aspect-ratio: 441 \/ 369;/);
  });

  it('has "Watch the film" as a button that plays the film in its frame', () => {
    const button = doc.querySelector('.hero [data-play-film]');
    expect(button?.tagName).toBe('BUTTON');
    expect(button?.textContent).toBe('Watch the film');
    expect(read('src/main.ts')).toMatch(/querySelectorAll<HTMLElement>\('\[data-play-film\]'\)[^;]*addEventListener\('click', playFilm\)/);
  });
});

describe('the film across the cut', () => {
  it('stands at the top of the white room, its whole poster the button, the pill inside it', () => {
    const frame = doc.querySelector('.white [data-film-frame]');
    expect(frame).not.toBeNull();
    expect(frame?.querySelector('.film-poster')).not.toBeNull();
    expect(frame?.querySelector('button.film-play')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Play the film , 2:55');
    expect(read('src/main.ts')).toContain("frame?.addEventListener('click'");
  });

  it('is played where it stands, and comes to the middle of the window, never anywhere else', () => {
    const script = read('src/main.ts');
    expect(script).toContain('frame.append(video)');
    expect(script).toContain("frame.scrollIntoView({ block: 'center'");
    expect(script.match(/scrollIntoView/g)).toHaveLength(1);
  });
});

describe('what he does', () => {
  const now = pageNow(new Date('2026-11-27T09:00:00'));
  const cards = cardsAt(now);

  it('has six statements, each naming its card, and one held lens beside them', () => {
    const bands = [...doc.querySelectorAll('.says .band[data-card]')];
    expect(bands.map((b) => b.getAttribute('data-card'))).toEqual(['moon', 'ready', 'find', 'remember', 'promise', 'send']);
    for (const b of bands) {
      const name = b.getAttribute('data-card') ?? '';
      expect(Object.hasOwn(cards, name)).toBe(true);
      // each keeps its own card for phones, reduced motion and no script
      expect(b.querySelector('.band-lens')?.getAttribute('data-lens')).toBe(name);
    }
    expect(doc.querySelectorAll('.does .rail [data-held]')).toHaveLength(1);
  });

  it('holds the lens with CSS alone, and only on a wide screen with motion', () => {
    expect(read('src/style.css')).toMatch(/html\.held \.rail-hold \{[^}]*position: sticky;/);
    expect(read('src/main.ts')).toMatch(/const holding = \(\) => !calm && wide\.matches/);
  });
});

describe('the close', () => {
  it('draws Fidget\'s start with the app\'s own splash, and shows no glasses', () => {
    expect(doc.querySelectorAll('.close [data-splash]')).toHaveLength(1);
    expect(read('src/lens.ts')).toContain("import { playSplash, SPLASH, splashPage } from '../../glasses/src/splash'");
    expect(doc.querySelector('.close img')).toBeNull();
  });
});

describe('the owner\'s media', () => {
  it('is only what the page uses: the film, its poster, the render with one lens and its mask', () => {
    const imgs = [...doc.querySelectorAll('img')].map((i) => i.getAttribute('src'));
    expect(imgs).toEqual(['/fidget.svg', '/media/g2/frame-hd.webp', '/media/poster.jpg', '/demo.webp']);
    const config = read('vite.config.ts');
    expect(config).toContain("lens: has('g2/frame-hd.webp') && has('g2/lens-r.png') && has('g2/lens-open.png')");
    expect(config).not.toMatch(/glasses:|side:|mask-l|mask-r|side\.webp|frame\.webp/);
  });

  it('is filled by the media script from the owner\'s files, the poster moved up 16 %', () => {
    const script = read('scripts/media.sh');
    expect(script).toContain('poster-19.jpg');
    expect(script).toContain('crop=iw:ih*0.84:0:ih*0.16,pad=iw:iw*9/16:0:0:black,scale=1600:-2');
    expect(script).toContain('frame-hd.webp');
    expect(script).toContain('lens-r.png');
    expect(script).toContain('lens-open.png');
    expect(script).not.toMatch(/frame-hi|three-quarter|mask-l|mask-r|cwebp/);
  });
});

describe('the share picture', () => {
  it('is Fidget\'s start and the page\'s line, with no glasses, shown only when the picture is made', () => {
    const card = doc.querySelector('.og-card');
    expect(card?.hasAttribute('hidden')).toBe(true);
    expect(card?.querySelector('[data-og-splash]')).not.toBeNull();
    expect(card?.querySelector('.og-line')?.textContent).toBe('No wake word. You just talk.');
    expect(card?.querySelector('img')).toBeNull();
    expect(read('src/main.ts')).toContain("await splash([mount(ogSlot)], true);");
  });

  it('lives in the owner\'s media folder, where the media script takes it from', () => {
    expect(read('scripts/media.sh')).toContain('cp "$src/og.png" "$out/og.png"');
    const og = read('scripts/og.mjs');
    expect(og).toContain("copyFileSync(out, join(home, 'og.png'))");
    expect(og).toMatch(/FIDGET_MEDIA/);
  });
});
