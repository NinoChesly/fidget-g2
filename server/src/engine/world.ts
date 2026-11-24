// Whether a line about the world, not about the wearer's messages, is Fidget's to answer. The one place this is decided:
// a later change may give it more signals and replace its inside, and its callers stay as they are.

import { noul } from '../jev/client';
import { BAR } from '../jev/questions';

export interface WorldSignals {
  answers: Record<string, unknown>;   // the judge's answers for the line
  held: boolean;                      // the line was held or typed
}

/** A held or typed line always is; a line overheard while always listening only when it speaks to Fidget by name. */
export function worldHonoured(s: WorldSignals): boolean {
  return s.held || (noul(s.answers.named) ?? 0) >= BAR.judge;
}
