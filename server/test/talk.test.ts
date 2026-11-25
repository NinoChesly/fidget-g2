import { describe, expect, it } from 'vitest';
import { TALK_KEEP_MS, Talk } from '../src/engine/talk';
import { NOW, fakeClock } from './fakes';

function rig() {
  const clock = fakeClock(NOW);
  const talk = new Talk({ now: () => clock.now().getTime(), set: clock.set, clear: clock.clear });
  return { clock, talk };
}

describe('the talk he follows', () => {
  it('keeps heard lines with their voice and when, and gives the last six, oldest first', async () => {
    const { clock, talk } = rig();
    for (let i = 0; i < 8; i += 1) {
      talk.add(i % 2 === 0 ? 'self' : 'other', `line ${i}`);
      await clock.advance(1_000);
    }
    const recent = talk.recent();
    expect(recent.map((l) => l.text)).toEqual(['line 2', 'line 3', 'line 4', 'line 5', 'line 6', 'line 7']);
    expect(recent[0]).toEqual({ who: 'self', text: 'line 2', at: NOW.getTime() + 2_000 });
    expect(talk.size).toBe(8);
  });

  it('never holds a line for more than 90 seconds, read or not', async () => {
    const { clock, talk } = rig();
    talk.add('self', 'first');
    await clock.advance(30_000);
    talk.add('other', 'second');
    await clock.advance(TALK_KEEP_MS - 30_001);
    expect(talk.size).toBe(2);
    await clock.advance(1);
    expect(talk.size).toBe(1);
    expect(talk.recent().map((l) => l.text)).toEqual(['second']);
    await clock.advance(30_000);
    expect(talk.size).toBe(0);
    expect(clock.pending()).toBe(0);
  });

  it('lets every line of one voice go at once', async () => {
    const { clock, talk } = rig();
    talk.add('other', 'first');
    talk.add('self', 'second');
    talk.add('other', 'third');
    talk.drop('other');
    expect(talk.recent().map((l) => l.text)).toEqual(['second']);
    talk.drop('self');
    expect(talk.size).toBe(0);
    expect(clock.pending()).toBe(0);
  });

  it('knows when the wearer last said something', async () => {
    const { clock, talk } = rig();
    expect(talk.lastSelf()).toBeNull();
    talk.add('self', 'mine');
    await clock.advance(5_000);
    talk.add('other', 'theirs');
    expect(talk.lastSelf()).toBe(NOW.getTime());
    await clock.advance(TALK_KEEP_MS);
    expect(talk.lastSelf()).toBeNull();
  });

  it('forgets everything when cleared', () => {
    const { clock, talk } = rig();
    talk.add('self', 'one');
    talk.add('other', 'two');
    talk.clear();
    expect(talk.size).toBe(0);
    expect(talk.recent()).toEqual([]);
    expect(clock.pending()).toBe(0);
  });

  it('gives copies, so what it hands out cannot change what it holds', () => {
    const { talk } = rig();
    talk.add('self', 'one');
    talk.recent()[0].text = 'changed';
    expect(talk.recent()[0].text).toBe('one');
  });

  it('hands over every line it holds, and takes up another session\'s lines in order, letting go of those that ran out', async () => {
    const { clock, talk } = rig();
    talk.add('self', 'one');
    await clock.advance(1_000);
    talk.add('other', 'two');
    expect(talk.all().map((l) => l.text)).toEqual(['one', 'two']);
    const t = NOW.getTime() + 1_000;
    const next = rig().talk;
    next.restore([{ who: 'other', text: 'late', at: t - 1_000 }, { who: 'self', text: 'early', at: t - 2_000 }, { who: 'self', text: 'gone', at: t - TALK_KEEP_MS - 5_000 }]);
    expect(next.all().map((l) => l.text)).toEqual(['early', 'late']);
    expect(next.lastSelf()).toBe(t - 2_000);
  });

  it('lets a line it took up go when its 90 seconds are up', async () => {
    const { clock, talk } = rig();
    talk.restore([{ who: 'self', text: 'carried', at: NOW.getTime() - 80_000 }]);
    await clock.advance(9_999);
    expect(talk.size).toBe(1);
    await clock.advance(1);
    expect(talk.size).toBe(0);
    expect(clock.pending()).toBe(0);
  });
});
