// @vitest-environment happy-dom
// The page hidden is the app out of front, as the glasses report it when their app leaves the foreground: the ears let
// the microphone go and a send in its two seconds stops. The page shown again is the app back in front.

import { beforeEach, describe, expect, it } from 'vitest';
import type { Input } from '../src/types';
import { wireInput } from '../src/web/input';

let got: Input[];
let shown: DocumentVisibilityState;

beforeEach(() => {
  document.body.replaceChildren();
  const button = () => document.createElement('button');
  const controls = { lens: document.createElement('div'), tap: button(), up: button(), down: button(), hold: button() };
  document.body.append(controls.lens, controls.tap, controls.up, controls.down, controls.hold);
  got = [];
  shown = 'visible';
  const page = { addEventListener: document.addEventListener.bind(document), get visibilityState() { return shown; } };
  wireInput(controls, page, (i) => got.push(i));
});

function show(state: DocumentVisibilityState): void {
  shown = state;
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('the page hidden and shown', () => {
  it('takes the app out of front while hidden, and back once shown', () => {
    show('hidden');
    show('visible');
    expect(got).toEqual([{ t: 'front', on: false }, { t: 'front', on: true }]);
  });

  it('reports nothing before the page is first hidden', () => {
    expect(got).toEqual([]);
  });
});
