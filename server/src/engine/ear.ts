// One voice's speech to text, with a life of its own: opened by that voice's first audio frame,
// closed after a minute without one, and opened again by the next frame.

import type { Stt } from '../stt/scribe';

export interface EarDeps {
  /** Opens the speech-to-text socket. */
  open(on: { partial(text: string, turn?: number): void; final(text: string): void; error(): void }): Promise<Stt>;
  now(): number;
  timer(fn: () => void, ms: number): unknown;
  untimer(h: unknown): void;
  /** turn: the speech model's reading of whether the speaker has finished, on a partial line, when the model gives one. */
  heard(text: string, final: boolean, turn?: number): void;
  failed(): void;     // an open failed: the next one waits
  closed(): void;     // the socket closed: the stretch of speech it was hearing has ended
  counted(): void;    // an open is an outbound call
  resting?(): boolean;   // the session rests after a refused key or a spent balance: frames meanwhile open nothing and are dropped
}

const IDLE_MS = 60_000;          // speech to text closes after a minute without audio
// Speech to text ends a line only on silence it hears. A voice that stops sending (another voice took the floor, the
// glasses came off) sends no silence, so a line still open is asked for this long after the last frame.
const QUIET_MS = 700;
const BUFFER_MAX = 200;          // frames kept while the socket opens (a few seconds of audio)
const WORKED_MS = 3_000;         // a socket open this long had worked, even if no line came
const WAIT_FIRST_MS = 2_000;     // the wait after a failed open: 2 s, then 4, 8, 16, and 30 from then on
const WAIT_MAX_MS = 30_000;
const OPEN_MAX_MS = 5_000;       // an open that has neither opened nor failed by then has failed

export class Ear {
  private stt: Stt | null = null;
  private opening: Uint8Array[] | null = null;   // frames that came while the socket opens
  private commitPending = false;                 // a hold ended while the socket opens
  private gen = 0;                               // bumps on every close, so a late open is thrown away
  private idle: unknown = null;
  private quiet: unknown = null;
  private saying = false;                        // words of a line have come that no whole line has ended yet
  private worked = false;                        // this socket delivered a line
  private openedAt: number | null = null;
  private wait = WAIT_FIRST_MS;                  // the wait after the next failed open
  private waitUntil = 0;                         // no new open before this time

  constructor(private readonly deps: EarDeps) {}

  /** The first frame opens speech to text, the rest stream into it. */
  audio(pcm: Uint8Array): void {
    this.restartIdle();
    this.restartQuiet();
    if (this.stt) {
      this.stt.audio(pcm);
    } else if (this.opening) {
      if (this.opening.length < BUFFER_MAX) this.opening.push(pcm);
    } else if (this.deps.now() >= this.waitUntil && this.deps.resting?.() !== true) {
      this.open(pcm);
    }                                             // else: waiting after a failed open, or resting, the frame is dropped
  }

  /** Asks for the text of what was said so far. */
  commit(): void {
    this.saying = false;                          // asked once: the next words open the next line
    if (this.stt) this.stt.commit();
    else if (this.opening) this.commitPending = true;
  }

  /** Closes speech to text, or drops it while it opens. The next audio frame opens it again. */
  close(): void {
    this.deps.closed();
    this.gen += 1;
    this.opening = null;
    this.commitPending = false;
    this.saying = false;
    if (this.idle !== null) {
      this.deps.untimer(this.idle);
      this.idle = null;
    }
    if (this.quiet !== null) {
      this.deps.untimer(this.quiet);
      this.quiet = null;
    }
    const stt = this.stt;
    this.stt = null;
    stt?.close();
  }

  /** The next open may come at once, and a failed one waits 2 s again. */
  clearWait(): void {
    this.waitUntil = 0;
    this.wait = WAIT_FIRST_MS;
  }

  private open(first: Uint8Array): void {
    const gen = this.gen;
    this.opening = [first];
    this.commitPending = false;
    this.worked = false;
    this.openedAt = null;
    this.deps.counted();
    const hear = (text: string, final: boolean, turn?: number) => {
      if (gen !== this.gen) return;
      this.worked = true;
      this.wait = WAIT_FIRST_MS;
      this.saying = !final;
      this.deps.heard(text, final, turn);
    };
    // An open that hangs counts as failed, and a socket that opens after it is closed (gen has moved on).
    const limit = this.deps.timer(() => {
      if (gen !== this.gen || this.stt !== null) return;
      this.close();
      this.failedOpen();
    }, OPEN_MAX_MS);
    this.deps.open({
      partial: (text, turn) => hear(text, false, turn),
      final: (text) => hear(text, true),
      error: () => {
        if (gen !== this.gen) return;
        const opened = this.openedAt;
        const worked = this.worked || (opened !== null && this.deps.now() - opened >= WORKED_MS);
        this.close();
        // A socket that had worked and then closes is routine (the service closes one in a long silence):
        // the next frame opens a new one at once. Only a failed open is an error, and waits.
        if (worked) this.wait = WAIT_FIRST_MS;
        else this.failedOpen();
      },
    }).then(
      (stt) => {
        this.deps.untimer(limit);
        if (gen !== this.gen) { stt.close(); return; }
        const frames = this.opening ?? [];
        const commit = this.commitPending;
        this.opening = null;
        this.commitPending = false;
        this.openedAt = this.deps.now();
        this.stt = stt;
        for (const pcm of frames) stt.audio(pcm);
        if (commit) stt.commit();
      },
      () => {
        this.deps.untimer(limit);
        if (gen !== this.gen) return;
        this.close();
        this.failedOpen();
      },
    );
  }

  /** One failure per failed open, then a wait before the next open: 2 s, 4, 8, 16, then 30. */
  private failedOpen(): void {
    this.deps.failed();
    this.waitUntil = this.deps.now() + this.wait;
    this.wait = Math.min(this.wait * 2, WAIT_MAX_MS);
  }

  private restartQuiet(): void {
    if (this.quiet !== null) this.deps.untimer(this.quiet);
    this.quiet = this.deps.timer(() => {
      this.quiet = null;
      if (this.saying) this.commit();
    }, QUIET_MS);
  }

  private restartIdle(): void {
    if (this.idle !== null) this.deps.untimer(this.idle);
    this.idle = this.deps.timer(() => { this.idle = null; this.close(); }, IDLE_MS);
  }
}
