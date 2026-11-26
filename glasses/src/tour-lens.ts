// The black card on the tour's phone screens: the live copy of the lens, or, on P0 to P4 while nothing is on the glasses
// yet, that screen's sample card. A sample card is laid out by the renderer the lens uses and drawn on a copy of its own:
// it never reaches the glasses.

import type { Person, Source } from '@fidget/shared';
import type { Writer } from './lane';
import type { Mirror } from './mirror';
import { createRenderer, type Measure } from './renderer';
import { screenFor } from './screens';
import { SPLASH, splashPage } from './splash';
import { tourArt } from './tour-art';
import { PROMPT } from './tour-copy';
import type { LensCard } from './tour';
import type { Art, Card, Screen } from './types';

// The sample inbox's people, as the design draws them on its sample cards.
const MIA: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', others: 0 };
const SOPHIA: Person = { name: 'Sophia Lind', network: 'telegram', chat: 's_sophia', others: 0 };
const HOUR_MS = 3_600_000;
const VENUE = 'The venue is the old boathouse on Rantatie, doors at seven';   // the sample inbox's own message, as G9 then answers it

/** Two days ago at 12:05, on the phone's own clock, when the sample inbox has Sophia send it. */
function twoDaysAgo(now: number): string {
  const at = new Date(now);
  at.setDate(at.getDate() - 2);
  at.setHours(12, 5, 0, 0);
  return at.toISOString();
}

/** The card a phone screen shows on its copy of the lens. */
export function sampleCard(what: 'P1' | 'P2' | 'P3' | 'P3b' | 'P4', now: number, listen: 'always' | 'hold'): Card {
  switch (what) {
    case 'P1':
      return { k: 'draft', id: 'sample', person: MIA, text: 'Running ten minutes late, sorry!', state: 'waiting' };
    case 'P2': {
      const at = twoDaysAgo(now);
      const source: Source = { from: SOPHIA.name, network: SOPHIA.network, at, text: VENUE, mine: false, thread: [{ from: SOPHIA.name, mine: false, at, text: VENUE }], hit: 0 };
      return { k: 'answer', person: SOPHIA, text: 'The old boathouse on Rantatie, doors at seven.', source };
    }
    case 'P3':
      return { k: 'whisper', asked: 'How far away is the moon?', text: 'About 384,000 km.', state: 'whole' };
    case 'P3b':
      // A promise he caught, due an hour from now, so the line under it reads "in an hour" at any hour of the day.
      return { k: 'pledge', id: 'sample', said: "I'll send you the photos in an hour.", text: 'Send Mia the photos.', due: new Date(now + HOUR_MS).toISOString(), asked: false, state: 'whole' };
    case 'P4':
      return { k: 'tour', title: PROMPT.home, titleLevel: 4, words: '', wordsLevel: 2, hint: PROMPT.homeHint, lead: listen === 'hold' ? PROMPT.holding : PROMPT.listening };
  }
}

export function createLensCard(deps: {
  live: Mirror; sample: Mirror; art: Art; measure: Measure; now: () => number; zone: string; menu: () => Screen['menu'];
}): { el: HTMLElement; show(what: LensCard, listen: 'always' | 'hold'): void } {
  const { live, sample } = deps;
  const el = document.createElement('div');
  el.className = 'tl';
  el.append(live.el, sample.el);
  sample.el.hidden = true;
  const writer: Writer = {
    page: async (page) => sample.page(page),
    text: async (id, _name, text, level) => sample.text(id, text, level),
    picture: async (id, _name, png) => sample.picture(id, png),
  };
  const lens = createRenderer(writer, deps.art, deps.measure);
  let shown = '';

  return {
    el,
    show(what, listen) {
      live.el.hidden = what !== 'live';
      sample.el.hidden = what === 'live';
      const key = `${what} ${listen}`;
      if (what === 'live' || key === shown) return;
      shown = key;
      if (what === 'splash') {
        // The splash as it stands once it has all come: his picture, his name and the line.
        const { fidget, name, line } = SPLASH;
        sample.page(splashPage(deps.menu()));
        sample.picture(fidget.id, tourArt.splash('fidget'));
        sample.picture(name.id, tourArt.splash('name'));
        sample.text(line.id, SPLASH.text, SPLASH.level);
        return;
      }
      lens.reset();
      void lens.show(screenFor(sampleCard(what, deps.now(), listen), { now: new Date(deps.now()), zone: deps.zone, listen, record: false }));
    },
  };
}
