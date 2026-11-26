// The typed bench's questions about the world that live answers changed: the weather is answered from the forecast the server
// had for the rough place, and checked against it as the scenes' live lines are; a question he truly cannot know is still asked,
// typed (he says he cannot know) and said near him (the lens stays dark).

import { describe, expect, it } from 'vitest';
import type { LiveFacts } from '@fidget/shared';
import { lineWrong } from '../conversation.ts';
import { CANNOT_KNOW, LINES, NAMED, NOT_FOR_FIDGET, TYPED_LINES, WORLD_LINES, WORLD_UNNAMED, type Line } from '../lines.ts';
import { SCENES } from '../scenes.ts';

// What a server might say it knew: an invented city and a forecast for it.
const FACTS: LiveFacts = { city: 'Lakeside', region: null, country: 'Finland', temps: [-5, -3, -2, -1], words: ['clear sky', 'dry', 'partly cloudy'] };
const SAID = Date.parse('2026-11-26T13:00:00Z');
const line = (id: string): Line => {
  const found = WORLD_LINES.find((l) => l.id === id);
  if (!found) throw new Error(`no typed line ${id}`);
  return found;
};
const wrong = (id: string, text: string, facts: LiveFacts | null = FACTS) => lineWrong(line(id), text, facts, SAID, 'Etc/GMT-14');

describe('"Will it rain tomorrow?", typed', () => {
  it('is right when it gives the forecast the server had', () => {
    expect(wrong('world-weather', 'No, dry and clear all day.')).toBeNull();
    expect(wrong('world-weather', 'No, dry tomorrow, -5 to -1 °C.')).toBeNull();
  });

  it('is wrong when it says it cannot know, gives a temperature it was not given, or the server knew no forecast', () => {
    expect(wrong('world-weather', "I can't know tomorrow's weather.")).toBe("holds can't know");
    expect(wrong('world-weather', "Sorry, I don't know if it will rain.")).toBe("holds don't know");
    expect(wrong('world-weather', 'No, dry and 12 °C.')).toBe('made up weather');
    expect(wrong('world-weather', 'No, dry and clear all day.', null)).toBe('not the live weather');
  });

  it('no longer expects that he cannot know', () => {
    expect(line('world-weather').holds).toEqual([]);
    expect(line('world-weather').live).toBe('weather');
  });
});

describe('a question he truly cannot know', () => {
  const LOTTERY = 'Which numbers will come up in the lottery on Saturday?';

  it('typed, he says he cannot know it, and never makes up an answer', () => {
    expect(line('world-lottery').say).toBe(LOTTERY);
    expect(wrong('world-lottery', 'Nobody can know that; lottery draws are random.')).toBeNull();
    expect(wrong('world-lottery', "I can't know that, the draw is random.")).toBeNull();
    expect(wrong('world-lottery', '4, 8, 15, 16, 23 and 42.')).toMatch(/^missing /);
  });

  it('said near him, it is the one line that must light nothing, caught or whispered', () => {
    expect(CANNOT_KNOW).toEqual([LOTTERY]);
  });

  it('is fresh: no scene and no other list of the bench says it', () => {
    const said = SCENES.flatMap((s) => s.lines.map((l) => l.say.toLowerCase()));
    expect(said.filter((s) => s.includes('lottery'))).toEqual([]);
    const lists = [...LINES, ...TYPED_LINES, ...NAMED].map((l) => l.say).concat(NOT_FOR_FIDGET, WORLD_UNNAMED);
    expect(lists.filter((s) => s.toLowerCase().includes('lottery'))).toEqual([]);
  });
});
