// @vitest-environment happy-dom
// The stand-in bridge tells a page that follows the lens each text the lens is sent, by its box's name: a page's texts as
// it is laid out, then every write.

import { describe, expect, it } from 'vitest';
import type { Page } from '../src/types';
import { webBridge } from '../src/web/bridge';

const PAGE: Page = {
  texts: [
    { id: 3, name: 'words', x: 0, y: 0, w: 400, h: 60, text: 'Are you on your way?', level: 4, z: 1 },
    { id: 7, name: 'hint', x: 0, y: 250, w: 400, h: 27, text: 'say your answer', level: 2, z: 1 },
  ],
  pictures: [],
  menu: [],
};

describe('the stand-in bridge, for a page that follows the lens', () => {
  it('tells it a page\'s texts and every write after, by name', async () => {
    const seen: string[] = [];
    const drawn: string[] = [];
    const bridge = webBridge({ mirror: { page: () => { drawn.push('page'); }, text: (id, text) => { drawn.push(`${id}:${text}`); }, picture: () => {} }, storage: null, wrote: (name, text) => seen.push(`${name}=${text}`) });
    await bridge.page(PAGE);
    await bridge.text(7, 'hint', 'tap: keep it', 2);
    expect(seen).toEqual(['words=Are you on your way?', 'hint=say your answer', 'hint=tap: keep it']);
    expect(drawn).toEqual(['page', '7:tap: keep it']);
  });

  it('draws the same with nobody following', async () => {
    const drawn: string[] = [];
    const bridge = webBridge({ mirror: { page: () => { drawn.push('page'); }, text: (id, text) => { drawn.push(`${id}:${text}`); }, picture: () => {} }, storage: null });
    await bridge.page(PAGE);
    await bridge.text(3, 'words', 'Hello', 4);
    expect(drawn).toEqual(['page', '3:Hello']);
  });
});
