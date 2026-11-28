import type { Arrive, Bubble, ClientMessage, Does, Person, Pledge, ServerEvent, Source, Used } from '@fidget/shared';

// The wire's own shapes that shared's index does not export by name: read off the events that carry them.
/** A message in someone else's chat that a draft took what it says from. */
export type { Used };
/** Sample mode only: one more new message from a sample chat, this long after `ready`. */
export type { Arrive };

export type Level = 0 | 1 | 2 | 3 | 4;
export type Mark = 'bubble' | 'sent' | 'bulb' | null;       // an open bubble, a full bubble, a lightbulb
export type PoseName = 'idle' | 'hears' | 'catch' | 'idea' | 'todo' | 'done' | 'now' | 'dig' | 'read' | 'crack' | 'back' | 'pause' | 'sleep' | 'lost' | 'wave' | 'toss';
export type Dim = 0 | 1 | 2 | 3;                              // 0 is full brightness

// flash: when this line's text changes on a lit card it shows at level 4 for that many ms, then at its level.
// keep: a line too long for its row is cut at its start after this many characters (its corner), not at its end.
// room: the most px it may take, cut at its end with … beyond: a line that must keep clear of Fidget's corner.
// or: a shorter text shown in its place when this one does not fit its room by the lens's measure.
export interface Line { text: string; level: Level; flash?: number; keep?: number; room?: number; or?: string }
export interface ChatCard { text: string; mine: boolean; level: Level; border: number; lines: number; keep: number }   // border: its colour, 0 to 15; lines: the most it may take; keep: when the cards do not all fit, the lowest gives way first
export interface Chat { cards: ChatCard[]; source: number; time: Line }   // source: the card the time line sits under
export interface Screen {
  title: Line & { mark: Mark; markLevel: Level };   // the mark has its own brightness
  right: Line;
  words: Line & { full: string; pace: number };   // text: what is shown now; full: the whole text the box is laid out for; pace: ms a letter, 0 for all at once
  under: Line;
  step: Line;
  hint: string;
  fidget: { pose: PoseName; frame: number; dim: Dim } | null;
  menu: { id: number; name: string }[];
  chat?: Chat;   // a message view: the chat as cards, in place of the under and step lines, and in place of the words when they are empty
  lead?: Line;   // the home card's state, on the words row; its words then stand on the rows under it
  bars?: [Level, Level, Level];   // three bars where the home card's words will be, while they load
  dark?: true;   // the dark lens, reached by a page, which empties every picture
  leaving?: true;   // its time to read is nearly over: `tap: keep it` goes first, and the dims follow
  typing?: true;    // the words still have letters to come: Fidget waits
  streaming?: true; // more of the words are still being written: letters are to come even when the shown ones have caught up
  pulse?: true;     // the title pulses once, 3, 2, 1, 2, 3, 4, one write a step, once the card's lines are on the glass
  quiet?: true;     // a whisper: it comes up in one step with the line under its words, and is settled once its words are whole
  eye?: Glow[];     // lines whose change of level only draws the eye (a light-up step, a flash, a pulse): they go after the mark
  above?: Above;    // their message, which the words answer: a dim card above the words, in the chat cards' family
  whole?: true;     // it comes whole with a page of its own (a new message laid out as the reply look): no light-up steps, its hint from the start
  stamp?: Line;     // a line right under their card while the words are empty: a new message's time
  read?: number;    // the reading for his voice: this many characters of the words, from their start, stand bright over the rest
}

// text: their newest message; more: the earlier ones it answers too, oldest first (one line each, the newest three at most);
// most: the lines one message may take (2 when left out; 3 on a new message's card, which a reply typed under it keeps)
export interface Above { text: string; level: Level; border: number; more?: string[]; most?: number }   // border: its colour, 0 to 15

export type Glow = 'title' | 'right' | 'under' | 'step';

// A message of theirs that a line answers, and the chat it is in. more: earlier ones of theirs it answers too, oldest first.
// tall: shown as a new message's card shows it, up to three lines, so a reply under it keeps that card's page. came: the new
// message the card it came from showed: while the newest message the server says it answers is that one, it stays alone above
// the words, and the earlier ones wait for a page of their own (a reply asked for), so the card keeps its page. newer: those of
// them that came after the draft it was taken from was written: they stay above a draft written in its place that does not
// answer them, as the server shows them there.
export interface Reply { chat: string; message: Bubble; more?: Bubble[]; tall?: true; came?: true; newer?: Bubble[] }

export interface TrailEntry { at: string; said: string; who: string | null; net: string | null; text: string; kind: 'sent' | 'answer' | 'whisper' | 'dropped' | 'notfound' | 'incoming' | 'pledge' }   // one exchange of today, kept on the phone; whisper: an answer nobody asked him for, to a line that may be anyone's; pledge: a promise he heard and keeps

export interface Motion { pose: PoseName; frames: number[]; ms: number; loop: boolean; arrive?: PoseName }   // the frames Fidget shows in order and how long each stays; arrive: the pose he shows while the lights come on

export type ErrorKind = 'chesly_key' | 'chesly_plan' | 'chesly_down' | 'send_limit' | 'speech' | 'engine' | 'off' | 'busy' | 'resting' | 'offline';
export type Card =
  | { k: 'dark' }
  | { k: 'home'; text: string; state: 'waiting' | 'writing' | 'done' | 'none'; leaving?: boolean }   // waiting: bars where the words will be; none: no answer is coming
  // thinking: Fidget answers a question about the world himself; guess: the person is the one the lens showed last, not yet
  // confirmed by the server; asked: it came while his own card (an answer about no one chat) was up; reply: the message of
  // theirs the line most likely answers (the server said so, or the lens showed it last), and in whose chat it is.
  // looking: he looks in someone else's chat, whose (the name as the inbox has it; empty when the server named nobody).
  | { k: 'catch'; kind: 'tell' | 'ask' | null; heard: string; person: Person | null; step: 'finding' | 'reading' | 'further' | 'writing' | 'thinking' | 'looking' | null; guess?: true; asked?: true; reply?: Reply; looking?: string }
  // id is null while it is being written. answers: the message of theirs it answers, shown above it; more: the earlier ones
  // it answers too, oldest first. suggested: Fidget proposed the words; the wearer did not say them. arrived: proposed for a
  // new message that just came, on that message's card, nobody asked. tall: their message keeps up to three lines, as on its
  // new message's card. uses: what it took from other chats. unsure: the wearer said something about it that may mean send
  // or drop, and the lens asks. looking: while it is written, he looks in this person's chat. came: their message above is the
  // new one the card it came from showed, kept alone (as a Reply's came). newer: their messages that came after it was written,
  // oldest first, above it after the ones it answers. wrote: other people whose new messages wait for it to go, named on it.
  // whose: the lens asks "Was that you?" about it (the question's id, and what the line would do): only a tap answers yes.
  | { k: 'draft'; id: string | null; person: Person; text: string; state: 'writing' | 'waiting' | 'window' | 'stopped' | 'sending'; answers?: Bubble; more?: Bubble[]; suggested?: true; arrived?: true; tall?: true; uses?: Used[]; unsure?: true; looking?: string; came?: true; newer?: Bubble[]; wrote?: Person[]; whose?: { id: string; does: Does } }
  // "Was that you?" on a card of its own, about a line heard (its words, and what it would do); under: the card it covered, to go
  // back to when it is answered.
  | { k: 'whose'; id: string; heard: string; does: Does; under: Card }
  | { k: 'sent'; person: Person; text: string; at: string; sample: boolean; count: number; answers?: Bubble; more?: Bubble[]; tall?: true; uses?: Used[] }
  | { k: 'failed'; person: Person; text: string; certain: boolean; answers?: Bubble; more?: Bubble[]; tall?: true; uses?: Used[] }
  // person is null while it is not about one chat, or not yet; source is null while it is being written, unless done; leaving: its
  // time to read is nearly over; heard: it came from a note he kept, heard then; by: said in the voice of someone he knows, by that
  // name; yours: said in the wearer's own voice
  | { k: 'answer'; person: Person | null; text: string; source: Source | null; done?: true; leaving?: boolean; heard?: string; by?: string; yours?: true }
  | { k: 'source'; person: Person; text: string; source: Source; leaving?: boolean }
  // asked: the wearer asked to answer it; it did not just arrive. suggest: a reply he suggests may come under it, so a short
  // one is laid out as the reply look's card (the reply then needs no page); in the tour, which asks for none, it is not.
  // looking: he looks in this person's chat for the reply.
  | { k: 'incoming'; person: Person; message: Bubble; gist: string | null; leaving?: boolean; asked?: true; suggest?: true; looking?: string }
  | { k: 'today'; entry: TrailEntry | null; i: number; n: number; leaving?: boolean }   // one exchange of today's trail, the i-th of n in the order they happened; entry is null when there is none yet
  // An answer nobody asked him for, shown quietly. writing: its words are still coming; whole: its answer has come and its time on the
  // lens runs; hushed: the wearer swiped it away, and it says he is quiet.
  | { k: 'whisper'; asked: string; text: string; state: 'writing' | 'whole' | 'hushed' }
  // A promise he heard, in the whisper's family: written down as its words come (writing), whole with when it comes back
  // (whole), or swiped away (forgotten). asked: he was asked to remember it, so it is his own card. id: null until it is whole.
  | { k: 'pledge'; id: string | null; said: string; text: string; due: string | null; asked: boolean; state: 'writing' | 'whole' | 'forgotten' }
  // A promise that is due, up as a new message is: up, ticked off (done), or put off (later). asked: one he was asked to remember.
  | { k: 'due'; pledge: Pledge; asked: boolean; state: 'up' | 'done' | 'later'; leaving?: boolean }
  | { k: 'notfound'; person: Person | null; heard: string; name?: string }   // name: whom it named, whom the chats do not have
  // person: whose draft or request it was, when known; answers, more: the messages of theirs the draft answered. lapsed: a draft
  // put away whose time ran out before it could come back, said in one line; its words wait in today's trail.
  | { k: 'gone'; text: string; why: 'scratched' | 'dropped' | 'declined' | 'expired' | 'lapsed'; person: Person | null; answers?: Bubble; more?: Bubble[]; tall?: true; uses?: Used[] }
  | { k: 'offrecord' }
  // starting: no session on the link has started yet, so the wearer has asked nothing, and the app opens a new one by itself.
  | { k: 'error'; kind: ErrorKind; retryIn?: number; starting?: true }
  // The tour's own card on the shared page: a prompt where the wearer's words will land, a hint alone, or the home card as
  // the tour shows it (lead: its state line). whispers: a whisper may take its place, as on a dark lens.
  | { k: 'tour'; title: string; titleLevel: Level; words: string; wordsLevel: Level; hint: string; lead?: string; whispers?: true }
  // He reads the ready text out loud so Fidget learns his voice: read, how many of its words he has read so far; done, he read it
  // to the end; missed, it was not heard. skip: in the tour, where a swipe skips the step; again: a tap tries once more.
  | { k: 'reading'; read: number; state: 'reading' | 'done' | 'missed'; skip?: true; again?: true };

export type Input =
  | { t: 'tap' } | { t: 'double' } | { t: 'up' } | { t: 'down' }
  | { t: 'hold'; on: boolean } | { t: 'front'; on: boolean } | { t: 'worn'; on: boolean } | { t: 'menu'; id: number };

export const MENU = { record: 1, listen: 2 } as const;

// Shapes that parts built side by side share (the bridge and the pictures are written in Tasks 2 and 3, and used in Task 5)
export interface Border { width: number; color: number; radius: number; padding: number }   // width 0 to 5, color 0 to 15, radius 0 to 10, padding 0 to 32
export interface TextBox { id: number; name: string; x: number; y: number; w: number; h: number; text: string; level: Level; z: number; capture?: boolean; border?: Border }
export interface PictureBox { id: number; name: string; x: number; y: number; w: number; h: number; z: number }
export interface Page { texts: TextBox[]; pictures: PictureBox[]; menu: { id: number; name: string }[] }
export interface Bridge {
  page(page: Page): Promise<void>;                               // the first call creates, later calls rebuild
  text(id: number, name: string, text: string, level: Level): Promise<void>;
  picture(id: number, name: string, png: Uint8Array): Promise<void>;
  mic(on: boolean): Promise<boolean>;                            // false when the glasses refuse
  get(key: string): Promise<string>;
  set(key: string, value: string): Promise<void>;
  exit(): Promise<void>;                                         // the glasses' own "close this app?" dialogue
  onInput(fn: (input: Input) => void): void;
  onAudio(fn: (pcm: Uint8Array, role: 'self' | 'other' | 'unknown') => void): void;
  user?(): Promise<string>;                                      // the name on the Even account, empty when it cannot be read
}
export interface Art {
  frames(pose: PoseName): number;                                  // how many frames the pose has
  pose(pose: PoseName, frame: number, dim: Dim): Uint8Array;       // a 192 x 64 greyscale PNG; frame wraps around
  mark(mark: 'bubble' | 'sent' | 'bulb', level: Level): Uint8Array;   // a 20 x 20 greyscale PNG
  meter(frame: string): Uint8Array;                                // a 40 x 20 PNG: '111' to '555', the last three tenths' levels
  blank(box: 'mark' | 'meter'): Uint8Array;                        // that box all black
}

