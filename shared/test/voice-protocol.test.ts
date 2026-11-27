// The wire of the voice check: the clip the phone holds, given to a session; the wearer's answer to "Was that you?".
import { describe, expect, it } from 'vitest';
import { CLIP_MAX_BYTES, CLIP_MIN_BYTES, clipBytes, parseClientMessage } from '../src/protocol';

/** Base64 of this many bytes of 3: every whole three is "AwMD", and a rest of one or two ends in padding. */
function b64(bytes: number): string {
  const rest = bytes % 3;
  return 'AwMD'.repeat(Math.floor(bytes / 3)) + (rest === 1 ? 'Aw==' : rest === 2 ? 'AwM=' : '');
}

describe('clip', () => {
  it('takes 3 to 12 seconds of 16 kHz 16-bit mono sound as base64, whole, and nothing else', () => {
    for (const bytes of [CLIP_MIN_BYTES, 256_000, CLIP_MAX_BYTES]) {
      const pcm = b64(bytes);
      expect(parseClientMessage(JSON.stringify({ t: 'clip', pcm })), String(bytes)).toEqual({ t: 'clip', pcm });
    }
    for (const pcm of [b64(CLIP_MIN_BYTES - 2), b64(CLIP_MAX_BYTES + 2), b64(256_001), 'not base64!', 7, '', `${b64(256_000)}=`])
      expect(parseClientMessage(JSON.stringify({ t: 'clip', pcm })), String(pcm).slice(0, 20)).toBeNull();
  });

  it('with no sound it forgets the clip', () => {
    expect(parseClientMessage('{"t":"clip"}')).toEqual({ t: 'clip' });
  });

  it('counts the bytes a clip holds', () => {
    expect(clipBytes(b64(256_000))).toBe(256_000);
    expect(clipBytes(b64(96_001))).toBe(96_001);
  });
});

describe('mine', () => {
  it('is the wearer\'s yes or no to one question, by its id', () => {
    expect(parseClientMessage('{"t":"mine","id":"q1","yes":true}')).toEqual({ t: 'mine', id: 'q1', yes: true });
    expect(parseClientMessage('{"t":"mine","id":"q1","yes":false}')).toEqual({ t: 'mine', id: 'q1', yes: false });
    for (const raw of ['{"t":"mine","id":"q1"}', '{"t":"mine","id":"","yes":true}', '{"t":"mine","yes":true}', '{"t":"mine","id":"q1","yes":"yes"}', JSON.stringify({ t: 'mine', id: 'x'.repeat(65), yes: true })])
      expect(parseClientMessage(raw), raw).toBeNull();
  });
});

describe('asked', () => {
  it('says the lens shows one question now, by its id', () => {
    expect(parseClientMessage('{"t":"asked","id":"q1"}')).toEqual({ t: 'asked', id: 'q1' });
    for (const raw of ['{"t":"asked"}', '{"t":"asked","id":""}', JSON.stringify({ t: 'asked', id: 'x'.repeat(65) })]) expect(parseClientMessage(raw), raw).toBeNull();
  });
});
