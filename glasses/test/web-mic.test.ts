// @vitest-environment happy-dom
// The browser's microphone: its samples become the glasses' frames (16 kHz, 16-bit mono PCM, 20 ms each) at any rate the
// browser runs, it is asked for only on a press and let go on the next, a refusal says so, and its frames reach the ears.

import { describe, expect, it, vi } from 'vitest';
import { createEars, CHUNK_BYTES } from '../src/ears';
import { createMirror } from '../src/mirror';
import { webBridge } from '../src/web/bridge';
import { browserCapture, createMic, FRAME_BYTES, framer, NoMicrophone, RATE, type AudioDeps, type Capture, type MicState } from '../src/web/mic';
import { fakeClock } from './fake-clock';

/** `seconds` of a sine at `hz`, sampled at `rate`. */
function sine(rate: number, seconds: number, hz = 440, gain = 0.5): Float32Array {
  return Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) => gain * Math.sin((2 * Math.PI * hz * i) / rate));
}

const samplesOf = (frame: Uint8Array): number[] => {
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
  return Array.from({ length: frame.length / 2 }, (_, i) => view.getInt16(i * 2, true));
};

describe('the framer', () => {
  it('makes 20 ms frames of 640 bytes: 16 kHz, 16-bit, little-endian', () => {
    expect(RATE).toBe(16_000);
    expect(FRAME_BYTES).toBe(640);
    const frames: Uint8Array[] = [];
    const f = framer(16_000, (frame) => frames.push(frame));
    const samples = new Float32Array(320);
    samples[0] = 1;
    samples[1] = -1;
    samples[2] = 0.5;
    samples[3] = 2;     // past full scale: held at it
    f.push(samples.subarray(0, 100));
    expect(frames).toEqual([]);
    f.push(samples.subarray(100));
    expect(frames.length).toBe(1);
    expect(frames[0].length).toBe(640);
    expect(samplesOf(frames[0]).slice(0, 5)).toEqual([32767, -32768, 16384, 32767, 0]);
  });

  it('brings 48 kHz and 44.1 kHz down to 16 kHz: one second makes 50 frames, the tone kept', () => {
    for (const rate of [48_000, 44_100]) {
      const frames: Uint8Array[] = [];
      const f = framer(rate, (frame) => frames.push(frame));
      const tone = sine(rate, 1);
      // in the worklet's batches, which do not line up with the frames
      for (let at = 0; at < tone.length; at += 441) f.push(tone.subarray(at, at + 441));
      expect(frames.length).toBe(50);
      const out = frames.flatMap(samplesOf);
      // 440 Hz at 16 kHz: the samples follow the sine, a little softened by the averaging
      const expected = Array.from({ length: out.length }, (_, i) => 0.5 * 32767 * Math.sin((2 * Math.PI * 440 * (i + 0.5)) / RATE));
      const worst = Math.max(...out.slice(100, 15_000).map((v, i) => Math.abs(v - expected[i + 100])));
      expect(worst).toBeLessThan(0.05 * 32767);
    }
  });

  it('holds each sample of a slower microphone for as long as it lasts', () => {
    const frames: Uint8Array[] = [];
    const f = framer(8_000, (frame) => frames.push(frame));
    f.push(Float32Array.from({ length: 160 }, (_, i) => (i % 2 === 0 ? 0.25 : -0.25)));
    expect(frames.length).toBe(1);
    expect(samplesOf(frames[0]).slice(0, 6)).toEqual([8192, 8192, -8192, -8192, 8192, 8192]);
  });
});

/** A microphone the test speaks into. */
function fakeCapture(rate = 48_000): Capture & { say(samples: Float32Array): void; closed: number } {
  let fn: ((s: Float32Array) => void) | null = null;
  return {
    rate,
    closed: 0,
    onSamples(f) {
      fn = f;
    },
    close() {
      this.closed++;
      fn = null;
    },
    say(samples) {
      fn?.(samples);
    },
  };
}

describe('Talk to him', () => {
  it('asks for the microphone on the first press, feeds its frames, and lets it go on the second', async () => {
    const capture = fakeCapture();
    const open = vi.fn(async () => capture);
    const frames: Uint8Array[] = [];
    const states: MicState[] = [];
    const mic = createMic({ open, feed: (f) => frames.push(f), onState: (s) => states.push(s) });
    expect(open).not.toHaveBeenCalled();
    await mic.toggle();
    expect(mic.state()).toBe('on');
    capture.say(sine(48_000, 0.1));
    expect(frames.length).toBe(5);
    expect(frames.every((f) => f.length === FRAME_BYTES)).toBe(true);
    await mic.toggle();
    expect(capture.closed).toBe(1);
    capture.say(sine(48_000, 0.1));
    expect(frames.length).toBe(5);
    expect(states).toEqual(['starting', 'on', 'off']);
  });

  it('says so in one state when the browser refuses, or has no microphone to give', async () => {
    const refused = createMic({ open: async () => Promise.reject(new DOMException('denied', 'NotAllowedError')), feed: () => undefined, onState: () => undefined });
    await refused.toggle();
    expect(refused.state()).toBe('refused');
    const none = createMic({ open: async () => Promise.reject(new NoMicrophone()), feed: () => undefined, onState: () => undefined });
    await none.toggle();
    expect(none.state()).toBe('unsupported');
    // a refusal is not the end: a press asks again
    const capture = fakeCapture();
    let calls = 0;
    const again = createMic({ open: async () => (calls++ === 0 ? Promise.reject(new Error('NotAllowedError')) : capture), feed: () => undefined, onState: () => undefined });
    await again.toggle();
    await again.toggle();
    expect(again.state()).toBe('on');
  });

  it('lets the microphone go at once when stopped while the browser was still asking', async () => {
    const capture = fakeCapture();
    let grant: (c: Capture) => void = () => undefined;
    const mic = createMic({ open: () => new Promise<Capture>((resolve) => (grant = resolve)), feed: () => undefined, onState: () => undefined });
    const asking = mic.toggle();
    expect(mic.state()).toBe('starting');
    mic.stop();
    grant(capture);
    await asking;
    expect(capture.closed).toBe(1);
    expect(mic.state()).toBe('off');
  });

  it('reaches the ears as the wearer\'s frames: 100 ms chunks of 3,200 bytes', async () => {
    const clock = fakeClock();
    const bridge = webBridge({ mirror: createMirror({ width: () => 0, lines: () => 1 }), storage: null });
    const chunks: [number, string][] = [];
    const ears = createEars({ mic: bridge.mic, out: (pcm, who) => chunks.push([pcm.length, who]), clock, onMic: () => undefined });
    bridge.onAudio((pcm, role) => ears.frame(pcm, role));
    ears.want({ listen: 'always', held: false, record: false, front: true, worn: true, ready: true, voices: 'all' });
    await Promise.resolve();
    const capture = fakeCapture(44_100);
    const mic = createMic({ open: async () => capture, feed: (f) => bridge.audio(f), onState: () => undefined });
    await mic.toggle();
    capture.say(sine(44_100, 0.5));
    expect(chunks).toEqual(Array.from({ length: 5 }, () => [CHUNK_BYTES, 'self']));
  });
});

/** The page's audio, faked: what the capture asked of it, and what it did with it. */
function fakeAudio(opts: { noSixteen?: boolean; refuse?: boolean } = {}) {
  const log: string[] = [];
  const track = { stop: () => log.push('track stopped') };
  const stream = { getTracks: () => [track] } as unknown as MediaStream;
  let port: { onmessage: ((e: MessageEvent) => void) | null } = { onmessage: null };
  class Context {
    sampleRate: number;
    destination = {};
    audioWorklet = { addModule: async (url: string) => void log.push(`module ${url}`) };
    constructor(options?: AudioContextOptions) {
      this.sampleRate = options?.sampleRate ?? 48_000;
      log.push(`context ${this.sampleRate}`);
    }
    createMediaStreamSource() {
      if (opts.noSixteen && this.sampleRate === 16_000) throw new DOMException('rates differ', 'NotSupportedError');
      return { connect: () => log.push('source connected'), disconnect: () => log.push('source disconnected') };
    }
    resume = async () => void log.push('resumed');
    close = async () => void log.push(`context ${this.sampleRate} closed`);
  }
  class Node {
    port = (port = { onmessage: null });
    constructor(_ctx: unknown, name: string, options: AudioWorkletNodeOptions) {
      log.push(`node ${name} ${options.channelCount}`);
    }
    connect() {
      log.push('node connected');
    }
    disconnect() {
      log.push('node disconnected');
    }
  }
  const deps: AudioDeps = {
    media: { getUserMedia: async () => (opts.refuse ? Promise.reject(new DOMException('denied', 'NotAllowedError')) : stream) },
    Context: Context as unknown as AudioDeps['Context'],
    Node: Node as unknown as AudioDeps['Node'],
    moduleUrl: () => 'blob:worklet',
  };
  return { deps, log, post: (samples: Float32Array) => port.onmessage?.({ data: samples } as MessageEvent) };
}

describe('the browser\'s microphone', () => {
  it('runs at 16 kHz where the browser allows it, hands the worklet\'s samples over, and lets everything go on close', async () => {
    const audio = fakeAudio();
    const capture = await browserCapture(audio.deps);
    expect(capture.rate).toBe(16_000);
    const got: number[] = [];
    capture.onSamples((s) => got.push(s.length));
    audio.post(new Float32Array(320));
    expect(got).toEqual([320]);
    capture.close();
    audio.post(new Float32Array(320));
    expect(got).toEqual([320]);
    expect(audio.log).toEqual([
      'context 16000', 'module blob:worklet', 'node fidget-mic 1', 'source connected', 'node connected', 'resumed',
      'source disconnected', 'node disconnected', 'track stopped', 'context 16000 closed',
    ]);
  });

  it('falls back on the browser\'s own rate where it will not run the microphone at 16 kHz', async () => {
    const audio = fakeAudio({ noSixteen: true });
    const capture = await browserCapture(audio.deps);
    expect(capture.rate).toBe(48_000);
    expect(audio.log.slice(0, 3)).toEqual(['context 16000', 'context 16000 closed', 'context 48000']);
  });

  it('throws the refusal, holding nothing, and says when there is no microphone to ask for', async () => {
    const audio = fakeAudio({ refuse: true });
    await expect(browserCapture(audio.deps)).rejects.toThrow('denied');
    expect(audio.log).toEqual([]);
    await expect(browserCapture({ ...audio.deps, media: undefined })).rejects.toBeInstanceOf(NoMicrophone);
    await expect(browserCapture(null)).rejects.toBeInstanceOf(NoMicrophone);
  });
});
