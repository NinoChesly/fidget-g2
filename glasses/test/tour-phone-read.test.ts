// @vitest-environment happy-dom
// The tour's phone screen for his voice, G4b: the text he reads in its field, the words read so far marked as one run, as they
// brighten on the lens; every other screen's field stays a plain sentence in curly quotes.
import { describe, expect, it, vi } from 'vitest';
import { READ_TEXT } from '@fidget/shared';
import { mountTourPhone, type TourView } from '../src/tour-phone';

function mount() {
  document.body.innerHTML = '';
  const actions = { act: vi.fn(), second: vi.fn(), end: vi.fn(), setListen: vi.fn(), setVoices: vi.fn() };
  const phone = mountTourPhone(document.body, document.createElement('div'), actions);
  const field = () => document.querySelector<HTMLElement>('[data-field]')!;
  const marked = () => [...field().querySelectorAll('.tp-read-done')].map((s) => s.textContent).join('').trim();
  return { phone, field, marked, actions };
}
const view = (over: Partial<TourView>): TourView => ({ screen: 'G4b', listen: 'always', voices: 'all', says: null, ...over });

describe('the tour\'s phone screen while he reads', () => {
  it('marks the words read as he reads them, in the text in its field', () => {
    const m = mount();
    m.phone.show(view({ read: 0 }));
    expect(m.field().textContent).toBe(`“${READ_TEXT}”`);
    expect(m.marked()).toBe('');
    m.phone.show(view({ read: 9 }));
    expect(m.marked()).toBe('The north wind and the sun were arguing which');
    expect(m.field().textContent).toBe(`“${READ_TEXT}”`);
    m.phone.show(view({ read: 23 }));
    expect(m.marked()).toBe(READ_TEXT);
  });

  it('its yellow button is Skip', () => {
    const m = mount();
    m.phone.show(view({ read: 0 }));
    const skip = document.querySelector<HTMLButtonElement>('[data-act]') ?? [...document.querySelectorAll('button')].find((b) => b.textContent === 'Skip')!;
    expect(skip.textContent).toBe('Skip');
  });

  it('another screen\'s field is the plain sentence', () => {
    const m = mount();
    m.phone.show(view({ screen: 'G5' }));
    expect(m.field().textContent).toBe("“Tell Mia I'm ten minutes late.”");
    expect(m.field().querySelector('span')).toBeNull();
  });
});
