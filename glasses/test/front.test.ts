import { describe, expect, it } from 'vitest';
import { createFront, MENU_GRACE_MS } from '../src/front';
import type { Input } from '../src/types';

function rig() {
  let now = 0;
  const front = createFront(() => now);
  return { front, later: (ms: number) => { now += ms; } };
}

describe('the foreground, as the glasses report it', () => {
  it('a menu used from the glasses (enter, the click, exit) leaves the app in front, with no redraw', () => {
    const { front, later } = rig();
    const out: Input[] = [];
    out.push(...front({ t: 'front', on: true }));
    later(400);
    out.push(...front({ t: 'menu', id: 1 }));
    later(270);
    out.push(...front({ t: 'front', on: false }));
    expect(out).toEqual([{ t: 'menu', id: 1 }]);
  });

  it('a menu the other way round (exit, the click, enter) comes back to the front at the click', () => {
    const { front, later } = rig();
    const out: Input[] = [];
    out.push(...front({ t: 'front', on: false }));
    later(300);
    out.push(...front({ t: 'menu', id: 2 }));
    later(300);
    out.push(...front({ t: 'front', on: true }));
    expect(out).toEqual([{ t: 'front', on: false }, { t: 'front', on: true }, { t: 'menu', id: 2 }]);
  });

  it(`a real exit, more than ${MENU_GRACE_MS} ms after a click, is passed on, and the next gesture brings the app back first`, () => {
    const { front, later } = rig();
    front({ t: 'menu', id: 1 });
    later(MENU_GRACE_MS);
    expect(front({ t: 'front', on: false })).toEqual([{ t: 'front', on: false }]);
    later(5000);
    expect(front({ t: 'tap' })).toEqual([{ t: 'front', on: true }, { t: 'tap' }]);
    expect(front({ t: 'up' })).toEqual([{ t: 'up' }]);
  });

  it('an enter after a real exit is passed on once, and a second enter is not', () => {
    const { front } = rig();
    expect(front({ t: 'front', on: false })).toEqual([{ t: 'front', on: false }]);
    expect(front({ t: 'front', on: true })).toEqual([{ t: 'front', on: true }]);
    expect(front({ t: 'front', on: true })).toEqual([]);
  });

  it('passes wearing on as it is, and it proves nothing about the front', () => {
    const { front } = rig();
    front({ t: 'front', on: false });
    expect(front({ t: 'worn', on: true })).toEqual([{ t: 'worn', on: true }]);
    expect(front({ t: 'hold', on: true })).toEqual([{ t: 'front', on: true }, { t: 'hold', on: true }]);
  });
});
