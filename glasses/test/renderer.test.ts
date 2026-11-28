import { describe, expect, it } from 'vitest';
import { chatOnLens, createRenderer, fit, pretextMeasure, wordsShown, type Measure } from '../src/renderer';
import type { LaneNotes, Writer } from '../src/lane';
import type { Art, Card, Chat, ChatCard, Dim, Level, Page, PoseName, Screen, TextBox } from '../src/types';
import { createStage } from '../src/stage';
import { DARK, motionFor, screenFor } from '../src/screens';
import { fakeClock } from './fake-clock';
import type { Bubble, ClientMessage } from '@fidget/shared';
import { createController } from '../src/controller';
import type { TourLook } from '../src/tour';
import { TOUR_FRAMES, type YardFrame } from '../src/yard';

// 8 px a character, wrapping at spaces; a word wider than the line takes as many lines as it needs
const measure: Measure = {
  width: (text) => [...text].length * 8,
  lines(text, width) {
    if (text === '') return 0;
    const words = text.split(' ');
    let lines = 1;
    let line = words[0];
    lines += Math.max(0, Math.ceil(this.width(line) / width) - 1);
    for (const word of words.slice(1)) {
      const next = `${line} ${word}`;
      if (this.width(next) > width && line.trim() !== '') {
        lines += Math.ceil(this.width(word) / width);
        line = word;
      } else {
        line = next;
      }
    }
    return lines;
  },
};

const bytes = (s: string) => new TextEncoder().encode(s);
const art: Art = {
  frames: () => 2,
  pose: (pose: PoseName, frame: number, dim: Dim) => bytes(`pose ${pose} ${frame} ${dim}`),
  mark: (mark, level: Level) => bytes(`mark ${mark} ${level}`),
  meter: (frame) => bytes(`meter ${frame}`),
  blank: (box) => bytes(`blank ${box}`),
};

type Call =
  | { c: 'page'; page: Page }
  | { c: 'text'; id: number; name: string; text: string; level: Level }
  | { c: 'picture'; id: number; name: string; png: string };

function recorder() {
  const calls: Call[] = [];
  let gate: Promise<void> | null = null;
  let open: () => void = () => {};
  const wait = async () => {
    if (gate) await gate;
  };
  const bridge: Writer = {
    async page(page) {
      calls.push({ c: 'page', page: structuredClone(page) });
      await wait();
    },
    async text(id, name, text, level) {
      calls.push({ c: 'text', id, name, text, level });
      await wait();
    },
    async picture(id, name, png) {
      calls.push({ c: 'picture', id, name, png: new TextDecoder().decode(png) });
      await wait();
    },
  };
  return {
    bridge,
    calls,
    hold() {
      gate = new Promise((resolve) => (open = resolve));
    },
    release() {
      gate = null;
      open();
    },
    clear() {
      calls.length = 0;
    },
    pages: () => calls.filter((c): c is Extract<Call, { c: 'page' }> => c.c === 'page').map((c) => c.page),
  };
}

const MENU = [
  { id: 1, name: 'Off the record' },
  { id: 2, name: 'Hold to talk only' },
];

function screen(over: Partial<Screen> = {}): Screen {
  return {
    title: { text: '      Message', level: 4, mark: 'bubble', markLevel: 4 },
    right: { text: 'Telegram', level: 1 },
    words: { text: 'tell Mia I am late', full: 'tell Mia I am late', level: 4, pace: 165 },
    under: { text: '', level: 2 },
    step: { text: '', level: 2 },
    hint: '',
    fidget: { pose: 'hears', frame: 0, dim: 0 },
    menu: MENU,
    ...over,
  };
}

describe('wordsShown', () => {
  it('counts the whole of a text that fits the four lines of the words box', () => {
    expect(wordsShown(measure, 'Running ten minutes late, sorry!')).toBe('Running ten minutes late, sorry!'.length);
    expect(wordsShown(measure, '')).toBe(0);
  });

  it('counts the characters before the cut of a text that does not', () => {
    const text = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ');
    const cut = fit(measure, text, 556, 4);
    expect(wordsShown(measure, text)).toBe(cut.length - 1);
    expect(text.slice(0, wordsShown(measure, text))).toBe(cut.slice(0, -1));
  });
});

describe('fit', () => {
  it('leaves a text that fits as it is, spaces included', () => {
    expect(fit(measure, 'tap: send  ·  swipe: drop it', 356, 1)).toBe('tap: send  ·  swipe: drop it');
    expect(fit(measure, '', 556, 4)).toBe('');
  });

  it('cuts at a word and ends with …', () => {
    // 15 characters of 8 px is 120 px
    expect(fit(measure, 'one two three four five', 120, 1)).toBe('one two three…');
  });

  it('does not leave a comma or a full stop before the …', () => {
    expect(fit(measure, 'one two, three four five', 80, 1)).toBe('one two…');
    expect(fit(measure, 'one two. three four five', 80, 1)).toBe('one two…');
  });

  it('cuts a word that cannot fit on a line by itself at a letter', () => {
    const name = 'Abcdefghij'.repeat(6);
    const cut = fit(measure, `      To ${name}`, 324, 1);
    expect(cut.startsWith('      To Abcdefghij')).toBe(true);
    expect(cut.endsWith('…')).toBe(true);
    expect(measure.width(cut)).toBeLessThanOrEqual(324);
    expect(measure.width(cut)).toBeGreaterThan(324 - 8 * 2);
  });

  it('holds one line to its width even when the wrap leaves out leading spaces', () => {
    const trimming: Measure = { width: measure.width, lines: (text, width) => measure.lines(text.trimStart(), width) };
    const cut = fit(trimming, `      To ${'Abcdefghij'.repeat(6)}`, 324, 1);
    expect(cut.endsWith('…')).toBe(true);
    expect(measure.width(cut)).toBeLessThanOrEqual(324);
    expect(measure.width(cut)).toBeGreaterThan(324 - 8 * 2);
  });

  it('keeps to the lines it is given', () => {
    const text = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ');
    const cut = fit(measure, text, 556, 4);
    expect(measure.lines(cut, 556)).toBe(4);
    expect(cut.endsWith('…')).toBe(true);
    expect(text.startsWith(`${cut.slice(0, -1)} `)).toBe(true);
  });
});

describe('pretextMeasure', () => {
  it('measures with the lens font', () => {
    expect(pretextMeasure.width('      ')).toBe(30);
    expect(pretextMeasure.width('Telegram')).toBeGreaterThan(0);
    expect(pretextMeasure.lines('one two', 556)).toBe(1);
    expect(pretextMeasure.width(fit(pretextMeasure, `      To ${'Abcdefghij'.repeat(6)}`, 324, 1))).toBeLessThanOrEqual(324);
    expect(pretextMeasure.lines('one two three four five six seven eight nine ten eleven twelve thirteen fourteen', 556)).toBe(2);
  });
});

describe('createRenderer', () => {
  const SHARED_PICTURES = [
    { id: 20, name: 'fidget', x: 376, y: 218, w: 192, h: 64, z: 0 },
    { id: 21, name: 'mark', x: 8, y: 9, w: 20, h: 20, z: 1 },
    { id: 22, name: 'meter', x: 528, y: 9, w: 40, h: 20, z: 2 },
  ];
  // The nearest number of spaces (8 px here) that ends the label at the box's x 572, never past its 204 px
  const right = (label: string) => {
    const n = Math.round((200 - 8 * label.length) / 8);
    return ' '.repeat(8 * n + 8 * label.length > 204 ? n - 1 : n) + label;
  };
  const texts = (r: ReturnType<typeof recorder>) => r.calls.filter((c) => c.c === 'text').map((c) => (c.c === 'text' ? `${c.name} ${JSON.stringify(c.text)} ${c.level}` : ''));
  const order = (r: ReturnType<typeof recorder>) => r.calls.map((c) => (c.c === 'page' ? 'page' : c.name));

  it('makes one page of the shared boxes, every box in its place, then the mark, then Fidget', async () => {
    const r = recorder();
    await createRenderer(r.bridge, art, measure).show(screen({ hint: 'tap: send', under: { text: 'Not sent yet.', level: 2 } }));
    expect(r.calls[0]).toEqual({
      c: 'page',
      page: {
        texts: [
          { id: 1, name: 'title', x: 8, y: 5, w: 330, h: 30, text: '      Message', level: 4, z: 3 },
          // the network's box takes the touches, and runs 24 px past the lens's right edge, so the glasses' scroll mark after a
          // swipe is drawn off the lens (on a dark lens it was a lone line)
          { id: 2, name: 'right', x: 372, y: 5, w: 228, h: 30, text: right('Telegram'), level: 1, z: 4, capture: true },
          { id: 3, name: 'words', x: 8, y: 44, w: 560, h: 111, text: 'tell Mia I am late', level: 4, z: 5 },
          { id: 4, name: 'under', x: 8, y: 50, w: 560, h: 165, text: ' \nNot sent yet.', level: 2, z: 6 },
          { id: 5, name: 'step', x: 8, y: 50, w: 560, h: 165, text: '', level: 2, z: 7 },
          { id: 6, name: 'more', x: 8, y: 50, w: 560, h: 165, text: '', level: 0, z: 8 },
          { id: 7, name: 'hint', x: 8, y: 258, w: 360, h: 30, text: 'tap: send', level: 1, z: 9 },
        ],
        pictures: SHARED_PICTURES,
        menu: MENU,
      },
    });
    expect(r.calls.slice(1)).toEqual([
      { c: 'picture', id: 21, name: 'mark', png: 'mark bubble 4' },
      { c: 'picture', id: 20, name: 'fidget', png: 'pose hears 0 0' },
    ]);
  });

  it('lets the box that takes the touches run past the right edge on every page, so a swipe leaves no mark on the lens', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen({ hint: 'tap: send' }));
    // and the chat look: a card of their message, its time and the hint
    await renderer.show(screen({
      hint: 'tap: back', words: { text: '', full: '', level: 4, pace: 0 },
      chat: { cards: [{ text: 'I got us the table.', mine: false, level: 4, border: 15, lines: 3, keep: 1 }], source: 0, time: { text: '14:28', level: 1 } },
    }));
    const pages = r.calls.filter((c): c is Extract<typeof c, { c: 'page' }> => c.c === 'page');
    expect(pages.length).toBe(2);
    for (const { page } of pages) {
      const takers = page.texts.filter((t) => t.capture === true);
      expect(takers).toHaveLength(1);
      expect(takers[0].x + takers[0].w).toBeGreaterThan(576);
    }
  });

  it('pushes the network to the right end of its fixed box with the nearest number of spaces, never past its 204 px', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen({ right: { text: 'X', level: 1 } }));
    await renderer.show(screen({ right: { text: 'Google Chat', level: 1 } }));
    await renderer.show(screen({ right: { text: 'A network with a very long name indeed', level: 1 } }));
    expect(r.pages()).toHaveLength(1);
    const labels = r.calls.flatMap((c) => (c.c === 'page' ? [c.page.texts[1].text] : c.c === 'text' && c.name === 'right' ? [c.text] : []));
    expect(labels.slice(0, 2)).toEqual([right('X'), right('Google Chat')]);
    expect(labels[2].trimStart().endsWith('…')).toBe(true);
    for (const label of labels) expect(measure.width(label)).toBeLessThanOrEqual(204);
  });

  it('ends every network name and count within 2.5 px of x 572 with the lens font, so its ink ends near x 568', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, pretextMeasure);
    const labels = ['Telegram', 'Discord', 'Slack', 'WhatsApp', 'LinkedIn', 'Instagram', 'Signal', 'Messenger', 'LINE', 'TikTok', 'X', '8 of 8', '12 of 40'];
    for (const label of labels) await renderer.show(screen({ right: { text: label, level: 1 } }));
    const shown = r.calls.flatMap((c) => (c.c === 'page' ? [c.page.texts[1].text] : c.c === 'text' && c.name === 'right' ? [c.text] : []));
    expect(shown.map((t) => t.trim())).toEqual(labels);
    // the spaces and the label's own width; the last letter's ink stops 3 to 5 px before its advance
    for (const [i, text] of shown.entries()) {
      const spaces = text.length - labels[i].length;
      expect(Math.abs(372 + spaces * pretextMeasure.width(' ') + pretextMeasure.width(labels[i]) - 572)).toBeLessThanOrEqual(2.5);
      expect(pretextMeasure.width(text)).toBeLessThanOrEqual(204);
    }
  });

  it('sends one text write when only the under line changed, and one when only a level changed', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    r.clear();
    await renderer.show(screen({ under: { text: 'Not sent yet.', level: 2 } }));
    expect(r.calls).toEqual([{ c: 'text', id: 4, name: 'under', text: ' \nNot sent yet.', level: 2 }]);
    r.clear();
    await renderer.show(screen({ under: { text: 'Not sent yet.', level: 2 }, words: { text: 'tell Mia I am late', full: 'tell Mia I am late', level: 2, pace: 0 } }));
    expect(r.calls).toEqual([{ c: 'text', id: 3, name: 'words', text: 'tell Mia I am late', level: 2 }]);
  });

  it('sends nothing for a screen that did not change, and treats every blank as the same', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    r.clear();
    await renderer.show(screen());
    await renderer.show(screen({ under: { text: '', level: 4 }, step: { text: '', level: 0 } }));
    expect(r.calls).toEqual([]);
  });

  it('goes from a catch to a draft with text writes alone: the title, its words in place of the heard line, then the old lines empty, then Fidget', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen({ under: { text: '└  Mia, on Telegram', level: 1 }, step: { text: '└  writing it…', level: 2 } }));
    r.clear();
    await renderer.show(screen({
      title: { text: '      To Mia', level: 4, mark: 'bubble', markLevel: 4 },
      words: { text: 'Running late.', full: 'Running late.', level: 4, pace: 22 },
      fidget: { pose: 'read', frame: 0, dim: 0 },
    }));
    expect(order(r)).toEqual(['title', 'words', 'under', 'step', 'fidget']);
    expect(texts(r)).toEqual(['title "      To Mia" 4', 'words "Running late." 4', 'under "" 2', 'step "" 2']);
  });

  it('puts the first letters of a new card in place of the old words right after its title, and empties the old lines between its letters', async () => {
    const r = recorder();
    const draft = (text: string): Screen => screen({
      title: { text: '      To Mia', level: 4, mark: 'bubble', markLevel: 4 },
      words: { text, full: 'Running late.', level: 4, pace: 22 }, typing: true,
    });
    // Each letter comes while the one before is still going out, as typing does on the lane.
    const letters = ['R', 'Ru', 'Run', 'Runn', 'Runni', 'Runnin', 'Running'];
    const typing = createRenderer({
      ...r.bridge,
      async text(id, name, text, level) {
        await r.bridge.text(id, name, text, level);
        const next = letters[letters.indexOf(text) + 1];
        if (name === 'words' && next !== undefined) void typing.show(draft(next));
      },
    }, art, measure);
    await typing.show(screen({ under: { text: '└  Mia, on Telegram', level: 1 }, step: { text: '└  writing it…', level: 2 } }));
    r.clear();
    await typing.show(draft('R'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(texts(r).slice(0, 6)).toEqual(['title "      To Mia" 4', 'words "R" 4', 'under "" 2', 'words "Ru" 4', 'step "" 2', 'words "Run" 4']);
    expect(texts(r).at(-1)).toBe('words "Running" 4');
  });

  it('writes the mark between the first letters of a card that arrives typing, and leaves Fidget for after its last letter', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    const empty = screen({ title: { text: '', level: 0, mark: null, markLevel: 0 }, right: { text: '', level: 0 }, words: { text: '', full: '', level: 0, pace: 0 }, fidget: null, dark: true });
    await renderer.show(empty);
    r.clear();
    const answer = (text: string, frame: number): Screen => screen({
      title: { text: '      Found it', level: 4, mark: 'bulb', markLevel: 4 }, right: { text: '', level: 0 },
      words: { text, full: 'At the north gate.', level: 4, pace: 22 }, typing: true, fidget: { pose: 'read', frame, dim: 0 },
    });
    await renderer.show(answer('A', 0));
    await renderer.show(answer('At the', 1));
    expect(order(r)).toEqual(['title', 'words', 'mark', 'words']);
    await renderer.show({ ...answer('At the north gate.', 1), typing: undefined });
    expect(order(r)).toEqual(['title', 'words', 'mark', 'words', 'words', 'fidget']);
  });

  it('holds a new pose that falls due once typing is under way until the last letter has landed', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    const answer = (text: string, pose: PoseName, typing: boolean): Screen => screen({
      title: { text: '      Found it', level: 4, mark: 'bulb', markLevel: 4 }, right: { text: '', level: 0 },
      words: { text, full: 'At the north gate.', level: 4, pace: 22 }, fidget: { pose, frame: 0, dim: 0 }, ...(typing ? { typing: true as const } : {}),
    });
    await renderer.show(answer('A', 'read', true));
    await renderer.show(answer('At', 'read', true));
    r.clear();
    await renderer.show(answer('At the', 'idea', true));
    await renderer.show(answer('At the north', 'idea', true));
    expect(order(r)).toEqual(['words', 'words']);
    await renderer.show(answer('At the north gate.', 'idea', false));
    expect(order(r)).toEqual(['words', 'words', 'words', 'fidget']);
  });

  it('comes from a lit answer to a catch with the title, the heard words, then its lines, its mark and Fidget', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    const said = 'Sophia said the venue is the old boathouse by the lake, with the doors open at seven.';
    await renderer.show(screen({
      title: { text: '      Found it', level: 4, mark: 'bulb', markLevel: 4 }, right: { text: 'Slack', level: 1 },
      words: { text: said, full: said, level: 4, pace: 22 }, under: { text: 'Sophia, on Monday.', level: 2 }, hint: 'tap: the message',
      fidget: { pose: 'back', frame: 0, dim: 0 },
    }));
    r.clear();
    await renderer.show(screen({
      words: { text: "Tell her I'll be there at seven.", full: "Tell her I'll be there at seven.", level: 4, pace: 0 },
      under: { text: '└  Sophia, on Slack', level: 1 }, right: { text: 'Slack', level: 1 }, fidget: { pose: 'hears', frame: 1, dim: 0 },
    }));
    expect(order(r)).toEqual(['title', 'words', 'under', 'hint', 'mark', 'fidget']);
  });

  it('on a turn to Listening, keeps the room of the old mark: the title, the words, the old lines, and the old mark last', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen({
      title: { text: '      Found it', level: 4, mark: 'bulb', markLevel: 4 }, words: { text: 'At the gate.', full: 'At the gate.', level: 4, pace: 0 },
      under: { text: 'Sophia, on Friday.', level: 2 }, hint: 'tap: the message',
    }));
    r.clear();
    await renderer.show(screen({
      title: { text: 'Listening', level: 4, mark: null, markLevel: 4 }, right: { text: '', level: 0 },
      words: { text: "Tell her I'll be there.", full: "Tell her I'll be there.", level: 4, pace: 0 },
    }));
    expect(order(r)).toEqual(['title', 'words', 'under', 'hint', 'right', 'mark']);
  });

  it('lets the old card\'s words and lines that a title left behind go before a second new title, so the turn ends before the next begins', async () => {
    const r = recorder();
    const said = 'Sophia said the venue is the old boathouse by the lake.';
    const heard = { text: "Tell her I'll be there.", full: "Tell her I'll be there.", level: 4 as Level, pace: 0 };
    const message = screen({ words: heard, under: { text: '└  Sophia, on Slack', level: 1 }, right: { text: 'Slack', level: 1 } });
    const renderer = createRenderer({
      ...r.bridge,
      async text(id, name, text, level) {
        await r.bridge.text(id, name, text, level);
        if (name === 'title' && text.trim() === 'Listening') void renderer.show(message);   // the judge says tell while Listening goes out
      },
    }, art, measure);
    await renderer.show(screen({
      title: { text: '      Found it', level: 4, mark: 'bulb', markLevel: 4 }, right: { text: 'Slack', level: 1 },
      words: { text: said, full: said, level: 4, pace: 0 }, under: { text: 'Sophia, on Monday.', level: 2 },
    }));
    r.clear();
    await renderer.show(screen({ title: { text: 'Listening', level: 4, mark: null, markLevel: 4 }, right: { text: '', level: 0 }, words: heard }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(order(r).slice(0, 4)).toEqual(['title', 'words', 'under', 'title']);
  });

  it('empties an old line that stands on the row a new line takes before writing the new one', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen({ under: { text: '└  Mia, on Telegram', level: 1 }, step: { text: '└  writing it…', level: 2 } }));
    r.clear();
    const two = 'tell Mia I am running about ten minutes late because the train stopped';
    await renderer.show(screen({
      title: { text: '      To Mia', level: 4, mark: 'bubble', markLevel: 4 },
      words: { text: two, full: two, level: 4, pace: 0 }, under: { text: 'Not sent yet.', level: 2 },
    }));
    expect(order(r)).toEqual(['title', 'words', 'step', 'under']);
  });

  it('empties the line under the words before the first letter of new words on the same title, so the letters come at an even pace', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    const fidget = { text: '      Fidget', level: 4 as Level, mark: 'bulb' as const, markLevel: 4 as Level };
    const heard = 'How tall is the Eiffel Tower?';
    renderer.hold(true);
    await renderer.show(screen({ title: fidget, right: { text: '', level: 0 }, words: { text: heard, full: heard, level: 4, pace: 0 } }));
    renderer.hold(false);
    r.clear();
    await renderer.show(screen({
      title: fidget, right: { text: '', level: 0 }, words: { text: 'T', full: 'The tower is 330 metres tall.', level: 4, pace: 22 }, typing: true,
      under: { text: '', level: 0 },
    }));
    expect(order(r)).toEqual(['meter', 'words']);
    r.clear();
    await renderer.show(screen({ title: fidget, right: { text: '', level: 0 }, words: { text: heard, full: heard, level: 4, pace: 0 }, under: { text: '└  thinking…', level: 2 } }));
    r.clear();
    await renderer.show(screen({
      title: fidget, right: { text: '', level: 0 }, words: { text: 'T', full: 'The tower is 330 metres tall.', level: 4, pace: 22 }, typing: true,
      under: { text: '', level: 0 },
    }));
    expect(order(r)).toEqual(['under', 'words']);
  });

  it('lets the network step down from its flash only once no letters are due', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    const draft = (text: string, level: Level, typing: boolean): Screen => screen({
      title: { text: '      To Mia', level: 4, mark: 'bubble', markLevel: 4 }, right: { text: 'Telegram', level },
      words: { text, full: 'Running late.', level: 4, pace: 22 }, ...(typing ? { typing: true as const } : {}),
    });
    await renderer.show(draft('R', 4, true));
    r.clear();
    await renderer.show(draft('Run', 1, true));
    expect(order(r)).toEqual(['words']);
    await renderer.show(draft('Running late.', 1, false));
    expect(order(r)).toEqual(['words', 'words', 'fidget', 'right']);
  });

  it('brings a card from dark with its title, its words, its mark, then its lines and Fidget', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen({ title: { text: '', level: 0, mark: null, markLevel: 0 }, right: { text: '', level: 0 }, words: { text: '', full: '', level: 0, pace: 0 }, fidget: null, dark: true }));
    r.clear();
    await renderer.show(screen({
      words: { text: 'Tell Mia I am late', full: 'Tell Mia I am late', level: 4, pace: 0 },
      under: { text: '└  Mia, on Telegram', level: 1 }, step: { text: '└  writing it…', level: 2 },
    }));
    expect(order(r)).toEqual(['title', 'words', 'mark', 'right', 'under', 'step', 'fidget']);
  });

  it('puts out the old mark before a title with no room for it, then the title, the words that replace the old ones, Fidget\'s new pose and the new card\'s lines', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    const answer = screen({
      title: { text: '      Fidget', level: 4, mark: 'bulb', markLevel: 4 }, right: { text: '', level: 0 },
      words: { text: 'About 384,400 km.', full: 'About 384,400 km.', level: 4, pace: 22 }, fidget: { pose: 'idea', frame: 0, dim: 0 },
    });
    await renderer.show(answer);
    r.clear();
    await renderer.show(screen({
      title: { text: 'Fidget', level: 4, mark: null, markLevel: 4 }, right: { text: '', level: 0 }, lead: { text: 'Listening.', level: 2 },
      words: { text: '', full: '', level: 0, pace: 0 }, bars: [1, 1, 1], hint: 'up: today  ·  tap: close', fidget: { pose: 'now', frame: 0, dim: 0 },
    }));
    expect(order(r)).toEqual(['mark', 'title', 'words', 'fidget', 'under', 'step', 'more', 'hint']);
    expect(r.calls[0]).toEqual({ c: 'picture', id: 21, name: 'mark', png: 'blank mark' });
    // and to a catch that is still listening, keeping the room of the mark, which waits for the lines
    await renderer.show(answer);
    r.clear();
    await renderer.show(screen({
      title: { text: 'Listening', level: 4, mark: null, markLevel: 4 }, right: { text: '', level: 0 }, words: { text: '', full: '', level: 4, pace: 0 }, lead: undefined,
    }));
    expect(order(r).slice(0, 2)).toEqual(['title', 'words']);
    expect(r.calls[0]).toMatchObject({ text: '      Listening' });
    expect(order(r).at(-1)).toBe('mark');
    // and to the home card with its answer already there
    await renderer.show(answer);
    r.clear();
    await renderer.show(screen({
      title: { text: 'Fidget', level: 4, mark: null, markLevel: 4 }, right: { text: '', level: 0 }, lead: { text: 'Listening.', level: 2 },
      words: { text: 'Nothing to show right now.', full: 'Nothing to show right now.', level: 2, pace: 0 }, hint: 'up: today  ·  tap: close', fidget: { pose: 'idle', frame: 0, dim: 0 },
    }));
    expect(order(r)).toEqual(['mark', 'title', 'words', 'under', 'fidget', 'hint']);
  });

  it('sends the status line of a new card right after its title, ahead of words that only dim, then its mark and Fidget', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    const words = { text: 'Running late.', full: 'Running late.', level: 4 as Level, pace: 0 };
    await renderer.show(screen({ title: { text: '      To Mia', level: 4, mark: 'bubble', markLevel: 4 }, words, under: { text: 'Sending…', level: 2 } }));
    r.clear();
    await renderer.show(screen({
      title: { text: '      Sent to Mia', level: 4, mark: 'sent', markLevel: 4 }, words: { ...words, level: 2 },
      under: { text: '14:32. That makes 3 sent today.', level: 4 }, fidget: { pose: 'done', frame: 1, dim: 0 },
    }));
    expect(order(r)).toEqual(['title', 'under', 'words', 'mark', 'fidget']);
  });

  it('keeps to that order after the new title has landed, when the words change too', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen({
      title: { text: '      Not sent', level: 4, mark: 'bubble', markLevel: 4 },
      words: { text: 'Running late.', full: 'Running late.', level: 2, pace: 0 }, under: { text: 'It did not go. Say it again.', level: 4 },
    }));
    r.clear();
    await renderer.show(screen({
      title: { text: "Can't write that", level: 4, mark: null, markLevel: 4 },
      words: { text: 'Tell Jonas off.', full: 'Tell Jonas off.', level: 2, pace: 0 }, under: { text: 'Say it another way.', level: 4 },
    }));
    expect(order(r).slice(0, 4)).toEqual(['mark', 'title', 'words', 'under']);
  });

  it("pulses a failed card's title once, 3, 2, 1, 2, 3, 4, one write after another, once its lines are on the glass", async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    const words = { text: 'Running late.', full: 'Running late.', level: 2 as Level, pace: 0 };
    await renderer.show(screen({ title: { text: '      To Mia', level: 4, mark: 'bubble', markLevel: 4 }, words, under: { text: 'Sending…', level: 2 } }));
    r.clear();
    const failed = screen({
      title: { text: '      Not sure', level: 4, mark: 'bubble', markLevel: 4 }, words,
      under: { text: 'It may have gone. Check the chat.', level: 4 }, hint: 'swipe: close', fidget: { pose: 'lost', frame: 0, dim: 0 }, pulse: true,
    });
    await renderer.show(failed);
    expect(r.calls.flatMap((c) => (c.c === 'text' && c.name === 'title' ? [c.level] : []))).toEqual([4, 3, 2, 1, 2, 3, 4]);
    const names = order(r);
    const start = names.indexOf('title', 1);
    expect(names.slice(0, start)).toEqual(['title', 'under', 'fidget', 'hint']);
    expect(names.slice(start)).toEqual(['title', 'title', 'title', 'title', 'title', 'title']);
    r.clear();
    await renderer.show({ ...failed, fidget: { pose: 'lost', frame: 1, dim: 0 } });
    expect(order(r)).toEqual(['fidget']);
  });

  it('keeps its page when the words grow to two lines and to four, and writes the under line one row lower', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen({ under: { text: 'Not sent yet.', level: 2 } }));
    r.clear();
    const long = 'tell Mia I am running about ten minutes late because the train stopped';
    await renderer.show(screen({ words: { text: long, full: long, level: 4, pace: 0 }, under: { text: 'Not sent yet.', level: 2 } }));
    const longer = Array.from({ length: 24 }, () => 'extraordinarily').join(' ');
    await renderer.show(screen({ words: { text: longer, full: longer, level: 4, pace: 0 }, under: { text: 'Not sent yet.', level: 2 } }));
    expect(r.pages()).toEqual([]);
    expect(texts(r).filter((t) => t.startsWith('under'))).toEqual(['under " \\n \\nNot sent yet." 2', 'under " \\n \\n \\n \\nNot sent yet." 2']);
  });

  it('breaks words still being typed where the whole text breaks, so a word never starts on one line and jumps to the next', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    const first = 'x'.repeat(65);
    const full = `${first} running late`;
    const words = () =>
      r.calls.flatMap((c): { name: string; text: string }[] => (c.c === 'page' ? c.page.texts : c.c === 'text' ? [c] : []))
        .filter((t) => t.name === 'words')
        .map((t) => t.text);

    await renderer.show(screen({ words: { text: `${first} run`, full, level: 4, pace: 22 } }));
    await renderer.show(screen({ words: { text: `${first} running l`, full, level: 4, pace: 22 } }));
    await renderer.show(screen({ words: { text: full, full, level: 4, pace: 22 } }));
    expect(words()).toEqual([`${first}\nrun`, `${first}\nrunning l`, `${first}\nrunning late`]);
  });

  it('breaks a number only at a space, and gives the finished text the same breaks as its last typed frame', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, pretextMeasure);
    // the answer the simulator showed as '…between 363,000 and 405,' over '000 kilometers.': the lens font breaks after a comma
    const full = 'The Moon averages about 384,400 kilometers, or 238,900 miles, from Earth, varying roughly between 363,000 and 405,000 kilometers.';
    const typed = full.slice(0, -3);
    await renderer.show(screen({ words: { text: typed, full, level: 4, pace: 22 }, typing: true }));
    await renderer.show(screen({ words: { text: full, full, level: 4, pace: 22 } }));
    const shown = r.calls.flatMap((c): string[] => (c.c === 'page' ? [c.page.texts[2].text] : c.c === 'text' && c.name === 'words' ? [c.text] : []));
    const last = shown.at(-1)!;
    expect(last.split('\n').map((l) => l.split(' ').at(-1))).not.toContain('405,');
    expect(last.split('\n').some((l) => l.startsWith('405,000'))).toBe(true);
    // every line fits, so the glass never wraps one again, and the typed frame had the same lines
    for (const l of last.split('\n')) expect(pretextMeasure.lines(l, 556)).toBe(1);
    expect(last.slice(0, shown.at(-2)!.length)).toBe(shown.at(-2));
  });

  it('shows a typed text that has reached the cut of a long text as the cut text', async () => {
    const r = recorder();
    const full = Array.from({ length: 24 }, () => 'extraordinarily').join(' ');
    const whole = fit(measure, full, 556, 4);
    const past = full.slice(0, whole.length + 5);
    await createRenderer(r.bridge, art, measure).show(screen({ words: { text: past, full, level: 4, pace: 22 } }));
    expect(r.pages()[0].texts.find((t) => t.name === 'words')?.text.replace(/\n/gu, ' ')).toBe(whole);
  });

  it('cuts the title, the under and step lines to one line each', async () => {
    const r = recorder();
    const name = 'Abcdefghij'.repeat(6);
    const long = 'word '.repeat(40).trim();
    await createRenderer(r.bridge, art, measure).show(screen({
      title: { text: `      To ${name}`, level: 4, mark: 'bubble', markLevel: 4 }, under: { text: long, level: 2 }, step: { text: long, level: 2 },
    }));
    const page = r.pages()[0].texts;
    const title = page.find((t) => t.name === 'title')!;
    expect(title.text.startsWith('      To Abc') && title.text.endsWith('…')).toBe(true);
    expect(measure.width(title.text)).toBeLessThanOrEqual(324);
    for (const name of ['under', 'step']) {
      const line = page.find((t) => t.name === name)!.text.split('\n').at(-1)!;
      expect(measure.lines(line, 556)).toBe(1);
      expect(line.endsWith('…')).toBe(true);
    }
  });

  it('sends the newest screen when several came while a write was out, and never the ones between', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    r.hold();
    const first = renderer.show(screen({ under: { text: 'one', level: 2 } }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    const second = renderer.show(screen({ under: { text: 'two', level: 2 } }));
    const third = renderer.show(screen({ under: { text: 'three', level: 2 } }));
    await Promise.resolve();
    r.release();
    await Promise.all([first, second, third]);
    expect(texts(r).filter((t) => t.startsWith('under'))).toEqual(['under " \\none" 2', 'under " \\nthree" 2']);
  });

  it('sends the whole page again after reset', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    renderer.reset();
    r.clear();
    await renderer.show(screen());
    expect(order(r)).toEqual(['page', 'mark', 'fidget']);
  });

  it('writes the mark once, at its level, and blanks it for a card with none', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    r.clear();
    await renderer.show(screen({ title: { text: '      Sent to Mia', level: 4, mark: 'sent', markLevel: 4 } }));
    await renderer.show(screen({ title: { text: 'Not found', level: 4, mark: null, markLevel: 4 } }));
    expect(r.calls.filter((c) => c.c === 'picture')).toEqual([
      { c: 'picture', id: 21, name: 'mark', png: 'mark sent 4' },
      { c: 'picture', id: 21, name: 'mark', png: 'blank mark' },
    ]);
  });

  it('sends no Fidget frame while words are due or letters are still to come', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    r.clear();
    await renderer.show(screen({ words: { text: 'Running', full: 'Running late.', level: 4, pace: 22 }, typing: true, fidget: { pose: 'hears', frame: 1, dim: 0 } }));
    expect(order(r)).toEqual(['words']);
    await renderer.show(screen({ words: { text: 'Running late.', full: 'Running late.', level: 4, pace: 22 }, fidget: { pose: 'hears', frame: 1, dim: 0 } }));
    expect(order(r)).toEqual(['words', 'words', 'fidget']);
  });

  it('says when a frame of Fidget that was due is replaced before it could go', async () => {
    const r = recorder();
    const drops: string[] = [];
    const renderer = createRenderer(r.bridge, art, measure, { notes: { drop: (what) => drops.push(what), heldRedraw: () => undefined } });
    await renderer.show(screen());
    await renderer.show(screen({ words: { text: 'Run', full: 'Running late.', level: 4, pace: 22 }, typing: true, fidget: { pose: 'hears', frame: 1, dim: 0 } }));
    await renderer.show(screen({ words: { text: 'Runn', full: 'Running late.', level: 4, pace: 22 }, typing: true, fidget: { pose: 'hears', frame: 0, dim: 0 } }));
    expect(drops).toEqual(['fidget']);
  });

  it('lets a change of level that only draws the eye wait behind the mark and the lines', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen({ title: { text: '      Message', level: 1, mark: null, markLevel: 4 } }));
    r.clear();
    await renderer.show(screen({ title: { text: '      Message', level: 2, mark: 'bubble', markLevel: 4 }, eye: ['title'], under: { text: '└  Mia, on Telegram', level: 1 } }));
    expect(order(r)).toEqual(['mark', 'under', 'title']);
  });
});

describe('a turn from one card to the next', () => {
  const order = (r: ReturnType<typeof recorder>) => r.calls.map((c) => (c.c === 'page' ? 'page' : c.c === 'text' ? `${c.name} ${JSON.stringify(c.text.trim())}` : `${c.name} ${c.png}`));
  const said = 'Sophia said the venue is the old boathouse by the lake.';
  const heard = { text: "Tell her I'll be there.", full: "Tell her I'll be there.", level: 4 as Level, pace: 0 };
  const foundIt = (): Screen => screen({
    title: { text: '      Found it', level: 4, mark: 'bulb', markLevel: 4 }, right: { text: 'Slack', level: 1 },
    words: { text: said, full: said, level: 4, pace: 0 }, under: { text: 'Sophia, on Monday at 14:05.', level: 2 },
    hint: 'tap: the message  ·  up: another chat', fidget: { pose: 'idea', frame: 0, dim: 0 },
  });
  const listening = (): Screen => screen({
    title: { text: 'Listening', level: 4, mark: null, markLevel: 4 }, right: { text: '', level: 0 }, words: heard,
    fidget: { pose: 'hears', frame: 2, dim: 0 },
  });
  const message = (): Screen => screen({
    words: heard, right: { text: 'Slack', level: 1 }, fidget: { pose: 'hears', frame: 2, dim: 0 },
    under: { text: '└  Sophia, on Slack', level: 1 }, step: { text: '└  writing it…', level: 2 },
  });

  it('from a lit answer to Listening, keeps the room of the old mark, so the title goes first and the bulb waits for the lines', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(foundIt());
    r.clear();
    await renderer.show(listening());
    expect(order(r)).toEqual(['title "Listening"', 'words "Tell her I\'ll be there."', 'under ""', 'hint ""', 'fidget pose hears 2 0', 'right ""', 'mark blank mark']);
    expect(r.calls[0]).toMatchObject({ text: '      Listening' });
  });

  it('from a lit answer through Listening to Message: the heard words second, the old lines gone before Message, and the mark written once, straight to the bubble', async () => {
    const r = recorder();
    const renderer = createRenderer({
      ...r.bridge,
      async text(id, name, text, level) {
        await r.bridge.text(id, name, text, level);
        if (name === 'words' && text.startsWith('Tell')) void renderer.show(message());   // the judge says tell while the heard words go out
      },
    }, art, measure);
    await renderer.show(foundIt());
    r.clear();
    await renderer.show(listening());
    await new Promise((resolve) => setTimeout(resolve, 0));
    const names = order(r);
    expect(names.slice(0, 5)).toEqual(['title "Listening"', 'words "Tell her I\'ll be there."', 'under "└  Sophia, on Slack"', 'hint ""', 'title "Message"']);
    expect(names.filter((n) => n.startsWith('mark'))).toEqual(['mark mark bubble 4']);
    expect(names.indexOf('mark mark bubble 4')).toBe(5);
  });

  it('lets only the first new pose of a turn go ahead of the new lines: a second one waits for them', async () => {
    const r = recorder();
    const renderer = createRenderer({
      ...r.bridge,
      async picture(id, name, png) {
        await r.bridge.picture(id, name, png);
        // the judge says tell once his first new pose has gone out, and Message has a pose of its own
        if (name === 'fidget' && new TextDecoder().decode(png).includes('hears')) void renderer.show({ ...message(), fidget: { pose: 'read', frame: 0, dim: 0 } });
      },
    }, art, measure);
    await renderer.show(foundIt());
    r.clear();
    await renderer.show(listening());
    await new Promise((resolve) => setTimeout(resolve, 0));
    const names = order(r);
    expect(names.indexOf('fidget pose hears 2 0')).toBe(4);
    expect(names.indexOf('fidget pose read 0 0')).toBeGreaterThan(names.indexOf('step "└  writing it…"'));
  });

  it('empties an old hint that names a gesture within two writes of the new title', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(foundIt());
    r.clear();
    await renderer.show(message());
    const names = order(r);
    expect(names.indexOf('hint ""') - names.indexOf('title "Message"')).toBeLessThanOrEqual(3);
    expect(names.slice(0, 4)).toEqual(['title "Message"', 'words "Tell her I\'ll be there."', 'under "└  Sophia, on Slack"', 'hint ""']);
  });

  it('on a turn, empties the old status line before the words only change their level', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    const words = { text: 'Running late.', full: 'Running late.', level: 4 as Level, pace: 0 };
    await renderer.show(screen({ title: { text: '      To Mia', level: 4, mark: 'bubble', markLevel: 4 }, words, under: { text: 'Not sent yet.', level: 2 }, hint: 'tap: send  ·  swipe: drop it' }));
    r.clear();
    await renderer.show(screen({
      title: { text: '      Dropped', level: 4, mark: 'bubble', markLevel: 1 }, words: { ...words, level: 2 },
      under: { text: 'Gone. Nothing was sent.', level: 4 }, fidget: { pose: 'toss', frame: 0, dim: 0 },
    }));
    expect(order(r)).toEqual(['title "Dropped"', 'under "Gone. Nothing was sent."', 'hint ""', 'words "Running late."', 'mark mark bubble 1', 'fidget pose toss 0 0']);
  });

  it('keeps the letters of a new card coming at an even pace: one other write at most between two of its letter writes, and the clock of the letters stopped while it goes', async () => {
    const r = recorder();
    const frozen: boolean[] = [];
    const letters = ['R', 'Ru', 'Run', 'Runn', 'Runni', 'Runnin', 'Running'];
    const draft = (text: string): Screen => screen({
      title: { text: '      To Mia', level: 4, mark: 'bubble', markLevel: 4 }, right: { text: 'Telegram', level: 1 },
      words: { text, full: 'Running late.', level: 4, pace: 22 }, typing: true, fidget: { pose: 'read', frame: 0, dim: 0 },
    });
    const typing = createRenderer({
      ...r.bridge,
      async text(id, name, text, level) {
        await r.bridge.text(id, name, text, level);
        const next = letters[letters.indexOf(text) + 1];
        if (name === 'words' && next !== undefined) void typing.show(draft(next));
      },
    }, art, measure, { freeze: (on) => frozen.push(on) });
    await typing.show(screen({ title: { text: '      Message', level: 4, mark: 'bulb', markLevel: 4 }, under: { text: '└  Mia, on Telegram', level: 1 }, step: { text: '└  writing it…', level: 2 }, hint: 'x' }));
    r.clear();
    await typing.show(draft('R'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    const names = order(r).map((n) => n.split(' ')[0]);
    expect(names.slice(0, 2)).toEqual(['title', 'words']);
    const lastLetters = names.lastIndexOf('words');
    for (let i = 1; i < lastLetters; i++) expect(names[i] === 'words' || names[i + 1] === 'words').toBe(true);
    expect(names.slice(1, lastLetters + 1).filter((n) => n !== 'words')).toEqual(['under', 'hint', 'step', 'mark']);
    // each write that is not a letter write, from the title on, stops the letters' clock while it goes
    expect(frozen).toEqual(names.flatMap((n) => (n === 'words' ? [] : [true, false])));
  });

  it('leaves the old words up for a moment when a question comes over his lit answer with nothing heard yet, and replaces them in one write', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    const fidget = { text: '      Fidget', level: 4 as Level, mark: 'bulb' as const, markLevel: 4 as Level };
    const answer = 'The tower is 330 metres tall.';
    await renderer.show(screen({ title: fidget, right: { text: '', level: 0 }, words: { text: answer, full: answer, level: 4, pace: 0 }, fidget: { pose: 'idea', frame: 0, dim: 0 } }));
    r.clear();
    await renderer.show(screen({ title: fidget, right: { text: '', level: 0 }, words: { text: '', full: '', level: 4, pace: 0 }, fidget: { pose: 'idea', frame: 0, dim: 0 } }));
    expect(r.calls).toEqual([]);
    const q = 'Fidget, how far away is the moon?';
    await renderer.show(screen({ title: fidget, right: { text: '', level: 0 }, words: { text: q, full: q, level: 4, pace: 0 }, fidget: { pose: 'idea', frame: 0, dim: 0 } }));
    expect(order(r)).toEqual([`words ${JSON.stringify(q)}`]);
    // and when nothing is heard, the old words go after the moment
    r.clear();
    await renderer.show(screen({ title: fidget, right: { text: '', level: 0 }, words: { text: '', full: '', level: 4, pace: 0 }, fidget: { pose: 'idea', frame: 0, dim: 0 } }));
    expect(r.calls).toEqual([]);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(order(r)).toEqual(['words ""']);
  });
});

describe('the dark page and the home card', () => {
  const dark = (over: Partial<Screen> = {}): Screen => screen({
    title: { text: '', level: 0, mark: null, markLevel: 0 },
    right: { text: '', level: 0 },
    words: { text: '', full: '', level: 0, pace: 0 },
    under: { text: '', level: 0 },
    step: { text: '', level: 0 },
    fidget: null,
    dark: true,
    ...over,
  });
  const home = (over: Partial<Screen> = {}): Screen => screen({
    title: { text: 'Fidget', level: 4, mark: null, markLevel: 4 },
    right: { text: '', level: 0 },
    lead: { text: 'Listening.', level: 2 },
    words: { text: '', full: '', level: 0, pace: 0 },
    under: { text: '', level: 0 },
    step: { text: '', level: 0 },
    bars: [1, 1, 1],
    hint: 'up: today  ·  tap: close',
    fidget: { pose: 'now', frame: 0, dim: 0 },
    ...over,
  });
  const order = (r: ReturnType<typeof recorder>) => r.calls.map((c) => (c.c === 'page' ? 'page' : `${c.name}${c.c === 'text' ? ` ${c.level}` : ''}`));
  const lit = async (r: ReturnType<typeof recorder>, renderer: ReturnType<typeof createRenderer>) => {
    await renderer.show(dark());
    await renderer.show(screen());
    r.clear();
  };

  it('goes dark with one page, which empties every picture', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await lit(r, renderer);
    await renderer.show(dark());
    expect(order(r)).toEqual(['page']);
    expect(r.pages()[0].texts.every((t) => t.text === '')).toBe(true);
  });

  it('wakes from dark to the home card with writes alone: the title first, then its state, the bars, the hint, then Fidget', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(dark());
    r.clear();
    await renderer.show(home());
    expect(order(r)).toEqual(['title 4', 'words 2', 'under 1', 'step 1', 'more 1', 'hint 1', 'fidget']);
    expect(r.calls.filter((c) => c.c === 'text').slice(2, 5).map((c) => (c.c === 'text' ? c.text : ''))).toEqual([
      ` \n${'▄'.repeat(22)}`, ` \n \n${'▄'.repeat(18)}`, ` \n \n \n${'▄'.repeat(11)}`,
    ]);
  });

  it('types the answer in place of the bars: the first bar gives way to the words, then the other two go', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(dark());
    await renderer.show(home());
    r.clear();
    await renderer.show(home({ bars: undefined, words: { text: 'Mia wants', full: 'Mia wants to know.', level: 4, pace: 22 }, typing: true }));
    expect(order(r)).toEqual(['under 4', 'step 0', 'more 0']);
    expect(r.calls[0]).toMatchObject({ text: ' \nMia wants' });
  });

  it("lights the bars one at a time with text writes, after the words and before Fidget", async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(dark());
    await renderer.show(home());
    r.clear();
    await renderer.show(home({ bars: [2, 1, 1], fidget: { pose: 'now', frame: 0, dim: 0 } }));
    expect(order(r)).toEqual(['under 2']);
  });

  it('takes a change of menu at once on a dark lens, and leaves it for the next page on a lit one', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    const menu = [{ id: 1, name: 'Listen again' }, MENU[1]];
    await lit(r, renderer);
    await renderer.show(screen({ menu }));
    expect(r.calls).toEqual([]);
    await renderer.show(dark({ menu }));
    expect(r.pages()).toHaveLength(1);
    r.clear();
    await renderer.show(dark({ menu: MENU }));
    expect(r.pages()).toHaveLength(1);
  });
});

describe('a hold', () => {
  const catchScreen = (heard = ''): Screen => screen({
    title: { text: 'Listening', level: 4, mark: null, markLevel: 4 }, right: { text: '', level: 0 },
    words: { text: heard, full: heard, level: 4, pace: 0 }, fidget: { pose: 'hears', frame: 0, dim: 0 },
  });
  const chatScreen = (): Screen => screen({
    title: { text: '      Mia', level: 4, mark: 'bubble', markLevel: 4 },
    words: { text: '', full: '', level: 0, pace: 0 },
    hint: 'say your answer  ·  swipe: later',
    fidget: { pose: 'read', frame: 0, dim: 0 },
    chat: { cards: [{ text: 'I got us the table.', mine: false, level: 4, border: 15, lines: 3, keep: 1 }], source: 0, time: { text: '14:28', level: 1 } },
  });
  const order = (r: ReturnType<typeof recorder>) => r.calls.map((c) => (c.c === 'page' ? 'page' : c.c === 'text' ? `${c.name} ${JSON.stringify(c.text.trim())} ${c.level}` : `${c.name} ${c.png}`));

  it('answers on the shared page with the title first, the old words and mark out after it, then the meter at rest, with the network blank', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    r.clear();
    renderer.hold(true);
    await renderer.show(catchScreen());
    expect(order(r)).toEqual(['title "Listening" 4', 'words "" 4', 'mark blank mark', 'right "" 0', 'meter meter 111']);
  });

  it('over the chat look, never redraws under the finger: the hint says Listening, then the words heard, and the page waits for the release', async () => {
    const r = recorder();
    const heldRedraws: number[] = [];
    const renderer = createRenderer(r.bridge, art, measure, { notes: { drop: () => undefined, heldRedraw: () => heldRedraws.push(1) } });
    await renderer.show(chatScreen());
    r.clear();
    renderer.hold(true);
    await renderer.show(catchScreen());
    expect(order(r)).toEqual(['hint "Listening" 4', 'right "" 1', 'meter meter 111']);
    r.clear();
    const long = 'tell Mia that we are about ten minutes away from the restaurant now';
    await renderer.show(catchScreen(long));
    const said = (r.calls[0] as { text: string }).text;
    expect(said.startsWith('…') && long.endsWith(said.slice(1))).toBe(true);
    expect(measure.width(said)).toBeLessThanOrEqual(356);
    r.clear();
    renderer.meter('135');
    await renderer.show(catchScreen(long));
    expect(order(r)).toEqual(['meter meter 135']);
    r.clear();
    renderer.hold(false);
    renderer.meter(null);
    await renderer.show(catchScreen(long));
    expect(order(r)).toEqual(['page', 'fidget pose hears 0 0']);
    expect(heldRedraws).toEqual([]);
  });

  it('sends no page under the finger after a write fails, or after the lens is reset: the boxes are written again one by one, or the page waits for the release', async () => {
    const r = recorder();
    let fail = 1;
    const heldRedraws: number[] = [];
    const renderer = createRenderer({
      ...r.bridge,
      async text(id, name, text, level) {
        await r.bridge.text(id, name, text, level);
        if (fail > 0 && name === 'title') {
          fail--;
          throw new Error('the write did not go');
        }
      },
    }, art, measure, { notes: { drop: () => undefined, heldRedraw: () => heldRedraws.push(1) } });
    await renderer.show(screen());
    r.clear();
    renderer.hold(true);
    await renderer.show(catchScreen());
    await renderer.show(catchScreen('tell Mia'));
    expect(r.pages()).toEqual([]);
    expect(order(r).filter((c) => c.startsWith('title'))).toEqual(['title "Listening" 4', 'title "Listening" 4']);
    renderer.reset();
    await renderer.show(catchScreen('tell Mia I am late'));
    expect(r.pages()).toEqual([]);
    renderer.hold(false);
    await renderer.show(catchScreen('tell Mia I am late'));
    expect(r.pages()).toHaveLength(1);
    expect(heldRedraws).toEqual([]);
  });

  it('tries a page the glasses refuse three times in a row at most, then waits for the next card, which tries again', async () => {
    const r = recorder();
    let pages = 0;
    const renderer = createRenderer({
      ...r.bridge,
      async page() {
        pages++;
        throw new Error('fidget:bridge page');
      },
    }, art, measure);
    await renderer.show(screen());
    expect(pages).toBe(3);
    await renderer.show(catchScreen());
    expect(pages).toBe(6);
  });

  it('writes a box again when the glasses refused its text, once the page stands', async () => {
    const r = recorder();
    let refuse = true;
    const renderer = createRenderer({
      ...r.bridge,
      async text(id, name, text, level) {
        await r.bridge.text(id, name, text, level);
        if (refuse && name === 'title') {
          refuse = false;
          throw new Error('fidget:bridge text');
        }
      },
    }, art, measure);
    await renderer.show(screen());
    r.clear();
    await renderer.show(catchScreen());
    expect(r.pages()).toHaveLength(1);
  });

  it('lets Fidget arrive between the meter at rest and its next frames', async () => {
    const r = recorder();
    // the voice is loud from the start: a new frame is due each time a meter frame has gone out
    const frames = ['111', '123', '234', '345'];
    const renderer = createRenderer({
      ...r.bridge,
      async picture(id, name, png) {
        await r.bridge.picture(id, name, png);
        const next = frames[frames.indexOf(new TextDecoder().decode(png).slice(6)) + 1];
        if (name === 'meter' && next !== undefined) renderer.meter(next);
      },
    }, art, measure);
    await renderer.show(screen({ title: { text: '', level: 0, mark: null, markLevel: 0 }, right: { text: '', level: 0 }, words: { text: '', full: '', level: 0, pace: 0 }, fidget: null, dark: true }));
    r.clear();
    renderer.hold(true);
    renderer.meter('111');
    await renderer.show(catchScreen());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(order(r)).toEqual(['title "Listening" 4', 'meter meter 111', 'fidget pose hears 0 0', 'meter meter 123', 'meter meter 234', 'meter meter 345']);
  });

  it('keeps Fidget still while the meter runs: one thing moves at a time', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(catchScreen());
    renderer.hold(true);
    await renderer.show(catchScreen());
    r.clear();
    await renderer.show({ ...catchScreen(), fidget: { pose: 'catch', frame: 1, dim: 0 } });
    expect(r.calls).toEqual([]);
    renderer.hold(false);
    renderer.meter(null);
    await renderer.show({ ...catchScreen(), fidget: { pose: 'catch', frame: 1, dim: 0 } });
    expect(order(r)).toEqual(['meter blank meter', 'fidget pose catch 1 0']);
  });

  it('writes the network of a new card right after its title and first letters, ahead of the letters that follow', async () => {
    const r = recorder();
    const letters = ['R', 'Ru', 'Run', 'Runn', 'Running'];
    const draft = (text: string): Screen => screen({
      title: { text: '      To Mia', level: 4, mark: 'bubble', markLevel: 4 },
      words: { text, full: 'Running late.', level: 4, pace: 22 }, typing: true,
    });
    const typing = createRenderer({
      ...r.bridge,
      async text(id, name, text, level) {
        await r.bridge.text(id, name, text, level);
        const next = letters[letters.indexOf(text) + 1];
        if (name === 'words' && next !== undefined) void typing.show(draft(next));
      },
    }, art, measure);
    await typing.show(screen({ right: { text: '', level: 0 } }));
    r.clear();
    await typing.show(draft('R'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(r.calls.filter((c) => c.c === 'text').map((c) => (c.c === 'text' ? c.name : '')).slice(0, 4)).toEqual(['title', 'words', 'right', 'words']);
  });

  it('writes the meter black as the first write after the release, ahead of the card the release brings', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(catchScreen());
    renderer.hold(true);
    renderer.meter('345');
    await renderer.show(catchScreen('How tall is the Eiffel Tower?'));
    r.clear();
    renderer.hold(false);
    renderer.meter(null);
    await renderer.show(screen({
      title: { text: '      Fidget', level: 4, mark: 'bulb', markLevel: 4 }, right: { text: '', level: 0 },
      words: { text: 'How tall is the Eiffel Tower?', full: 'How tall is the Eiffel Tower?', level: 4, pace: 0 },
      under: { text: '└  thinking…', level: 2 },
    }));
    expect(order(r)[0]).toBe('meter blank meter');
    expect(order(r).filter((x) => x.startsWith('meter'))).toEqual(['meter blank meter']);
  });

  it('writes the meter black once at the release, and only then the network again', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    renderer.hold(true);
    await renderer.show(screen());
    r.clear();
    renderer.hold(false);
    renderer.meter(null);
    await renderer.show(screen());
    expect(order(r)).toEqual(['meter blank meter', 'right "Telegram" 1']);
  });

  it('never goes dark under a held finger', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    renderer.hold(true);
    r.clear();
    await renderer.show(screen({ dark: true, title: { text: '', level: 0, mark: null, markLevel: 0 }, fidget: null }));
    expect(r.pages()).toEqual([]);
  });
});

describe('a card that is leaving', () => {
  it('says tap: keep it first, and dims the rest after it, Fidget last', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen({ hint: 'tap: the message' }));
    r.clear();
    await renderer.show(screen({
      hint: 'tap: keep it', leaving: true, title: { text: '      Message', level: 3, mark: 'bubble', markLevel: 4 },
      words: { text: 'tell Mia I am late', full: 'tell Mia I am late', level: 3, pace: 0 }, fidget: { pose: 'hears', frame: 0, dim: 1 },
    }));
    expect(r.calls.map((c) => (c.c === 'page' ? 'page' : c.name))).toEqual(['hint', 'title', 'words', 'fidget']);
  });
});

describe('a message view', () => {
  // the fake measure: 8 px a letter, so the two spaces before every line are 16 px, and a card's room on each side is 1 + 4 + 16
  const ROOM = 21;
  const BORDER = { width: 1, radius: 6, padding: 4 };
  const card = (text: string, over: Partial<ChatCard> = {}): ChatCard => ({ text, mine: false, level: 2, border: 3, lines: 1, keep: 1, ...over });
  const chatScreen = (chat: Chat): Screen => screen({
    title: { text: '      Jonas', level: 4, mark: 'bulb', markLevel: 4 },
    right: { text: 'Discord', level: 1 },
    words: { text: '', full: '', level: 0, pace: 0 },
    under: { text: '', level: 0 },
    step: { text: '', level: 0 },
    hint: 'tap: back',
    fidget: { pose: 'read', frame: 0, dim: 0 },
    chat,
  });
  const thread: Chat = {
    cards: [
      card('Are we still on?', { keep: 1 }),
      card('Yes.', { mine: true, keep: 3 }),
      card('By the north gate at ten.', { level: 4, border: 15, lines: 3, keep: 4 }),
      card('Bring a coat.', { keep: 2 }),
    ],
    source: 2,
    time: { text: 'On Friday at 09:12', level: 1 },
  };
  async function laid(chat: Chat): Promise<TextBox[]> {
    const r = recorder();
    await createRenderer(r.bridge, art, measure).show(chatScreen(chat));
    return r.pages()[0].texts;
  }
  const cards = (texts: TextBox[]) => texts.filter((b) => b.name.startsWith('card'));

  it("lays the cards from y 44, 6 px apart, theirs on the left and the wearer's on the right, with the time under the source card, and gives way when they do not fit", async () => {
    const texts = await laid(thread);
    expect(texts.map((b) => b.name)).toEqual(['title', 'right', 'card1', 'card2', 'time', 'card3', 'hint']);
    expect(texts.slice(2, 6)).toEqual([
      { id: 8, name: 'card1', x: 568 - (32 + 2 * ROOM), y: 44, w: 32 + 2 * ROOM, h: 37, text: '  Yes.', level: 2, z: 5, border: { ...BORDER, color: 3 } },
      { id: 9, name: 'card2', x: 8, y: 87, w: 200 + 2 * ROOM, h: 37, text: '  By the north gate at ten.', level: 4, z: 6, border: { ...BORDER, color: 15 } },
      { id: 6, name: 'time', x: 8 + ROOM, y: 124, w: 144 + 6, h: 30, text: 'On Friday at 09:12', level: 1, z: 7 },
      { id: 10, name: 'card3', x: 8, y: 157, w: 104 + 2 * ROOM, h: 37, text: '  Bring a coat.', level: 2, z: 8, border: { ...BORDER, color: 3 } },
    ]);
  });

  it('puts words above the cards when it has them, and lays the cards 6 px under them', async () => {
    const r = recorder();
    const gist = 'She needs the headcount by noon tomorrow.';
    const chat: Chat = { cards: [card('So the venue called back.', { lines: 2 })], source: 0, time: { text: '14:28', level: 1 } };
    await createRenderer(r.bridge, art, measure).show({ ...chatScreen(chat), words: { text: gist, full: gist, level: 4, pace: 0 } });
    const texts = r.pages()[0].texts;
    expect(texts.map((b) => b.name)).toEqual(['title', 'right', 'words', 'card1', 'time', 'hint']);
    expect(texts[2]).toEqual({ id: 3, name: 'words', x: 8, y: 44, w: 560, h: 30, text: gist, level: 4, z: 5 });
    expect(texts[3]).toMatchObject({ y: 80, h: 37 });
    expect(texts[4]).toMatchObject({ y: 117, text: '14:28' });
  });

  it('gives a two-line gist two lines, and keeps the cards above y 212', async () => {
    const r = recorder();
    const gist = Array.from({ length: 12 }, () => 'word').join(' ') + ' ' + Array.from({ length: 4 }, () => 'more').join(' ');
    const chat: Chat = { cards: [card(Array.from({ length: 30 }, () => 'long').join(' '), { lines: 2 })], source: 0, time: { text: '14:28', level: 1 } };
    await createRenderer(r.bridge, art, measure).show({ ...chatScreen(chat), words: { text: gist, full: gist, level: 4, pace: 0 } });
    const texts = r.pages()[0].texts;
    expect(texts.find((b) => b.name === 'words')).toMatchObject({ y: 44, h: 57 });
    const card1 = texts.find((b) => b.name === 'card1')!;
    expect(card1).toMatchObject({ y: 107, h: 64 });
    expect(card1.text.split('\n')).toHaveLength(2);
  });

  it('shows all four when they fit, and never more than eight text boxes', async () => {
    const texts = await laid({ ...thread, time: { text: '', level: 0 } });
    expect(cards(texts).map((b) => b.text)).toEqual(['  Are we still on?', '  Yes.', '  By the north gate at ten.', '  Bring a coat.']);
    expect(cards(texts).map((b) => b.y)).toEqual([44, 87, 130, 173]);
    expect(texts.length).toBeLessThanOrEqual(8);
    expect(texts.some((b) => b.name === 'time' || b.name === 'words' || b.name === 'under' || b.name === 'step')).toBe(false);
  });

  it('keeps every card and the time between y 44 and y 212, and the four cards most worth keeping', async () => {
    const five: Chat = { cards: [card('a', { keep: 1 }), card('b', { keep: 2 }), card('c', { keep: 3 }), card('d', { level: 4, border: 15, lines: 3, keep: 5 }), card('e', { keep: 4 })], source: 3, time: { text: '', level: 0 } };
    const texts = await laid(five);
    expect(cards(texts).map((b) => b.text)).toEqual(['  b', '  c', '  d', '  e']);
    for (const t of [thread, five, { ...thread, time: { text: '', level: 0 as const } }]) {
      for (const b of await laid(t)) if (b.name.startsWith('card')) expect(b.y + b.h).toBeLessThanOrEqual(212);
    }
  });

  it("puts the time of the wearer's own message under it on the right", async () => {
    const mine: Chat = { cards: [card('Where do we meet?', { mine: true, level: 4, border: 15, lines: 3, keep: 1 })], source: 0, time: { text: 'Today at 09:05', level: 1 } };
    const texts = await laid(mine);
    const [c] = cards(texts);
    expect(c.x + c.w).toBe(568);
    const time = texts.find((b) => b.name === 'time');
    expect(time?.x).toBe(568 - ROOM - 112);
    expect(time?.y).toBe(44 + 37);
  });

  it('splits a two-line message evenly, every line starting after the same two spaces', async () => {
    const words = ['aaaaaa', 'bbbbbb', 'cccccc', 'dddddd', 'eeeeee', 'ffffff', 'gggggg', 'hhhhhh', 'iiiiii', 'jjjjjj'];
    const [c] = cards(await laid({ cards: [card(words.join(' '), { lines: 3, keep: 1 })], source: 0, time: { text: '', level: 0 } }));
    expect(c.text).toBe(`  ${words.slice(0, 5).join(' ')}\n  ${words.slice(5).join(' ')}`);
    expect(c.h).toBe(2 * 27 + 10);
    expect(c.w).toBe(34 * 8 + 2 * ROOM);
  });

  it('cuts a long source message after a whole word at the end of its third line, with …', async () => {
    const words = Array.from({ length: 30 }, (_, i) => `w${String(i).padStart(5, '0')}`);
    const [c] = cards(await laid({ cards: [card(words.join(' '), { lines: 3, keep: 1 })], source: 0, time: { text: '', level: 0 } }));
    expect(c.text).toBe(`  ${words.slice(0, 8).join(' ')}\n  ${words.slice(8, 16).join(' ')}\n  ${words.slice(16, 23).join(' ')}…`);
    expect(c.h).toBe(3 * 27 + 10);
    expect(c.w).toBe(440 + 2 * ROOM);
  });

  it('cuts any other message to one line, and a link too long for a line at a letter', async () => {
    const texts = cards(await laid({
      cards: [card('one two three four five six seven eight nine ten eleven twelve'), card(`maps.example.com/${'x'.repeat(80)}`, { keep: 2 }), card('ok', { level: 4, border: 15, lines: 3, keep: 3 })],
      source: 2, time: { text: '', level: 0 },
    }));
    expect(texts[0].text).toBe('  one two three four five six seven eight nine ten…');
    expect(texts[1].text.endsWith('…')).toBe(true);
    expect(texts[1].text.split('\n')).toHaveLength(1);
    for (const b of texts) expect(b.w).toBeLessThanOrEqual(442 + 2 * ROOM);
  });

  it('tells what the lens shows of each card it keeps: a thread of four where two are shown, the long one as it is cut', () => {
    const words = Array.from({ length: 30 }, (_, i) => `w${String(i).padStart(5, '0')}`);
    const four: Chat = {
      cards: [
        card('Are we still on?', { keep: 1 }),
        card('Yes.', { mine: true, keep: 3 }),
        card(words.join(' '), { level: 4, border: 15, lines: 3, keep: 4 }),
        card('Bring a coat.', { keep: 2 }),
      ],
      source: 2,
      time: { text: 'On Friday at 09:12', level: 1 },
    };
    expect(chatOnLens(four, measure)).toEqual(['Yes.', words.slice(0, 23).join(' ')]);
    expect(chatOnLens({ ...thread, time: { text: '', level: 0 } }, measure)).toEqual(['Are we still on?', 'Yes.', 'By the north gate at ten.', 'Bring a coat.']);
  });

  it('changes only the words of the cards when their levels change, so no border is drawn again', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(chatScreen(thread));
    r.clear();
    await renderer.show(chatScreen({ ...thread, cards: thread.cards.map((c) => ({ ...c, level: Math.max(0, c.level - 1) as Level })), time: { ...thread.time, level: 0 } }));
    expect(r.pages()).toEqual([]);
    expect(r.calls.map((c) => (c.c === 'text' ? [c.name, c.level] : c.c))).toEqual([['card1', 1], ['card2', 3], ['time', 0], ['card3', 1]]);
  });

  it('makes a new page when a border changes', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(chatScreen(thread));
    r.clear();
    await renderer.show(chatScreen({ ...thread, cards: thread.cards.map((c) => ({ ...c, border: 5 })) }));
    expect(r.pages()).toHaveLength(1);
  });

  it('lays the cards with the lens font as the reference does: 37 px for a line, 15 px of room on each side', async () => {
    const r = recorder();
    await createRenderer(r.bridge, art, pretextMeasure).show(chatScreen({ cards: [card('Hey! Are you coming tonight?', { keep: 1 })], source: 0, time: { text: '', level: 0 } }));
    const [c] = cards(r.pages()[0].texts);
    expect([c.x, c.y, c.w, c.h]).toEqual([8, 44, pretextMeasure.width('Hey! Are you coming tonight?') + 30, 37]);
  });
});

describe('a draft that answers a message', () => {
  // the fake measure: 8 px a letter, so a card's room on each side is 1 + 4 + 16, and a line of a card holds 55 letters
  const ROOM = 21;
  const ASKED = 'Are you on your way?';
  const LONG_ASKED = 'Are you still coming tonight? We are all at the boathouse already and the band starts at nine, so we kept you a seat by the window.';
  const SHORT = "Stuck in traffic, I'll be there in twenty minutes.";
  const FOUR_ROWS = Array.from({ length: 4 }, (_, i) => `row${i} ${'x'.repeat(60)}`).join(' ');   // 4 rows of the words box and no more
  const above = (text: string) => ({ text, level: 2 as Level, border: 3 });
  const replyScreen = (words: string, asked = ASKED, over: Partial<Screen> = {}): Screen => screen({
    title: { text: '      To Mia', level: 4, mark: 'bubble', markLevel: 4 },
    words: { text: words, full: words, level: 4, pace: 0 },
    under: { text: 'Not sent yet.', level: 2 },
    hint: 'tap or tell me to send  ·  swipe: drop it',
    above: above(asked),
    ...over,
  });
  async function laid(s: Screen): Promise<TextBox[]> {
    const r = recorder();
    await createRenderer(r.bridge, art, measure).show(s);
    return r.pages()[0].texts;
  }
  const byName = (boxes: TextBox[], name: string) => boxes.find((b) => b.name === name)!;

  it('puts their message in a dim card of the chat look under the title, and the words, the lines and the hint under it', async () => {
    const boxes = await laid(replyScreen(SHORT));
    // the shared page's third line, for the home card's bars, is never used here: without it, the tour's box still fits in eight
    expect(boxes.map((b) => b.name)).toEqual(['title', 'right', 'theirs', 'words', 'under', 'step', 'hint']);
    expect(byName(boxes, 'theirs')).toEqual({
      id: 8, name: 'theirs', x: 8, y: 44, w: 8 * ASKED.length + 2 * ROOM, h: 37, text: `  ${ASKED}`, level: 2, z: 5,
      border: { width: 1, color: 3, radius: 6, padding: 4 },
    });
    // 6 px under the card, as the chat cards are apart; four rows of words, and the lines 6 px under them
    expect(byName(boxes, 'words')).toMatchObject({ x: 8, y: 87, w: 560, h: 111, text: SHORT, level: 4 });
    expect(byName(boxes, 'under')).toMatchObject({ x: 8, y: 93, h: 165, text: ' \nNot sent yet.' });
    expect(byName(boxes, 'hint')).toMatchObject({ y: 258, text: 'tap or tell me to send  ·  swipe: drop it' });
  });

  it('gives a long message of theirs two lines, cut with …, and the words three rows', async () => {
    const boxes = await laid(replyScreen(SHORT, LONG_ASKED));
    const theirs = byName(boxes, 'theirs');
    expect(theirs.text.split('\n')).toHaveLength(2);
    expect(theirs.text.endsWith('…')).toBe(true);
    expect([theirs.y, theirs.h]).toEqual([44, 64]);
    expect(byName(boxes, 'words')).toMatchObject({ y: 114, h: 84 });
    expect(byName(boxes, 'under')).toMatchObject({ y: 120, h: 138 });
  });

  it('their card gives way first: with words of four rows it keeps one line, and the words are not cut', async () => {
    const boxes = await laid(replyScreen(FOUR_ROWS, LONG_ASKED));
    const theirs = byName(boxes, 'theirs');
    expect(theirs.text.split('\n')).toHaveLength(1);
    expect(theirs.text.endsWith('…')).toBe(true);
    expect(theirs.h).toBe(37);
    const words = byName(boxes, 'words');
    expect(words.text.split('\n')).toHaveLength(4);
    expect(words.text.replace(/\n/gu, ' ')).toBe(FOUR_ROWS);
    expect(byName(boxes, 'under').text).toBe(`${' \n'.repeat(4)}Not sent yet.`);
  });

  it('keeps every line clear of the card, of the others, of Fidget\'s corner and of the hint, at every length', async () => {
    for (const asked of [ASKED, LONG_ASKED]) {
      for (const words of ['Yes.', SHORT, `${SHORT} ${SHORT}`, FOUR_ROWS]) {
        const boxes = await laid(replyScreen(words, asked, { step: { text: '└  writing it…', level: 2 } }));
        const theirs = byName(boxes, 'theirs');
        const w = byName(boxes, 'words');
        const rows = w.text.split('\n').length;
        expect(w.y).toBe(theirs.y + theirs.h + 6);
        expect(w.y + 27 * rows).toBeLessThanOrEqual(198);   // the last row of words ends above Fidget's head (y 218)
        const under = byName(boxes, 'under');
        const row = under.text.split('\n').length - 1;
        expect(row).toBe(rows);
        expect(under.y + 27 * row).toBeLessThanOrEqual(201);
        const step = byName(boxes, 'step');
        expect(step.y + 27 * (step.text.split('\n').length - 1) + 27).toBeLessThanOrEqual(258);   // a catch's step line ends on the hint's row
      }
    }
  });

  it('is one page from the catch it begins on to the sent card: every state after it is text and picture writes', async () => {
    const message = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:20:00Z', text: ASKED };
    const mia = { name: 'Mia Korhonen', network: 'telegram', chat: 'c1', others: 0 };
    const at = { now: new Date('2026-11-24T15:00:00Z'), zone: 'UTC', listen: 'always' as const, record: false };
    const text = SHORT;
    const cards: Card[] = [
      { k: 'catch', kind: 'tell', heard: 'Reply to Mia.', person: mia, step: 'writing', reply: { chat: 'c1', message } },
      { k: 'draft', id: null, person: mia, text: 'Stuck in', state: 'writing', answers: message },
      { k: 'draft', id: null, person: mia, text, state: 'writing', answers: message },
      { k: 'draft', id: 'd1', person: mia, text, state: 'waiting', answers: message, suggested: true },
      { k: 'draft', id: 'd1', person: mia, text, state: 'window', answers: message, suggested: true },
      { k: 'draft', id: 'd1', person: mia, text, state: 'stopped', answers: message, suggested: true },
      { k: 'draft', id: 'd1', person: mia, text, state: 'sending', answers: message, suggested: true },
      { k: 'sent', person: mia, text, at: '2026-11-24T15:00:00Z', sample: true, count: 0, answers: message },
      { k: 'failed', person: mia, text, certain: true, answers: message },
      { k: 'gone', text, why: 'dropped', person: mia, answers: message },
    ];
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    for (const card of cards) await renderer.show(screenFor(card, at));
    expect(order(r).filter((c) => c === 'page')).toHaveLength(1);
    expect(r.calls[0].c).toBe('page');
    // their message is written with the page, and never again
    expect(r.calls.filter((c) => c.c === 'text' && c.name === 'theirs')).toEqual([]);
  });

  it('comes with one page from a card that shows no message', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    r.clear();
    await renderer.show(replyScreen(''));
    expect(order(r)[0]).toBe('page');
    expect(order(r).filter((c) => c === 'page')).toHaveLength(1);
  });

  const order = (r: ReturnType<typeof recorder>) => r.calls.map((c) => (c.c === 'page' ? 'page' : c.name));

  it('by the lens\'s own measure, the hint of a waiting draft and every line under a reply fit their boxes and keep clear of Fidget', () => {
    // the hint's box is 356 px wide; at 8 px in, it ends short of Fidget's corner at 376 px, as the lines under a reply do
    const hint = 'tap or tell me to send  ·  swipe: drop it';
    expect(pretextMeasure.width(hint)).toBe(321);
    expect(pretextMeasure.width(hint)).toBeLessThanOrEqual(356);
    expect(8 + pretextMeasure.width(hint) < 376).toBe(true);
    for (const under of ['My suggestion. Not sent yet.', 'My suggestion. Swipe up for another chat.', 'Not sent yet. Swipe up for another chat.', 'Sample inbox. No real message was sent.', 'It may have gone. Check the chat.', 'It waited a minute. Nothing was sent.']) {
      expect([under, 8 + pretextMeasure.width(under) < 376]).toEqual([under, true]);
    }
  });
});

describe('Fidget reads the conversation, on the glass', () => {
  // the fake measure: 8 px a letter, so a card's room on each side is 1 + 4 + 16
  const ROOM = 21;
  const at = { now: new Date('2026-11-24T15:00:00Z'), zone: 'UTC', listen: 'always' as const, record: false };
  const mia = { name: 'Mia Korhonen', network: 'telegram', chat: 'c1', others: 0 };
  const table = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:28:00Z', text: 'I got us the table by the window.' };
  const onWay = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:20:00Z', text: 'Are you on your way?' };
  const buns = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:05:00Z', text: 'They have cinnamon buns today, and the good coffee too, so come hungry and thirsty.' };
  const yellow = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T14:00:00Z', text: "I'm wearing the yellow coat." };
  const SHORT = 'Stuck in traffic, twenty minutes at least.';
  const FOUR_ROWS = Array.from({ length: 4 }, (_, i) => `row${i} ${'x'.repeat(60)}`).join(' ');
  const byName = (boxes: TextBox[], name: string) => boxes.find((b) => b.name === name)!;
  async function laid(s: Screen): Promise<TextBox[]> {
    const r = recorder();
    await createRenderer(r.bridge, art, measure).show(s);
    return r.pages()[0].texts;
  }
  const order = (r: ReturnType<typeof recorder>) => r.calls.map((c) => (c.c === 'page' ? 'page' : c.name));

  it('several of their messages: one line each in the one dim card, cut with …, oldest first, the newest three at most', async () => {
    const s = (words: string, more: Bubble[]) => screenFor({ k: 'draft', id: 'd1', person: mia, text: words, state: 'waiting', answers: table, more }, at);
    const two = byName(await laid(s(SHORT, [onWay])), 'theirs');
    expect(two.text.split('\n')).toEqual([`  ${onWay.text}`, `  ${table.text}`]);
    expect([two.y, two.h, two.w]).toEqual([44, 64, 8 * table.text.length + 2 * ROOM]);
    const four = await laid(s(SHORT, [yellow, buns, onWay]));
    const theirs = byName(four, 'theirs');
    const lines = theirs.text.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0].endsWith('…')).toBe(true);   // the long one, cut to its line
    expect(lines.map((l) => l.trim().replace(/…$/u, ''))).toEqual([expect.stringMatching(/^They have cinnamon buns/u), onWay.text, table.text]);
    expect([theirs.h, byName(four, 'words').y]).toEqual([91, 141]);
    // the words never cut: three messages leave them two rows, and longer words make the card give way, newest kept
    const long = byName(await laid(s(FOUR_ROWS, [yellow, buns, onWay])), 'theirs');
    expect(long.text).toBe(`  ${table.text}`);
  });

  it('keeps every line clear of the card, of Fidget\'s corner and of the hint, with one, two or three messages and the line of where it came from', async () => {
    const used = { from: 'Sophia Lind', network: 'telegram', at: '2026-11-24T06:40:00Z', text: 'My train gets in tomorrow at 16:42, platform 3' };
    for (const more of [[], [onWay], [buns, onWay]]) {
      for (const words of ['Yes.', SHORT, `${SHORT} ${SHORT}`, `${SHORT} ${SHORT} ${SHORT}`, FOUR_ROWS]) {
        const boxes = await laid(screenFor({ k: 'draft', id: 'd1', person: mia, text: words, state: 'waiting', answers: table, more, suggested: true, uses: [used] }, at));
        const theirs = byName(boxes, 'theirs');
        const w = byName(boxes, 'words');
        const rows = w.text.split('\n').length;
        expect(w.y).toBe(theirs.y + theirs.h + 6);
        expect(w.y + 27 * rows).toBeLessThanOrEqual(198);
        expect(w.text.replace(/\n/gu, ' ')).toBe(words);   // never cut
        const step = byName(boxes, 'step');
        const row = step.text.split('\n').length - 1;
        expect(row).toBe(rows + 1);
        expect(step.y + 27 * row + 27).toBeLessThanOrEqual(258);
      }
    }
  });

  it('a new message laid out for a reply: its card bright at y 44, its time lined up under it in the words\' row', async () => {
    const boxes = await laid(screenFor({ k: 'incoming', person: mia, message: table, gist: null, suggest: true }, at));
    expect(boxes.map((b) => b.name)).toEqual(['title', 'right', 'theirs', 'words', 'under', 'step', 'hint']);
    expect(byName(boxes, 'theirs')).toMatchObject({ x: 8, y: 44, h: 37, text: `  ${table.text}`, level: 4, border: { width: 1, color: 3, radius: 6, padding: 4 } });
    // 21 px of room on the fake measure is three 8 px spaces
    expect(byName(boxes, 'words')).toMatchObject({ y: 87, text: '   14:28', level: 1 });
    expect(byName(boxes, 'hint')).toMatchObject({ text: 'say your answer  ·  swipe: later' });
    // by the lens's own measure, three spaces are the card's 15 px of room: the time stands under its words
    expect(pretextMeasure.width('   ')).toBe(5 + pretextMeasure.width('  '));
  });

  it('a new message turns into the reply look with no page: the title, his words, her message dimmed, the lines and the hint are text writes', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    const cards: Card[] = [
      { k: 'incoming', person: mia, message: table, gist: null, suggest: true },
      { k: 'incoming', person: mia, message: table, gist: null, suggest: true, looking: 'Jonas Berg' },
      { k: 'draft', id: null, person: mia, text: '', state: 'writing', answers: table, tall: true, suggested: true, arrived: true, looking: 'Jonas Berg' },
      { k: 'draft', id: null, person: mia, text: 'Stuck in', state: 'writing', answers: table, tall: true, suggested: true, arrived: true },
      { k: 'draft', id: null, person: mia, text: SHORT, state: 'writing', answers: table, tall: true, suggested: true, arrived: true },
      { k: 'draft', id: 'd1', person: mia, text: SHORT, state: 'waiting', answers: table, tall: true, suggested: true, arrived: true, uses: [{ from: 'Jonas Berg', network: 'telegram', at: '2026-11-23T21:14:00Z', text: 'Meet by the station clock at 17:40' }] },
      { k: 'draft', id: 'd1', person: mia, text: SHORT, state: 'waiting', answers: table, tall: true, suggested: true, arrived: true, unsure: true },
      { k: 'draft', id: 'd1', person: mia, text: SHORT, state: 'window', answers: table, tall: true, suggested: true, arrived: true },
      { k: 'draft', id: 'd1', person: mia, text: SHORT, state: 'sending', answers: table, tall: true, suggested: true, arrived: true },
      { k: 'sent', person: mia, text: SHORT, at: '2026-11-24T15:00:00Z', sample: true, count: 0, answers: table, tall: true },
    ];
    for (const card of cards) await renderer.show(screenFor(card, at));
    expect(order(r).filter((c) => c === 'page')).toHaveLength(1);
    expect(r.calls[0].c).toBe('page');
    // her message is never written again but for its level: bright on its card, dim under his words
    expect(r.calls.filter((c) => c.c === 'text' && c.name === 'theirs').map((c) => (c.c === 'text' ? [c.text, c.level] : null))).toEqual([[`  ${table.text}`, 2]]);
    // the wearer's own answer over it, held or heard, keeps the page too
    const h = recorder();
    const held = createRenderer(h.bridge, art, measure);
    await held.show(screenFor({ k: 'incoming', person: mia, message: table, gist: null, suggest: true }, at));
    await held.show(screenFor({ k: 'catch', kind: null, heard: '', person: mia, step: null, guess: true, reply: { chat: 'c1', message: table, tall: true } }, at));
    await held.show(screenFor({ k: 'catch', kind: 'tell', heard: "Tell her we're five minutes away.", person: mia, step: 'writing', reply: { chat: 'c1', message: table, tall: true } }, at));
    expect(order(h).filter((c) => c === 'page')).toHaveLength(1);
  });

  it('a three-line message keeps its three lines from its card to his reply under it', async () => {
    const three = { ...table, text: 'I got us the table by the window, the one with the view of the harbour, and I ordered a bottle of the wine we liked last time.' };
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screenFor({ k: 'incoming', person: mia, message: three, gist: null, suggest: true }, at));
    const card = byName(r.pages()[0].texts, 'theirs');
    expect(card.text.split('\n')).toHaveLength(3);
    await renderer.show(screenFor({ k: 'draft', id: 'd1', person: mia, text: SHORT, state: 'waiting', answers: three, tall: true, suggested: true, arrived: true }, at));
    expect(order(r).filter((c) => c === 'page')).toHaveLength(1);
  });

  it('by the lens\'s own measure, the new lines fit their boxes and keep clear of Fidget', () => {
    for (const text of ['└  from Leo, Discord', '└  from Sophia, Telegram', '└  from Jonas, Telegram', '└  from Leo and Sophia', 'Send it, or drop it?', "└  looking in Sophia's messages…", "└  looking in Jonas's messages…", '└  looking in your other chats…']) {
      expect([text, 8 + pretextMeasure.width(text) < 376]).toEqual([text, true]);
    }
    expect(pretextMeasure.width('tap: send  ·  swipe: drop it')).toBeLessThanOrEqual(356);
  });
});

describe('the stage and the renderer together', () => {
  it('sends no Fidget frame between the first and the last letter of an answer written in pieces after a hold, even when the letters catch up with the words', async () => {
    const r = recorder();
    const clock = fakeClock();
    const renderer = createRenderer(r.bridge, art, measure, { clock, freeze: (on) => stage.freeze(on) });
    const at = { now: new Date('2026-11-25T12:00:00Z'), zone: 'UTC', listen: 'always' as const, record: false };
    const stage = createStage({ show: (s) => void renderer.show(s), clock, screen: (card) => screenFor(card, at), motion: motionFor, frames: () => 2 });
    const settle = async (ms: number) => {
      for (let t = 0; t < ms; t += 10) {
        clock.advance(10);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    };
    const heard = 'How tall is the Eiffel Tower?';
    const set = async (card: Card) => {
      stage.set(card);
      await new Promise((resolve) => setTimeout(resolve, 0));
    };
    stage.hold(true);
    renderer.hold(true);
    await set({ k: 'catch', kind: null, heard: '', person: null, step: null });
    await settle(300);
    await set({ k: 'catch', kind: null, heard, person: null, step: null });
    stage.hold(false);
    renderer.hold(false);
    await set({ k: 'catch', kind: 'ask', heard, person: null, step: 'thinking' });
    await settle(600);
    r.clear();
    // the words come in pieces, slower than they are typed
    const pieces = ['The Eiffel', 'The Eiffel Tower is 330 metres', 'The Eiffel Tower is 330 metres tall, with its antennas.'];
    for (const text of pieces) {
      await set({ k: 'answer', person: null, text, source: null });
      await settle(1500);
    }
    await set({ k: 'answer', person: null, text: pieces[2], source: null, done: true });
    await settle(3000);
    const names = r.calls.map((c) => (c.c === 'page' ? 'page' : c.name));
    const first = names.indexOf('words');
    const last = names.lastIndexOf('words');
    expect(first).toBeGreaterThanOrEqual(0);
    expect(names.slice(first, last).filter((n) => n === 'fidget')).toEqual([]);
    expect(names.slice(last)).toContain('fidget');
  });

  describe('a whisper', () => {
    const ASKED = 'How far away is the moon?';
    const SAID = 'About 384,000 km, a little over a light-second.';
    const whisper = (text: string, state: 'writing' | 'whole' | 'hushed' = 'writing', asked = ASKED): Card => ({ k: 'whisper', asked, text, state });

    function together() {
      const r = recorder();
      const clock = fakeClock();
      const renderer = createRenderer(r.bridge, art, measure, { clock, freeze: (on) => stage.freeze(on) });
      const at = { now: new Date('2026-11-25T12:00:00Z'), zone: 'UTC', listen: 'always' as const, record: false };
      const stage = createStage({ show: (s) => void renderer.show(s), clock, screen: (card) => screenFor(card, at), motion: motionFor, frames: () => 2 });
      const settle = async (ms: number) => {
        for (let t = 0; t < ms; t += 10) {
          clock.advance(10);
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      };
      const set = async (card: Card) => {
        stage.set(card);
        await new Promise((resolve) => setTimeout(resolve, 0));
      };
      const names = () => r.calls.map((c) => (c.c === 'page' ? 'page' : c.name));
      return { r, set, settle, names };
    }

    it('costs text and picture writes alone from a dark lens: his name at 1 first, the first letters, the line under it, Fidget after the last letter, and no mark', async () => {
      const { r, set, settle, names } = together();
      await set({ k: 'dark' });
      await settle(100);
      r.clear();
      await set(whisper('About 384,000'));
      await settle(200);
      await set(whisper('About 384,000 km, a little'));
      await settle(500);
      await set(whisper(SAID, 'whole'));
      await settle(3000);
      expect(names()).not.toContain('page');
      expect(names()).not.toContain('mark');
      const calls = r.calls.flatMap((c) => (c.c === 'text' ? [`${c.name} ${c.level}`] : []));
      expect(calls.slice(0, 3)).toEqual(['title 1', 'words 4', 'under 1']);
      expect(r.calls[0]).toMatchObject({ text: 'Fidget' });
      // the two letters typed while the dark lens waited its 25 ms
      expect(r.calls[1]).toMatchObject({ text: 'Ab' });
      expect(r.calls[2]).toMatchObject({ text: ` \n└  ${ASKED}` });
      // nothing that only draws the eye: every text write is the title once, letters, and the line under them
      expect(new Set(calls)).toEqual(new Set(['title 1', 'words 4', 'under 1']));
      expect(calls.filter((c) => c === 'title 1')).toHaveLength(1);
      const first = names().indexOf('words');
      const last = names().lastIndexOf('words');
      expect(names().slice(first, last).filter((n) => n === 'fidget')).toEqual([]);
      expect(r.calls.filter((c) => c.c === 'picture').map((c) => (c.c === 'picture' ? c.png : ''))).toEqual(['pose idea 0 0', 'pose idea 1 0']);
    });

    it('goes dark with its words at 1 and then one page', async () => {
      const { r, set, settle, names } = together();
      await set({ k: 'dark' });
      await set(whisper(SAID, 'whole'));
      await settle(4000);
      r.clear();
      await set({ k: 'dark' });
      await settle(400);
      expect(names()).toEqual(['words', 'page']);
      expect(r.calls[0]).toMatchObject({ level: 1 });
    });

    it('kept with a tap, becomes the answer card with text writes and its mark, never its words again and never Fidget', async () => {
      const { r, set, settle, names } = together();
      await set({ k: 'dark' });
      await set(whisper(SAID, 'whole'));
      await settle(4000);
      r.clear();
      await set({ k: 'answer', person: null, text: SAID, source: null, done: true });
      await settle(3000);
      // The bulb lands in the room the title made right after it, before the line under the words goes; last, the answer's
      // hint that a tap keeps it.
      expect(names()).toEqual(['title', 'mark', 'under', 'hint']);
      expect(r.calls[0]).toMatchObject({ text: '      Fidget', level: 4 });
      expect(r.calls[2]).toMatchObject({ text: '' });
      expect(r.calls[3]).toMatchObject({ c: 'text', name: 'hint' });
      expect((r.calls[3] as { text: string }).text.trim()).toBe('tap: keep it');
    });

    it('hushed, writes the quiet line and nothing else', async () => {
      const { r, set, settle } = together();
      await set({ k: 'dark' });
      await set(whisper(SAID, 'whole'));
      await settle(4000);
      r.clear();
      await set(whisper(SAID, 'hushed'));
      await settle(1000);
      expect(r.calls).toEqual([{ c: 'text', id: 4, name: 'under', text: ' \n└  quiet for five minutes', level: 2 }]);
    });

    it('cuts a long line under the words at its start, so the question it answers shows', async () => {
      const { r, set, settle } = together();
      await set({ k: 'dark' });
      r.clear();
      const asked = 'Oh my nephew asked me the other day, out of nowhere, like, why is the sky blue?';
      await set(whisper('Sunlight scatters off air.', 'writing', asked));
      await settle(500);
      const under = r.calls.find((c) => c.c === 'text' && c.name === 'under');
      expect(under).toMatchObject({ text: expect.stringMatching(/^ \n└  ….*why is the sky blue\?$/u) });
    });

    it('a newer one takes the place of the last with text writes alone: its line, then its letters', async () => {
      const { r, set, settle, names } = together();
      await set({ k: 'dark' });
      await set(whisper(SAID, 'whole'));
      await settle(4000);
      r.clear();
      await set(whisper('Eight.', 'writing', 'How many planets are there?'));
      await settle(1000);
      expect(names()).not.toContain('page');
      expect(r.calls.filter((c) => c.c === 'text').map((c) => (c.c === 'text' ? c.text : '')).at(-1)).toBe('Eight.');
      expect(r.calls).toContainEqual({ c: 'text', id: 4, name: 'under', text: ' \n└  How many planets are there?', level: 1 });
    });
  });

  describe('a promise heard', () => {
    const TEXT = 'Send Leo the deck by Friday.';
    const promise = (text: string, state: 'writing' | 'whole' | 'forgotten' = 'writing'): Card =>
      ({ k: 'pledge', id: state === 'writing' ? null : 'p1', said: "I'll send you the deck by Friday.", text, due: state === 'writing' ? null : '2026-11-26T09:00:00Z', asked: false, state });

    function together() {
      const r = recorder();
      const clock = fakeClock();
      const renderer = createRenderer(r.bridge, art, measure, { clock, freeze: (on) => stage.freeze(on) });
      const at = { now: new Date('2026-11-25T12:00:00Z'), zone: 'UTC', listen: 'always' as const, record: false };
      const stage = createStage({ show: (s) => void renderer.show(s), clock, screen: (card) => screenFor(card, at), motion: motionFor, frames: () => 2 });
      const settle = async (ms: number) => {
        for (let t = 0; t < ms; t += 10) {
          clock.advance(10);
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      };
      const set = async (card: Card) => {
        stage.set(card);
        await new Promise((resolve) => setTimeout(resolve, 0));
      };
      const names = () => r.calls.map((c) => (c.c === 'page' ? 'page' : c.name));
      return { r, set, settle, names };
    }

    it('costs text and picture writes alone from a dark lens: his name at 1, its letters, then the line and the hint, and Fidget after the last letter', async () => {
      const { r, set, settle, names } = together();
      await set({ k: 'dark' });
      await settle(100);
      r.clear();
      await set(promise('Send Leo'));
      await settle(300);
      await set(promise(TEXT));
      await settle(800);
      await set(promise(TEXT, 'whole'));
      await settle(3000);
      expect(names()).not.toContain('page');
      expect(names()).not.toContain('mark');
      expect(r.calls[0]).toMatchObject({ c: 'text', name: 'title', text: 'Fidget', level: 1 });
      // the two letters typed while the dark lens waited its 25 ms
      expect(r.calls[1]).toMatchObject({ c: 'text', name: 'words', text: 'Se', level: 4 });
      expect(r.calls).toContainEqual({ c: 'text', id: 4, name: 'under', text: " \n└  I'll remind you tomorrow", level: 1 });
      expect(r.calls.filter((c) => c.c === 'text' && c.name === 'hint').map((c) => (c.c === 'text' ? [c.text, c.level] : []))).toEqual([['swipe: not a promise', 1]]);
      expect(r.calls.filter((c) => c.c === 'text' && c.name === 'title')).toHaveLength(1);
      const first = names().indexOf('words');
      const last = names().lastIndexOf('words');
      expect(names().slice(first, last).filter((n) => n === 'fidget')).toEqual([]);
      expect(r.calls.filter((c) => c.c === 'picture').map((c) => (c.c === 'picture' ? c.png : ''))).toEqual(['pose todo 0 0', 'pose todo 1 0']);
    });

    it('swiped away, writes its line at 2, takes the hint off, and Fidget tosses it: no page until the lens goes dark', async () => {
      const { r, set, settle, names } = together();
      await set({ k: 'dark' });
      await set(promise(TEXT, 'whole'));
      await settle(4000);
      r.clear();
      await set(promise(TEXT, 'forgotten'));
      await settle(1200);
      expect(names()).not.toContain('page');
      expect(r.calls[0]).toEqual({ c: 'text', id: 4, name: 'under', text: ' \n└  forgotten', level: 2 });
      expect(names().filter((n) => n !== 'fidget')).toEqual(['under', 'hint']);
    });

    it('takes the place of a whisper with text and picture writes alone', async () => {
      const { set, settle, names, r } = together();
      await set({ k: 'dark' });
      await set({ k: 'whisper', asked: 'How far away is the moon?', text: 'About 384,000 km.', state: 'whole' });
      await settle(3000);
      r.clear();
      await set(promise('Send'));
      await settle(1000);
      expect(names()).not.toContain('page');
    });
  });
});

describe('the controller, the stage and the renderer over a slow lane', () => {
  const at = { now: new Date('2026-11-25T12:00:00Z'), zone: 'UTC', listen: 'always' as const, record: false };
  const mia = { name: 'Mia Korhonen', network: 'telegram', chat: 'c-mia', others: 0 };
  const LONG = "We're five minutes away, save us the table by the window please.";

  /** The three together, every text write taking `ms` of the fake clock; `landed` notes when each text write resolved. */
  function rig(ms: number) {
    const clock = fakeClock();
    const landed: { name: string; text: string; at: number }[] = [];
    const written: ClientMessage[] = [];
    const wait = (d: number) => new Promise<void>((resolve) => clock.after(d, resolve));
    const writer: Writer = {
      page: () => wait(165),
      async text(_id, name, text) {
        await wait(ms);
        landed.push({ name, text, at: clock.now() });
      },
      picture: () => wait(112),
    };
    const renderer = createRenderer(writer, art, measure, { clock, freeze: (on) => stage.freeze(on), landed: () => stage.landed() });
    const stage = createStage({
      show: (s) => void renderer.show(s), clock, screen: (card) => screenFor(card, at), motion: motionFor, frames: () => 2,
      caughtUp: () => renderer.caughtUp(), settle: () => ctl.shown(),
    });
    const ctl = createController({
      set: (card) => stage.set(card), settled: stage.settled, redraw: () => undefined, restyle: () => undefined, hold: () => undefined,
      session: { send: (m) => (written.push(m), true), reconnect: () => undefined },
      hear: () => undefined, store: { get: async () => '', set: async () => undefined },
      clock, today: () => '2026-11-25', zone: 'UTC', exit: () => undefined, phone: () => undefined, scripted: false,
    });
    const run = async (span: number) => {
      for (let t = 0; t < span; t += 10) {
        clock.advance(10);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    };
    const until = async (ok: () => boolean, most = 20_000) => {
      for (let t = 0; t < most && !ok(); t += 10) await run(10);
    };
    return { clock, landed, written, stage, ctl, run, until };
  }

  async function waitingDraft(r: ReturnType<typeof rig>): Promise<void> {
    await r.ctl.start();
    r.ctl.link(true);
    r.ctl.event({ t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' });
    await r.run(1600);
    r.ctl.event({ t: 'catch', kind: 'tell' });
    r.ctl.event({ t: 'heard', text: 'Tell Mia we are five minutes away.', final: true });
    r.ctl.event({ t: 'person', person: mia });
    r.ctl.event({ t: 'draft', id: 'd1', person: mia, text: LONG });
  }

  it('takes no tap before the whole draft, its line and its hint have landed on the glass', async () => {
    for (const ms of [80, 300, 700]) {
      const r = rig(ms);
      await waitingDraft(r);
      await r.until(() => r.stage.settled());
      const words = r.landed.filter((l) => l.name === 'words').at(-1)?.text ?? '';
      expect(words.replace(/\s+/g, ' ')).toBe(LONG);
      expect(r.landed.some((l) => l.name === 'under' && l.text.includes('Not sent yet.'))).toBe(true);
      expect(r.landed.at(-1)?.at ?? Infinity).toBeLessThanOrEqual(r.clock.now());
      expect(r.landed.some((l) => l.name === 'hint' && l.text.startsWith('tap or tell me to send'))).toBe(true);
    }
  });

  it('runs the two seconds from the moment the line that says so has landed, however slow the lane', async () => {
    for (const ms of [80, 700]) {
      const r = rig(ms);
      await waitingDraft(r);
      await r.until(() => r.stage.settled());
      r.ctl.input({ t: 'tap' });
      await r.until(() => r.written.some((m) => m.t === 'send'), 10_000);
      const sentAt = r.clock.now();
      const line = r.landed.find((l) => l.name === 'under' && l.text.includes('Sending. Swipe to stop.'));
      expect(line).toBeDefined();
      expect(sentAt - line!.at).toBeGreaterThanOrEqual(2000);
      expect(sentAt - line!.at).toBeLessThan(2000 + ms + 100);   // the old hint is emptied right after it
    }
  });

  it('takes no tap after a stopped send until its waiting line and hint are on the glass again', async () => {
    const r = rig(300);
    await waitingDraft(r);
    await r.until(() => r.stage.settled());
    r.ctl.input({ t: 'tap' });
    await r.until(() => r.landed.some((l) => l.text.includes('Sending. Swipe to stop.')));
    r.ctl.input({ t: 'down' });
    await r.until(() => r.ctl.card().k === 'draft' && (r.ctl.card() as { state: string }).state === 'waiting', 5000);
    const back = r.landed.length;
    expect(r.stage.settled()).toBe(false);
    await r.until(() => r.stage.settled());
    const after = r.landed.slice(back);
    expect(after.some((l) => l.name === 'under' && l.text.includes('Not sent yet.'))).toBe(true);
    expect(after.some((l) => l.name === 'hint' && l.text.startsWith('tap or tell me to send'))).toBe(true);
    expect(r.written.filter((m) => m.t === 'send')).toEqual([]);
  });
});

describe('the tour on the lens', () => {
  const yard = {
    ready: (f: YardFrame | null) => bytes(`yard ${f === null ? 'empty' : `${f.who} ${f.frame} ${f.x}`}`),
    png: async (f: YardFrame | null) => bytes(`yard ${f === null ? 'empty' : `${f.who} ${f.frame} ${f.x}`}`),
  };
  const boxes = { stage: { x: 228, y: 110, w: 204, h: 64 }, corner: { x: 315, y: 146, w: 253, h: 64 } };
  const TELL = ['Say it out loud.', "I'll write it for Mia."] as const;
  const look = (over: Partial<TourLook> = {}): TourLook => ({ box: { place: 'corner', lines: TELL, level: 4 }, yard: TOUR_FRAMES.hears[0], ...over });
  const make = (r: ReturnType<typeof recorder>, notes?: LaneNotes) => createRenderer(r.bridge, art, measure, { yard, boxes, ...(notes ? { notes } : {}) });
  const prompt = (over: Partial<Screen> = {}) => screen({
    title: { text: 'Say it', level: 2, mark: null, markLevel: 4 }, right: { text: '', level: 0 },
    words: { text: "Tell Mia I'm ten minutes late.", full: "Tell Mia I'm ten minutes late.", level: 2, pace: 0 }, hint: '', ...over,
  });
  const order = (r: ReturnType<typeof recorder>) => r.calls.map((c) => (c.c === 'page' ? 'page' : c.name));
  const YARD_BOX = { id: 23, name: 'yard', x: 288, y: 144, w: 288, h: 144, z: 0 };
  const SAY = { id: 12, name: 'say', x: 315, y: 146, w: 253, h: 64, text: "  Say it out loud.\n  I'll write it for Mia.", level: 4, border: { width: 1, color: 6, radius: 6, padding: 4 } };

  it('lays the shared page with the yard in place of Fidget and the box on top of every text, then writes his frame', async () => {
    const r = recorder();
    const lens = make(r);
    lens.tour(look());
    await lens.show(prompt());
    const page = r.pages()[0];
    expect(page.pictures).toEqual([YARD_BOX, { id: 21, name: 'mark', x: 8, y: 9, w: 20, h: 20, z: 1 }, { id: 22, name: 'meter', x: 528, y: 9, w: 40, h: 20, z: 2 }]);
    expect(page.texts).toHaveLength(8);
    expect(page.texts.at(-1)).toEqual({ ...SAY, z: 10 });
    expect(r.calls.slice(1)).toEqual([{ c: 'picture', id: 23, name: 'yard', png: 'yard hears 0 536' }]);
  });

  it('keeps a page with their message above a draft to eight text boxes with its own box on top', async () => {
    const r = recorder();
    const lens = make(r);
    lens.tour(look());
    await lens.show(screen({
      title: { text: '      To Mia', level: 4, mark: 'bubble', markLevel: 4 },
      words: { text: 'On my way!', full: 'On my way!', level: 4, pace: 0 },
      above: { text: 'Are you on your way?', level: 2, border: 3 },
    }));
    const page = r.pages()[0];
    expect(page.texts.map((t) => t.name)).toEqual(['title', 'right', 'theirs', 'words', 'under', 'step', 'hint', 'say']);
  });

  it('moves him with one picture write, says a new line with one text write, and his words go first', async () => {
    const r = recorder();
    const lens = make(r);
    lens.tour(look());
    await lens.show(prompt());
    r.clear();
    lens.tour(look({ yard: TOUR_FRAMES.hears[1] }));
    lens.tour(look({ box: { place: 'corner', lines: ['Shy? This time I\'ll', 'say it for you.'], level: 4 }, yard: TOUR_FRAMES.hears[1] }));
    await lens.show(prompt());
    expect(order(r)).toEqual(['say', 'yard']);
    expect(r.calls[0]).toEqual({ c: 'text', id: 12, name: 'say', text: "  Shy? This time I'll\n  say it for you.", level: 4 });
  });

  it('dims the box with a text write of its level alone', async () => {
    const r = recorder();
    const lens = make(r);
    lens.tour(look());
    await lens.show(prompt());
    r.clear();
    lens.tour(look({ box: { place: 'corner', lines: TELL, level: 2 } }));
    await lens.show(prompt());
    expect(r.calls).toEqual([{ c: 'text', id: 12, name: 'say', text: SAY.text, level: 2 }]);
  });

  it('keeps the box and the yard on a dark card: the lines empty with text writes, and no page', async () => {
    const r = recorder();
    const lens = make(r);
    lens.tour(look());
    await lens.show(prompt({ hint: 'tap your temple' }));
    r.clear();
    await lens.show(DARK);
    expect(r.pages()).toEqual([]);
    expect(order(r).sort()).toEqual(['hint', 'title', 'words']);
  });

  it('wraps a whisper of two lines in the tour as outside it, its line under them moved down and clear of the box', async () => {
    const words = 'About three hundred and eighty four thousand kilometres, a little more than one light second away.';
    const whisper = screen({
      title: { text: 'Fidget', level: 1, mark: null, markLevel: 4 }, right: { text: '', level: 0 },
      words: { text: words, full: words, level: 4, pace: 0 }, under: { text: '└  How far away is the moon?', level: 1 },
    });
    const outside = recorder();
    await createRenderer(outside.bridge, art, measure).show(whisper);
    const inside = recorder();
    const lens = make(inside);
    lens.tour(look());
    await lens.show(whisper);
    const box = (r: ReturnType<typeof recorder>, name: string) => r.pages()[0].texts.find((t) => t.name === name)!;
    for (const name of ['words', 'under']) expect(box(inside, name).text, name).toBe(box(outside, name).text);
    expect(box(inside, 'words').text.split('\n')).toHaveLength(2);
    const under = box(inside, 'under');
    expect(under.text.startsWith(' \n \n└')).toBe(true);
    expect(under.y + 3 * 27).toBeLessThanOrEqual(boxes.corner.y);   // its row ends above the speech box
  });

  it('takes a card apart words first on a dark card, so no line of it stands alone under the box', async () => {
    const r = recorder();
    const lens = make(r);
    lens.tour(look());
    await lens.show(screen({
      title: { text: 'Fidget', level: 1, mark: null, markLevel: 4 }, right: { text: '', level: 0 },
      words: { text: 'About 384,000 km.', full: 'About 384,000 km.', level: 4, pace: 0 }, under: { text: '└  How far away is the moon?', level: 1 },
    }));
    r.clear();
    await lens.show(DARK);
    expect(r.pages()).toEqual([]);
    expect(order(r)).toEqual(['words', 'title', 'under']);
  });

  it('puts the box in its other place with a page, which waits for the release of a held finger', async () => {
    const r = recorder();
    const held: number[] = [];
    const lens = make(r, { drop: () => undefined, heldRedraw: () => held.push(1) });
    lens.tour(look());
    await lens.show(prompt());
    r.clear();
    lens.hold(true);
    lens.tour(look({ box: { place: 'stage', lines: ['Hi!', ''], level: 4 } }));
    await lens.show(prompt());
    expect(r.pages()).toEqual([]);
    lens.hold(false);
    await lens.show(prompt());
    expect(r.pages()[0].texts.at(-1)).toMatchObject({ id: 12, x: 228, y: 110, w: 204, h: 64, text: '  Hi!\n  ' });
    expect(held).toEqual([]);
  });

  it('has no box when it has nothing to say, and no box costs a page of its own', async () => {
    const r = recorder();
    const lens = make(r);
    lens.tour(look({ box: null }));
    await lens.show(DARK);
    expect(r.pages()[0].texts.map((t) => t.id)).not.toContain(12);
    expect(r.pages()[0].pictures[0]).toEqual(YARD_BOX);
  });

  it('lays the box over a chat-look card, beside its cards', async () => {
    const r = recorder();
    const lens = make(r);
    lens.tour(look({ yard: TOUR_FRAMES.idle[0] }));
    const chat: Chat = { cards: [{ text: 'Okay, see you soon!', mine: false, level: 4, border: 15, lines: 3, keep: 1 }], source: 0, time: { text: '17:40', level: 1 } };
    await lens.show(screen({ title: { text: '      Mia', level: 4, mark: 'bubble', markLevel: 4 }, words: { text: '', full: '', level: 0, pace: 0 }, hint: 'say your answer  ·  swipe: later', chat }));
    const page = r.pages()[0];
    expect(page.texts.map((t) => t.name)).toEqual(['title', 'right', 'card1', 'time', 'hint', 'say']);
    expect(page.pictures[0]).toEqual(YARD_BOX);
  });

  it('gives the lens back to the app with a page that has Fidget\'s own picture again', async () => {
    const r = recorder();
    const lens = make(r);
    lens.tour(look());
    await lens.show(prompt());
    r.clear();
    lens.tour(null);
    await lens.show(DARK);
    expect(r.pages()).toHaveLength(1);
    expect(r.pages()[0].pictures[0]).toMatchObject({ id: 20, name: 'fidget' });
    expect(r.pages()[0].texts.map((t) => t.id)).not.toContain(12);
  });
});
