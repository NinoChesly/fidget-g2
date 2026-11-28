// A line is matched to a kept voice while it is said, and noted a little later. A voice that got its name in between (it was being
// named while the line was said) gives the line that name when the pass runs; a voice forgotten in between gives it none.
import { describe, expect, it } from 'vitest';
import type { Heard } from '../src/memory/notes';
import { asKnownNow } from '../src/memory/prints';
import { VoiceStore } from '../src/memory/voices';
import { memorySql } from './memory-fakes';

const NOW = Date.parse('2026-11-30T17:05:00Z');
const PEOPLE = ['Mia Korhonen', 'Leo Salminen'];
const PRINT = { print: Float32Array.from({ length: 192 }, (_, i) => Math.sin(i + 1)), secs: 3 };

function voices(): VoiceStore {
  const store = new VoiceStore(memorySql());
  store.on = true;
  return store;
}

describe('the lines of a pass, with each voice as he knows it now', () => {
  it('a line matched before its voice had a name says the name the voice has by the time it is noted', () => {
    const store = voices();
    store.heard('v1', "Hi, I'm Leo.", NOW, PRINT);
    const line: Heard = { who: 'other', text: "Don't forget, my birthday's the fourteenth of December.", at: NOW + 5_000, voice: { id: 'v1', name: null } };
    expect(asKnownNow([line], store, NOW + 6_000)).toEqual([line]);
    expect(store.name('v1', 'Leo', true, PEOPLE, NOW + 7_000)).toBe('Leo');
    expect(asKnownNow([line], store, NOW + 8_000)).toEqual([{ ...line, voice: { id: 'v1', name: 'Leo' } }]);
  });

  it('a line in a voice forgotten since is someone\'s', () => {
    const store = voices();
    store.heard('v1', "Hi, I'm Leo.", NOW, PRINT);
    store.name('v1', 'Leo', true, PEOPLE, NOW);
    store.forget('v1');
    const line: Heard = { who: 'other', text: 'See you on Friday.', at: NOW + 5_000, voice: { id: 'v1', name: 'Leo' } };
    expect(asKnownNow([line], store, NOW + 6_000)).toEqual([{ who: 'other', text: 'See you on Friday.', at: NOW + 5_000 }]);
  });

  it('leaves the wearer\'s lines, lines in no voice he could tell, and lines already right as they are', () => {
    const store = voices();
    store.heard('v1', "Hi, I'm Leo.", NOW, PRINT);
    store.name('v1', 'Leo', true, PEOPLE, NOW);
    const lines: Heard[] = [
      { who: 'self', text: 'Come in, come in.', at: NOW },
      { who: 'other', text: 'This smells amazing.', at: NOW + 1_000 },
      { who: 'other', text: 'I brought wine.', at: NOW + 2_000, voice: { id: 'v1', name: 'Leo' } },
    ];
    const out = asKnownNow(lines, store, NOW + 3_000);
    expect(out).toEqual(lines);
    expect(out[2]).toBe(lines[2]);
  });
});
