// The page's behaviour: the bar's line once the page scrolls, lines that rise into place once, the film that loads
// only on play, and the lens cards, whose code loads after the first paint and types each card once it is in view.

import './style.css';

const root = document.documentElement;
const still = root.classList.contains('still');
const calm = still || matchMedia('(prefers-reduced-motion: reduce)').matches;

// The bar gets its hairline once the page has moved.
const bar = document.querySelector<HTMLElement>('.bar');
const onScroll = () => bar?.classList.toggle('scrolled', scrollY > 8);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

// Lines rise into place the first time they are in view, and stay.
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

// The film: a poster and one button; the video is made, and starts loading, only when it is asked for.
const frame = document.querySelector<HTMLElement>('[data-film-frame]');
const play = frame?.querySelector<HTMLButtonElement>('.film-play');
play?.addEventListener('click', () => {
  if (frame === null || frame === undefined) return;
  const video = document.createElement('video');
  video.src = '/media/film.mp4';
  video.controls = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.setAttribute('aria-label', 'The film');
  frame.append(video);
  frame.classList.add('playing');
  video.focus({ preventScroll: true });
  // The player comes to the middle of the window, so the whole picture is in view.
  frame.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  void video.play().catch(() => undefined);
});

// The lens cards: their code after the first paint, each card typed once when it comes into view.
async function lenses(): Promise<void> {
  const [{ createLens, lensMirror }, { cardsAt, pageNow }] = await Promise.all([import('./lens'), import('./cards')]);
  const now = pageNow();
  const cards = cardsAt(now);
  type Name = Exclude<keyof typeof cards, 'loop'>;
  const named = (el: HTMLElement): Name | null => {
    const name = el.dataset.lens ?? '';
    return Object.hasOwn(cards, name) && name !== 'loop' ? (name as Name) : null;
  };

  const start = (el: HTMLElement, name: Name, slots: HTMLElement[], loop = false) => {
    const mirrors = slots.map((slot) => {
      const m = lensMirror();
      slot.append(m.el);
      return m;
    });
    const lens = createLens(mirrors, now);
    if (calm) void lens.settle(cards[name]).then(() => el.classList.add('lens-done'));
    else if (loop) lens.play(cards.loop, true);
    else lens.play(cards[name]);
  };

  // The hero: both lenses of the render, or the lens alone when this copy has no render. It types the whisper, Mia's
  // reply and the promise in a slow loop; with reduced motion, the whisper alone, still.
  const hero = document.querySelector<HTMLElement>('[data-lens="hero"]');
  if (hero !== null) {
    const slots = root.dataset.glasses === 'on' ? ['0', '1'] : ['2'];
    start(hero, 'hero', slots.map((s) => hero.querySelector<HTMLElement>(`[data-slot="${s}"]`)).filter((s): s is HTMLElement => s !== null), true);
  }

  const bands = [...document.querySelectorAll<HTMLElement>('.band-lens[data-lens]')];
  if (calm || !('IntersectionObserver' in window)) {
    for (const el of bands) {
      const name = named(el);
      if (name !== null) start(el, name, [el]);
    }
    return;
  }
  const watch = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        watch.unobserve(el);
        const name = named(el);
        if (name !== null) start(el, name, [el]);
      }
    },
    { threshold: 0.45 },
  );
  bands.forEach((el) => watch.observe(el));
}

const later = () => void lenses().catch((e: unknown) => console.error('fidget-site: the lens did not load', e));
if (document.readyState === 'complete') later();
else addEventListener('load', later, { once: true });
