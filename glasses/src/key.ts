// The wearer's Chesly key, as the phone asks for it in two places: Settings, and the tour's last step.

/** Whether what was pasted has the shape of a Chesly key; whether it works, only the server can say. */
export function keyLooksRight(key: string): boolean {
  return /^ck_live_\S{16,}$/.test(key.trim());
}

export const KEY_FIELD = 'Paste a Chesly API key';
export const KEY_USE = 'Use my messages';
export const KEY_LOOKS_WRONG = "That doesn't look like a Chesly key.";
export const KEY_PROBLEM = { refused: 'That key was refused.', plan: 'That account has no API plan yet.' } as const;
