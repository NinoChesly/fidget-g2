// @vitest-environment happy-dom
// Hold to talk on a page whose own microphone must be on for it: while it is off a press holds nothing, lights nothing and
// the page is told; with it on, the press holds as ever.

import { describe, expect, it } from 'vitest';
import type { Input } from '../src/types';
import { wireInput } from '../src/web/input';

function rig(hears: () => boolean) {
  const button = () => document.createElement('button');
  const controls = { lens: document.createElement('div'), tap: button(), up: button(), down: button(), hold: button() };
  document.body.replaceChildren(controls.lens, controls.tap, controls.up, controls.down, controls.hold);
  const got: Input[] = [];
  let told = 0;
  wireInput(controls, document, (i) => got.push(i), { hears, unheard: () => { told += 1; } });
  const press = () => {
    controls.hold.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerId: 1, bubbles: true, cancelable: true }));
    const pressed = controls.hold.getAttribute('aria-pressed');
    controls.hold.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, bubbles: true }));
    return pressed;
  };
  return { controls, got, told: () => told, press };
}

describe('Hold to talk with the microphone off', () => {
  it('sends nothing, lights nothing and tells the page, by the mouse and by the keyboard', () => {
    const r = rig(() => false);
    expect(r.press()).not.toBe('true');
    expect(r.controls.hold.hasAttribute('data-held')).toBe(false);
    r.controls.hold.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    r.controls.hold.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true }));
    expect(r.got).toEqual([]);
    expect(r.told()).toBe(2);
  });

  it('leaves the other gestures as they are', () => {
    const r = rig(() => false);
    r.controls.tap.click();
    r.controls.up.click();
    expect(r.got).toEqual([{ t: 'tap' }, { t: 'up' }]);
  });
});

describe('Hold to talk with the microphone on', () => {
  it('holds from the press to the release, and the page is told nothing', () => {
    const r = rig(() => true);
    expect(r.press()).toBe('true');
    expect(r.got).toEqual([{ t: 'hold', on: true }, { t: 'hold', on: false }]);
    expect(r.told()).toBe(0);
  });

  it('lets go of a hold that began before the microphone went off', () => {
    let on = true;
    const r = rig(() => on);
    r.controls.hold.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerId: 1, bubbles: true, cancelable: true }));
    on = false;
    r.controls.hold.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, bubbles: true }));
    expect(r.got).toEqual([{ t: 'hold', on: true }, { t: 'hold', on: false }]);
  });
});
