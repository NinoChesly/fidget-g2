// What the phone says during the tour, in Fidget's voice: the onboarding design's two tables, word for word.
import { READ_TEXT } from '@fidget/shared';
import { KEY_FIELD, KEY_LOOKS_WRONG, KEY_PROBLEM, KEY_USE } from './key';

// P0: the splash. P1b: a new message that comes with its reply ready, between the message he writes and the question he answers. P3b: the promise he keeps, between the whisper and how he listens. G4b: he reads the ready text so Fidget knows his voice, between waking him and his first line. G12w: G12 once the whisper is up. G13: the tour was a sample inbox, and here he pastes a Chesly key for his own messages, or skips. watch: G2, G4, G7 and G11, where the phone shows the lens and Fidget's line and has no button.
export type TourScreen = 'P0' | 'P1' | 'P1b' | 'P2' | 'P3' | 'P3b' | 'P4' | 'P5' | 'G3' | 'G4b' | 'G5' | 'G6' | 'G8' | 'G8b' | 'G9' | 'G10' | 'G12' | 'G12w' | 'G13' | 'G14' | 'watch';

// line: the screen's line. quiet: the quiet line under it. field: the sentence to say, shown in curly quotes in its soft field.
// action: the yellow button. second: the text button under it.
export const PHONE: Record<Exclude<TourScreen, 'watch'>, { line: string; quiet?: string; field?: string; action?: string; second?: string }> = {
  P0: { line: 'Fidget', quiet: 'Your messages and the answers you need, on your glasses. You just talk.', action: 'Show me' },
  P1: { line: 'Say it, and I write it. You tap or tell me to send.', action: 'Next' },
  P1b: { line: 'When someone asks what I can answer, I have the reply ready.', quiet: 'One tap sends it. Nothing goes by itself.', action: 'Next' },
  P2: { line: 'Ask me what someone said.', action: 'Next' },
  P3: { line: 'I listen along and whisper what I know.', quiet: 'No name needed. Nothing is sent until you tap or say so.', action: 'Next' },
  P3b: { line: 'Promise something, and I keep it.', quiet: 'No button. I bring it back when it is due.', action: 'Next' },
  P4: { line: 'How should I listen?', quiet: 'I answer what I know, whoever asks. Only your voice can write a message.', action: 'Next' },
  P5: { line: "Put your glasses on. I'll show you the rest there.", action: 'Start on the glasses' },
  G3: { line: 'Tap your temple to wake me.', action: 'Tap for me' },
  G4b: { line: 'Read this out loud, so I know your voice.', quiet: 'It is on your glasses too.', field: READ_TEXT, action: 'Skip' },
  G5: { line: 'Say it out loud.', field: "Tell Mia I'm ten minutes late.", action: 'Say it for me' },
  G6: { line: 'Tap your temple to send.', quiet: 'Only your voice writes, and only you can send.', action: 'Tap for me' },
  G8: { line: 'Mia wrote back. Answer her out loud.', action: 'Answer for me', second: 'Swipe for me' },
  G8b: { line: 'Tap, or just tell me to send it.', action: 'Tap for me' },
  G9: { line: 'Ask me about a message.', field: 'What did Sophia say about the venue?', action: 'Ask it for me' },
  G10: { line: 'Tap your temple to see her message.', action: 'Tap for me' },
  G12: { line: 'Ask anything out loud. No name needed.', field: 'How far away is the moon?', action: 'Ask it for me' },
  G12w: { line: 'I whisper what I know, whoever asks.', quiet: 'Tap to keep it. Swipe, and I stay quiet for five minutes.' },
  G13: { line: 'Now try it with your real messages.', action: KEY_USE, second: 'Skip' },
  G14: { line: "That's the tour. I'm on your glasses now.", quiet: 'See it again any time in Settings.', action: 'Done' },
};

// G13: how a key is made, in three steps under the line (the first ends in `site`, a link to `page`); the words in the empty field;
// the yellow button while the key is tried; and what went wrong, under the field. A key that works needs no words: the tour goes on.
export const KEY_STEP = {
  steps: ['Open', 'Make a key. It needs a Chesly API plan.', 'Paste it here.'],
  site: 'web.chesly.app/api/keys',
  page: 'https://web.chesly.app/api/keys',
  field: KEY_FIELD,
  checking: 'Checking…',
  problem: { looks: KEY_LOOKS_WRONG, ...KEY_PROBLEM, down: "Chesly isn't answering. Try again in a moment." },
} as const;

// P4's quiet line follows the choices: the whole conversation, only my voice, or hold to talk (which has no second choice).
export const P4_QUIET = {
  all: 'I answer what I know, whoever asks. Only your voice can write a message.',
  mine: 'I listen to you only. What the glasses hear as another voice never leaves the phone.',
  hold: 'Hold your temple and say anything.',
} as const;

// Where the app runs on a page with no glasses (a browser): the page's own microphone, which he turns on himself and which
// takes every voice as his until he teaches it his own, and a lens drawn on the page.
// mic: G4b's yellow button while the microphone is off, with Skip as the text button under it, and no quiet line.
// P5: its quiet line. P4 and G6: their quiet lines while no voice is taught, which hold whoever speaks.
export const PAGE = {
  mic: 'Turn on the microphone',
  P5: 'No glasses? Watch the lens right here.',
  P4: 'I answer what I know, whoever asks. Nothing goes until you tap or say so.',
  G6: 'Nothing goes until you tap or say so.',
} as const;

// P4's choices, as the phone page words them.
export const P4_CHOICES = { always: 'Always listen', hold: 'Hold to talk only', all: 'The whole conversation', mine: 'Only my voice' } as const;

// A screen's line in hold to talk, where the design gives one: it replaces PHONE's line. In hold to talk he hears only a
// held line and answers it in the full card, so G12w promises no whisper and no quiet line follows it.
export const HOLD_LINE: Partial<Record<Exclude<TourScreen, 'watch'>, string>> = {
  G5: 'Hold your temple and say it.',
  G8: 'Mia wrote back. Hold your temple and answer her.',
  G12: 'Hold your temple and ask anything.',
  G12w: 'Hold, ask, and I answer. Any time.',
};

// What a "for me" button says as the wearer would, out loud (overheard in his voice; typed in hold to talk): the field's
// sentence, and G8's bare answer to Mia, which the server writes to her because her message is on the lens.
export const FOR_ME = {
  G5: "Tell Mia I'm ten minutes late.",
  G8: 'On my way, see you in ten!',
  G9: 'What did Sophia say about the venue?',
  G12: 'How far away is the moon?',
} as const;

// G12 with nobody asking: the wearer's remark, overheard, then the friend's question, which answers it. A friend's
// question out of nowhere, half a minute after the wearer last spoke, is judged no part of the talk and stays dark.
export const FRIEND = { lead: 'Look how bright the moon is tonight.' } as const;

// The top bar's words.
export const CHROME = { skip: 'Skip', end: 'End tour', glasses: 'On your glasses' } as const;

// What Fidget says on the lens, in his speech box: always two lines. Where a line follows the listening choice, the
// always-listening words come first and hold to talk's second.
type Two = readonly [string, string];
const two = (a: string, b: string): Two => [a, b];
const by = (always: Two, hold: Two) => ({ always, hold });

/** The two lines he says above the middle of the yard (G2, G3). */
export const STAGE = {
  hi: two('Hi!', ''),
  hello: two("Hi! I'm Fidget.", 'I do your messages.'),
  talk: two('You just talk. I read,', 'write and send.'),
  sight: two('I stay out of sight', 'till you need me.'),
} as const;

/** The two lines he says above his corner, every other step. */
export const CORNER = {
  waiting: two('Hi! Start on your phone.', "I'll wait right here."),
  ready: two('Ready when you are.', 'Tap your temple.'),
  shyTap: two("Shy? I'll tap for you", 'this time.'),
  awake: by(two("A tap shows who's", 'waiting. Or just talk.'), two('A tap wakes me,', 'any time, anywhere.')),
  read: two('Read it to me,', 'so I know your voice.'),
  readGot: two("That's you.", "Let's go on."),
  readMissed: two('Hm, I missed that.', 'Once more?'),
  readNever: two('Never mind.', "Let's go on."),
  shyRead: two("Shy? Let's do it", 'another time.'),
  tell: by(two('Say it out loud.', "I'll write it for Mia."), two('Hold your temple and', 'say it out loud.')),
  shySay: two("Shy? This time I'll", 'say it for you.'),
  question: two("Oops, that's a question.", 'Now the line on top.'),
  away: two('That one got away.', "Let's go on."),
  promise: two('Only your voice writes,', 'and only you can send.'),
  nothing: two('Nothing goes until you', 'tap or say so.'),
  again: two('Dropped. Nothing went.', 'Say it again?'),
  dropped: two('Dropped. Nothing went.', "Let's go on."),
  sent: two("Sent. Mia's quick.", 'Watch.'),
  quiet: two("Mia's quiet today.", "Let's go on."),
  incoming: by(two('Mia wrote back. Just', 'answer her out loud.'), two('Mia wrote back. Hold', 'and answer her.')),
  shyAnswer: two("Shy? This time I'll", 'answer for you.'),
  later: two('Later, then.', "Let's go on."),
  same: two('Tap again, or just', 'tell me to send it.'),
  ask: two('Now ask me about', 'a message.'),
  message: two("That's a message.", 'Swipe it, then ask.'),
  notFound: two('Hm. Try the line', 'on top.'),
  where: two('Tap to see where', 'she said it.'),
  anything: by(two('Ask anything out loud.', 'No name needed.'), two('Hold your temple and', 'ask me anything.')),
  whisper: by(two('I whisper what I know,', 'and stay quiet otherwise.'), two('Hold, ask, and I', 'answer. Any time.')),
  friend: two('Like when a friend', 'asks it. Watch.'),
  key: two('That was only a sample.', 'Now your real messages.'),
  keyHow: two('Add your Chesly key', 'on the phone.'),
  keyIn: two('Got it. These are', 'your messages now.'),
  keyNo: two('That key did not work.', 'Try it again.'),
  keyDown: two("Chesly isn't answering.", 'Try again in a moment.'),
  bye: by(two("That's it. Talk to me", "any time. I'm listening."), two("That's it. Hold your", 'temple any time.')),
} as const;

/** The tour's own cards on the lens: the prompt where the wearer's words will land, the hints and the home card's look. */
export const PROMPT = {
  title: 'Say it',
  holdTitle: 'Hold and say it',
  waiting: 'tap: start here',
  temple: 'tap your temple',
  skip: 'tap: skip',
  home: 'Fidget',
  homeHint: 'tap: close  ·  up: today',
  listening: 'Listening.',
  holding: 'Hold to talk.',
} as const;
