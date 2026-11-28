// The page's behaviour: the bar's line once the page scrolls; the hero held while the white room rises over it, stepping
// back as it is covered; lines that rise into place once; the film, made only when it is asked for and played in its own
// frame, its poster standing until its first picture and the way into the demo offered on its last; and the lens: its
// code loads after the first paint, the hero's lens loops until it is covered and rests while the film plays, one lens
// is held beside the statements on a wide screen (or each statement types its own card), and the close draws Fidget's start.

import './style.css';

const root = document.documentElement;
const still = root.classList.contains('still');
const calm = still || matchMedia('(prefers-reduced-motion: reduce)').matches;

const bar = document.querySelector<HTMLElement>('.bar');
const hero = document.querySelector<HTMLElement>('.hero');
const card = document.querySelector<HTMLElement>('.hero-copy');
const white = document.querySelector<HTMLElement>('.white');

// ---- the hero: its size from the window, held while it is covered

/** The hero's lens is sized from what the window has left once the title card is laid out: measure the card. */
function measure(): void {
  if (hero === null || card === null) return;
  hero.style.setProperty('--card-h', `${Math.ceil(card.getBoundingClientRect().height)}px`);
  // a hero taller than the window under the bar scrolls until its foot is on screen, and is held from there
  const barH = bar?.getBoundingClientRect().height ?? 64;
  const over = hero.offsetHeight - (innerHeight - barH);
  hero.style.setProperty('--hero-top', `${Math.round(barH - Math.max(0, over))}px`);
}

/**
 * How far the white room has covered the hero, 0 to 1: 0 where its edge stands before the page moves (the window's foot,
 * or higher on a phone, where the black is only as tall as what it holds), 1 once the edge reaches the bar.
 */
function covered(): number {
  if (white === null) return 0;
  const strip = -(parseFloat(getComputedStyle(white).marginTop) || 0);
  const edge = white.getBoundingClientRect().top + strip;   // the white sheet's edge, under the film's strip
  const start = Math.min(innerHeight, edge + scrollY);
  const barH = bar?.getBoundingClientRect().height ?? 64;
  return Math.min(1, Math.max(0, (start - edge) / Math.max(1, start - barH)));
}

let heroLens: { pause(on: boolean): void } | null = null;
let heroCovered = false;
let filmPlaying = false;
let frameDue = false;

/** The hero's lens rests while the white room covers it or the film plays, and goes on from its card when neither does. */
const restHero = (): void => heroLens?.pause(heroCovered || filmPlaying);

function onFrame(): void {
  frameDue = false;
  bar?.classList.toggle('scrolled', scrollY > 8);
  const p = covered();
  if (!calm) hero?.style.setProperty('--p', p.toFixed(3));
  // the hero's lens rests once the white room covers it, and goes on when it is seen again
  const now = p >= 0.999;
  if (now !== heroCovered) {
    heroCovered = now;
    restHero();
  }
}

const schedule = () => {
  if (frameDue) return;
  frameDue = true;
  requestAnimationFrame(onFrame);
};
addEventListener('scroll', schedule, { passive: true });
addEventListener('resize', () => {
  measure();
  schedule();
});
measure();
onFrame();
void document.fonts?.ready.then(() => {
  measure();
  schedule();
});

// ---- lines rise into place the first time they are in view, and stay

const risers = document.querySelectorAll<HTMLElement>('.rise');
if (calm || !('IntersectionObserver' in window)) {
  risers.forEach((el) => el.classList.add('in'));
} else {
  const seen = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('in');
        seen.unobserve(e.target);
      }
    },
    { rootMargin: '0px 0px -12% 0px' },
  );
  risers.forEach((el) => seen.observe(el));
}

// ---- the film: made, and loaded, only when it is asked for; it plays in its own frame, which comes to the middle

const frame = document.querySelector<HTMLElement>('[data-film-frame]');

function playFilm(): void {
  if (frame === null || root.dataset.film === 'off') return;
  if (!frame.classList.contains('playing')) {
    const video = document.createElement('video');
    video.src = '/media/film.mp4';
    video.controls = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.setAttribute('aria-label', 'The film');
    // the poster on the page stands in the video until its first picture is there, however slow the line
    const poster = frame.querySelector<HTMLImageElement>('.film-poster');
    if (poster !== null) video.poster = poster.currentSrc || poster.src;
    // on its last frame, the way into the demo; gone again as soon as the film moves
    const next = document.createElement('a');
    next.className = 'pill film-next';
    next.href = '/app/';
    next.textContent = 'Try it live';
    next.hidden = true;
    const playing = (on: boolean): void => {
      filmPlaying = on;
      restHero();
    };
    video.addEventListener('play', () => {
      next.hidden = true;
      playing(true);
    });
    video.addEventListener('seeking', () => (next.hidden = true));
    video.addEventListener('pause', () => playing(false));
    video.addEventListener('ended', () => {
      next.hidden = false;
      playing(false);
    });
    frame.append(video);
    frame.append(next);
    frame.classList.add('playing');
    video.focus({ preventScroll: true });
    void video.play().catch(() => undefined);
  }
  frame.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
}

// the whole poster is the button; the pill inside it says so
frame?.addEventListener('click', () => {
  if (!frame.classList.contains('playing')) playFilm();
});
document.querySelectorAll<HTMLElement>('[data-play-film]').forEach((button) => button.addEventListener('click', playFilm));

// ---- the lens

/** The wide screen with motion holds one lens beside the statements; otherwise each statement types its own card. */
const wide = matchMedia('(min-width: 1000px)');
const holding = () => !calm && wide.matches && 'IntersectionObserver' in window;
root.classList.toggle('held', holding());

async function lenses(): Promise<void> {
  const [{ createLens, lensMirror, splash }, { cardsAt, pageNow }] = await Promise.all([import('./lens'), import('./cards')]);
  const now = pageNow();
  const cards = cardsAt(now);
  type Name = Exclude<keyof typeof cards, 'loop'>;
  const named = (name: string | undefined): Name | null => (name !== undefined && name !== 'loop' && Object.hasOwn(cards, name) ? (name as Name) : null);

  const mount = (slot: HTMLElement) => {
    const m = lensMirror();
    slot.append(m.el);
    return m;
  };

  // The share picture (?og=1): only Fidget's start, as the close ends on it.
  const ogSlot = document.querySelector<HTMLElement>('[data-og-splash]');
  if (root.classList.contains('og') && ogSlot !== null) {
    await splash([mount(ogSlot)], true);
    return;
  }

  // The hero: one lens, the whisper, Mia's reply, an answer he remembers and the promise in a slow loop; with reduced motion, the whisper, still.
  const slot = document.querySelector<HTMLElement>('[data-lens="hero"] [data-slot]');
  if (slot !== null) {
    const lens = createLens([mount(slot)], now);
    if (calm) void lens.settle(cards.hero);
    else {
      lens.play(cards.loop, true);
      heroLens = lens;
      restHero();
    }
  }

  // Each statement's own card, typed once as it comes into view (phones, reduced motion, no room for the held lens).
  const started = new WeakSet<HTMLElement>();
  const startBand = (el: HTMLElement) => {
    const name = named(el.dataset.lens);
    if (name === null || started.has(el)) return;
    started.add(el);
    const lens = createLens([mount(el)], now);
    if (calm) void lens.settle(cards[name]);
    else lens.play(cards[name]);
  };
  const bands = [...document.querySelectorAll<HTMLElement>('.band-lens[data-lens]')];
  if (calm || !('IntersectionObserver' in window)) bands.forEach(startBand);
  else {
    const watch = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting || root.classList.contains('held')) continue;
          watch.unobserve(e.target);
          startBand(e.target as HTMLElement);
        }
      },
      { threshold: 0.45 },
    );
    bands.forEach((el) => watch.observe(el));
    // between the wide screen and a narrow one: the statements in view type their own cards
    wide.addEventListener('change', () => {
      root.classList.toggle('held', holding());
      bands.forEach((el) => {
        watch.unobserve(el);
        watch.observe(el);
      });
      schedule();
    });
  }

  // The held lens: it plays the card of the statement nearest the reading line, from the dark lens, as it changes.
  const heldSlot = document.querySelector<HTMLElement>('[data-held]');
  const articles = [...document.querySelectorAll<HTMLElement>('.band[data-card]')];
  if (heldSlot !== null && articles.length > 0 && !calm) {
    const held = createLens([mount(heldSlot)], now);
    let shown: HTMLElement | null = null;
    const pick = () => {
      if (!root.classList.contains('held')) return;
      const line = innerHeight * 0.5;
      let best: HTMLElement | null = null;
      let far = Infinity;
      for (const a of articles) {
        const r = a.getBoundingClientRect();
        const d = Math.abs((r.top + r.bottom) / 2 - line);
        if (d < far) {
          far = d;
          best = a;
        }
      }
      if (best === null || best === shown) return;
      shown?.classList.remove('on');
      best.classList.add('on');
      shown = best;
      const name = named(best.dataset.card);
      if (name === null) return;
      heldSlot.dataset.card = name;
      held.play([{ card: { k: 'dark' }, ms: 280 }, ...cards[name]]);
    };
    let due = false;
    addEventListener(
      'scroll',
      () => {
        if (due) return;
        due = true;
        requestAnimationFrame(() => {
          due = false;
          pick();
        });
      },
      { passive: true },
    );
    wide.addEventListener('change', pick);
    pick();
  }

  // The close: Fidget's start, as the lens draws it, once it comes into view.
  const splashSlot = document.querySelector<HTMLElement>('[data-splash]');
  if (splashSlot !== null) {
    const draw = () => void splash([mount(splashSlot)], calm);
    if (calm || !('IntersectionObserver' in window)) draw();
    else {
      const seen = new IntersectionObserver(
        (entries) => {
          if (!entries.some((e) => e.isIntersecting)) return;
          seen.disconnect();
          draw();
        },
        { threshold: 0.5 },
      );
      seen.observe(splashSlot);
    }
  }
}

const later = () => void lenses().catch((e: unknown) => console.error('fidget-site: the lens did not load', e));
if (document.readyState === 'complete') later();
else addEventListener('load', later, { once: true });
