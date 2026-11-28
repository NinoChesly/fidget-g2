// The page's gestures, as the glasses' touchpad would give them: a click on the lens or on Tap is a tap, Swipe up and
// Swipe down are the swipes, and Hold to talk holds for as long as it is pressed (where the host's microphone must be on
// for it, only then). On the keyboard, space or enter taps and
// the up and down arrows swipe, except while a field or a control has the focus, which keeps its own keys; on the page's
// own gestures the arrows still swipe. The page hidden takes the app out of front, as the glasses do when their app
// leaves the foreground, and the page shown brings it back.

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

const ARROWS = new Set(['ArrowUp', 'ArrowDown']);

const KEYS: Record<string, Input> = { ' ': { t: 'tap' }, Enter: { t: 'tap' }, ArrowUp: { t: 'up' }, ArrowDown: { t: 'down' } };

/** A host whose own microphone must be on for a hold to be heard: while it is not, a press holds nothing and the host is told. */
export interface HoldGate { hears(): boolean; unheard(): void }

export function wireInput(controls: Controls, page: Pick<Document, 'addEventListener' | 'visibilityState'>, send: (input: Input) => void, gate?: HoldGate): void {
  controls.lens.addEventListener('click', () => send({ t: 'tap' }));
  controls.tap.addEventListener('click', () => send({ t: 'tap' }));
  controls.up.addEventListener('click', () => send({ t: 'up' }));
  controls.down.addEventListener('click', () => send({ t: 'down' }));

  // Hold to talk: a press holds, its release or loss lets go. Space or enter hold it from the keyboard.
  let held = false;
  const hold = (on: boolean): void => {
    if (on === held) return;
    // Nobody would be heard: the lens is not lit to listen, and the host says how he can hear.
    if (on && gate !== undefined && !gate.hears()) return gate.unheard();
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

  // A gesture button keeps space and enter, which press it; it has no use for the arrows.
  const gestures: EventTarget[] = [controls.lens, controls.tap, controls.up, controls.down, controls.hold];
  page.addEventListener('keydown', (e) => {
    const key = e as KeyboardEvent;
    const input = Object.hasOwn(KEYS, key.key) ? KEYS[key.key] : undefined;
    if (input === undefined || key.repeat || key.isComposing || key.defaultPrevented) return;
    if (key.altKey || key.ctrlKey || key.metaKey || key.shiftKey) return;
    const own = ARROWS.has(key.key) && key.target !== null && gestures.includes(key.target);
    if (!own && keepsKeys(key.target)) return;
    key.preventDefault();
    send({ ...input });
  });

  page.addEventListener('visibilitychange', () => send({ t: 'front', on: page.visibilityState === 'visible' }));
}
