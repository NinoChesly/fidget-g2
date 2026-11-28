// The one rule that decides whether a line is acted on, and how: each of the eight points of the brief, for both voices.

import { describe, expect, it } from 'vitest';
import { decide, near, type Act, type Signals } from '../src/engine/world';
import { NEW_MESSAGE_BAR, type About, type Verb } from '../src/jev/questions';

const pick = (choice: string, p = 0.95) => ({ choice, confidence: p, probabilities: { [choice]: p } });

interface Scores {
  for_fidget?: number; named?: number; verb?: Verb; about?: About; answerable?: number; same_talk?: number; follows?: number; replies?: number; pledge?: number; edits?: number;
  person?: string;   // the judge's pick of a person the inbox has: a chat key, or none (the default)
  sends?: number;
  new_message?: number;   // last-rules: beside a waiting draft, whether the line asks for one more message
  own_reply?: number;
  about_draft?: number;
}

/** The judge's answers: low scores, no verb and a fact, unless a test says otherwise. */
function answers(s: Scores = {}): Record<string, unknown> {
  const out: Record<string, unknown> = {
    for_fidget: { noul: s.for_fidget ?? 0.1 }, named: { noul: s.named ?? 0.1 }, verb: pick(s.verb ?? 'none'), about: pick(s.about ?? 'fact'),
    answerable: { noul: s.answerable ?? 0.1 }, person: pick(s.person ?? 'none'), pledge: { noul: s.pledge ?? 0.1 },
  };
  if (s.same_talk !== undefined) out.same_talk = { noul: s.same_talk };
  if (s.follows !== undefined) out.follows = { noul: s.follows };
  if (s.replies !== undefined) out.replies = { noul: s.replies };
  if (s.edits !== undefined) out.edits = { noul: s.edits };
  if (s.sends !== undefined) out.sends = { noul: s.sends };
  if (s.new_message !== undefined) out.new_message = { noul: s.new_message };
  if (s.own_reply !== undefined) out.own_reply = { noul: s.own_reply };
  if (s.about_draft !== undefined) out.about_draft = { noul: s.about_draft };
  return out;
}

/** A line overheard in the wearer's voice, with a dark lens and nothing going on. */
function self(s: Scores = {}, over: Partial<Signals> = {}): Signals {
  return {
    answers: answers(s), voice: 'self', held: false, nameAlone: false, saysName: true, person: false, stranger: false, shows: 'nothing', spokeAgoMs: null,
    hushed: false, busy: false, follow: null, incoming: false, drafting: false, ...over,
  };
}

/** A line in another voice, in the wearer's conversation: he spoke 5 seconds ago and the judge reads it as the same talk. */
function other(s: Scores = {}, over: Partial<Signals> = {}): Signals {
  return { ...self({ same_talk: 0.9, ...s }, over), voice: 'other', spokeAgoMs: 5_000, ...over };
}

const DARK: Act = { act: 'dark' };
const WORLD_WHISPER: Act = { act: 'world', quiet: true };
const ASK = { for_fidget: 0.95, verb: 'ask' as const };
const TELL = { for_fidget: 0.95, verb: 'tell' as const };
const WORLD = { answerable: 0.95 };

describe('1. spoken to him: held, typed or by name, in the wearer\'s voice', () => {
  it('in the wearer\'s voice: everything as today, in the full card', () => {
    for (const spoken of [{ held: true }, {}]) {
      const named = 'held' in spoken ? 0.1 : 0.9;
      const s = (x: Scores, o: Partial<Signals> = {}) => self({ named, ...x }, { ...spoken, ...o });
      expect(decide(s({ verb: 'scratch' }))).toEqual({ act: 'command', command: 'scratch' });
      expect(decide(s({ verb: 'off_record' }))).toEqual({ act: 'command', command: 'off_record' });
      expect(decide(s({ verb: 'tell' }, { person: true }))).toEqual({ act: 'tell', overheard: false });
      expect(decide(s({ verb: 'ask', about: 'summary' }))).toEqual({ act: 'messages', about: 'summary', quiet: false, overheard: false });
      expect(decide(s({ verb: 'ask', about: 'inbox' }))).toEqual({ act: 'messages', about: 'inbox', quiet: false, overheard: false });
      // About the world he always answers, in the card, whatever the judge says of answerable.
      expect(decide(s({ verb: 'ask', about: 'world', answerable: 0.1 }))).toEqual({ act: 'world', quiet: false });
      expect(decide(s({ verb: 'none', about: 'world' }))).toEqual({ act: 'world', quiet: false });
      // "Tell me a joke" is answered; "Tell Mia a joke" stays a tell.
      expect(decide(s({ verb: 'tell', about: 'world' }))).toEqual({ act: 'world', quiet: false });
      expect(decide(s({ verb: 'tell', about: 'world' }, { person: true }))).toEqual({ act: 'tell', overheard: false });
    }
  });

  it('a question he can answer about nobody the inbox has is his to answer, whatever the judge read it as about', () => {
    const HIS: Act = { act: 'world', quiet: false };
    for (const spoken of [{ held: true }, {}]) {
      const named = 'held' in spoken ? 0.1 : 0.9;
      const s = (x: Scores, o: Partial<Signals> = {}) => self({ named, ...x }, { ...spoken, ...o });
      // "When was Donald Trump born?" reads as a question about one person (a fact), with no verb the judge is sure of.
      expect(decide(s({ answerable: 0.9 }))).toEqual(HIS);
      expect(decide(s({ answerable: 0.6 }))).toEqual(HIS);
      expect(decide(s({ answerable: 0.9, verb: 'ask' }))).toEqual(HIS);
      // A name the inbox happens to have, which the judge does not take the line to mean: "When does Leo season start?"
      expect(decide(s({ answerable: 0.9 }, { person: true }))).toEqual(HIS);
      // Someone the inbox has, meant by the line: their messages come first.
      expect(decide(s({ answerable: 0.9, verb: 'ask', person: 's_leo' }, { person: true }))).toEqual({ act: 'messages', about: 'fact', quiet: false, overheard: false });
      // What is plainly about the wearer's own messages or promises stays there.
      expect(decide(s({ answerable: 0.9, verb: 'ask', about: 'inbox' }))).toEqual({ act: 'messages', about: 'inbox', quiet: false, overheard: false });
      expect(decide(s({ answerable: 0.9, verb: 'ask', about: 'summary' }))).toEqual({ act: 'messages', about: 'summary', quiet: false, overheard: false });
      expect(decide(s({ answerable: 0.9, about: 'promises' }))).toEqual({ act: 'messages', about: 'promises', quiet: false, overheard: false });
      // A message to write stays one.
      expect(decide(s({ answerable: 0.9, verb: 'tell' }))).toEqual({ act: 'tell', overheard: false });
    }
    // Held or typed, a famous name is no stranger in the wearer's chats: he answers, and says nothing of chats.
    expect(decide(self({ answerable: 0.9 }, { held: true, stranger: true }))).toEqual(HIS);
    expect(decide(self({ answerable: 0.59, verb: 'ask' }, { held: true, stranger: true }))).toEqual({ act: 'messages', about: 'fact', quiet: false, overheard: false });
  });

  it('spoken to, he always answers, also to say that he cannot: only beside a new message on the lens is a line that fits nothing left alone', () => {
    const HIS: Act = { act: 'world', quiet: false };
    expect(decide(self({}, { held: true }))).toEqual(HIS);
    expect(decide(self({ named: 0.9 }))).toEqual(HIS);
    expect(decide(self({ verb: 'none', answerable: 0.1 }, { held: true, person: true }))).toEqual(HIS);
    // A new message is up: a line that is no answer to it, and nothing else, is most likely not for him either.
    expect(decide(self({}, { held: true, shows: 'incoming', incoming: true }))).toEqual(DARK);
    expect(decide(self({ named: 0.9 }, { shows: 'incoming', incoming: true }))).toEqual(DARK);
    // A question he can answer is answered there too.
    expect(decide(self({ answerable: 0.9 }, { held: true, shows: 'incoming', incoming: true }))).toEqual(HIS);
  });

  it('his name alone wakes him, in the wearer\'s voice only, whatever else is going on', () => {
    expect(decide(self({}, { nameAlone: true }))).toEqual({ act: 'wake' });
    expect(decide(self({}, { nameAlone: true, hushed: true, busy: true }))).toEqual({ act: 'wake' });
    expect(decide(other({ named: 0.99 }, { nameAlone: true }))).toEqual(DARK);
    expect(decide(other({ named: 0.99 }, { nameAlone: true, held: true, shows: 'answer' }))).toEqual(DARK);
  });

  it('is spoken to by name only when the line says his name, however sure the judge is', () => {
    // Just after "Fidget, what did I miss?", the judge may read the wearer's next remark as said to him too.
    expect(decide(self({ named: 0.97 }, { saysName: false }))).toEqual(DARK);
    expect(decide(self({ named: 0.97, about: 'world' }, { saysName: false }))).toEqual(DARK);
    expect(decide(self({ named: 0.97, about: 'world' }))).toEqual({ act: 'world', quiet: false });
  });

  it('held or typed, a line that names someone the inbox does not have reaches the card that says so, with no verb it is sure of', () => {
    expect(decide(self({}, { held: true, stranger: true }))).toEqual({ act: 'messages', about: 'fact', quiet: false, overheard: false });
    expect(decide(self({}, { held: true }))).toEqual({ act: 'world', quiet: false });
    expect(decide(self({}, { stranger: true }))).toEqual(DARK);
  });

  it('is not hushed, rate limited or kept out of the way', () => {
    const s = self({ verb: 'ask', about: 'world' }, { held: true, hushed: true, busy: true });
    expect(decide(s)).toEqual({ act: 'world', quiet: false });
  });

  it('in another voice: his name, or a line marked held, is no wake and no request', () => {
    expect(decide(other({ named: 0.95, ...TELL }, { person: true }))).toEqual(DARK);
    expect(decide(other({ named: 0.95, verb: 'scratch', for_fidget: 0.95 }))).toEqual(DARK);
    expect(decide(other({ verb: 'ask', about: 'world' }, { held: true }))).toEqual(DARK);
    expect(decide(other({ named: 0.95, about: 'world', ...WORLD }))).toEqual(WORLD_WHISPER);
  });
});

describe('2. about the wearer\'s messages, in the wearer\'s voice', () => {
  it('in the wearer\'s voice: as today, in the full card, marked overheard', () => {
    expect(decide(self(ASK))).toEqual({ act: 'messages', about: 'fact', quiet: false, overheard: true });
    expect(decide(self({ ...ASK, about: 'inbox' }))).toEqual({ act: 'messages', about: 'inbox', quiet: false, overheard: true });
    expect(decide(self(TELL))).toEqual({ act: 'tell', overheard: true });
    expect(decide(self({ for_fidget: 0.95, verb: 'scratch' }))).toEqual({ act: 'command', command: 'scratch' });
    expect(decide(self({ for_fidget: 0.95, verb: 'off_record' }))).toEqual({ act: 'command', command: 'off_record' });
    expect(decide(self({ ...ASK, for_fidget: 0.5 }))).toEqual(DARK);
  });

  it('in another voice: no tell, no command, and no question about the inbox', () => {
    expect(decide(other(TELL, { person: true }))).toEqual(DARK);
    expect(decide(other({ for_fidget: 0.95, verb: 'scratch' }))).toEqual(DARK);
    expect(decide(other({ for_fidget: 0.95, verb: 'off_record' }))).toEqual(DARK);
    expect(decide(other({ ...ASK, about: 'inbox' }))).toEqual(DARK);
  });
});

describe('a line that names someone the inbox knows is first a question about their messages', () => {
  const MIA = { for_fidget: 0.74, person: 's_mia' };
  it('in the wearer\'s voice: a line for him that names someone, with no verb the judge is sure of, is a question in the card', () => {
    expect(decide(self(MIA, { person: true }))).toEqual({ act: 'messages', about: 'fact', quiet: false, overheard: true });
    expect(decide(self({ ...MIA, verb: 'ask', about: 'world', answerable: 0.9 }, { person: true }))).toEqual({ act: 'messages', about: 'fact', quiet: false, overheard: true });
    expect(decide(self({ ...MIA, about: 'summary' }, { person: true }))).toEqual({ act: 'messages', about: 'summary', quiet: false, overheard: true });
  });

  it('in another voice: a question the judge reads as one is a whisper, but a line with no verb stays dark ("Which one, the one at Leo\'s?")', () => {
    expect(decide(other({ ...MIA, verb: 'ask' }, { person: true }))).toEqual({ act: 'messages', about: 'fact', quiet: true, overheard: true });
    expect(decide(other(MIA, { person: true }))).toEqual(DARK);
    expect(decide(other({ ...MIA, verb: 'ask', about: 'world', answerable: 0.9 }, { person: true }))).toEqual({ act: 'messages', about: 'fact', quiet: true, overheard: true });
  });

  it('needs the judge to pick the person and to read the line as for him', () => {
    expect(decide(self({ for_fidget: 0.74 }, { person: true }))).toEqual(DARK);
    expect(decide(self({ ...MIA, for_fidget: 0.59 }, { person: true }))).toEqual(DARK);
    expect(decide(self({ ...MIA, verb: 'ask', about: 'world', for_fidget: 0.3, answerable: 0.9 }, { person: true }))).toEqual(WORLD_WHISPER);
    expect(decide(other({ for_fidget: 0.74, answerable: 0.9 }, { person: true }))).toEqual(WORLD_WHISPER);
  });

  it('a held line keeps the world when it names nobody, and a tell stays a tell', () => {
    expect(decide(self({ verb: 'ask', about: 'world' }, { held: true }))).toEqual({ act: 'world', quiet: false });
    expect(decide(self({ ...MIA, verb: 'ask', about: 'world' }, { held: true, person: true }))).toEqual({ act: 'messages', about: 'fact', quiet: false, overheard: false });
    expect(decide(self({ ...MIA, verb: 'tell' }, { person: true }))).toEqual({ act: 'tell', overheard: true });
  });
});

describe('a question about messages that names nobody', () => {
  const unsure = (p: number) => ({ choice: 'inbox', confidence: p, probabilities: { inbox: p, summary: 0.2, world: 0.2 } });
  it('is about the whole inbox when that is the judge\'s likeliest reading, even under the bar', () => {
    const s = self({ ...ASK, for_fidget: 0.9 });
    s.answers.about = unsure(0.55);
    expect(decide(s)).toEqual({ act: 'messages', about: 'inbox', quiet: false, overheard: true });
  });

  it('not when it names someone, and not in another voice', () => {
    const named = self({ ...ASK, person: 's_mia' }, { person: true });
    named.answers.about = unsure(0.55);
    expect(decide(named)).toEqual({ act: 'messages', about: 'fact', quiet: false, overheard: true });
    const theirs = other(ASK);
    theirs.answers.about = unsure(0.55);
    expect(decide(theirs)).toEqual({ act: 'messages', about: 'fact', quiet: true, overheard: true });
  });
});

describe('3. about the wearer\'s messages, in another voice', () => {
  it('in another voice: a question only, as a whisper', () => {
    expect(decide(other(ASK, { person: true }))).toEqual({ act: 'messages', about: 'fact', quiet: true, overheard: true });
    expect(decide(other({ ...ASK, about: 'summary' }))).toEqual({ act: 'messages', about: 'summary', quiet: true, overheard: true });
    expect(decide(other({ ...ASK, for_fidget: 0.5 }))).toEqual(DARK);
  });

  it('in the wearer\'s voice: the same line is a card, not a whisper', () => {
    expect(decide(self(ASK, { spokeAgoMs: 5_000 }))).toMatchObject({ act: 'messages', quiet: false });
  });
});

describe('4. about the world, with nobody spoken to', () => {
  it('in the wearer\'s voice: a whisper at the answerable bar or over, dark under it', () => {
    expect(decide(self({ answerable: 0.6 }))).toEqual(WORLD_WHISPER);
    expect(decide(self({ answerable: 0.59, about: 'world', for_fidget: 0.95, verb: 'ask' }))).toEqual(DARK);
  });

  it('in another voice: a whisper at the answerable bar or over, dark under it', () => {
    expect(decide(other({ answerable: 0.6 }))).toEqual(WORLD_WHISPER);
    expect(decide(other({ answerable: 0.59 }))).toEqual(DARK);
  });

  it('a request about the wearer\'s messages comes before the world', () => {
    expect(decide(self({ ...TELL, ...WORLD }))).toEqual({ act: 'tell', overheard: true });
    expect(decide(other({ ...ASK, ...WORLD }))).toMatchObject({ act: 'messages', quiet: true });
  });
});

describe('5. a follow-up, within 15 seconds of an answer', () => {
  it('in the wearer\'s voice: in the style of the answer before it', () => {
    expect(decide(self({ follows: 0.5 }, { follow: 'whisper' }))).toEqual({ act: 'follow', quiet: true, overheard: true });
    // Overheard after a card: a whisper once the card has gone; while it is still up, in the card, lighting nothing until the writer answers.
    expect(decide(self({ follows: 0.5 }, { follow: 'card' }))).toEqual({ act: 'follow', quiet: true, overheard: true });
    expect(decide(self({ follows: 0.5 }, { follow: 'card', shows: 'answer' }))).toEqual({ act: 'follow', quiet: false, overheard: true });
    expect(decide(self({ follows: 0.6, verb: 'ask', about: 'world' }, { follow: 'whisper', held: true }))).toEqual({ act: 'follow', quiet: false, overheard: false });
    expect(decide(self({ follows: 0.49 }, { follow: 'whisper' }))).toEqual(DARK);
    expect(decide(self({ follows: 0.95 }))).toEqual(DARK);   // no answer went out
  });

  it('in another voice: always a whisper, whatever the style of the answer before it, and kept out of the way as one', () => {
    expect(decide(other({ follows: 0.5 }, { follow: 'whisper' }))).toEqual({ act: 'follow', quiet: true, overheard: true });
    expect(decide(other({ follows: 0.5 }, { follow: 'card' }))).toEqual({ act: 'follow', quiet: true, overheard: true });
    expect(decide(other({ follows: 0.49 }, { follow: 'card' }))).toEqual(DARK);
    expect(decide(other({ follows: 0.9 }, { follow: 'card', hushed: true }))).toEqual(DARK);
  });

  it('in the wearer\'s voice: a question that follows on and names nobody is a follow-up before a question about messages', () => {
    // "What else did she write?" after "Who wrote Pride and Prejudice?": for him, but about nobody in the inbox.
    expect(decide(self({ ...ASK, follows: 0.9 }, { follow: 'whisper' }))).toEqual({ act: 'follow', quiet: true, overheard: true });
    expect(decide(self({ ...ASK, follows: 0.9, person: 's_mia' }, { follow: 'whisper', person: true }))).toMatchObject({ act: 'messages' });
    expect(decide(self({ ...ASK, about: 'inbox', follows: 0.9 }, { follow: 'whisper' }))).toMatchObject({ act: 'messages', about: 'inbox' });
  });

  it('a tell or a command in the wearer\'s voice is never taken for a follow-up', () => {
    expect(decide(self({ follows: 0.9, verb: 'tell' }, { follow: 'card', held: true, person: true }))).toEqual({ act: 'tell', overheard: false });
    expect(decide(self({ follows: 0.9, verb: 'scratch' }, { follow: 'card', held: true }))).toEqual({ act: 'command', command: 'scratch' });
  });
});

describe('6. another voice counts only in the wearer\'s conversation', () => {
  it('in another voice: only when the wearer spoke in the last 60 seconds or one of his answers is on the lens, and it is the same talk', () => {
    expect(decide(other(WORLD, { spokeAgoMs: 60_000 }))).toEqual(WORLD_WHISPER);
    expect(decide(other(WORLD, { spokeAgoMs: 60_001 }))).toEqual(DARK);
    expect(decide(other(WORLD, { spokeAgoMs: null }))).toEqual(DARK);
    expect(decide(other(WORLD, { spokeAgoMs: null, shows: 'answer' }))).toEqual(WORLD_WHISPER);
    expect(decide(other(WORLD, { spokeAgoMs: null, shows: 'incoming' }))).toEqual(DARK);
    expect(decide(other({ ...WORLD, same_talk: 0.59 }))).toEqual(DARK);
    expect(decide(other({ ...WORLD, same_talk: 0.6 }))).toEqual(WORLD_WHISPER);
    const noScore = other(WORLD);
    delete noScore.answers.same_talk;
    expect(decide(noScore)).toEqual(DARK);
    expect(decide(other({ ...ASK, same_talk: 0.2 }))).toEqual(DARK);
    expect(decide(other({ follows: 0.9, same_talk: 0.2 }, { follow: 'card' }))).toEqual(DARK);
  });

  it('in the wearer\'s voice: needs neither', () => {
    expect(decide(self({ ...WORLD, same_talk: 0.1 }, { spokeAgoMs: null }))).toEqual(WORLD_WHISPER);
  });

  it('near: the wearer spoke in the last 60 seconds, or one of his answers is on the lens', () => {
    expect(near(60_000, 'nothing')).toBe(true);
    expect(near(60_001, 'nothing')).toBe(false);
    expect(near(null, 'nothing')).toBe(false);
    expect(near(null, 'answer')).toBe(true);
    expect(near(null, 'incoming')).toBe(false);
    expect(near(null, 'draft')).toBe(false);
  });
});

describe('7. never in the way', () => {
  it('in the wearer\'s voice: no whisper while busy; a card is not held back (the three seconds between whispers are the session\'s)', () => {
    expect(decide(self(WORLD, { busy: true }))).toEqual(DARK);
    expect(decide(self({ follows: 0.9 }, { follow: 'whisper', busy: true }))).toEqual(DARK);
    expect(decide(self(ASK, { busy: true }))).toMatchObject({ act: 'messages', quiet: false });
  });

  it('in another voice: nothing at all while busy, a follow-up in the card too', () => {
    expect(decide(other(WORLD, { busy: true }))).toEqual(DARK);
    expect(decide(other(ASK, { busy: true }))).toEqual(DARK);
    expect(decide(other({ follows: 0.9 }, { follow: 'card', busy: true }))).toEqual(DARK);
  });
});

describe('8. hushed', () => {
  it('in the wearer\'s voice: no whisper, and everything else works', () => {
    expect(decide(self(WORLD, { hushed: true }))).toEqual(DARK);
    expect(decide(self({ follows: 0.9 }, { follow: 'whisper', hushed: true }))).toEqual(DARK);
    expect(decide(self(ASK, { hushed: true }))).toMatchObject({ act: 'messages', quiet: false });
    expect(decide(self({ follows: 0.9 }, { follow: 'card', shows: 'answer', hushed: true }))).toEqual({ act: 'follow', quiet: false, overheard: true });
  });

  it('in another voice: no whisper', () => {
    expect(decide(other(WORLD, { hushed: true }))).toEqual(DARK);
    expect(decide(other(ASK, { hushed: true }))).toEqual(DARK);
    expect(decide(other({ follows: 0.9 }, { follow: 'whisper', hushed: true }))).toEqual(DARK);
  });
});

describe('what another voice may do', () => {
  it('whatever the judge says of it, at most an answer', () => {
    const verbs: Verb[] = ['ask', 'tell', 'scratch', 'off_record', 'none'];
    const abouts: About[] = ['fact', 'summary', 'inbox', 'world', 'promises'];
    for (const verb of verbs) {
      for (const about of abouts) {
        for (const high of [0.1, 0.99]) {
          for (const over of [{}, { held: true }, { nameAlone: true }, { person: true }, { follow: 'card' as const }, { follow: 'whisper' as const }, { shows: 'draft' as const }, { shows: 'incoming' as const }]) {
            const act = decide(other({ verb, about, for_fidget: high, named: high, answerable: high, follows: high, pledge: high }, over));
            expect(['dark', 'world', 'messages', 'follow', 'pledge']).toContain(act.act);
            if (act.act === 'messages') expect(act).toMatchObject({ quiet: true, overheard: true });
            if (act.act === 'messages') expect(act.about).not.toBe('promises');
            if (act.act === 'world' || act.act === 'follow' || act.act === 'pledge') expect(act.quiet).toBe(true);
          }
        }
      }
    }
  });
});

describe('an answer to the new message on the lens', () => {
  const up = { incoming: true, saysName: false };
  it('is a message to its writer, overheard or spoken, with no name and no tell', () => {
    expect(decide(self({ replies: 0.9 }, up))).toEqual({ act: 'tell', overheard: true, reply: true });
    expect(decide(self({ replies: 0.9 }, { ...up, held: true }))).toEqual({ act: 'tell', overheard: false, reply: true });
  });

  it('leaves a remark dark, and a tell that names someone a tell', () => {
    expect(decide(self({ replies: 0.2 }, up))).toEqual(DARK);
    expect(decide(self({ ...TELL, replies: 0.9 }, { ...up, person: true }))).toEqual({ act: 'tell', overheard: true });
    expect(decide(self({ for_fidget: 0.95, verb: 'scratch', replies: 0.9 }, up))).toEqual({ act: 'command', command: 'scratch' });
  });

  it('counts only with the card up, and never for another voice', () => {
    expect(decide(self({ replies: 0.9 }))).toEqual(DARK);
    expect(decide(other({ replies: 0.9 }, up))).toEqual(DARK);
  });
});

describe('a change to the draft on the lens', () => {
  const up = { drafting: true, shows: 'draft' as const, busy: true, saysName: false };
  it('rewrites the draft, overheard or spoken, when the wearer changes it', () => {
    expect(decide(self({ edits: 0.9 }, up))).toEqual({ act: 'tell', overheard: true, edit: true });
    expect(decide(self({ edits: 0.9 }, { ...up, held: true }))).toEqual({ act: 'tell', overheard: false, edit: true });
  });

  it('leaves a line that changes nothing alone, and lets a cancel and a tell to someone else come first', () => {
    expect(decide(self({ edits: 0.3 }, up))).toEqual(DARK);
    // Measured: a whole cancel ("Cancel that.", "Never mind, don't send it.") scores edits 0.1 to 0.3, a tell to someone else under 0.1.
    expect(decide(self({ for_fidget: 0.95, verb: 'scratch', edits: 0.3 }, up))).toEqual({ act: 'command', command: 'scratch' });
    expect(decide(self({ ...TELL, edits: 0.05, new_message: 0.9 }, { ...up, person: true }))).toEqual({ act: 'tell', overheard: true });
  });

  it('is a change, not a new message nor a cancel, when the judge also reads it as a tell or a scratch', () => {
    // "Make it twenty minutes." scores edits 0.9 with verb tell 0.85: as a new message it would be sent as the line itself.
    for (const over of [{}, { person: true }, { held: true }]) {
      const overheard = !('held' in over);
      expect(decide(self({ ...TELL, edits: 0.9 }, { ...up, ...over }))).toEqual({ act: 'tell', overheard, edit: true });
      // "Remove the charger." scores edits 0.88 with verb scratch 0.7: it takes out a part, it does not scratch the draft.
      expect(decide(self({ for_fidget: 0.72, verb: 'scratch', edits: 0.88 }, { ...up, ...over }))).toEqual({ act: 'tell', overheard, edit: true });
    }
  });

  it('counts only while a draft waits, and never for another voice', () => {
    expect(decide(self({ edits: 0.9 }))).toEqual(DARK);
    expect(decide(other({ edits: 0.9 }, up))).toEqual(DARK);
  });
});

describe('a draft sent or dropped by voice: what the two models decided', () => {
  // screened: the line was read for what it does with the draft that waits; followup: what confirm said, when it was asked.
  const up = { drafting: true, sendable: true, shows: 'draft' as const, busy: true, saysName: false };
  const SENDIT: Act = { act: 'sendit' };
  const SCRATCH: Act = { act: 'command', command: 'scratch' };

  it('Send. starts the send of the draft that waits, overheard, held or by name, before a change, a new message or a scratch', () => {
    for (const over of [{}, { held: true }, { saysName: true }, { person: true }]) {
      expect(decide(self({ ...TELL, named: 0.97 }, { ...up, ...over, followup: 'send' }))).toEqual(SENDIT);
      expect(decide(self({ edits: 0.9 }, { ...up, ...over, followup: 'send' }))).toEqual(SENDIT);
      expect(decide(self({ for_fidget: 0.95, verb: 'scratch' }, { ...up, ...over, followup: 'send' }))).toEqual(SENDIT);
    }
  });

  it('Drop. drops it, as a scratch does, whatever the judge read the line as', () => {
    for (const over of [{}, { held: true }, { person: true }]) {
      expect(decide(self({ ...TELL }, { ...up, ...over, followup: 'drop' }))).toEqual(SCRATCH);
      expect(decide(self({ edits: 0.9 }, { ...up, ...over, followup: 'drop' }))).toEqual(SCRATCH);
    }
  });

  it('no score of the judge sends or drops on its own: only what confirm said does', () => {
    expect(decide(self({ ...TELL, sends: 0.99 }, up))).not.toEqual(SENDIT);
    expect(decide(self({ for_fidget: 0.99, verb: 'scratch' }, up))).not.toEqual(SCRATCH);
    expect(decide(self({ for_fidget: 0.99, verb: 'scratch', named: 0.99 }, { ...up, held: true }))).not.toEqual(SCRATCH);
  });

  it('Leave. neither sends nor drops: the line goes on as any other, and may still change the draft or be a new message', () => {
    const left = { ...up, followup: 'leave' as const };
    expect(decide(self({ for_fidget: 0.99, verb: 'scratch' }, left))).toEqual(DARK);
    expect(decide(self({ for_fidget: 0.99, verb: 'scratch', named: 0.99 }, { ...left, held: true }))).toEqual({ act: 'world', quiet: false });
    expect(decide(self({ edits: 0.9 }, left))).toEqual({ act: 'tell', overheard: true, edit: true });
    expect(decide(self({ ...TELL }, { ...left, held: true, person: true }))).toEqual({ act: 'tell', overheard: false });
    expect(decide(self({ for_fidget: 0.99, verb: 'off_record' }, left))).toEqual({ act: 'command', command: 'off_record' });
  });

  it('sending by voice off: Send. is nothing, and only Drop. drops; a draft not read so (on its way, rewritten) drops on a scratch, as before', () => {
    const off = { ...up, sendable: false };
    expect(decide(self({ ...TELL }, { ...off, followup: 'send' }))).not.toEqual(SENDIT);
    expect(decide(self({ ...TELL }, { ...off, followup: 'drop' }))).toEqual(SCRATCH);
    expect(decide(self({ for_fidget: 0.99, verb: 'scratch' }, off))).not.toEqual(SCRATCH);
    expect(decide(self({ ...TELL }, { ...up, sendable: undefined, followup: 'send' }))).not.toEqual(SENDIT);
    expect(decide(self({ for_fidget: 0.3, verb: 'scratch' }, { ...up, sendable: undefined }))).toEqual(SCRATCH);
  });

  it('never for another voice, whatever is said', () => {
    for (const followup of ['send', 'drop'] as const) {
      expect(decide(other({ ...TELL, named: 0.99 }, { ...up, followup }))).toEqual(DARK);
      const act = decide(other({ ...TELL, named: 0.99 }, { ...up, busy: false, followup }));
      expect(act).not.toEqual(SENDIT);
      expect(act).not.toEqual(SCRATCH);
    }
  });
});

describe('follow-ups that know what they do not know', () => {
  const up = { drafting: true, sendable: true, shows: 'draft' as const, busy: true, saysName: false };
  const UNSURE: Act = { act: 'unsure' };

  it('Ask. is unsure: the lens asks, whatever else the judge read, held, by name or overheard', () => {
    for (const over of [{}, { held: true }, { saysName: true }, { person: true }]) {
      expect(decide(self({ ...TELL, named: 0.97 }, { ...up, ...over, followup: 'ask' }))).toEqual(UNSURE);
      expect(decide(self({ edits: 0.9 }, { ...up, ...over, followup: 'ask' }))).toEqual(UNSURE);
      expect(decide(self({ for_fidget: 0.95, verb: 'scratch' }, { ...up, ...over, followup: 'ask' }))).toEqual(UNSURE);
    }
    // with sending by voice off, the lens still asks: a tap still sends
    expect(decide(self({ ...TELL }, { ...up, sendable: false, followup: 'ask' }))).toEqual(UNSURE);
  });

  it('a question about the draft that waits itself leaves it be and lights nothing, overheard, held or by name', () => {
    for (const over of [{}, { held: true }, { saysName: true, }]) {
      expect(decide(self({ for_fidget: 0.9, verb: 'ask', about_draft: 0.9, named: 0.97 }, { ...up, ...over, followup: 'leave' }))).toEqual(DARK);
      expect(decide(self({ for_fidget: 0.9, verb: 'ask', about_draft: 0.9, named: 0.97, person: 's_mia' }, { ...up, ...over, person: true }))).toEqual(DARK);
    }
  });

  it('a change is never a question about the draft, and a question about someone\'s messages is still one', () => {
    expect(decide(self({ for_fidget: 0.9, about_draft: 0.9, edits: 0.9 }, { ...up, followup: 'leave' }))).toEqual({ act: 'tell', overheard: true, edit: true });
    expect(decide(self({ for_fidget: 0.9, verb: 'ask', about: 'fact', person: 's_mia' }, { ...up, person: true }))).toEqual({ act: 'messages', about: 'fact', quiet: false, overheard: true });
  });

  it('the draft option counts only while a draft waits, in the wearer\'s voice', () => {
    expect(decide(self({ for_fidget: 0.9, verb: 'ask', about_draft: 0.9, named: 0.97 }, { held: true }))).toEqual({ act: 'messages', about: 'fact', quiet: false, overheard: false });
    expect(decide(other({ for_fidget: 0.9, verb: 'ask', about_draft: 0.9 }, { ...up, busy: false }))).not.toEqual(DARK);
  });

  it('while his suggestion for a new message waits, the wearer\'s own answer is a message to its writer, never a change', () => {
    const arrived = { ...up, arrival: true };
    expect(decide(self({ own_reply: 0.9, edits: 0.9 }, { ...arrived, followup: 'leave' }))).toEqual({ act: 'tell', overheard: true, reply: true });
    expect(decide(self({ own_reply: 0.9, edits: 0.9, named: 0.97 }, { ...arrived, saysName: true }))).toEqual({ act: 'tell', overheard: false, reply: true });
    expect(decide(self({ own_reply: 0.2, edits: 0.9 }, arrived))).toEqual({ act: 'tell', overheard: true, edit: true });
    // a send or a drop still comes first, and the reading counts only for his suggestion, in the wearer's voice
    expect(decide(self({ own_reply: 0.9 }, { ...arrived, followup: 'send' }))).toEqual({ act: 'sendit' });
    expect(decide(self({ own_reply: 0.9 }, up))).toEqual(DARK);
    expect(decide(other({ own_reply: 0.9 }, { ...arrived, busy: false }))).not.toMatchObject({ act: 'tell' });
  });
});

describe('a remark beside a draft', () => {
  const up = { drafting: true, shows: 'draft' as const, busy: true, saysName: false };
  it('overheard, a message to write is a new message beside a waiting draft only when the judge reads it as one more message', () => {
    // Measured on the tuning half: "He said just send it." and "She said she would send them." were read as a tell (for_fidget
    // 0.75 to 0.77) to the person on the lens, and written back as the message in place of the draft.
    expect(decide(self({ ...TELL, person: 's_jonas', new_message: 0.2 }, { ...up, person: true }))).toEqual(DARK);
    expect(decide(self({ ...TELL, new_message: 0.2 }, up))).toEqual(DARK);
    expect(decide(self(TELL, up))).toEqual(DARK);   // not read at all: no new message
  });

  it('no name in the line decides it: the judge\'s reading does, at its bar', () => {
    // A line that names someone is no new message when the judge says so ("Mia always tells me to keep it short."), and one that
    // names nobody is one when the judge reads it so.
    expect(decide(self({ ...TELL, person: 's_mia', new_message: NEW_MESSAGE_BAR - 0.01 }, { ...up, person: true }))).toEqual(DARK);
    expect(decide(self({ ...TELL, new_message: NEW_MESSAGE_BAR }, up))).toEqual({ act: 'tell', overheard: true });
  });

  it('one the judge reads as new, one spoken to him, or one with no draft waiting, is written as before', () => {
    expect(decide(self({ ...TELL, new_message: 0.9 }, { ...up, person: true }))).toEqual({ act: 'tell', overheard: true });
    expect(decide(self({ ...TELL, new_message: 0.2 }, { ...up, person: true, held: true }))).toEqual({ act: 'tell', overheard: false });
    expect(decide(self(TELL, { person: true }))).toEqual({ act: 'tell', overheard: true });
  });
});

describe('a draft dropped by voice', () => {
  const up = { drafting: true, shows: 'draft' as const, busy: true, saysName: false };
  it('drops the draft that waits when the wearer takes it back, even when the judge is not sure the line was for him', () => {
    // Measured: "Never mind." scores verb scratch 0.99 with for_fidget 0.38 to 0.43, "Drop it." 0.88 with 0.50 to 0.56.
    expect(decide(self({ for_fidget: 0.4, verb: 'scratch' }, up))).toEqual({ act: 'command', command: 'scratch' });
    expect(decide(self({ for_fidget: 0.4, verb: 'scratch', edits: 0.2 }, up))).toEqual({ act: 'command', command: 'scratch' });
  });

  it('needs a draft that waits and the wearer\'s voice', () => {
    expect(decide(self({ for_fidget: 0.4, verb: 'scratch' }))).toEqual(DARK);
    expect(decide(other({ for_fidget: 0.4, verb: 'scratch' }, up))).toEqual(DARK);
    expect(decide(other({ for_fidget: 0.97, verb: 'scratch' }, { ...up, busy: false }))).not.toEqual({ act: 'command', command: 'scratch' });
  });
});

describe('promises', () => {
  const PLEDGE = { pledge: 0.9 };
  const KEEP: Act = { act: 'pledge', quiet: true };
  const TIED: Act = { act: 'pledge', quiet: true, tie: true };

  it('spoken to him, held, typed or by name, a promise at the bar is his card', () => {
    expect(decide(self(PLEDGE, { held: true }))).toEqual({ act: 'pledge', quiet: false });
    expect(decide(self({ ...PLEDGE, named: 0.9 }))).toEqual({ act: 'pledge', quiet: false });
    expect(decide(self({ ...PLEDGE, named: 0.9, about: 'world', answerable: 0.9 }))).toEqual({ act: 'pledge', quiet: false });
    expect(decide(self({ pledge: 0.69 }, { held: true }))).toEqual({ act: 'world', quiet: false });
    // A message to write, or a command, comes first: the promise in a sent message is read after the send.
    expect(decide(self({ ...PLEDGE, verb: 'tell' }, { held: true, person: true }))).toEqual({ act: 'tell', overheard: false });
    expect(decide(self({ ...PLEDGE, verb: 'scratch' }, { held: true }))).toEqual({ act: 'command', command: 'scratch' });
    // Spoken to him, nothing keeps it out of the way.
    expect(decide(self(PLEDGE, { held: true, busy: true, hushed: true }))).toEqual({ act: 'pledge', quiet: false });
  });

  it('overheard in the wearer\'s voice: after messages and a follow-up, before the world', () => {
    expect(decide(self(PLEDGE))).toEqual(KEEP);
    expect(decide(self({ ...PLEDGE, ...WORLD }))).toEqual(KEEP);
    expect(decide(self({ ...PLEDGE, ...ASK }))).toMatchObject({ act: 'messages' });
    expect(decide(self({ ...PLEDGE, ...TELL }, { person: true }))).toEqual({ act: 'tell', overheard: true });
    // A message to write with nobody named can only be a promise ("Sure, I'll send them tonight.").
    expect(decide(self({ ...PLEDGE, ...TELL }))).toEqual(KEEP);
    expect(decide(self(TELL))).toEqual({ act: 'tell', overheard: true });
    expect(decide(self({ pledge: 0.69 }))).toEqual(DARK);
    expect(decide(self({ pledge: 0.7 }))).toEqual(KEEP);
    expect(decide(self({ ...PLEDGE, follows: 0.9 }, { follow: 'whisper' }))).toEqual({ act: 'follow', quiet: true, overheard: true });
    expect(decide(self({ pledge: 0.69, ...WORLD }))).toEqual(WORLD_WHISPER);
  });

  it('never takes a line that answers a message on the lens', () => {
    expect(decide(self(PLEDGE, { shows: 'incoming' }))).toEqual(DARK);
    expect(decide(self(PLEDGE, { shows: 'incoming', held: true }))).toEqual(DARK);
    expect(decide(self({ ...PLEDGE, named: 0.9 }, { shows: 'incoming' }))).toEqual(DARK);
  });

  it('gives way to an answer to the new message on the lens: that is a message to its writer, and its promise is read once it is sent', () => {
    const up = { incoming: true, shows: 'incoming' as const, saysName: false };
    expect(decide(self({ ...PLEDGE, replies: 0.9 }, up))).toEqual({ act: 'tell', overheard: true, reply: true });
    expect(decide(self({ ...PLEDGE, replies: 0.9 }, { ...up, held: true }))).toEqual({ act: 'tell', overheard: false, reply: true });
    expect(decide(self({ ...PLEDGE, replies: 0.2 }, up))).toEqual(DARK);
  });

  it('is dropped while something of the wearer\'s is going on, but not hushed: it is kept, not answered', () => {
    expect(decide(self(PLEDGE, { busy: true }))).toEqual(DARK);
    expect(decide(self(PLEDGE, { hushed: true }))).toEqual(KEEP);
    expect(decide(other(PLEDGE, { busy: true }))).toEqual(DARK);
    expect(decide(other(PLEDGE, { hushed: true }))).toEqual(KEEP);
  });

  it('in another voice: only inside the wearer\'s conversation, and before a question about messages', () => {
    expect(decide(other(PLEDGE))).toEqual(KEEP);
    expect(decide(other({ ...PLEDGE, ...WORLD }))).toEqual(KEEP);
    expect(decide(other(PLEDGE, { shows: 'incoming' }))).toEqual(KEEP);
    expect(decide(other({ ...PLEDGE, same_talk: 0.79, ...WORLD }))).toEqual(TIED);
    expect(decide(other(PLEDGE, { spokeAgoMs: null }))).toEqual(DARK);
    expect(decide(other(PLEDGE, { spokeAgoMs: null }))).toEqual(DARK);
    // A friend's "Yes, I'll drop it round tomorrow." after the wearer's "Did you get my parcel by mistake?": the judge is sure of the
    // promise (0.97) and in a quarter of its plays reads the line as a question about the wearer's messages too (for him 0.6 to 0.63,
    // asks 0.6 to 0.69). Read as that question first, it found nothing and the promise was lost. A promise the judge is sure of
    // goes to its writer first; one that only tells of a promise in a question is skipped there, and then it is the question.
    expect(decide(other({ ...PLEDGE, ...ASK }))).toEqual(KEEP);
    expect(decide(other({ ...PLEDGE, ...ASK, same_talk: 0.79 }))).toEqual(TIED);
    expect(decide(other({ ...PLEDGE, for_fidget: 0.61, verb: 'ask' }, { person: true }))).toEqual(KEEP);
    expect(decide(other({ ...PLEDGE, ...ASK }, { noPromise: true }))).toMatchObject({ act: 'messages', quiet: true });   // its writer said Skip.
    expect(decide(other({ ...ASK, pledge: 0.69 }))).toMatchObject({ act: 'messages', quiet: true });                    // under the promise's bar: a question
    // A follow-up to his own answer still comes first, as a whisper.
    expect(decide(other({ ...PLEDGE, follows: 0.9 }, { follow: 'whisper', shows: 'answer' }))).toMatchObject({ act: 'follow', quiet: true });
    expect(decide(other(PLEDGE, { held: true }))).toEqual(KEEP);
  });

  it('in another voice, under same_talk\'s own bar: only a promise, down to its own bar, and the writer says whether it was said to the wearer', () => {
    // A friend's "Thanks for lending me the charger, I will bring it back on Friday." after the wearer's "Nice weather today." (0.57 to 0.61).
    expect(decide(other({ ...PLEDGE, same_talk: 0.59 }))).toEqual(TIED);
    expect(decide(other({ ...PLEDGE, same_talk: 0.5 }))).toEqual(TIED);
    expect(decide(other({ ...PLEDGE, same_talk: 0.59, ...WORLD }))).toEqual(TIED);
    expect(decide(other({ ...PLEDGE, same_talk: 0.59, ...ASK }))).toEqual(TIED);
    // A stranger's "I'll pick you up from the station at seven." (0.39 to 0.46), a television (0.2 or under).
    expect(decide(other({ ...PLEDGE, same_talk: 0.49 }))).toEqual(DARK);
    expect(decide(other({ ...PLEDGE, same_talk: 0.49, ...WORLD }))).toEqual(DARK);
    // Nothing but a promise passes under same_talk's own bar.
    expect(decide(other({ same_talk: 0.59, ...WORLD }))).toEqual(DARK);
    expect(decide(other({ same_talk: 0.59, ...ASK }))).toEqual(DARK);
    expect(decide(other({ pledge: 0.69, same_talk: 0.59, ...WORLD }))).toEqual(DARK);
    expect(decide(other({ same_talk: 0.59, follows: 0.9 }, { follow: 'whisper' }))).toEqual(DARK);
    // Outside the wearer's conversation, or while something of the wearer's is going on: dark, however sure.
    expect(decide(other({ ...PLEDGE, same_talk: 0.59 }, { spokeAgoMs: 61_000 }))).toEqual(DARK);
    expect(decide(other({ ...PLEDGE, same_talk: 0.59 }, { busy: true }))).toEqual(DARK);
    expect(decide(other({ ...PLEDGE, same_talk: 0.59 }, { hushed: true }))).toEqual(TIED);
  });

  it('in another voice under same_talk 0.8: kept only when its writer finds it tied to the talk; at 0.8 and over, as before', () => {
    // A stranger's "I'll lend you my notes tomorrow." (0.71) says "you" as a friend's would; a friend's tied promise scores 0.83 to 0.94.
    expect(decide(other({ ...PLEDGE, same_talk: 0.79 }))).toEqual(TIED);
    expect(decide(other({ ...PLEDGE, same_talk: 0.79, ...WORLD }))).toEqual(TIED);
    expect(decide(other({ ...PLEDGE, same_talk: 0.8 }))).toEqual(KEEP);
    expect(decide(other(PLEDGE))).toEqual(KEEP);
    // The wearer's own promise never needs the tie.
    expect(decide(self(PLEDGE))).toEqual(KEEP);
    expect(decide(self({ ...PLEDGE, same_talk: 0.3 }))).toEqual(KEEP);
  });

  it('a question about promises: spoken to him always, overheard only when the judge reads it as for him', () => {
    const asked = { act: 'messages', about: 'promises', quiet: false };
    expect(decide(self({ about: 'promises' }, { held: true }))).toEqual({ ...asked, overheard: false });
    expect(decide(self({ about: 'promises', named: 0.9 }))).toEqual({ ...asked, overheard: false });
    expect(decide(self({ ...ASK, about: 'promises' }))).toEqual({ ...asked, overheard: true });
    expect(decide(self({ about: 'promises', verb: 'ask' }))).toEqual(DARK);
    expect(decide(other({ ...ASK, about: 'promises' }))).toEqual(DARK);
  });
});
