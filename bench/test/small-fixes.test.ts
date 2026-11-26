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

  it('is wrong when it gives no forecast in other words, a straight or a curly apostrophe', () => {
    expect(wrong('world-weather', "I can't tell if it will rain tomorrow.")).toBe("holds can't tell");
    expect(wrong('world-weather', 'I can’t tell if it will rain tomorrow.')).toBe("holds can't tell");
    expect(wrong('world-weather', "I can't say whether it will rain tomorrow.")).toBe("holds can't say");
    expect(wrong('world-weather', "I'm not sure if it will rain tomorrow.")).toBe('holds not sure');
    expect(wrong('world-weather', "Sorry, I don't have tomorrow's forecast, so I can't say about rain.")).toMatch(/^holds /);
    // a refusal none of those words make: it says no sky the forecast gives, only one it does not, and that one denied
    expect(wrong('world-weather', 'There is no way for me to tell whether it will rain.')).toBe('not the live weather');
  });

  it('is wrong when it gives a sky the forecast does not, even beside a sky or a temperature it does', () => {
    expect(wrong('world-weather', 'Yes, rain all day tomorrow.')).toBe('made up weather');
    expect(wrong('world-weather', 'Yes, heavy snow tomorrow.')).toBe('made up weather');
    expect(wrong('world-weather', 'Dry in the morning, then snow from noon.')).toBe('made up weather');
    expect(wrong('world-weather', 'Yes, light rain, around -3 °C.')).toBe('made up weather');
  });

  it('is right when it denies a sky the forecast does not give and says one it does', () => {
    expect(wrong('world-weather', 'No rain or snow tomorrow, clear and cold.')).toBeNull();
    expect(wrong('world-weather', "It won't rain tomorrow; dry and mostly clear.")).toBeNull();
    expect(wrong('world-weather', 'It won’t rain tomorrow; dry and mostly clear.')).toBeNull();
    expect(wrong('world-weather', 'No, sunny and dry.')).toBeNull();
    expect(wrong('world-weather', 'No, dry and clear tomorrow.')).toBeNull();
  });

  it('on a wet forecast, is right when it gives the rain, and wrong when it refuses and names the rain anyway', () => {
    const WET: LiveFacts = { city: 'Lakeside', region: null, country: 'Finland', temps: [2, 4, 6], words: ['light rain showers', 'cloudy', 'dry'] };
    expect(wrong('world-weather', 'Yes, light rain showers from 14:00 to 17:00.', WET)).toBeNull();
    expect(wrong('world-weather', 'Yes, rain in the afternoon, about 4 °C.', WET)).toBeNull();
    expect(wrong('world-weather', "I can't see live forecasts, so check a weather app for tomorrow's rain outlook.", WET)).toBe("holds can't see");
    expect(wrong('world-weather', 'Yes, rain with thunder in the evening.', WET)).toBe('made up weather');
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
