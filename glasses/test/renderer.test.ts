import { describe, expect, it } from 'vitest';
import { chatOnLens, createRenderer, fit, pretextMeasure, wordsShown, type Measure } from '../src/renderer';
import type { Art, Bridge, Chat, ChatCard, Dim, Level, Page, PoseName, Screen, TextBox } from '../src/types';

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
  const bridge: Pick<Bridge, 'page' | 'text' | 'picture'> = {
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
  it('makes one page with every box in its place, then every picture', async () => {
    const r = recorder();
    await createRenderer(r.bridge, art, measure).show(screen({ hint: 'tap: send' }));
    expect(r.calls.filter((c) => c.c === 'page')).toHaveLength(1);
    expect(r.calls[0]).toEqual({
      c: 'page',
      page: {
        texts: [
          { id: 1, name: 'title', x: 8, y: 5, w: 330, h: 30, text: '      Message', level: 4, z: 2, capture: true },
          { id: 2, name: 'right', x: 568 - 64, y: 5, w: 70, h: 30, text: 'Telegram', level: 1, z: 3 },
          { id: 3, name: 'words', x: 8, y: 44, w: 560, h: 30, text: 'tell Mia I am late', level: 4, z: 4 },
          { id: 4, name: 'under', x: 8, y: 77, w: 560, h: 30, text: '', level: 2, z: 5 },
          { id: 5, name: 'step', x: 8, y: 104, w: 560, h: 30, text: '', level: 2, z: 6 },
          { id: 7, name: 'hint', x: 8, y: 258, w: 360, h: 30, text: 'tap: send', level: 1, z: 7 },
        ],
        pictures: [
          { id: 20, name: 'fidget', x: 376, y: 218, w: 192, h: 64, z: 0 },
          { id: 21, name: 'mark', x: 8, y: 9, w: 20, h: 20, z: 1 },
        ],
        menu: MENU,
      },
    });
    expect(r.calls.slice(1)).toEqual(
      expect.arrayContaining([
        { c: 'picture', id: 20, name: 'fidget', png: 'pose hears 0 0' },
        { c: 'picture', id: 21, name: 'mark', png: 'mark bubble 4' },
      ]),
    );
    expect(r.calls).toHaveLength(3);
  });

  it('stacks from 1 on a page with no picture, and leaves out an empty right label', async () => {
    const r = recorder();
    await createRenderer(r.bridge, art, measure).show(
      screen({ title: { text: 'Not found', level: 4, mark: null, markLevel: 4 }, right: { text: '', level: 1 }, fidget: null }),
    );
    const [page] = r.pages();
    expect(page.pictures).toEqual([]);
    expect(page.texts.map((t) => [t.id, t.z])).toEqual([[1, 1], [3, 2], [4, 3], [5, 4], [7, 5]]);
    expect(r.calls).toHaveLength(1);
  });

  it('sends one text call when only the under line changed', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    r.clear();
    await renderer.show(screen({ under: { text: 'Not sent yet.', level: 2 } }));
    expect(r.calls).toEqual([{ c: 'text', id: 4, name: 'under', text: 'Not sent yet.', level: 2 }]);
  });

  it('sends one text call when only a level changed', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    r.clear();
    await renderer.show(screen({ right: { text: 'Telegram', level: 4 } }));
    expect(r.calls).toEqual([{ c: 'text', id: 2, name: 'right', text: 'Telegram', level: 4 }]);
  });

  it('sends one picture call and no text call when only the pose changed', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    r.clear();
    await renderer.show(screen({ fidget: { pose: 'dig', frame: 1, dim: 0 } }));
    expect(r.calls).toEqual([{ c: 'picture', id: 20, name: 'fidget', png: 'pose dig 1 0' }]);
    r.clear();
    await renderer.show(screen({ fidget: { pose: 'dig', frame: 1, dim: 2 } }));
    expect(r.calls).toEqual([{ c: 'picture', id: 20, name: 'fidget', png: 'pose dig 1 2' }]);
  });

  it('sends the mark again when its kind or its level changed', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    r.clear();
    await renderer.show(screen({ title: { text: '      Message', level: 4, mark: 'bubble', markLevel: 1 } }));
    expect(r.calls).toEqual([{ c: 'picture', id: 21, name: 'mark', png: 'mark bubble 1' }]);
    r.clear();
    await renderer.show(screen({ title: { text: '      Message', level: 4, mark: 'sent', markLevel: 1 } }));
    expect(r.calls).toEqual([{ c: 'picture', id: 21, name: 'mark', png: 'mark sent 1' }]);
  });

  it('sends nothing for a screen that did not change', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    r.clear();
    await renderer.show(screen());
    expect(r.calls).toEqual([]);
  });

  it('goes from a catch to a draft with the same mark, right label and one line of words without a page', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen({ under: { text: '└  Mia, on Telegram', level: 1 }, step: { text: '└  writing it…', level: 2 } }));
    r.clear();
    await renderer.show(
      screen({
        title: { text: '      To Mia', level: 4, mark: 'bubble', markLevel: 4 },
        words: { text: 'Running late.', full: 'Running late.', level: 4, pace: 22 },
        fidget: { pose: 'read', frame: 0, dim: 0 },
      }),
    );
    expect(r.calls.filter((c) => c.c === 'page')).toEqual([]);
    // what leaves the lens goes first, so no moment shows the new title over the old card's lines
    expect(r.calls).toEqual([
      { c: 'text', id: 4, name: 'under', text: '', level: 2 },
      { c: 'text', id: 5, name: 'step', text: '', level: 2 },
      { c: 'text', id: 1, name: 'title', text: '      To Mia', level: 4 },
      { c: 'text', id: 3, name: 'words', text: 'Running late.', level: 4 },
      { c: 'picture', id: 20, name: 'fidget', png: 'pose read 0 0' },
    ]);
  });

  it('makes a new page when the words grow from one line to two', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    r.clear();
    const long = 'tell Mia I am running about ten minutes late because the train stopped';
    await renderer.show(screen({ words: { text: 'tell Mia', full: long, level: 4, pace: 165 } }));
    const pages = r.pages();
    expect(pages).toHaveLength(1);
    const words = pages[0].texts.find((t) => t.name === 'words');
    expect(words).toMatchObject({ y: 44, h: 57, text: 'tell Mia' });
    expect(pages[0].texts.find((t) => t.name === 'under')).toMatchObject({ y: 44 + 54 + 6 });
    expect(pages[0].texts.find((t) => t.name === 'step')).toMatchObject({ y: 44 + 81 + 6 });
    expect(r.calls.filter((c) => c.c === 'picture')).toHaveLength(2);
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
    expect(words()).toEqual([`${first}\nrun`, `${first}\nrunning l`, full]);
  });

  it('shows a typed text that has reached the cut of a long text as the cut text', async () => {
    const r = recorder();
    const full = Array.from({ length: 24 }, () => 'extraordinarily').join(' ');
    const whole = fit(measure, full, 556, 4);
    const past = full.slice(0, whole.length + 5);
    await createRenderer(r.bridge, art, measure).show(screen({ words: { text: past, full, level: 4, pace: 22 } }));
    expect(r.pages()[0].texts.find((t) => t.name === 'words')?.text).toBe(whole);
  });

  it('places the right label by its width', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen({ right: { text: 'X', level: 1 } }));
    await renderer.show(screen({ right: { text: 'Google Chat', level: 1 } }));
    const [first, second] = r.pages().map((p) => p.texts.find((t) => t.name === 'right'));
    expect(first).toMatchObject({ x: 560, y: 5, w: 14, h: 30, text: 'X' });
    expect(second).toMatchObject({ x: 568 - 88, y: 5, w: 94, h: 30, text: 'Google Chat' });
  });

  it('cuts a right label to 200 px', async () => {
    const r = recorder();
    await createRenderer(r.bridge, art, measure).show(screen({ right: { text: 'A network with a very long name indeed', level: 1 } }));
    const right = r.pages()[0].texts.find((t) => t.name === 'right')!;
    expect(right.text.endsWith('…')).toBe(true);
    expect(measure.width(right.text)).toBeLessThanOrEqual(200);
    expect(right.x).toBe(568 - measure.width(right.text));
    expect(right.w).toBe(measure.width(right.text) + 6);
  });

  it('shows words that need six lines as four ending in …, with the under line below them', async () => {
    const r = recorder();
    const text = Array.from({ length: 24 }, () => 'extraordinarily').join(' ') + ' and then some more words';
    expect(measure.lines(text, 556)).toBeGreaterThanOrEqual(6);
    await createRenderer(r.bridge, art, measure).show(
      screen({ words: { text, full: text, level: 4, pace: 22 }, under: { text: 'Not sent yet.', level: 2 } }),
    );
    const texts = r.pages()[0].texts;
    const words = texts.find((t) => t.name === 'words')!;
    expect(measure.lines(words.text, 556)).toBe(4);
    expect(words.text.endsWith('…')).toBe(true);
    expect(words.h).toBe(27 * 4 + 3);
    expect(texts.find((t) => t.name === 'under')).toMatchObject({ y: 44 + 27 * 4 + 6, text: 'Not sent yet.' });
    expect(texts.find((t) => t.name === 'step')).toMatchObject({ y: 44 + 27 * 5 + 6 });
  });

  it('cuts a 60-letter name to fit the title', async () => {
    const r = recorder();
    const name = 'Abcdefghij'.repeat(6);
    await createRenderer(r.bridge, art, measure).show(screen({ title: { text: `      To ${name}`, level: 4, mark: 'bubble', markLevel: 4 } }));
    const title = r.pages()[0].texts.find((t) => t.name === 'title')!;
    expect(title.text.startsWith('      To Abc')).toBe(true);
    expect(title.text.endsWith('…')).toBe(true);
    expect(measure.width(title.text)).toBeLessThanOrEqual(324);
  });

  it('cuts the under and step lines to one line of 556 px', async () => {
    const r = recorder();
    const long = 'word '.repeat(40).trim();
    await createRenderer(r.bridge, art, measure).show(screen({ under: { text: long, level: 2 }, step: { text: long, level: 2 } }));
    for (const name of ['under', 'step']) {
      const box = r.pages()[0].texts.find((t) => t.name === name)!;
      expect(measure.lines(box.text, 556)).toBe(1);
      expect(box.text.endsWith('…')).toBe(true);
    }
  });

  it('makes a new page when the menu changes', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    r.clear();
    await renderer.show(screen({ menu: [{ id: 1, name: 'Listen again' }, MENU[1]] }));
    expect(r.pages()).toHaveLength(1);
  });

  it('draws the first and the newest of three screens shown while the first is drawing', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    r.hold();
    const first = renderer.show(screen({ under: { text: 'one', level: 2 } }));
    const second = renderer.show(screen({ under: { text: 'two', level: 2 } }));
    const third = renderer.show(screen({ under: { text: 'three', level: 2 } }));
    await Promise.resolve();
    expect(r.calls).toHaveLength(1);
    r.release();
    await Promise.all([first, second, third]);
    const unders = r.calls.flatMap((c) =>
      c.c === 'page' ? [c.page.texts.find((t) => t.name === 'under')!.text] : c.c === 'text' && c.name === 'under' ? [c.text] : [],
    );
    expect(unders).toEqual(['one', 'three']);
  });

  it('sends the whole page again after reset', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(screen());
    renderer.reset();
    r.clear();
    await renderer.show(screen());
    expect(r.pages()).toHaveLength(1);
    expect(r.calls.filter((c) => c.c === 'picture')).toHaveLength(2);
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
      { id: 8, name: 'card1', x: 568 - (32 + 2 * ROOM), y: 44, w: 32 + 2 * ROOM, h: 37, text: '  Yes.', level: 2, z: 4, border: { ...BORDER, color: 3 } },
      { id: 9, name: 'card2', x: 8, y: 87, w: 200 + 2 * ROOM, h: 37, text: '  By the north gate at ten.', level: 4, z: 5, border: { ...BORDER, color: 15 } },
      { id: 6, name: 'time', x: 8 + ROOM, y: 124, w: 144 + 6, h: 30, text: 'On Friday at 09:12', level: 1, z: 6 },
      { id: 10, name: 'card3', x: 8, y: 157, w: 104 + 2 * ROOM, h: 37, text: '  Bring a coat.', level: 2, z: 7, border: { ...BORDER, color: 3 } },
    ]);
  });

  it('puts words above the cards when it has them, and lays the cards 6 px under them', async () => {
    const r = recorder();
    const gist = 'She needs the headcount by noon tomorrow.';
    const chat: Chat = { cards: [card('So the venue called back.', { lines: 2 })], source: 0, time: { text: '14:28', level: 1 } };
    await createRenderer(r.bridge, art, measure).show({ ...chatScreen(chat), words: { text: gist, full: gist, level: 4, pace: 0 } });
    const texts = r.pages()[0].texts;
    expect(texts.map((b) => b.name)).toEqual(['title', 'right', 'words', 'card1', 'time', 'hint']);
    expect(texts[2]).toEqual({ id: 3, name: 'words', x: 8, y: 44, w: 560, h: 30, text: gist, level: 4, z: 4 });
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


describe('the home card and the dark page', () => {
  const dark = (): Screen => screen({
    title: { text: '', level: 0, mark: null, markLevel: 0 },
    right: { text: '', level: 0 },
    words: { text: '', full: '', level: 0, pace: 0 },
    under: { text: '', level: 0 },
    step: { text: '', level: 0 },
    fidget: null,
    lead: { text: '', level: 0 },
    home: true,
  });
  const home = (words: string, level: Level, over: Partial<Screen> = {}): Screen => ({
    ...dark(),
    title: { text: 'Fidget', level: 4, mark: null, markLevel: 4 },
    lead: { text: 'Listening.', level: 2 },
    words: { text: words, full: words, level, pace: 0 },
    hint: 'up: today  ·  tap: close',
    fidget: { pose: 'now', frame: 0, dim: 0 },
    ...over,
  });

  it('lays the title, the line under it, four lines of words, the hint and Fidget, empty on the dark page', async () => {
    const r = recorder();
    await createRenderer(r.bridge, art, measure).show(dark());
    expect(r.calls).toEqual([{
      c: 'page',
      page: {
        texts: [
          { id: 1, name: 'title', x: 8, y: 5, w: 330, h: 30, text: '', level: 0, z: 1, capture: true },
          { id: 4, name: 'lead', x: 8, y: 44, w: 560, h: 30, text: '', level: 0, z: 2 },
          { id: 3, name: 'words', x: 8, y: 79, w: 560, h: 111, text: '', level: 0, z: 3 },
          { id: 7, name: 'hint', x: 8, y: 258, w: 360, h: 30, text: '', level: 1, z: 4 },
        ],
        pictures: [{ id: 20, name: 'fidget', x: 376, y: 218, w: 192, h: 64, z: 0 }],
        menu: MENU,
      },
    }]);
  });

  it('wakes from the dark page with writes alone: the title first, and no page', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(dark());
    r.clear();
    await renderer.show({ ...dark(), title: { text: 'Fidget', level: 1, mark: null, markLevel: 1 }, fidget: { pose: 'idle', frame: 0, dim: 2 } });
    expect(r.calls).toEqual([
      { c: 'text', id: 1, name: 'title', text: 'Fidget', level: 1 },
      { c: 'picture', id: 20, name: 'fidget', png: 'pose idle 0 2' },
    ]);
  });

  it('keeps its page through bars, words of one line and of four, and the dark page again', async () => {
    const r = recorder();
    const renderer = createRenderer(r.bridge, art, measure);
    await renderer.show(dark());
    for (const s of [home('━━━━ ━━━ ━━', 1), home('Mia', 4), home(Array.from({ length: 80 }, () => 'word').join(' '), 4), dark()]) await renderer.show(s);
    expect(r.pages()).toHaveLength(1);
    expect(r.calls.filter((c) => c.c === 'text' && c.id === 3).at(-2)).toMatchObject({ text: expect.stringMatching(/…$/u) });
  });
});
