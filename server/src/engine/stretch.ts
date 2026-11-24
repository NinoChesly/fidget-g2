// A stretch of speech is what speech to text hears between two pauses. A question caught early takes its first words.

function plain(word: string): string {
  return word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

/** The words of a stretch after the `taken` ones, or null when speech to text has since changed those words. */
export function restAfter(text: string, taken: string[]): string | null {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length < taken.length) return null;
  if (taken.some((w, i) => plain(w) !== plain(words[i]))) return null;
  return words.slice(taken.length).join(' ');
}
