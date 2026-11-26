// The live demo's page: a slim top bar, the lens large on a dark stage with the gestures and the microphone beside it,
// and the phone page in a column about a phone wide; on a wide screen each half is named over it. With ?gallery= the
// lens is all there is.

import squirrel from '../tour-art/fidget.svg';
import type { MicState } from './mic';

export const COPY = {
  name: 'Fidget',
  line: 'Sample inbox. Nothing is sent anywhere.',
  lens: 'The lens. Click it to tap.',
  onLens: 'On the lens',
  onPhone: 'On your phone',
  tap: 'Tap',
  up: 'Swipe up',
  down: 'Swipe down',
  hold: 'Hold to talk',
  talk: 'Talk to him',
  tryNote: 'Or click Talk to him and say it.',
  stop: 'Stop listening',
  asking: 'Asking for the microphone…',
  keys: 'Space or enter taps. The up and down arrows swipe.',
  refused: 'The browser did not allow the microphone. You can still type in Try it.',
  unsupported: 'This browser cannot share its microphone here. You can still type in Try it.',
} as const;

export interface DemoPage {
  lensSlot: HTMLElement;   // the lens's copy goes in here
  lens: HTMLElement;       // a click on it is a tap
  tap: HTMLButtonElement;
  up: HTMLButtonElement;
  down: HTMLButtonElement;
  hold: HTMLButtonElement;
  talk: HTMLButtonElement;
  phone: HTMLElement;      // the phone page goes in here
  tour: HTMLElement;       // the tour's phone screens go in here
  mic(state: MicState): void;
}

type Attrs = Record<string, string>;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

/** The page for the gallery: the lens alone, filling the frame it is shown in. */
export function mountGallery(root: HTMLElement): HTMLElement {
  const slot = el('div', { class: 'w-lens w-lens-only', 'aria-label': 'The lens', role: 'img' });
  root.classList.add('w-gallery');
  root.replaceChildren(slot);
  return slot;
}

export function mountDemo(root: HTMLElement): DemoPage {
  const mark = el('img', { class: 'w-mark', src: squirrel, alt: '', width: '29', height: '31' });
  const bar = el(
    'header',
    { class: 'w-bar' },
    el('a', { class: 'w-brand', href: '/' }, mark, el('span', {}, COPY.name)),
    el('p', { class: 'w-line' }, COPY.line),
  );

  const lensSlot = el('div', { class: 'w-glass' });
  const lens = el('div', { class: 'w-lens', role: 'button', tabindex: '0', 'aria-label': COPY.lens }, lensSlot);
  const button = (label: string, extra: Attrs = {}): HTMLButtonElement => el('button', { class: 'w-button', type: 'button', ...extra }, label);
  const tap = button(COPY.tap);
  const up = button(COPY.up);
  const down = button(COPY.down);
  const hold = button(COPY.hold, { 'aria-pressed': 'false', class: 'w-button w-hold' });
  const talk = el('button', { class: 'w-talk', type: 'button', 'aria-pressed': 'false' }, el('span', { class: 'w-dot', 'aria-hidden': 'true' }), el('span', { class: 'w-talk-text' }, COPY.talk));
  const note = el('p', { class: 'w-note', role: 'status' });
  note.hidden = true;
  const gestures = el('div', { class: 'w-gestures', role: 'group', 'aria-label': 'Gestures' }, tap, up, down, hold);
  const controls = el('div', { class: 'w-controls' }, gestures, el('div', { class: 'w-talk-row' }, talk), note, el('p', { class: 'w-keys' }, COPY.keys));
  const stage = el('section', { class: 'w-stage', 'aria-label': 'Glasses' }, el('div', { class: 'w-stick' }, el('p', { class: 'w-label' }, COPY.onLens), lens, controls));

  const phone = el('div', { class: 'w-phone' });
  const tour = el('div', { class: 'w-tour' });
  root.classList.add('w-demo');
  root.replaceChildren(bar, el('div', { class: 'w-main' }, stage, el('div', { class: 'w-side' }, el('p', { class: 'w-label' }, COPY.onPhone), phone, tour)));

  const text = talk.querySelector('.w-talk-text') as HTMLElement;
  return {
    lensSlot, lens, tap, up, down, hold, talk, phone, tour,
    mic(state) {
      const on = state === 'on';
      talk.setAttribute('aria-pressed', String(on));
      talk.toggleAttribute('data-on', on);
      talk.disabled = state === 'starting';
      text.textContent = on ? COPY.stop : state === 'starting' ? COPY.asking : COPY.talk;
      const line = state === 'refused' ? COPY.refused : state === 'unsupported' ? COPY.unsupported : '';
      note.textContent = line;
      note.hidden = line === '';
    },
  };
}
