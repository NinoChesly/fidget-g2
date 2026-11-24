/**
 * Wraps text as quoted data for Jev and Claude: «text». Any « or » inside becomes ",
 * so the text can never close its own quote. Whitespace runs become one space, and the text is trimmed.
 */
export function quoted(text: string): string {
  return `«${text.replace(/[«»]/g, '"').replace(/\s+/g, ' ').trim()}»`;
}
