// The page's gestures, as the glasses' touchpad would give them: a click on the lens or on Tap is a tap, Swipe up and
// Swipe down are the swipes, and Hold to talk holds for as long as it is pressed. On the keyboard, space or enter taps and
// the up and down arrows swipe, except while a field or a control has the focus, which keeps its own keys.

import type { Input } from '../types';

export interface Controls {
  lens: HTMLElement;
  tap: HTMLElement;
  up: HTMLElement;
  down: HTMLElement;
  hold: HTMLElement;
}

/** Whether a key pressed with this element focused is the element's own: a field, a button, a link, anything editable. */
function keepsKeys(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return target.closest('input, textarea, select, button, a[href], [contenteditable=""], [contenteditable="true"]') !== null;
}

const KEYS: Record<string, Input> = { ' ': { t: 'tap' }, Enter: { t: 'tap' }, ArrowUp: { t: 'up' }, ArrowDown: { t: 'down' } };

export function wireInput(controls: Controls, keys: Pick<Document, 'addEventListener'>, send: (input: Input) => void): void {
  controls.lens.addEventListener('click', () => send({ t: 'tap' }));
  controls.tap.addEventListener('click', () => send({ t: 'tap' }));
  controls.up.addEventListener('click', () => send({ t: 'up' }));
  controls.down.addEventListener('click', () => send({ t: 'down' }));

  // Hold to talk: a press holds, its release or loss lets go. Space or enter hold it from the keyboard.
  let held = false;
  const hold = (on: boolean): void => {
    if (on === held) return;
    held = on;
    controls.hold.toggleAttribute('data-held', on);
    controls.hold.setAttribute('aria-pressed', String(on));
    send({ t: 'hold', on });
  };
  const button = controls.hold;
  button.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    button.setPointerCapture?.(e.pointerId);
    hold(true);
  });
  for (const off of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) button.addEventListener(off, () => hold(false));
  button.addEventListener('blur', () => hold(false));
  button.addEventListener('contextmenu', (e) => e.preventDefault());
  button.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      e.preventDefault();
      hold(true);
    }
  });
  button.addEventListener('keyup', (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      hold(false);
    }
  });

  keys.addEventListener('keydown', (e) => {
    const key = e as KeyboardEvent;
    const input = Object.hasOwn(KEYS, key.key) ? KEYS[key.key] : undefined;
    if (input === undefined || key.repeat || key.isComposing || key.defaultPrevented) return;
    if (key.altKey || key.ctrlKey || key.metaKey || key.shiftKey) return;
    if (keepsKeys(key.target)) return;
    key.preventDefault();
    send({ ...input });
  });
}
