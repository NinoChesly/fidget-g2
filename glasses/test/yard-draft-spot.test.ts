// Where Fidget points at a waiting draft's hint from: right of the hint's end, so no letter of it is under him. The hint
// starts at the lens's left edge (x 8) and its longest wording is 321 px wide by the lens's own measure, so it ends at 329.
import { describe, expect, it } from 'vitest';
import { art } from '../src/art';
import { SPOT, TOUR_FRAMES, YARD, composeYard } from '../src/yard';

const HINT_END = 8 + 321;
const GAP = 8;   // clear ground between the hint's last letter and him
const BOX_BOTTOM = 210;   // the last row of the speech box in its corner

/** The lens columns and rows that hold his ink in a frame. */
async function ink(frame: (typeof TOUR_FRAMES.pointDraft)[number]): Promise<{ left: number; right: number; top: number }> {
  const pixels = await composeYard(art, frame);
  let left = Infinity, right = -Infinity, top = Infinity;
  pixels.forEach((v, i) => {
    if (v === 0) return;
    const x = YARD.x + (i % YARD.w), y = YARD.y + Math.floor(i / YARD.w);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
  });
  return { left, right, top };
}

describe('the spot he points at a draft from', () => {
  it('keeps all of him right of the end of the draft\'s hint, in both frames of his point', async () => {
    for (const frame of TOUR_FRAMES.pointDraft) {
      const { left, right } = await ink(frame);
      expect(left).toBeGreaterThanOrEqual(HINT_END + GAP);
      expect(right).toBeLessThan(YARD.x + YARD.w);
    }
  });

  it('from the point spot, where he points at a short hint, his arm would stand on the long hint\'s last letters', async () => {
    const { left } = await ink(TOUR_FRAMES.point[0]);
    expect(left).toBeLessThan(HINT_END);
    expect(SPOT.draft).toBeGreaterThan(SPOT.point);
  });

  it('on the way there and back he stays under the speech box and inside the yard', async () => {
    for (const frame of [...TOUR_FRAMES.hopOutDraft, ...TOUR_FRAMES.hopHomeDraft]) {
      const { left, right, top } = await ink(frame);
      expect(top, JSON.stringify(frame)).toBeGreaterThan(BOX_BOTTOM);
      expect(left).toBeGreaterThanOrEqual(YARD.x);
      expect(right).toBeLessThan(YARD.x + YARD.w);
    }
  });
});
