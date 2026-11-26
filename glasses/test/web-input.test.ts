// @vitest-environment happy-dom
// The page's gestures: a click on the lens or on Tap taps, the swipe buttons swipe, Hold to talk holds while pressed, and
// the keyboard's space, enter and arrows act only where no field or control keeps its own keys.

import { beforeEach, describe, expect, it } from 'vitest';
import type { Input } from '../src/types';
import { wireInput, type Controls } from '../src/web/input';

let got: Input[];
let controls: Controls;
let field: HTMLInputElement;

beforeEach(() => {
  document.body.replaceChildren();
  const lens = document.createElement('div');
  lens.tabIndex = 0;
  const button = () => document.createElement('button');
  controls = { lens, tap: button(), up: button(), down: button(), hold: button() };
  field = document.createElement('input');
  document.body.append(lens, controls.tap, controls.up, controls.down, controls.hold, field);
  got = [];
  wireInput(controls, document, (i) => got.push(i));
});

function key(target: EventTarget, k: string, more: KeyboardEventInit = {}): KeyboardEvent {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...more });
  target.dispatchEvent(e);
  return e;
}

describe('clicks', () => {
  it('on the lens and on Tap tap; the swipe buttons swipe up and down', () => {
    controls.lens.click();
    controls.tap.click();
    controls.up.click();
    controls.down.click();
    expect(got).toEqual([{ t: 'tap' }, { t: 'tap' }, { t: 'up' }, { t: 'down' }]);
  });

  it('Hold to talk holds from the press to the release, once each', () => {
    const hold = controls.hold;
    hold.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerId: 1, bubbles: true, cancelable: true }));
    expect(hold.getAttribute('aria-pressed')).toBe('true');
    hold.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, bubbles: true }));
    hold.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true }));
    expect(got).toEqual([{ t: 'hold', on: true }, { t: 'hold', on: false }]);
    expect(hold.getAttribute('aria-pressed')).toBe('false');
  });

  it('Hold to talk holds from the keyboard too, without tapping', () => {
    const hold = controls.hold;
    hold.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    hold.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', repeat: true, bubbles: true, cancelable: true }));
    hold.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true }));
    expect(got).toEqual([{ t: 'hold', on: true }, { t: 'hold', on: false }]);
  });
});

describe('keys', () => {
  it('space and enter tap, the arrows swipe, on the page and on the lens, and the page does not scroll', () => {
    const e = key(document.body, ' ');
    key(controls.lens, 'Enter');
    key(document.body, 'ArrowUp');
    key(document.body, 'ArrowDown');
    expect(got).toEqual([{ t: 'tap' }, { t: 'tap' }, { t: 'up' }, { t: 'down' }]);
    expect(e.defaultPrevented).toBe(true);
  });

  it('never while a text field or a control has the focus, nor with a modifier, nor a held key\'s repeats', () => {
    const e = key(field, ' ');
    key(field, 'ArrowUp');
    key(controls.tap, 'Enter');
    key(document.body, 'ArrowDown', { metaKey: true });
    key(document.body, ' ', { repeat: true });
    key(document.body, 'a');
    expect(got).toEqual([]);
    expect(e.defaultPrevented).toBe(false);
  });
});
