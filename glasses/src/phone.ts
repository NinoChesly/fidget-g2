import './phone.css';
import type { Art, PoseName } from './types';

export type PhoneStatus = 'starting' | 'listening' | 'hold' | 'offrecord' | 'offline' | 'notsetup' | 'paused' | 'nomic' | 'nohear';
export interface PhoneState { status: PhoneStatus; mode: 'sample' | 'account'; listen: 'always' | 'hold'; record: boolean; keyProblem: 'none' | 'refused' | 'plan' }
export interface PhoneActions { say(text: string): void; setKey(key: string | null): void; setListen(mode: 'always' | 'hold'): void; setRecord(off: boolean): void }

const STATUS: Record<PhoneStatus, string> = {
  starting: 'Starting…',
  listening: 'Listening',
  hold: 'Hold to talk',
  offrecord: 'Off the record',
  offline: 'No connection',
  notsetup: 'Not set up. See below.',
  paused: 'The sample inbox is resting. Use your own key below.',
  nomic: 'No microphone. Type below.',
  nohear: 'Hearing is down for a moment. Type below.',
};

const KEY_PROBLEM = { refused: 'That key was refused.', plan: 'That account has no API plan yet.' } as const;
const KEY_LOOKS_WRONG = "That doesn't look like a Chesly key.";

const KEEPS = [
  'Only your own voice leaves the phone.',
  'Your words go to a speech service and are not stored.',
  'A few messages go to an AI to write one line, and are not stored.',
  'Nothing is sent until you tap, and you get two seconds to stop it.',
];

const TRY_SAMPLE = [
  "Tell Mia I'm ten minutes late.",
  'What did Sophia say about the venue?',
  'Where did Jonas say to meet?',
  'Who did I talk to last?',
  "What's new with Anna?",
];
const TRY_ACCOUNT = ['Who did I talk to last?', 'What did I miss?'];
const SAMPLE_PEOPLE = 'In it: Mia, Anna, Sophia, Jonas, Leo and Sofia.';

const PICTURE = { w: 192, h: 64 };

export function keyLooksRight(key: string): boolean {
  return /^ck_live_\S{16,}$/.test(key.trim());
}

type Attrs = Record<string, string>;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

function onEnter(input: HTMLInputElement, fn: () => void): void {
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    fn();
  });
}

function textField(placeholder: string, type: 'text' | 'password', enterkeyhint: string): HTMLInputElement {
  return el('input', {
    class: 'fp-field',
    type,
    placeholder,
    'aria-label': placeholder,
    autocomplete: 'off',
    autocapitalize: type === 'password' ? 'off' : 'sentences',
    spellcheck: 'false',
    enterkeyhint,
  });
}

export function mountPhone(root: HTMLElement, actions: PhoneActions, art: Art): { update(state: PhoneState): void; fidget(pose: PoseName, frame: number): void } {
  let state: PhoneState | null = null;

  // Fidget's card
  const status = el('p', { class: 'fp-status', 'data-status': '', 'aria-live': 'polite' }, STATUS.starting);
  const canvas = el('canvas', { class: 'fp-fidget', width: String(PICTURE.w), height: String(PICTURE.h), 'aria-hidden': 'true' });
  const card = el('section', { class: 'fp-card', 'data-section': 'fidget' }, el('div', { class: 'fp-card-text' }, el('h1', {}, 'Fidget'), status), canvas);

  // Try it
  const sayField = textField("Type what you'd say", 'text', 'send');
  const sayButton = el('button', { class: 'fp-button fp-primary', type: 'button' }, 'Say it');
  const sayIt = (): void => {
    const text = sayField.value.trim();
    if (!text) return;
    actions.say(text);
    sayField.value = '';
  };
  sayButton.addEventListener('click', sayIt);
  onEnter(sayField, sayIt);
  const chips = (lines: string[]): HTMLDivElement =>
    el(
      'div',
      { class: 'fp-chips' },
      ...lines.map((line) => {
        const chip = el('button', { class: 'fp-chip', type: 'button' }, line);
        chip.addEventListener('click', () => actions.say(line));
        return chip;
      }),
    );
  const sampleChips = chips(TRY_SAMPLE);
  const accountChips = chips(TRY_ACCOUNT);
  const tryIt = el(
    'section',
    { class: 'fp-section', 'data-section': 'try' },
    el('h2', {}, 'Try it'),
    el('div', { class: 'fp-row' }, sayField, sayButton),
    el('p', { class: 'fp-note' }, 'Or just say it with your glasses on.'),
    sampleChips,
    accountChips,
  );

  // Your messages
  const keyField = textField('Paste a Chesly API key', 'password', 'done');
  const keyButton = el('button', { class: 'fp-button fp-primary', type: 'button' }, 'Use my messages');
  const sampleAlert = el('p', { class: 'fp-alert', role: 'alert' });
  let keyLooksWrong = false;
  const useKey = (): void => {
    const key = keyField.value.trim();
    if (!keyLooksRight(key)) {
      keyLooksWrong = true;
      render();
      return;
    }
    keyField.value = '';
    keyField.blur();
    keyLooksWrong = false;
    actions.setKey(key);
    render();
  };
  keyButton.addEventListener('click', useKey);
  onEnter(keyField, useKey);
  keyField.addEventListener('input', () => {
    if (!keyLooksWrong) return;
    keyLooksWrong = false;
    render();
  });
  const sample = el(
    'div',
    { 'data-mode': 'sample' },
    el('p', { class: 'fp-lead' }, 'Fidget is using a sample inbox. Nothing you send here goes anywhere.'),
    el('p', { class: 'fp-people' }, SAMPLE_PEOPLE),
    keyField,
    keyButton,
    sampleAlert,
    el('p', { class: 'fp-note' }, 'Make a key at web.chesly.app/api/keys. It needs a Chesly API plan.'),
  );

  const accountLead = el('p', { class: 'fp-lead' }, 'Fidget is reading your own messages.');
  const accountAlert = el('p', { class: 'fp-alert', role: 'alert' });
  const backButton = el('button', { class: 'fp-button', type: 'button' }, 'Back to the sample inbox');
  backButton.addEventListener('click', () => actions.setKey(null));
  const account = el('div', { 'data-mode': 'account' }, accountLead, accountAlert, backButton);

  const messages = el('section', { class: 'fp-section', 'data-section': 'messages' }, el('h2', {}, 'Your messages'), sample, account);

  // Listening
  const choice = (mode: 'always' | 'hold', label: string): HTMLButtonElement => {
    const b = el('button', { class: 'fp-choice', type: 'button', role: 'radio', 'aria-checked': 'false' }, label);
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-checked') === 'true') return;
      always.setAttribute('aria-checked', String(mode === 'always'));
      hold.setAttribute('aria-checked', String(mode === 'hold'));
      actions.setListen(mode);
    });
    return b;
  };
  const always = choice('always', 'Always listen');
  const hold = choice('hold', 'Hold to talk only');
  const recordButton = el('button', { class: 'fp-button', type: 'button' }, 'Go off the record');
  recordButton.addEventListener('click', () => actions.setRecord(!(state?.record ?? false)));
  const listening = el(
    'section',
    { class: 'fp-section', 'data-section': 'listening' },
    el('h2', { id: 'fp-listening' }, 'Listening'),
    el('div', { class: 'fp-choices', role: 'radiogroup', 'aria-labelledby': 'fp-listening' }, always, hold),
    recordButton,
  );

  // What Fidget hears and keeps
  const keeps = el(
    'section',
    { class: 'fp-section', 'data-section': 'keeps' },
    el('h2', {}, 'What Fidget hears and keeps'),
    el('ul', { class: 'fp-keeps' }, ...KEEPS.map((line) => el('li', {}, line))),
  );

  root.replaceChildren(el('main', { class: 'fp' }, card, tryIt, messages, listening, keeps));
  // iOS WebKit applies :active only under a touch listener, so buttons show their pressed state on a tap.
  root.addEventListener('touchstart', () => undefined, { passive: true });

  function render(): void {
    const s = state;
    const problem = s && s.keyProblem !== 'none' ? KEY_PROBLEM[s.keyProblem] : '';
    const inAccount = s?.mode === 'account';
    if (s) status.textContent = STATUS[s.status];

    sampleChips.hidden = inAccount;
    accountChips.hidden = !inAccount;
    sample.hidden = inAccount;
    account.hidden = !inAccount;
    sampleAlert.textContent = keyLooksWrong ? KEY_LOOKS_WRONG : problem;
    sampleAlert.hidden = !sampleAlert.textContent;
    accountLead.hidden = problem !== '';
    accountAlert.textContent = problem;
    accountAlert.hidden = !problem;

    const listen = s?.listen ?? 'always';
    always.setAttribute('aria-checked', String(listen === 'always'));
    hold.setAttribute('aria-checked', String(listen === 'hold'));
    recordButton.textContent = s?.record ? 'Listen again' : 'Go off the record';
  }

  // Fidget himself, drawn as he is on the lens: each grey v becomes rgb(0, v, 0).
  const ctx = canvas.getContext('2d');
  let showing = '';
  let drawn = 0;
  function fidget(pose: PoseName, frame: number): void {
    if (!ctx || typeof createImageBitmap !== 'function') return;
    const key = `${pose}:${frame}`;
    if (key === showing) return;
    showing = key;
    const turn = ++drawn;
    const png = art.pose(pose, frame, 0);
    createImageBitmap(new Blob([png as BlobPart], { type: 'image/png' }))
      .then((bitmap) => {
        if (turn !== drawn) return bitmap.close();
        ctx.clearRect(0, 0, PICTURE.w, PICTURE.h);
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        const image = ctx.getImageData(0, 0, PICTURE.w, PICTURE.h);
        const px = image.data;
        for (let i = 0; i < px.length; i += 4) {
          px[i + 1] = px[i];
          px[i] = 0;
          px[i + 2] = 0;
          px[i + 3] = 255;
        }
        ctx.putImageData(image, 0, 0);
      })
      .catch(() => {
        if (turn === drawn) showing = '';
      });
  }

  render();
  fidget('idle', 0);

  return {
    update(next: PhoneState): void {
      state = next;
      render();
    },
    fidget,
  };
}
