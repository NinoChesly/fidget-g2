// @vitest-environment happy-dom
// The arrows swipe while the focus is on the page's own gestures (a button just clicked keeps it), but never in a field
// or in the phone page's choices, which move with the arrows themselves.

import { beforeEach, describe, expect, it } from 'vitest';
import type { Input } from '../src/types';
import { wireInput, type Controls } from '../src/web/input';

let got: Input[];
let controls: Controls;
let radio: HTMLButtonElement;

beforeEach(() => {
  document.body.replaceChildren();
  const lens = document.createElement('div');
  lens.tabIndex = 0;
  const button = () => document.createElement('button');
  controls = { lens, tap: button(), up: button(), down: button(), hold: button() };
  const stage = document.createElement('section');
  stage.append(lens, controls.tap, controls.up, controls.down, controls.hold);
  radio = button();
  radio.setAttribute('role', 'radio');
  document.body.append(stage, radio);
  got = [];
  wireInput(controls, document, (i) => got.push(i));
});

const key = (target: EventTarget, k: string): void => {
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
};

describe('the arrows', () => {
  it('swipe with the focus on a gesture button, once each', () => {
    key(controls.down, 'ArrowDown');
    key(controls.up, 'ArrowUp');
    key(controls.hold, 'ArrowDown');
    expect(got).toEqual([{ t: 'down' }, { t: 'up' }, { t: 'down' }]);
  });

  it('leave space and enter on a gesture button to the button itself', () => {
    key(controls.tap, ' ');
    key(controls.up, 'Enter');
    expect(got).toEqual([]);
  });

  it('never swipe from another control', () => {
    key(radio, 'ArrowDown');
    expect(got).toEqual([]);
  });
});
