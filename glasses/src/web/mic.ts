// The browser's microphone, as the glasses' would be: 16 kHz, 16-bit, mono PCM, little-endian, in frames of 20 ms. An
// AudioWorklet hands over the samples; the audio runs at 16 kHz where the browser allows it, and is resampled here when it
// does not. The microphone is asked for only when the visitor asks, and let go when they stop.

export const RATE = 16_000;
export const FRAME_MS = 20;
export const FRAME_BYTES = (RATE / 1000) * FRAME_MS * 2;   // 640

/**
 * Takes float samples at `inRate` and gives back 16 kHz, 16-bit frames of FRAME_BYTES. Above 16 kHz each output sample is
 * the mean of the input samples its span covers (a box filter, which keeps most of the aliasing out of speech); at 16 kHz
 * the samples pass as they are; below it each is held for as long as it lasts.
 */
export function framer(inRate: number, out: (frame: Uint8Array) => void): { push(samples: Float32Array): void } {
  const ratio = inRate / RATE;
  let frame = new Uint8Array(FRAME_BYTES);
  let view = new DataView(frame.buffer);
  let at = 0;           // bytes filled in the frame
  let seen = 0;         // input samples taken so far
  let made = 0;         // output samples made so far
  let sum = 0;
  let count = 0;

  function put(sample: number): void {
    const s = Math.max(-1, Math.min(1, Number.isFinite(sample) ? sample : 0));
    view.setInt16(at, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
    at += 2;
    if (at < FRAME_BYTES) return;
    out(frame);
    frame = new Uint8Array(FRAME_BYTES);
    view = new DataView(frame.buffer);
    at = 0;
  }

  return {
    push(samples) {
      for (const sample of samples) {
        sum += sample;
        count++;
        seen++;
        // the output samples whose span ends by this input sample
        while ((made + 1) * ratio <= seen) {
          put(sum / count);
          made++;
          if ((made + 1) * ratio > seen) {
            sum = 0;
            count = 0;
          }
        }
      }
    },
  };
}

/** An open microphone: its sample rate, its samples as they come, and a way to let it go. */
export interface Capture {
  rate: number;
  onSamples(fn: (samples: Float32Array) => void): void;
  close(): void;
}

export type MicState = 'off' | 'starting' | 'on' | 'refused' | 'unsupported';

/** Thrown where the browser has no way to give the microphone to a page. */
export class NoMicrophone extends Error {
  constructor() {
    super('fidget:mic unsupported');
  }
}

// The worklet: hands the first channel's samples over in batches of about 20 ms.
const WORKLET = `
class FidgetMic extends AudioWorkletProcessor {
  constructor() { super(); this.parts = []; this.size = 0; this.batch = Math.round(sampleRate / 50); }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel && channel.length > 0) {
      this.parts.push(channel.slice(0));
      this.size += channel.length;
      if (this.size >= this.batch) {
        const all = new Float32Array(this.size);
        let at = 0;
        for (const part of this.parts) { all.set(part, at); at += part.length; }
        this.parts = [];
        this.size = 0;
        this.port.postMessage(all, [all.buffer]);
      }
    }
    return true;
  }
}
registerProcessor('fidget-mic', FidgetMic);
`;

/** What the browser capture needs of the page: its media devices, its audio context and worklet node, and a module's address. */
export interface AudioDeps {
  media: Pick<MediaDevices, 'getUserMedia'> | undefined;
  Context: new (options?: AudioContextOptions) => AudioContext;
  Node: new (context: BaseAudioContext, name: string, options?: AudioWorkletNodeOptions) => AudioWorkletNode;
  moduleUrl(code: string): string;
}

function pageAudio(): AudioDeps | null {
  if (typeof AudioContext !== 'function' || typeof AudioWorkletNode !== 'function') return null;
  return {
    media: typeof navigator === 'undefined' ? undefined : navigator.mediaDevices,
    Context: AudioContext,
    Node: AudioWorkletNode,
    moduleUrl: (code) => URL.createObjectURL(new Blob([code], { type: 'text/javascript' })),
  };
}

/** Opens the browser's microphone. It throws NoMicrophone where there is none to ask for, and the browser's error on a refusal. */
export async function browserCapture(deps: AudioDeps | null = pageAudio()): Promise<Capture> {
  if (deps === null || deps.media === undefined || typeof deps.media.getUserMedia !== 'function') throw new NoMicrophone();
  const stream = await deps.media.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const release = (): void => {
    for (const track of stream.getTracks()) track.stop();
  };
  let context: AudioContext | null = null;
  try {
    let source: MediaStreamAudioSourceNode;
    try {
      context = new deps.Context({ sampleRate: RATE });
      source = context.createMediaStreamSource(stream);
    } catch {
      // A browser that will not run the microphone at 16 kHz runs it at its own rate, and the framer resamples.
      void context?.close().catch(() => undefined);
      context = new deps.Context();
      source = context.createMediaStreamSource(stream);
    }
    const ctx = context;
    if (ctx.audioWorklet === undefined) throw new NoMicrophone();
    await ctx.audioWorklet.addModule(deps.moduleUrl(WORKLET));
    const node = new deps.Node(ctx, 'fidget-mic', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit', channelInterpretation: 'speakers' });
    source.connect(node);
    // The node writes nothing to its output: it is joined to the speakers only so the browser runs it.
    node.connect(ctx.destination);
    await ctx.resume();
    let listener: ((samples: Float32Array) => void) | null = null;
    node.port.onmessage = (e: MessageEvent) => {
      if (e.data instanceof Float32Array) listener?.(e.data);
    };
    return {
      rate: ctx.sampleRate,
      onSamples(fn) {
        listener = fn;
      },
      close() {
        listener = null;
        node.port.onmessage = null;
        source.disconnect();
        node.disconnect();
        release();
        void ctx.close().catch(() => undefined);
      },
    };
  } catch (err) {
    release();
    void context?.close().catch(() => undefined);
    throw err;
  }
}

/** The "Talk to him" switch: the first press asks for the microphone, the next lets it go. */
export function createMic(deps: {
  open: () => Promise<Capture>;
  feed: (frame: Uint8Array) => void;
  onState: (state: MicState) => void;
}): { toggle(): Promise<void>; stop(): void; state(): MicState } {
  let state: MicState = 'off';
  let capture: Capture | null = null;
  let turn = 0;

  const set = (next: MicState): void => {
    state = next;
    deps.onState(next);
  };

  function stop(): void {
    turn++;
    capture?.close();
    capture = null;
    if (state === 'on' || state === 'starting') set('off');
  }

  return {
    async toggle() {
      if (state === 'on' || state === 'starting') return stop();
      const mine = ++turn;
      set('starting');
      try {
        const opened = await deps.open();
        // A stop while the browser was asking lets the microphone go at once.
        if (mine !== turn) return opened.close();
        const frames = framer(opened.rate, deps.feed);
        opened.onSamples((samples) => frames.push(samples));
        capture = opened;
        set('on');
      } catch (err) {
        if (mine !== turn) return;
        set(err instanceof NoMicrophone ? 'unsupported' : 'refused');
      }
    },
    stop,
    state: () => state,
  };
}
