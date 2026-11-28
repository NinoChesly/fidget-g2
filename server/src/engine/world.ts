// When a line is acted on, and how: the one place this is decided, from the judge's answers and the facts the code knows.
// What another voice may do is enforced here and nowhere else: at most, it leads to an answer.
// Who is speaking is a fact the code holds; it is never handed to the model as truth.

import type { Does } from '@fidget/shared';
import { choice, noul } from '../jev/client';
import { BAR, NEW_MESSAGE_BAR, aboutOf, type Shows, type Verb } from '../jev/questions';
import type { Voice } from './talk';

export const FOLLOW_MS = 15_000;       // for this long after an answer went out, a line may follow on from it
export const HUSH_MS = 5 * 60_000;     // no whispers for this long after a hush
const SPOKE_MS = 60_000;               // another voice counts while the wearer said something this recently
export const WHISPER_GAP_MS = 3_000;   // at most one whisper starts in this time
// From this for_fidget up to its bar, a line of the wearer's that the judge reads as a question about their messages goes to its
// writer, which may reply Skip. Of the tuning half's lines he should leave alone that scored in this band, the judge read none so.
export const UNDER_BAR = 0.4;

/** The judge's answers for a line, and what the code knows around it. */
export interface Signals {
  answers: Record<string, unknown>;
  voice: Voice;
  held: boolean;                       // held or typed
  nameAlone: boolean;                  // the line is only his name, and the judge is not asked
  saysName: boolean;                   // the line says his name: only then can it be spoken to him by name
  person: boolean;                     // the line names someone the inbox has, or the judge picked one
  stranger: boolean;                   // the judge read the line as naming someone the inbox does not have, and nobody was picked
  // the judge's likeliest pick for whom the line means, under its bar too, is the person on the lens, and it did not read the line
  // as meaning anyone else (no when left out)
  lensFirst?: boolean;
  shows: Shows;                        // what is on the lens; a whisper is an answer
  spokeAgoMs: number | null;           // since the wearer last said something; null when nothing of theirs is in the talk
  hushed: boolean;
  busy: boolean;                       // a line of the wearer's is being worked on, a draft waits or a send is out
  // The same for a promise, which is kept with no card: his own suggestion for a new message, written or waiting, does not count
  // (busy when left out).
  pledgeBusy?: boolean;
  follow: 'card' | 'whisper' | null;   // the style of an answer that went out in the last 15 seconds
  incoming: boolean;                   // a new message is on the lens, and the line is in the wearer's voice: the judge was asked whether it answers it
  drafting: boolean;                   // a draft waits, and the line is in the wearer's voice: the judge was asked whether it changes it
  // a draft waits, written whole and not on its way, and the line is in the wearer's voice: it was read for what it does with
  // that draft (the judge screened it, and confirm decided when the screen passed). false: it may be dropped but not sent (sending
  // by voice is off); left out: it was not read so
  sendable?: boolean;
  // what confirm said of the line, when it was asked; ask: it may mean either; change: it changes what the draft says; redirect: the
  // same message is for someone else
  followup?: 'send' | 'drop' | 'ask' | 'change' | 'redirect' | 'leave';
  arrival?: boolean;                   // the draft that waits is his suggestion for a new message: the judge was asked whether the line is the wearer's own answer to it
  // the promise writer read no promise in the line, which was spoken to him: it is read on as whatever else the judge read (no when left out)
  noPromise?: boolean;
}

/**
 * What a line becomes. quiet: a whisper. overheard: nobody spoke to him, so a line with no person to look in ends dark,
 * and a follow-up or a message lights nothing until its writer has begun (it may skip a line that asks nothing of him).
 */
export type Act =
  | { act: 'dark' }
  | { act: 'wake' }
  | { act: 'command'; command: 'scratch' | 'off_record' }
  | { act: 'sendit' }                  // the wearer said to send the draft that waits: the lens starts its window, as after a tap
  | { act: 'unsure' }                  // the wearer said something about the draft that waits that may mean send or drop: the lens asks
  // reply: the answer to the new message on the lens, for its writer; edit: a change to the draft that waits; redirect: the draft that
  // waits, as a new draft to the person the judge picked
  | { act: 'tell'; overheard: boolean; reply?: true; edit?: true; redirect?: true }
  // skip: a line just under the judge's bar, whose writer may reply Skip.: nothing lights until it has words
  | { act: 'messages'; about: 'fact' | 'summary' | 'inbox' | 'promises'; quiet: boolean; overheard: boolean; skip?: true }
  | { act: 'world'; quiet: boolean }
  | { act: 'follow'; quiet: boolean; overheard: boolean }
  // A promise to keep; quiet: nobody spoke to him. It never writes, changes or sends a message. tie: another voice's line the judge is
  // less sure of, kept only when its writer finds it tied to the talk.
  | { act: 'pledge'; quiet: boolean; tie?: true };

const DARK: Act = { act: 'dark' };

/**
 * What only the wearer may cause, named for the lens; null for what anyone may cause. tellsBefore: the answer before asked the wearer
 * what to tell someone, so the words that follow it are the message. A question, a whisper, a promise and his name alone are anyone's,
 * and so is `unsure`, where the lens asks and only a tap acts.
 */
export function wearerOnly(act: Act, tellsBefore: boolean): Does | null {
  switch (act.act) {
    case 'tell': return act.edit === true || act.redirect === true ? 'change' : 'write';
    case 'sendit': return 'send';
    case 'command': return act.command === 'scratch' ? 'drop' : 'stop';
    case 'follow': return tellsBefore ? 'write' : null;
    default: return null;
  }
}
const VERBS: readonly Verb[] = ['ask', 'tell', 'scratch', 'off_record', 'none'];

/** 6: whether a line in another voice may be in the wearer's conversation at all: he spoke in the last 60 seconds, or one of his answers is on the lens. */
export function near(spokeAgoMs: number | null, shows: Shows): boolean {
  return (spokeAgoMs !== null && spokeAgoMs <= SPOKE_MS) || shows === 'answer';
}

function at(answer: unknown, bar: number): boolean {
  return (noul(answer) ?? 0) >= bar;
}

function verbOf(answer: unknown): Verb {
  const said = choice(answer);
  return said && said.p >= BAR.pick && VERBS.includes(said.choice as Verb) ? (said.choice as Verb) : 'none';
}

/**
 * Whether the judge reads the line as meaning a person the inbox has: its probabilities for the people offered come to the bar
 * together. A reading split between namesakes ("Sophia", with Sophia Lind and Sofia Marin both offered) is as sure that the line
 * means one of them as their sum, so they never cancel each other out.
 */
function someone(answer: unknown): boolean {
  if (choice(answer) === null) return false;
  let offered = 0;
  for (const [key, p] of Object.entries((answer as { probabilities: Record<string, unknown> }).probabilities)) {
    if (key !== 'none' && typeof p === 'number' && p >= 0 && p <= 1) offered += p;
  }
  return offered >= BAR.pick;
}

export function decide(s: Signals): Act {
  const a = s.answers;
  const forFidget = at(a.for_fidget, BAR.judge);
  const spoken = s.voice === 'self' && (s.held || (s.saysName && at(a.named, BAR.judge)));
  // A line for him that names someone the inbox has is first a question about their messages: it is not about the world
  // ("Where's Leo's cafe?"), and in the wearer's voice, with no verb the judge is sure of, it is a question. Another voice's
  // line needs the judge's ask: a friend's "Which one, the one at Leo's?" is said to the wearer.
  const aboutSomeone = s.person && someone(a.person) && (forFidget || spoken);
  // While the line was read for what it does with the draft that waits, only confirm sends or drops it: the judge's scratch is
  // no drop on its own ("Nah, leave it." said to a friend reads as a scratch too).
  const screened = s.voice === 'self' && s.sendable !== undefined;
  const heard = verbOf(a.verb);
  const said = screened && heard === 'scratch' ? 'none' : heard;
  const verb: Verb = said === 'none' && aboutSomeone && forFidget && s.voice === 'self' ? 'ask' : said;
  const read = aboutOf(a.about);
  // With nobody named, the wearer's question about his messages can only be about the whole inbox: the judge's likeliest
  // reading counts even under the bar ("What have I missed?" just after a friend spoke).
  const inbox = s.voice === 'self' && !s.person && read === 'fact' && choice(a.about)?.choice === 'inbox';
  const about = inbox ? 'inbox' : read === 'world' && aboutSomeone ? 'fact' : read;
  const follows = s.follow !== null && at(a.follows, BAR.follows);
  const answerable = at(a.answerable, BAR.answerable);
  // While a new message is on the lens, a line of the wearer's that answers it is a message to its writer, with no name
  // and no "tell her" needed ("On my way, see you in ten!"). Only the wearer's voice is ever asked this.
  const reply = s.voice === 'self' && s.incoming && at(a.replies, BAR.replies);
  // While a draft waits, a line of the wearer's that changes it ("Make it Thursday instead.") writes it again. Only the
  // wearer's voice is ever asked this. It comes before what the judge reads as a message to write or a scratch: "Make it
  // twenty minutes." is also read as a tell, and as one it would be sent as the line itself; "Remove the charger." is read as a
  // scratch. A whole cancel and a tell to someone else score under its bar. confirm's Change. is a change too: it reads the line with
  // the talk, where the judge was less sure ("Make it twenty." just after the line that wrote the draft reads 0.37 to 0.39).
  const edit = s.voice === 'self' && s.drafting && (at(a.edits, BAR.edits) || (screened && s.followup === 'change'));
  // While a draft waits, the wearer telling him to send it, in any words, starts its send, as a tap does; taking it back drops it.
  // The two models decided it (the judge screened, confirm read the line with the talk). Only the wearer's voice is ever asked.
  const sendit = screened && s.sendable === true && s.followup === 'send';
  const dropit = screened && s.followup === 'drop';
  // confirm could not tell a send from a drop in a line plainly about the draft: the lens asks, and nothing else happens.
  const unsure = screened && s.followup === 'ask';
  // confirm read the line as the same message for someone else ("Send it to Anna instead."): it is written to them as a new draft,
  // to be sent only as any draft is; it never starts a send, whatever its words say.
  const redirect = screened && s.followup === 'redirect';
  // While a draft waits, a question about that message itself ("Has it been sent?") leaves it be and lights nothing: the judge
  // read it as about the draft, not about anyone's messages. A change to it is never this.
  const aboutDraft = s.voice === 'self' && s.drafting && at(a.about_draft, BAR.about_draft) && !edit;
  // While his suggestion for a new message waits, the wearer's own answer to the message replaces it with their words, as an
  // answer to a new message does: never a change that keeps his words. Only the wearer's voice is ever asked.
  const own = s.voice === 'self' && s.arrival === true && at(a.own_reply, BAR.own_reply);
  // 7 and 8: a whisper is dropped while he is hushed and while something of the wearer's is going on. The three seconds
  // between whispers are kept by the session, which holds the newest line inside them back until they are up.
  const whisper = (act: Act): Act => (s.hushed || s.busy ? DARK : act);
  // A promise: never from a line that answers a message on the lens. Overheard, it is dropped like a whisper while something of
  // the wearer's is going on, but neither hushed nor held back by the three seconds: it is kept, not answered. Kept with no card,
  // it is kept over his own suggestion for a new message, which a whisper cannot show over.
  const pledgeBusy = s.pledgeBusy ?? s.busy;
  const pledged = s.noPromise !== true && at(a.pledge, BAR.pledge) && !(s.voice === 'self' && s.shows === 'incoming');
  const keep: Act = pledgeBusy ? DARK : { act: 'pledge', quiet: true };
  // 5: a follow-up nobody spoke to him is a whisper, as everything overheard is. Only while his own card is still on the lens
  // does it come in that card, since a whisper cannot show over it; it then lights nothing until its writer has begun.
  const followUp = (): Act => (s.follow === 'card' && s.shows === 'answer'
    ? { act: 'follow', quiet: false, overheard: true }
    : whisper({ act: 'follow', quiet: true, overheard: true }));

  // His name alone wakes him, as a tap on a dark lens does: in the wearer's voice only.
  if (s.nameAlone) return s.voice === 'self' ? { act: 'wake' } : DARK;

  if (s.voice === 'self') {
    // It comes before a change, a new message or a scratch, spoken to him or overheard: the judge reads "Send it." as a tell too.
    if (sendit) return { act: 'sendit' };
    if (dropit) return { act: 'command', command: 'scratch' };
    if (unsure) return { act: 'unsure' };
    if (redirect) return { act: 'tell', overheard: !spoken, redirect: true };
    if (aboutDraft) return DARK;
    if (own) return { act: 'tell', overheard: !spoken, reply: true };
    // 1: spoken to him, held, typed or by name: everything as today, in the full card.
    if (spoken) {
      if (edit) return { act: 'tell', overheard: false, edit: true };
      if (verb === 'scratch' || verb === 'off_record') return { act: 'command', command: verb };
      if (verb === 'tell' && (s.person || about !== 'world')) return { act: 'tell', overheard: false };
      if (reply) return { act: 'tell', overheard: false, reply: true };
      // A question about promises is answered from them before a promise is kept: "What did Leo promise me?" reads as telling of
      // a promise too, and its keeper would only skip it.
      if (verb === 'ask' && about === 'promises') return { act: 'messages', about, quiet: false, overheard: false };
      if (pledged) return { act: 'pledge', quiet: false };
      if (about === 'promises') return { act: 'messages', about, quiet: false, overheard: false };
      if (follows) return { act: 'follow', quiet: false, overheard: false };
      // A line that names someone the inbox has, which the judge reads as a request about the wearer's messages and not as something
      // he can answer from what he knows ("When does Sophia's train get in?"), asks for what only their messages can hold. It is a
      // question about them whatever else the judge was less sure of: that it asks (0.55 to 0.61 for that line, at its bar and under
      // it), that it is about the messages and not the world, or which of the people offered it means.
      const theirs = s.person && forFidget && !answerable;
      if (about === 'world') return theirs ? { act: 'messages', about: 'fact', quiet: false, overheard: false } : { act: 'world', quiet: false };
      // A question he can answer that means nobody the inbox has is his to answer, whatever the judge read it as about: "When was
      // Donald Trump born?" reads as a question about one person, and that person is in no chat. Overheard it would be whispered.
      if (about === 'fact' && answerable && !aboutSomeone) return { act: 'world', quiet: false };
      if (verb === 'ask' || theirs) return { act: 'messages', about, quiet: false, overheard: false };
      // Held or typed, a line that names someone the inbox does not have is answered with the card that says so.
      if (s.held && s.stranger) return { act: 'messages', about, quiet: false, overheard: false };
      // Spoken to, he always answers, also to say that he cannot. Only beside a new message on the lens is a line that fits
      // nothing left alone: it is most likely meant for the message's writer.
      return s.shows === 'incoming' ? DARK : { act: 'world', quiet: false };
    }
    if (edit) return { act: 'tell', overheard: true, edit: true };
    // With a draft waiting that was not read for a send or a drop (one being rewritten, or on its way), the wearer taking it back
    // ("Never mind.") drops it, though the judge is not sure the line was for him: "Never mind." is a scratch at 0.99, for him at 0.4.
    if (s.drafting && verb === 'scratch') return { act: 'command', command: 'scratch' };
    // 2: about the wearer's messages, overheard: as today, in the full card.
    if (forFidget) {
      if (verb === 'scratch' || verb === 'off_record') return { act: 'command', command: verb };
      // "Sure, I'll send them tonight" may read as a message to write, but with nobody named it can only be a promise, unless the
      // judge leans to the person on the lens as the one it means ("Tell her I'll be there on Friday." with her card up). With a draft
      // waiting, a line is a new message only when the judge reads it as one more message besides that one (last-rules): "He said
      // just send it." would be written to the person on the lens in the draft's place.
      const promiseOnly = pledged && !s.person && s.lensFirst !== true;
      if (verb === 'tell' && !promiseOnly && !(s.drafting && !at(a.new_message, NEW_MESSAGE_BAR))) return { act: 'tell', overheard: true };
    }
    if (reply) return { act: 'tell', overheard: true, reply: true };
    if (forFidget) {
      // A question that follows on from the answer before and names nobody the inbox has ("What else did she write?") is a follow-up.
      const followFirst = follows && !s.person && about !== 'inbox';
      if (verb === 'ask' && about !== 'world' && !followFirst) return { act: 'messages', about, quiet: false, overheard: true };
    }
    if (follows) return followUp();
    // Just under the bar, a line the judge reads as a question about the wearer's messages (the inbox, or a fact from the chat of
    // someone named or in the talk) goes to its writer, which decides and may reply Skip.: nothing lights until it has words. Not
    // while something of the wearer's is going on or a new message is on the lens.
    const underBar = at(a.for_fidget, UNDER_BAR) && verb === 'ask' && (about === 'inbox' || (about === 'fact' && s.person));
    if (underBar && !s.busy && s.shows !== 'incoming') return { act: 'messages', about, quiet: false, overheard: true, skip: true };
    if (pledged) return keep;
    // 4: about the world, with nobody spoken to.
    return answerable ? whisper({ act: 'world', quiet: true }) : DARK;
  }

  // 6: another voice counts only in the wearer's conversation, and is never in the way: while something of the wearer's is going
  // on it is dark, but for a promise over his own suggestion for a new message; its whispers check busy.
  if (!near(s.spokeAgoMs, s.shows) || pledgeBusy) return DARK;
  // Under pledge_tied, a stranger's "I'll lend you my notes tomorrow." scores as a friend's promise out of nowhere does: its writer
  // keeps it only when it is tied to the talk (the thing was spoken of, it is the wearer's, or the wearer is spoken to).
  const owed: Act = at(a.same_talk, BAR.pledge_tied) ? keep : { act: 'pledge', quiet: true, tie: true };
  // A promise made to the wearer: kept, and owed to the wearer. A friend's promise after an unrelated line scores under
  // same_talk's bar ("Thanks for lending me the charger, I will bring it back on Friday."), so a promise has a lower one of its
  // own, and its writer is the gate for whether it was said to the wearer: a call, a broadcast or strangers' talk is skipped.
  if (!at(a.same_talk, BAR.same_talk)) return pledged && at(a.same_talk, BAR.pledge_talk) ? owed : DARK;
  // 5: another voice's follow-up is always a whisper, so it never takes over the lens or shows what it could not find.
  if (follows) return whisper({ act: 'follow', quiet: true, overheard: true });
  // A promise the judge is sure of goes to its writer before the line is read as a question about the wearer's messages: a friend's
  // "Yes, I'll drop it round tomorrow." is read as such a question too in some of its plays, and as one it found nothing while the
  // promise was lost. Its writer skips a line that only tells of a promise in a question, and the turn then goes on without the
  // promise (noPromise), so that question is still answered.
  if (pledged) return owed;
  // 3: about the wearer's messages, a question about one person only, as a whisper.
  if (forFidget && verb === 'ask' && (about === 'fact' || about === 'summary')) return whisper({ act: 'messages', about, quiet: true, overheard: true });
  // 4: about the world.
  return answerable ? whisper({ act: 'world', quiet: true }) : DARK;
}
