import { describe, expect, it } from 'vitest';
import { systemFor } from '../src/writer/prompts';

/** Every sentence the writers are told, for checking the copy rules over all of them. */
const KINDS = ['ask', 'tell', 'reply', 'summary', 'inbox', 'gist', 'chat', 'whisper', 'pledge', 'promises', 'nudge', 'confirm'] as const;

describe('the reply writer answers what they asked', () => {
  const s = systemFor('reply');

  it('starts with the yes or no their newest message asks for, when the chat shows it', () => {
    expect(s).toContain('Their newest message comes first: when it asks for a yes or a no that the chat shows, start with it, as in: Yes! I\'ll bring the cake. to: Still coming on Friday?');
  });

  it('never points out that they asked before, or that the wearer already said it', () => {
    expect(s).toContain('Never point out that they asked before or that the wearer already said it, as "like I said" does.');
  });

  it('leaves out what nothing gives, rather than answering something else', () => {
    expect(s).toContain('Leave out what the chat, the talk and a look do not give, rather than answering something else in its place.');
  });

  it('keeps the rules it had: their open messages newest first, and the wearer\'s words passed on first', () => {
    expect(s).toContain('Answer what is still open in their messages: what they asked or told the wearer that the wearer has not answered yet, their newest first');
    expect(s).toContain('When the wearer said something in the talk just before asking that is for them, the reply passes it on first, in their words.');
  });
});

describe('what every writer is told', () => {
  it('holds no em dash for a writer to copy, and never names the model or its maker', () => {
    for (const kind of KINDS) {
      const s = systemFor(kind);
      expect(s).not.toContain('—');
      expect(s).not.toMatch(/Claude|Anthropic/);
    }
  });
});
