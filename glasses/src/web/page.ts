// The live demo's page: a slim top bar, the lens large on a dark stage with the gestures and the microphone beside it,
// and the phone page in a phone-shaped frame; on a wide screen each half is named over it. With ?gallery= the
// lens is all there is.

import squirrel from '../tour-art/fidget.svg';
import type { StatusNote, TryNote } from '../phone';
import type { Caption } from '../script';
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
  tryNoteHold: 'Or press Hold to talk and say it.',
  notHearing: 'Type a line, or click Talk to him.',
  stop: 'Stop listening',
  asking: 'Asking for the microphone…',
  keys: 'He stays dark until he has something for you. Click the lens to see who is waiting.',
  keysMore: 'Space or enter taps too, and the arrows swipe.',
  keysSmall: 'He stays dark until he has something for you. Tap the lens to see who is waiting.',
  holdFirst: 'Click Talk to him first, so he can hear you.',
  answer: 'Type your answer in Try it while the message is up.',
  sayReady: 'Your line is ready. Press Say it.',
  failed: 'That scene did not play through, so reload the page to play it again.',
  refused: 'The browser did not allow the microphone. In the tour the yellow button says each line for you. After it, you can type in Try it.',
  unsupported: 'This browser cannot share its microphone here. In the tour the yellow button says each line for you. After it, you can type in Try it.',
  voiceNote: 'In a browser every voice counts as yours until you teach him yours. Click Talk to him, then read the text out loud. It is on the lens too.',
} as const;

/** The line under "Try it" in the browser: its own microphone button, or Hold to talk; never a temple. */
export const TRY_NOTE: TryNote = { always: COPY.tryNote, hold: COPY.tryNoteHold };

/**
 * The phone card's status in the browser. Until the page's microphone is on nothing is heard, so where the glasses would say
 * "Listening" it says how to reach him; once the microphone is on, the glasses' words. `mic` is told each state of the
 * microphone and redraws the card.
 */
export function micStatus(): { note: StatusNote; mic(state: MicState): void } {
  let on = false;
  let redraw = (): void => undefined;
  return {
    note: {
      words: (status) => (status === 'listening' && !on ? COPY.notHearing : undefined),
      watch: (fn) => { redraw = fn; },
    },
    mic(state) {
      on = state === 'on';
      redraw();
    },
  };
}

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
  caption(c: Caption): void;   // what a script plays now: the day, and the newest lines with whose voice each is; or that it did not play through
  hears(): boolean;            // the page's microphone is on
  holdFirst(): void;           // Hold to talk was pressed with the microphone off: the line says how he can hear, for a while
  answering(on: boolean): void;   // a new message is on the lens: with the microphone off, the line says a typed answer reaches it
  ready(on: boolean): void;    // a line from the address waits in the Try it field
}

const CAPTION_LINES = 2;   // the newest lines of a day shown under the lens
const HOLD_FIRST_MS = 5000;   // how long the line about a press of Hold to talk stays

/**
 * Whether the lens's last line asks for an answer by voice, as a new message's card does (screens.ts words it). The page
 * reads the lens's own words here, never a person's.
 */
export function asksAnswer(hint: string): boolean {
  return /^(say your|hold to) answer\b/.test(hint.trim());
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
  // One line under the buttons: what the lens and the keys do, or in its place what the page has to say just now. A note
  // stands where the quiet line stood, so nothing moves when one comes or goes.
  const note = el('p', { class: 'w-note', role: 'status' });
  note.hidden = true;
  const keys = el('p', { class: 'w-keys' }, el('span', { class: 'w-keys-wide' }, COPY.keys, ' ', COPY.keysMore), el('span', { class: 'w-keys-small' }, COPY.keysSmall));
  const gestures = el('div', { class: 'w-gestures', role: 'group', 'aria-label': 'Gestures' }, tap, up, down, hold);
  const controls = el('div', { class: 'w-controls' }, gestures, el('div', { class: 'w-talk-row' }, talk), el('div', { class: 'w-under' }, note, keys));
  // What a script plays, since nobody hears its recordings here: hidden until one says something.
  const captions = el('div', { class: 'w-captions', 'aria-live': 'polite' });
  captions.hidden = true;
  const stage = el('section', { class: 'w-stage', 'aria-label': 'Glasses' }, el('div', { class: 'w-stick' }, el('p', { class: 'w-label' }, COPY.onLens), lens, captions, controls));

  const phone = el('div', { class: 'w-phone' });
  const tour = el('div', { class: 'w-tour' });
  root.classList.add('w-demo');
  root.replaceChildren(bar, el('div', { class: 'w-main' }, stage, el('div', { class: 'w-side' }, el('p', { class: 'w-label' }, COPY.onPhone), phone, tour)));

  // On a phone the lens is held at the top: the app below fills the rest of the screen and scrolls to just under it.
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => root.style.setProperty('--w-cover', `${stage.offsetHeight}px`)).observe(stage);
  }

  const text = talk.querySelector('.w-talk-text') as HTMLElement;
  // What the line says: a press of Hold to talk first, for its while; then the microphone's refusal, a script that did not
  // play through, a new message that a typed line answers, and a line from the address that waits.
  const says = { micOn: false, mic: '', held: false, failed: false, answering: false, ready: false };
  let heldTimer: ReturnType<typeof setTimeout> | null = null;
  const draw = (): void => {
    const line = says.held && !says.micOn ? COPY.holdFirst
      : says.mic !== '' ? says.mic
      : says.failed ? COPY.failed
      : says.answering && !says.micOn ? COPY.answer
      : says.ready ? COPY.sayReady
      : '';
    if (note.textContent !== line) note.textContent = line;
    note.hidden = line === '';
  };
  return {
    lensSlot, lens, tap, up, down, hold, talk, phone, tour,
    hears: () => says.micOn,
    holdFirst() {
      says.held = true;
      if (heldTimer !== null) clearTimeout(heldTimer);
      heldTimer = setTimeout(() => {
        heldTimer = null;
        says.held = false;
        draw();
      }, HOLD_FIRST_MS);
      draw();
    },
    answering(on) {
      says.answering = on;
      draw();
    },
    ready(on) {
      says.ready = on;
      draw();
    },
    caption(c) {
      if ('failed' in c) {
        says.failed = true;
        draw();
        return;
      }
      captions.hidden = false;
      if ('when' in c) {
        captions.replaceChildren(el('p', { class: 'w-when' }, c.when));
        return;
      }
      captions.append(el('p', { class: 'w-said' }, el('span', { class: 'w-who' }, `${c.who}: `), `"${c.words}"`));
      const said = captions.querySelectorAll('.w-said');
      for (let i = 0; i < said.length - CAPTION_LINES; i += 1) said[i].remove();
    },
    mic(state) {
      const on = state === 'on';
      talk.setAttribute('aria-pressed', String(on));
      talk.toggleAttribute('data-on', on);
      talk.disabled = state === 'starting';
      text.textContent = on ? COPY.stop : state === 'starting' ? COPY.asking : COPY.talk;
      says.micOn = on;
      says.mic = state === 'refused' ? COPY.refused : state === 'unsupported' ? COPY.unsupported : '';
      draw();
    },
  };
}
