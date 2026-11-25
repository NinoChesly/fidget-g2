import { describe, expect, it } from 'vitest';
import { createLane, type Writer } from '../src/lane';
import type { Level, Page } from '../src/types';
import { fakeClock } from './fake-clock';

const page = (text = 'Mia'): Page => ({
  texts: [
    { id: 1, name: 'title', x: 8, y: 5, w: 330, h: 30, text, level: 4, z: 1, capture: true },
    { id: 7, name: 'hint', x: 8, y: 258, w: 360, h: 30, text: '', level: 1, z: 2 },
  ],
  pictures: [{ id: 20, name: 'fidget', x: 376, y: 218, w: 192, h: 64, z: 0 }],
  menu: [],
});

function rig() {
  const clock = fakeClock(1000);
  const calls: string[] = [];
  const lines: string[] = [];
  const inner: Writer = {
    async page(p) {
      calls.push(`page@${clock.now()} ${p.texts.map((t) => t.text || '_').join('|')}`);
    },
    async text(_id, name, text, level: Level) {
      calls.push(`text@${clock.now()} ${name} ${text} ${level}`);
    },
    async picture(_id, name, png) {
      calls.push(`picture@${clock.now()} ${name} ${png.length}`);
    },
  };
  const lane = createLane(inner, clock, (line) => lines.push(line));
  /** Lets every write that is due run, as the lane's timers come due. */
  async function run(ms: number) {
    for (let t = 0; t < ms; t += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      clock.advance(1);
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return { clock, calls, lines, lane, run };
}

describe('the lane', () => {
  it('fails a write the glasses refuse for its caller, and goes on with the next', async () => {
    const clock = fakeClock(1000);
    const calls: string[] = [];
    const inner: Writer = {
      async page() {},
      async text(_id, name, text) {
        calls.push(text);
        if (text === 'refused') throw new Error('fidget:bridge text');
      },
      async picture() {},
    };
    const lane = createLane(inner, clock, () => undefined);
    const first = lane.text(1, 'title', 'refused', 4);
    const failed = expect(first).rejects.toThrow('fidget:bridge text');
    const second = lane.text(1, 'title', 'Mia', 4);
    for (let t = 0; t < 200; t++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      clock.advance(1);
    }
    await failed;
    await second;
    expect(calls).toEqual(['refused', 'Mia']);
  });

  it('gives a text 80 ms, a picture 112 ms and 0.06 ms a byte, and one write at a time', async () => {
    const { calls, lines, lane, run } = rig();
    void lane.text(1, 'title', 'Mia', 4);
    void lane.picture(20, 'fidget', new Uint8Array(400));
    void lane.text(7, 'hint', 'tap: send', 1);
    await run(400);
    expect(calls).toEqual(['text@1000 title Mia 4', 'picture@1080 fidget 400', 'text@1216 hint tap: send 1']);
    expect(lines).toEqual([
      'fidget:lane 1 text title 3B wait 0ms took 80ms at 0ms',
      'fidget:lane 2 picture fidget 400B wait 80ms took 136ms at 80ms',
      'fidget:lane 3 text hint 9B wait 216ms took 80ms at 216ms',
    ]);
  });

  it('counts the wait from when the write fell due, when the caller says so', async () => {
    const { lines, lane, run } = rig();
    void lane.text(3, 'words', 'Running late.', 4, 960);
    await run(100);
    expect(lines).toEqual(['fidget:lane 1 text words 13B wait 40ms took 80ms at 0ms']);
  });

  it('shows a page as a blank flash first: the same boxes empty, then the page 70 ms later, the lane free at 165 ms', async () => {
    const { calls, lines, lane, run } = rig();
    void lane.page(page());
    void lane.text(7, 'hint', 'tap: close', 1);
    await run(300);
    expect(calls).toEqual(['page@1000 _|_', 'page@1070 Mia|_', 'text@1165 hint tap: close 1']);
    expect(lines[0]).toMatch(/^fidget:lane 1 page page \d+B wait 0ms took 165ms at 0ms$/);
  });

  it('never sends what the glass already shows, and says so', async () => {
    const { calls, lines, lane, run } = rig();
    void lane.page(page());
    void lane.text(1, 'title', 'Mia', 4);
    void lane.text(7, 'hint', '', 3);
    void lane.picture(20, 'fidget', new Uint8Array([1, 2]));
    void lane.picture(20, 'fidget', new Uint8Array([1, 2]));
    await run(600);
    expect(calls.filter((c) => !c.startsWith('page'))).toEqual(['picture@1165 fidget 2']);
    expect(lines.filter((l) => l.includes('repeat'))).toEqual(['fidget:lane repeat title', 'fidget:lane repeat hint', 'fidget:lane repeat fidget']);
  });

  it('counts a card when the lens goes dark: its writes, its drops, the busy lane and its span', async () => {
    const { lines, lane, run } = rig();
    void lane.text(1, 'title', 'Mia', 4);
    lane.drop('fidget');
    void lane.picture(20, 'fidget', new Uint8Array(400));
    await run(400);
    void lane.page(page(''));
    await run(400);
    expect(lines).toContain('fidget:lane drop fidget');
    expect(lines.at(-1)).toBe('fidget:lane tally text 1 picture 1 page 1 drop 1 busy 381ms span 565ms');
  });

  it('logs a redraw under a held finger', () => {
    const { lines, lane } = rig();
    lane.heldRedraw();
    expect(lines).toEqual(['fidget:lane held-redraw']);
  });

  it('never logs a word of any text', async () => {
    const { lines, lane, run } = rig();
    void lane.page(page('Mia Korhonen'));
    void lane.text(3, 'words', 'Running ten minutes late', 4);
    await run(400);
    expect(lines.join('\n')).not.toMatch(/Mia|Running/);
  });
});
