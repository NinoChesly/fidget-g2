// The wearer reads the ready text out loud so Fidget learns his voice. The reading has a speech to text of its own, opened
// by its first frame; what it hears is followed along the text and only how far it has come goes back, as `read`. Nothing of
// it is judged, noted, written or kept: no line, no talk, no turn.

import { readSoFar } from '@fidget/shared';
import type { Ear } from './ear';

export class Reading {
  private before = '';   // the lines the speech to text has ended, one after another
  private words = 0;     // how far the reading has come, as last told
  private readonly ear: Ear;

  /** make: the reading's speech to text, handed what it hears; told: how many of the text's words are read, on every step on. */
  constructor(make: (heard: (text: string, final: boolean) => void) => Ear, private readonly told: (words: number) => void) {
    this.ear = make((text, final) => this.heard(text, final));
  }

  audio(pcm: Uint8Array): void {
    this.ear.audio(pcm);
  }

  close(): void {
    this.ear.close();
  }

  /** The words so far of the line being heard, or the whole line once it ends: the reading is the ended lines and this one. */
  private heard(text: string, final: boolean): void {
    const all = this.before === '' ? text : `${this.before} ${text}`;
    if (final) this.before = all;
    const words = readSoFar(all);
    if (words <= this.words) return;   // a step back of the speech to text's guess moves nothing back on the lens
    this.words = words;
    this.told(words);
  }
}
