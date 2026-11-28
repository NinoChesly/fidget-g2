// @vitest-environment happy-dom
// What a script says, on the live demo's page: under the lens, the day and the newest two lines, each with whose voice it is.
// Nothing is there until a script says something.
import { describe, expect, it } from 'vitest';
import { mountDemo } from '../src/web/page';

function page() {
  const root = document.createElement('div');
  const demo = mountDemo(root);
  const block = root.querySelector<HTMLElement>('.w-captions')!;
  const rows = (): string[] => [...block.children].map((c) => c.textContent ?? '');
  return { root, demo, block, rows };
}

describe('what a script says, under the lens', () => {
  it('is not shown until a script says something, and stands between the lens and the controls', () => {
    const { root, demo, block } = page();
    expect(block.hidden).toBe(true);
    expect(block.getAttribute('aria-live')).toBe('polite');
    const stick = root.querySelector('.w-stick')!;
    const order = [...stick.children];
    expect(order.indexOf(demo.lens)).toBeLessThan(order.indexOf(block));
    expect(order.indexOf(block)).toBeLessThan(order.indexOf(root.querySelector('.w-controls')!));
  });

  it('shows the day, then each line with whose voice it is before its words', () => {
    const { demo, block, rows } = page();
    demo.caption({ when: 'Monday, 19:05' });
    expect(block.hidden).toBe(false);
    expect(rows()).toEqual(['Monday, 19:05']);
    demo.caption({ who: 'You', words: "Come in, come in, dinner's almost ready." });
    demo.caption({ who: 'A new voice', words: "Hi, I'm Leo. It's so nice to finally meet you." });
    expect(rows()).toEqual(['Monday, 19:05', 'You: "Come in, come in, dinner\'s almost ready."', 'A new voice: "Hi, I\'m Leo. It\'s so nice to finally meet you."']);
    expect(block.querySelector('.w-who')?.textContent).toBe('You: ');
  });

  it('keeps the newest two lines of a day, and starts again on a new day', () => {
    const { demo, rows } = page();
    demo.caption({ when: 'Monday, 19:05' });
    demo.caption({ who: 'You', words: 'One.' });
    demo.caption({ who: 'A new voice', words: 'Two.' });
    demo.caption({ who: 'Another new voice', words: 'Three.' });
    expect(rows()).toEqual(['Monday, 19:05', 'A new voice: "Two."', 'Another new voice: "Three."']);
    demo.caption({ when: 'Wednesday, 19:20' });
    expect(rows()).toEqual(['Wednesday, 19:20']);
    demo.caption({ who: 'The voice from Monday', words: 'Four.' });
    expect(rows()).toEqual(['Wednesday, 19:20', 'The voice from Monday: "Four."']);
  });
});
