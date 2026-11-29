import './tour-phone.css';
import { keyLooksRight } from './key';
import { CHROME, CORNER, HOLD_LINE, KEY_STEP, P4_CHOICES, P4_QUIET, PAGE, PHONE, type TourScreen } from './tour-copy';

export type { TourScreen } from './tour-copy';

export interface TourView {
  screen: TourScreen;
  listen: 'always' | 'hold'; voices: 'all' | 'mine';     // the choices: P4 shows them, and some lines follow them
  says: [string, string] | null;                          // on a watch screen: the two lines Fidget is saying on the lens
  done?: boolean;                                         // the tour is over and the lens is dark: no glasses tag and no End tour
  // On a page with no glasses (a browser). micOff: G4b waits for his reading with the page's own microphone off. taught: a
  // voice is taught. P5, G4b, and while none is taught P4 and G6, word themselves for it.
  page?: { micOff: boolean; taught: boolean };
  read?: number;                                          // G4b: how many of the text's words he has read, marked in its field
  // G13: nothing tried yet, a key being tried, or a key that works; and why the last one did not.
  key?: { state: 'idle' | 'checking' | 'in'; problem: 'none' | 'refused' | 'plan' | 'down' };
}
export interface TourPhoneActions {
  act(): void;       // the yellow button
  second(): void;    // the text button under it (G8's "Swipe for me")
  end(): void;       // Skip, or End tour
  setListen(mode: 'always' | 'hold'): void; setVoices(mode: 'all' | 'mine'): void;   // P4
  key?(key: string): void;   // G13: a key that looks like one, to be tried
  typing?(): void;           // G13: he is at the key's field
}

export interface TourCopy { line: string; quiet?: string; field?: string; action?: string; second?: string; read?: number }

// What one view shows, words only: the screen's strings with the lines that follow the listening choice.
// A watch screen's line is Fidget's two lines on the lens as one sentence; the line breaks are the lens's, not the phone's.
export function copyFor(view: TourView): TourCopy {
  if (view.screen === 'watch') {
    return { line: view.says ? view.says.map((s) => s.trim()).filter(Boolean).join(' ') : '' };
  }
  const copy: TourCopy = { ...PHONE[view.screen] };
  const hold = view.listen === 'hold' ? HOLD_LINE[view.screen] : undefined;
  if (hold) copy.line = hold;
  if (hold && view.screen === 'G12w') delete copy.quiet;   // a held question is answered in the full card: no whisper to keep or hush
  if (view.screen === 'P4') copy.quiet = view.listen === 'hold' ? P4_QUIET.hold : P4_QUIET[view.voices];
  if (view.page !== undefined) {
    if (view.screen === 'P5') copy.quiet = PAGE.P5;
    if (view.screen === 'G4b') {
      // The lens is on the page, not on glasses, and the microphone is his to turn on: the yellow button does it, Skip under it.
      delete copy.quiet;
      if (view.page.micOff) Object.assign(copy, { action: PAGE.mic, second: CHROME.skip });
    }
    // Until a voice is taught the page takes every voice as his: the line promises only what holds whoever speaks.
    if (!view.page.taught && view.screen === 'G6') copy.quiet = PAGE.G6;
    if (!view.page.taught && view.screen === 'P4' && copy.quiet === P4_QUIET.all) copy.quiet = PAGE.P4;
  }
  if (view.screen === 'G4b' && view.read !== undefined) copy.read = view.read;
  if (view.screen === 'G13' && view.key !== undefined) {
    // While a key is tried the one button says so; once it works his line on the lens is the whole screen, until the bye.
    if (view.key.state === 'in') return { line: CORNER.keyIn.join(' ') };
    if (view.key.state === 'checking') Object.assign(copy, { action: KEY_STEP.checking, second: undefined });
  }
  return copy;
}

const STEPS = ['P1', 'P1b', 'P2', 'P3', 'P3b', 'P4', 'P5'] as const;
const GUARD_MS = 400;     // a button takes no second press this soon after one
const FADE_MS = 180;      // the words fade in on a change of screen

type Attrs = Record<string, string>;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

let made = 0;

export function mountTourPhone(root: HTMLElement, lens: HTMLElement, actions: TourPhoneActions): { show(view: TourView): void; hide(): void } {
  const id = `tp-line-${++made}`;
  let showing = false;
  let last = -Infinity;
  let current: TourView | null = null;
  let shownKey = '';
  let before: Element | null = null;
  let listen: TourView['listen'] = 'always';
  let voices: TourView['voices'] = 'all';

  // One press at a time: any button pressed within 400 ms of the last press is ignored, so a double tap never skips a screen.
  const press = (fn: () => void) => (): void => {
    if (!showing) return;
    const now = Date.now();
    if (now - last < GUARD_MS) return;
    last = now;
    fn();
  };
  // The press shows at once, before the click lands.
  const pressable = (b: HTMLButtonElement): HTMLButtonElement => {
    b.addEventListener('pointerdown', () => b.setAttribute('data-pressed', ''));
    for (const off of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(off, () => b.removeAttribute('data-pressed'));
    return b;
  };

  // The top bar: the progress or the glasses tag on the left, Skip or End tour on the right.
  const segs = STEPS.map(() => el('span', { class: 'tp-seg', 'data-seg': '' }));
  const progress = el('div', { class: 'tp-progress', 'data-progress': '', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': String(STEPS.length), 'aria-valuenow': '1' }, ...segs);
  const tag = el('p', { class: 'tp-tag', 'data-glasses': '' }, el('span', { class: 'tp-dot', 'aria-hidden': 'true' }), el('span', { class: 'tp-tag-text' }, CHROME.glasses));
  const end = pressable(el('button', { class: 'tp-end', type: 'button', 'data-end': '' }, CHROME.skip));
  end.addEventListener('click', press(() => actions.end()));
  const bar = el('header', { class: 'tp-bar' }, progress, tag, end);

  // The black card with the lens in it, 2 to 1.
  const slot = el('div', { class: 'tp-lens', 'data-lens-slot': '' }, lens);
  const card = el('div', { class: 'tp-card', 'data-card': '' }, slot);

  // The words: the line, P4's choices, then the quiet line or the sentence to say. P4's choices are the phone page's own
  // controls, so the two read as one family: the mode as two halves of one control, whose voices as a checked list.
  const line = el('h1', { class: 'tp-line', 'data-line': '', id, tabindex: '-1' });
  const choice = <M extends string>(kind: 'fp-choice' | 'fp-option', mode: M, label: string, pick: (mode: M) => void): HTMLButtonElement => {
    const b = el('button', { class: kind, type: 'button', role: 'radio', 'aria-checked': 'false', 'data-mode': mode }, label);
    b.addEventListener('click', () => {
      if (!showing || b.getAttribute('aria-checked') === 'true') return;
      pick(mode);
    });
    return b;
  };
  const pickListen = (mode: TourView['listen']): void => {
    listen = mode;
    renderChoices();
    actions.setListen(mode);
  };
  const pickVoices = (mode: TourView['voices']): void => {
    voices = mode;
    renderChoices();
    actions.setVoices(mode);
  };
  const always = choice('fp-choice', 'always', P4_CHOICES.always, pickListen);
  const hold = choice('fp-choice', 'hold', P4_CHOICES.hold, pickListen);
  const all = choice('fp-option', 'all', P4_CHOICES.all, pickVoices);
  const mine = choice('fp-option', 'mine', P4_CHOICES.mine, pickVoices);
  const group = (attrs: Attrs, a: HTMLButtonElement, b: HTMLButtonElement): HTMLDivElement => {
    const g = el('div', { role: 'radiogroup', 'aria-labelledby': id, ...attrs }, a, b);
    // The arrow keys move the choice, as in any radio group.
    g.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const next = a.getAttribute('aria-checked') === 'true' ? b : a;
      next.click();
      next.focus();
    });
    return g;
  };
  const listenGroup = group({ class: 'fp-choices', 'data-listen': '' }, always, hold);
  const voicesGroup = group({ class: 'fp-options', 'data-voices': '' }, all, mine);
  const choices = el('div', { class: 'tp-choices', 'data-choices': '' }, listenGroup, voicesGroup);
  const quiet = el('p', { class: 'tp-quiet', 'data-quiet': '' });
  const field = el('p', { class: 'tp-field', 'data-field': '' });
  // G13: how a key is made (its first step a link to the page), the field it is pasted in, and what was wrong with the last one.
  const [open, ...rest] = KEY_STEP.steps;
  const steps = el(
    'ol',
    { class: 'tp-steps', 'data-steps': '' },
    el('li', {}, el('span', {}, `${open} `, el('a', { href: KEY_STEP.page, target: '_blank', rel: 'noopener' }, KEY_STEP.site))),
    ...rest.map((step) => el('li', {}, el('span', {}, step))),
  );
  const keyField = el('input', {
    class: 'fp-field tp-key', type: 'password', placeholder: KEY_STEP.field, 'aria-label': KEY_STEP.field, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    enterkeyhint: 'done', 'data-key': '',
  });
  const keyAlert = el('p', { class: 'tp-alert', role: 'alert', 'data-alert': '' });
  let keyLooksWrong = false;
  const useKey = (): void => {
    const key = keyField.value.trim();
    if (!keyLooksRight(key)) {
      keyLooksWrong = true;
      if (current) render(current);
      return;
    }
    // As on the Settings tab, the field is emptied once its key is taken: a key never stays on the screen.
    keyField.value = '';
    keyField.blur();
    keyLooksWrong = false;
    actions.key?.(key);
  };
  keyField.addEventListener('input', () => {
    if (!showing) return;
    keyLooksWrong = false;
    actions.typing?.();
    if (current) render(current);
  });
  keyField.addEventListener('focus', () => {
    if (showing) actions.typing?.();
  });
  keyField.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !showing || current?.screen !== 'G13' || keyField.disabled) return;
    e.preventDefault();
    useKey();
  });
  const words = el('div', { class: 'tp-words' }, line, choices, quiet, field, steps, keyField, keyAlert);
  const middle = el('div', { class: 'tp-middle' }, el('div', { class: 'tp-block' }, card, words));

  // The one yellow button, and at most one text button under it.
  const act = pressable(el('button', { class: 'tp-act', type: 'button', 'data-act': '' }));
  act.addEventListener('click', press(() => (current?.screen === 'G13' ? useKey() : actions.act())));
  const second = pressable(el('button', { class: 'tp-second', type: 'button', 'data-second': '' }));
  second.addEventListener('click', press(() => actions.second()));
  const foot = el('footer', { class: 'tp-foot' }, act, second);

  const overlay = el(
    'div',
    { class: 'tp', 'data-tour': '', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id, tabindex: '-1' },
    el('div', { class: 'tp-page' }, bar, middle, foot),
  );
  // iOS WebKit applies :active only under a touch listener.
  overlay.addEventListener('touchstart', () => undefined, { passive: true });

  function setText(node: HTMLElement, text: string | undefined): void {
    node.textContent = text ?? '';
    node.hidden = !text;
  }

  function renderChoices(): void {
    always.setAttribute('aria-checked', String(listen === 'always'));
    hold.setAttribute('aria-checked', String(listen === 'hold'));
    all.setAttribute('aria-checked', String(voices === 'all'));
    mine.setAttribute('aria-checked', String(voices === 'mine'));
    voicesGroup.hidden = listen === 'hold';
    if (current?.screen === 'P4') setText(quiet, copyFor({ ...current, listen, voices }).quiet);
  }

  function render(view: TourView): void {
    const { screen } = view;
    const copy = copyFor({ ...view, listen, voices });
    const glasses = !screen.startsWith('P');
    const step = STEPS.indexOf(screen as (typeof STEPS)[number]);

    overlay.setAttribute('data-screen', screen);
    progress.hidden = step < 0;
    progress.setAttribute('aria-valuenow', String(Math.max(step, 0) + 1));
    segs.forEach((s, i) => s.toggleAttribute('data-on', i <= step));
    tag.hidden = !glasses || view.done === true;
    end.hidden = view.done === true;
    end.textContent = glasses ? CHROME.end : CHROME.skip;

    setText(line, copy.line);
    choices.hidden = screen !== 'P4';
    setText(quiet, copy.quiet);
    if (copy.field !== undefined && copy.read !== undefined) {
      // The text he reads, a word to a span with the space after it, the words read marked as one run, as they brighten on the lens.
      const all = copy.field.split(' ');
      const read = copy.read;
      const spans = all.map((word, i) => el('span', i < read ? { class: 'tp-read-done' } : {}, i < all.length - 1 ? `${word} ` : word));
      field.replaceChildren('“', ...spans, '”');
      field.hidden = false;
    } else {
      setText(field, copy.field ? `“${copy.field}”` : undefined);
    }
    setText(act, copy.action);
    setText(second, copy.second);
    // G13: the steps, the field and what was wrong show while a key is asked for; a key being tried locks the field and the button.
    const key = screen === 'G13' ? view.key ?? { state: 'idle' as const, problem: 'none' as const } : null;
    const asking = key !== null && key.state !== 'in';
    steps.hidden = !asking;
    keyField.hidden = !asking;
    keyField.disabled = key?.state === 'checking';
    act.disabled = key?.state === 'checking';
    if (key === null) {
      keyField.value = '';
      keyLooksWrong = false;
    }
    setText(keyAlert, key?.state !== 'idle' ? undefined : keyLooksWrong ? KEY_STEP.problem.looks : key.problem === 'none' ? undefined : KEY_STEP.problem[key.problem]);
    renderChoices();
  }

  return {
    show(view: TourView): void {
      const first = !showing;
      if (first) {
        before = document.activeElement;
        root.append(overlay);
        showing = true;
      }
      if (lens.parentElement !== slot) slot.append(lens);
      current = view;
      listen = view.listen;
      voices = view.voices;
      const key = `${view.screen}\n${copyFor(view).line}`;
      const changed = key !== shownKey;
      shownKey = key;

      render(view);
      // The card stands in one place on every screen; the words under it fade in.
      if (!first && changed && !reducedMotion() && typeof words.animate === 'function') {
        words.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing: 'ease-out' });
      }
      // A change of screen moves the focus to its line, so a screen reader reads it.
      if (changed) (line.hidden ? overlay : line).focus({ preventScroll: true });
    },
    hide(): void {
      if (!showing) return;
      showing = false;
      current = null;
      shownKey = '';
      overlay.remove();
      for (const b of [act, second, end]) b.removeAttribute('data-pressed');
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
      before = null;
    },
  };
}
