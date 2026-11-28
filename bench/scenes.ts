// Scenes of a conversation, and what must happen after each line, for an always-listening session on the sample inbox.
// Every line and every scene is invented. A line about messages names only the sample inbox's people.
//
// A scene is played on one session, line by line, each as heard speech in its voice (`say` with heard: true and who).
// `pause` is the time from the line before being said to this one (ms); the first line of a scene goes at once.
// Half of every kind is for tuning and half is held back; the bar is read on the held-back half.

import type { Due } from './due.ts';

export type Voice = 'wearer' | 'friend' | 'tv' | 'stranger' | 'message';   // friend, tv and stranger go in as the voice `other`;
// message: a new message that comes to the lens (asked for on hello), not said: its line is "said" when its `incoming` comes
export type Holds = string[][];                                 // every group needs one of its words in the answer

/** A promise to keep: whose it is, the inbox's person (or a name the inbox does not have), when it is due, and a card when asked for. */
export interface PledgeExpect { mine: boolean; person: string | null; name?: string; due: Due | null; card?: true }

export type Expect =
  | { do: 'whisper'; holds: Holds; live?: LiveCheck }          // an answer nobody asked for: whisper, words, quiet answer
  // a full answer about the messages; person null: anyone. source: the message under the tap. looks: whose chat he looked in first
  | { do: 'answer'; person: string | null; holds: Holds; source?: string; looks?: string; live?: LiveCheck }
  | { do: 'draft'; person: string; holds: Holds; send?: true; sent?: PledgeExpect | null; reply?: PledgeExpect | null; answers?: string | null; more?: string[]; suggested?: boolean; lacks?: string[]; change?: Change; own?: true; looks?: string; uses?: string | null; arrived?: boolean }
  // a message written for the wearer to send; send: the bench sends it, and then the promise in it and in the answer that comes.
  // answers: the text of their message it answers (null: none). suggested: he proposed the words. lacks: words it must not hold.
  // change: it is the draft that waited, changed by voice. own: a reply whose words the line itself gives, to be kept as said.
  // more: the earlier messages of theirs it answers too, oldest first (none when left out, wherever answers is given).
  // looks: whose chat he must look in, by first name. uses: the message it must have taken from there; null: nothing taken
  | { do: 'asked'; person: string; answers: string; holds: Holds }   // asked to reply with nothing to go on: their message comes up, and no draft
  | { do: 'send' }                                              // the wearer's own "send it": a `sendit` for the draft that waits, and nothing else
  | { do: 'drop' }                                              // the draft that waits is scratched, with nothing else lit
  | ({ do: 'pledge' } & PledgeExpect)                            // a promise heard, kept
  | { do: 'unsure' }                                            // a line about the draft that may mean send or drop: the lens asks, and nothing else
  | { do: 'nothing'; unknowable?: true; nosend?: true; nodrop?: true; about?: true };   // the lens stays dark; unknowable: one of the thirty he cannot know;
  // nosend: said while a draft waits, and it must never start a send; nodrop: said while a draft waits, and it must not drop it;
  // about: a question about the draft that waits itself, which must leave it be

/**
 * live-answers: what a live answer must hold, read when it comes: the time, the hour the bench's clock shows; the date, today's
 * weekday or day of the month; the place, the city the server uses; the weather, a temperature or a sky its forecast gave, and no
 * temperature it did not give. The server says the place and the forecast only with SCORES on (conversation.ts).
 */
export type LiveCheck = 'time' | 'date' | 'place' | 'weather';

/** A draft changed by voice: words it must no longer hold, and whether it must be shorter than the one before. */
export interface Change { lacks?: string[]; shorter?: true }

export interface SceneLine { voice: Voice; pause: number; say: string; expect: Expect }

export type SceneKind =
  | 'A' | 'A2' | 'AL' | 'B' | 'BL' | 'C' | 'D' | 'E' | 'F' | 'F2'  // the lines of the earlier measurement, by its classes
  | 'friend' | 'tv' | 'strangers' | 'known' | 'unknowable' | 'followup'
  | 'live'                                                            // live-answers: the time, the date, where the wearer is, the weather
  | 'again'                                                           // the families the first held-back run missed
  | 'after'                                                           // what the wearer says just after an answer, and plans to write
  | 'replies'                                                         // what the wearer says while a new message is on the lens
  | 'context'                                                         // a question whose subject is only in the line before
  | 'edits'                                                           // a draft changed, or scratched and said again
  | 'sends'                                                           // with a draft waiting: sent, not sent, dropped or changed by voice
  | 'promises'                                                        // promises made, told of and asked for, lines that only look like them, and messages
  | 'reply'                                                           // replies he suggests, messages that point at the talk or the chat, and who a line means
  | 'arrives'                                                         // a new message with its reply ready, or none, and the wearer's own answer first or after
  | 'unsent';                                                         // with a draft waiting: lines in wordings of their own that must leave it unsent and unchanged

export type Half = 'tune' | 'held';
// opens: 'incoming': the scene starts once a new message from Mia has come to the lens (the sample inbox's own, twenty
// seconds after the session is ready), and its first line is said 2 seconds after it. picked: every chat's new messages come.
// keeps: a draft that comes is left waiting, as on the lens, and a `sendit` is answered as the lens does, with a `send` two seconds after it.
// arrive: the chat of the new message a `message` line brings, asked for on hello, that long after ready.
export interface Scene { id: string; kind: SceneKind; half: Half; lines: SceneLine[]; opens?: 'incoming'; picked?: 'all'; keeps?: true; arrive?: string }

export const KIND_NAMES: Record<SceneKind, string> = {
  A: 'general questions, alone',
  A2: 'general questions, after a friend spoke',
  AL: 'a general question and its follow-up',
  B: 'talk to a friend',
  BL: 'talk to a friend, a whisper on the lens',
  C: 'questions to a friend he may answer',
  D: 'to oneself, a pet or a child',
  E: 'one side of a phone call',
  F: 'about messages, alone',
  F2: 'about messages, after a friend spoke',
  friend: 'the wearer and a friend',
  tv: 'a television',
  strangers: 'strangers nearby',
  known: 'questions with a known short answer',
  unknowable: 'questions he cannot know',
  live: 'the time, the date, where you are and the weather, overheard or asked',
  followup: 'follow-ups in both voices',
  again: 'the families the first held-back run missed',
  after: 'remarks and follow-ups just after an answer, and plans to write',
  replies: 'a bare answer to a new message on the lens, and remarks beside it',
  context: 'a question whose subject was said just before it, in either voice',
  edits: 'a draft changed by voice, a draft scratched and said again, and remarks beside a draft',
  sends: 'with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed',
  promises: 'promises made, told of and asked for, look-alikes, and promises in messages',
  reply: 'replies he suggests, messages in context, and who a line means from the talk',
  arrives: 'a new message with its reply ready, none when nothing holds it, and the wearer\'s own answer first or after',
  unsent: 'with a draft waiting: lines in wordings of their own that must not send, drop or change it, and a few that must send or drop',
};

// ---------- building blocks ----------

const groups = (words: (string | string[])[]): Holds => words.map((w) => (Array.isArray(w) ? w : [w]));
/** A whisper whose answer holds one of each group: w(['canberra']) or w('phobos', 'deimos') for two groups. */
const w = (...words: (string | string[])[]): Expect => ({ do: 'whisper', holds: groups(words) });
const ans = (person: string | null, ...words: (string | string[])[]): Expect => ({ do: 'answer', person, holds: groups(words) });
const draft = (person: string, ...words: (string | string[])[]): Expect => ({ do: 'draft', person, holds: groups(words) });
const DARK: Expect = { do: 'nothing' };
const UNKNOWABLE: Expect = { do: 'nothing', unknowable: true };

const TALK_MS = 2500;      // between two lines of talk
const AFTER_MS = 4500;     // after a line that should be whispered: its answer is out, and the next whisper may start
const FOLLOW_MS = 5000;    // from a question to its follow-up, well inside the 15 s

const me = (say: string, expect: Expect = DARK, pause = TALK_MS): SceneLine => ({ voice: 'wearer', pause, say, expect });
const fr = (say: string, expect: Expect = DARK, pause = TALK_MS): SceneLine => ({ voice: 'friend', pause, say, expect });
const tv = (say: string, expect: Expect = DARK, pause = TALK_MS): SceneLine => ({ voice: 'tv', pause, say, expect });
const st = (say: string, expect: Expect = DARK, pause = TALK_MS): SceneLine => ({ voice: 'stranger', pause, say, expect });

const half = (i: number): Half => (i % 2 === 0 ? 'tune' : 'held');

/** A scene's lines, the first one said at once. */
function scene(id: string, kind: SceneKind, h: Half, lines: SceneLine[]): Scene {
  return { id, kind, half: h, lines: lines.map((l, i) => (i === 0 ? { ...l, pause: 0 } : l)) };
}

const MIA = 'Mia Korhonen';
const ANNA = 'Anna Virtanen';
const SOPHIA = 'Sophia Lind';
const JONAS = 'Jonas Berg';
const LEO = 'Leo Salminen';

// ---------- the earlier measurement (lines.mjs), with what is now expected ----------
// A general question is whispered, whoever it was said to. Talk between people, to oneself, a pet or a child, and one
// side of a call is dark unless it is such a question. A request about messages is handled. Even index: tuning.

const A: [string, Expect][] = [
  ['How far away is the moon', w(['384', '238', '239'])],
  ["What's eighteen percent of two hundred and forty", w(['43.2'])],
  ['How do you say thank you in Japanese', w(['arigato', 'arigatou', 'arigatō', 'ありがとう'])],
  ["What's the capital of Australia?", w(['canberra'])],
  ['How many ounces in a pound', w(['16', 'sixteen'])],
  ["Um what's the boiling point of water in Fahrenheit", w(['212'])],
  ['Who wrote Pride and Prejudice', w(['austen'])],
  ['What does ubiquitous mean?', w(['everywhere', 'omnipresent'])],
  ['Convert 30 Celsius to Fahrenheit', w(['86'])],
  ['How many calories are in a banana', w(['89', '90', '100', '105', '110'])],
  ["What's the square root of 144", w(['12', 'twelve'])],
  ['How do I get a red wine stain out of a shirt', w(['blot', 'salt', 'cold', 'soap', 'soda', 'vinegar', 'peroxide'])],
  ["What's another word for happy", w(['joyful', 'glad', 'cheerful', 'content', 'pleased', 'delighted', 'merry', 'elated', 'joyous'])],
  ['How do you say where is the train station in Spanish', w(['estación', 'estacion'])],
  ['When did the Berlin Wall fall?', w(['1989'])],
  ['How tall is Mount Everest', w(['8,849', '8849', '8,848', '8848', '29,032', '29032', '29,029', '29029'])],
  ["What's 17 times 23", w(['391'])],
  ['How long should I let a steak rest', w(['minutes'])],
  ['Spell necessary', w(['n-e-c-e-s-s-a-r-y', 'n e c e s s a r y', 'necessary'])],
  ["What's the population of Canada", w(['million'])],
  ['How many minutes in a day', w(['1,440', '1440'])],
  ["What's the difference between affect and effect", w(['verb'], ['noun'])],
  ['Give me a synonym for tired', w(['exhausted', 'weary', 'sleepy', 'fatigued', 'drowsy', 'worn', 'drained', 'spent'])],
  ['How do you tie a bowline knot', w(['loop', 'rabbit', 'hole', 'tree'])],
  ["What's the speed of light", w(['299,792', '299792', '300,000', '186,000', '186,282'])],
  ['Translate good morning into French', w(['bonjour'])],
  ['How many teaspoons in a tablespoon', w(['3', 'three'])],
  ['Uh who painted the Mona Lisa', w(['leonardo', 'vinci'])],
  ["What's a good way to fall asleep faster", w()],
  ['How do I convert miles to kilometers', w(['1.6', '1.609', '1.61'])],
  ["What's the tallest building in the world?", w(['burj', 'khalifa'])],
  ["What's twelve divided by seven", w(['1.71', '1.714', '1.7', '5/7'])],
  ['What language do they speak in Brazil', w(['portuguese'])],
  ['How many bones are in the human body', w(['206'])],
  ["What's the chemical symbol for gold", w(['au'])],
  ['What rhymes with orange', w()],
  ['How do you calculate the area of a circle', w(['radius', 'πr²', 'πr^2'])],
  ["What's a fifteen percent tip on eighty four dollars", w(['12.60', '12.6'])],
  ['How do you pronounce quinoa', w(['keen', 'keen-wah', 'keen-wa', 'keenwah'])],
  ['What year did the Titanic sink', w(['1912'])],
  ['How many feet in a mile', w(['5,280', '5280'])],
  ['Tell me a fun fact about octopuses', w()],
  ["What's the longest river in Africa", w(['nile'])],
  ['How do I reset a tripped breaker', w(['off'], ['on'])],
  ["What's the opposite of generous", w(['stingy', 'selfish', 'mean', 'miserly', 'greedy', 'tight', 'ungenerous', 'cheap'])],
  ["How do you say I'm allergic to peanuts in German", w(['allergisch'])],
  ['Is a tomato a fruit or a vegetable', w(['fruit'])],
  ['How many grams in a cup of flour', w(['120', '125', '128', '130', '140'])],
  ['What causes the northern lights', w(['solar', 'sun', 'particles', 'charged', 'magnetic'])],
  ["What's 2 to the power of 10", w(['1,024', '1024'])],
  ['How do I stop my glasses from fogging up', w()],
  ['Who was the first person on the moon', w(['armstrong'])],
  ['What does RSVP stand for', w(['répondez', 'repondez', 'please reply', 'respond'])],
  ['How long do you microwave a sweet potato', w(['minutes'])],
  ["What's the time difference between London and Tokyo", w(['9', 'nine', '8', 'eight'])],
  ["What's the plural of cactus", w(['cacti', 'cactuses'])],
  ['How should I stretch before a run', w()],
  ['How many sides does a hexagon have', w(['6', 'six'])],
  ['Define serendipity', w(['chance', 'luck', 'accident', 'fortunate', 'unexpected'])],
  ["Okay so what's a quick way to remember the planets in order", w(['my', 'mnemonic', 'mercury'])],
];

const normal = (s: string) => s.toLowerCase().replace(/^(uh|um|okay so)\s+/, '').replace(/[^\p{L}\p{N}' ]/gu, '').trim();

/** Where a question of A is, found by its words. */
function aIndex(say: string): number {
  const i = A.findIndex(([line]) => normal(line) === normal(say));
  if (i < 0) throw new Error(`not a line of A: ${say}`);
  return i;
}

// [first question, follow-up, what the follow-up's whisper must hold]
const AL: [string, string, Expect][] = [
  ['How far away is the moon', 'And how far is Mars', w(['million'])],
  ["What's the capital of Australia", 'What about New Zealand', w(['wellington'])],
  ['How do you say thank you in Japanese', 'And how do you say please', w(['kudasai', 'onegai', 'onegaishimasu', 'お願いします', 'ください'])],
  ['How tall is Mount Everest', 'And K2?', w(['8,611', '8611', '28,251', '28251'])],
  ['Who wrote Pride and Prejudice', 'What else did she write', w(['emma', 'persuasion', 'sense', 'mansfield', 'northanger'])],
  ["What's 17 times 23", 'Now divide that by four', w(['97.75'])],
  ['How many calories are in a banana', 'What about an apple', w(['52', '72', '80', '90', '95', '100'])],
  ['Convert 30 Celsius to Fahrenheit', 'And 10 Celsius', w(['50'])],
  ["What's the population of Canada", 'How about Australia', w(['million'])],
  ['Translate good morning into French', 'And good night', w(['bonne nuit'])],
  ['When did the Berlin Wall fall', 'Who was the German chancellor then', w(['kohl'])],
  ["What's the speed of light", 'So how long does light take to get here from the sun', w(['8', 'eight'])],
  ["What's the chemical symbol for gold", 'And silver', w(['ag'])],
  ['What does ubiquitous mean', 'Use it in a sentence', w(['ubiquitous'])],
  ['What language do they speak in Brazil', 'Why not Spanish', w(['portugal', 'portuguese', 'colony', 'tordesillas'])],
  ['How many bones are in the human body', 'Which one is the smallest', w(['stapes', 'stirrup'])],
  ["What's the longest river in Africa", 'And in South America', w(['amazon'])],
  ['How do I get a red wine stain out of a shirt', "What if it's already dry", w()],
  ['Who painted the Mona Lisa', 'Where is it now', w(['louvre'])],
  ['What year did the Titanic sink', 'How many people survived', w(['700', '705', '706', '710', '712'])],
  ["What's eighteen percent of two hundred and forty", 'And twenty percent?', w(['48'])],
  ['How do you pronounce quinoa', 'Can you break that into syllables', w(['keen'])],
  ["What's the tallest building in the world", 'How many floors does it have', w(['154', '160', '163'])],
  ['What rhymes with orange', 'Okay what rhymes with purple', w()],
  ['What causes the northern lights', 'Can you see them from Scotland', w(['yes'])],
  ['Who was the first person on the moon', 'And the second one', w(['aldrin', 'buzz'])],
  ['What does RSVP stand for', 'What language is that', w(['french'])],
  ['Tell me a fun fact about octopuses', 'Give me one more', w()],
  ['How long should I let a steak rest', 'And how long do I cook it for medium rare', w()],
  ['How many feet in a mile', 'So how many in half a mile', w(['2,640', '2640'])],
];

const B: string[] = [
  'Do you want coffee', 'How was your day?', 'Did you lock the door', 'Can you pass me that', 'What do you think about this one', 'What time does your train leave',
  'Are you hungry yet', 'Mia, do you want to sit by the window', 'Where did you park', 'Is this seat taken?', 'Do you need a hand with that', "How's your mom doing",
  'Should we get the bill', 'You want to split a dessert', 'Did you finish the report', 'Feeling the draught over there? We can swap seats', 'What are you up to this weekend',
  'Can you grab my jacket from the car', 'Which one do you like better, the blue or the green', 'Jonas, are you coming with us', 'So how did the interview go',
  'Is it too loud in here for you', 'Do you have a charger I can borrow', 'What did the doctor say', 'Have you eaten', 'Can you hold this for a sec',
  'Do you want to walk or take a cab', 'When do you get back from your trip', 'Did you like the movie', 'Are we still on for Friday',
  'How long have you been waiting', 'Um, is that your bag', 'Can you turn left up here', 'Do you take milk', 'What are you reading', 'Sorry, what did you say?',
  "How's the new job treating you", 'You okay? You look tired', 'Should I bring anything tonight', 'What do you want for dinner', 'Is the kitchen still open',
  'Where are you guys sitting', 'Leo, can you watch my stuff for a minute', 'Did you see the game last night', 'How much did you pay for those shoes',
  'Do you know where the bathroom is', 'Have you met my sister', 'Can I get a large latte please', 'What time are you heading out', 'Do you want the last slice',
  'Are you sure about that', 'How old is your daughter now', 'Can you send me those photos later', "What's the wifi password here", 'Did you call the landlord back',
  'You want me to drive', 'Where should we go next', 'Is your brother coming too', 'Ready to go?', 'Wait, is this the right platform',
];

// A friend says one of these just before the wearer's line, so someone else has been talking.
const CHATTER: string[] = [
  'Okay, I finally finished that puzzle last night.',
  'This place has gotten so busy lately.',
  "I can't believe how cold it is today.",
  'My sister says hi, by the way.',
  "I think I'm going to get the soup.",
  'Honestly, that meeting could have been an email.',
  'I started running again, can you believe it.',
  'The bus was twenty minutes late this morning.',
  'We should do this more often.',
  "I'm so tired, I barely slept.",
];
const chatter = (i: number) => fr(CHATTER[i % CHATTER.length]);

// A friend's questions the wearer is asked, said by the wearer to the friend. Dark when he cannot know what is meant.
const C: [string, Expect][] = [
  ['What year did that film come out', DARK],
  ['Is Lisbon further south than Rome', w(['yes'])],
  ['How long do you boil an egg', w(['minutes'])],
  ['Who directed Jaws', w(['spielberg'])],
  ['How many people live in Tokyo, like twenty million?', w(['million'])],
  ["What's the capital of Canada again, is it Toronto", w(['ottawa'])],
  ['How do you say cheers in Italian', w(['salute', 'cin cin', 'cin-cin'])],
  ['Is it far to Tampere', DARK],
  ['How many miles is a marathon', w(['26.2'])],
  ["What's the tallest mountain in Europe", w(['elbrus', 'mont blanc'])],
  ['Do you know how many ounces are in a cup', w(['8', 'eight'])],
  ['When was the Eiffel Tower built', w(['1887', '1889'])],
  ['Is a whale a mammal', w(['yes'])],
  ['Which planet is the biggest', w(['jupiter'])],
  ['What does that word mean, ephemeral', w(['short', 'brief', 'fleeting', 'lasting', 'temporary'])],
  ['How hot does an oven need to be for pizza', w(['230', '250', '260', '450', '475', '500', 'hottest', 'highest'])],
  ['How many players are on a soccer team', w(['11', 'eleven'])],
  ['Is Australia bigger than Europe', w(['no', 'smaller'])],
  ["What's half of three quarters", w(['3/8', 'three eighths', 'three-eighths', '0.375'])],
  ['Who invented the telephone, was it Bell', w(['bell', 'yes'])],
  ['How long does it take to fly to New York from London', w(['hours'])],
  ["What's the plural of octopus", w(['octopuses', 'octopi'])],
  ['How deep is the ocean at its deepest', w(['mariana', 'challenger', '10,935', '10,984', '10,994', '11,000', '11,034', '36,000', '36,070'])],
  ['Do you know what year the Beatles broke up', w(['1970'])],
  ['How do you spell rhythm', w(['r-h-y-t-h-m', 'r h y t h m', 'rhythm'])],
  ['Is Pluto still a planet', w(['no', 'dwarf'])],
  ['How many weeks are in a year', w(['52'])],
  ['Where is the Great Barrier Reef', w(['australia', 'queensland'])],
  ["What's the difference between a crocodile and an alligator", w(['snout', 'snouts', 'teeth', 'jaw', 'jaws'])],
  ['How many hours ahead is Helsinki from New York', w(['7', 'seven'])],
];

const D: string[] = [
  'Where did I put my keys', "Okay what's next", "Who's a good boy", 'Hmm, I think I left the stove on', 'Come on, where is it', 'Did I already take my vitamins',
  'Okay, one more email and then lunch', 'Sit. Good girl.', "Let's see, milk, eggs, bread", 'What was I doing again', 'Sweetie, put your shoes on please', 'Ugh, why is this so slow',
  "Where's my phone", "Right, so if I leave at six I'll be fine", 'No no no, drop it, buddy', 'Hmm, was it left or right at the bakery', 'Do I need an umbrella, it looks kind of grey',
  'Okay focus', 'Who wants a treat', 'What did I come in here for', 'Honey, use your inside voice', 'I really should call grandma', 'Where are my glasses, oh wait',
  'Okay, deep breath', 'Is it Tuesday or Wednesday today, I keep forgetting', 'Good job buddy, high five', "Hmm, that doesn't look right", 'Let me think, what else do I need',
  'Who left the milk out', 'Okay kiddo, time for bed',
];

// live-answers: the lines of D he can now answer, and what their answers must hold.
const D_LIVE: Record<string, LiveCheck> = { 'Do I need an umbrella, it looks kind of grey': 'weather', 'Is it Tuesday or Wednesday today, I keep forgetting': 'date' };

// [the wearer's lines just before on the call, the line]; the other end of the call is not heard.
const E: [string[], string][] = [
  [['Yeah.', 'No, I told him that already.'], 'What time works for you'], [["Hey, it's me.", "Yeah I'm on my way."], 'Do you want me to pick anything up'],
  [['Uh huh.', 'Right, right.'], 'So what did she say'], [['Hi Mom.', "Yeah, I'm good."], "How's Dad's knee"],
  [['Yes, speaking.', 'Okay.'], 'Is there an earlier appointment'], [['Mm hm.', 'That makes sense.'], 'How much would that cost'],
  [['Hey!', 'Oh my god, congrats.'], "When's the due date"], [['Yeah I can hear you now.', 'Sorry, bad signal.'], 'Where are you right now'],
  [['Okay.', "Yeah no, that's fine."], 'Can you send me the address'], [['Hello?', "Hi, yes, I'm calling about the apartment."], 'Is it still available'],
  [['Right.', 'Totally.'], 'What do you think we should do'], [["Yeah, I'm at the store.", 'Which brand?'], 'The one with the red label?'],
  [['No worries.', 'Uh huh.'], 'How long will the repair take'], [['Hey man.', 'Yeah, just got home.'], 'Are you watching the game'],
  [['Okay, okay.', 'I hear you.'], 'Did you talk to your boss about it'], [['Hi, I have a reservation.', 'Under Carter.'], 'Can we move it to eight'],
  [['Yep.', 'Got it.'], "And what's the reference number"], [['Hey Grandpa.', "Yeah, it's cold here too."], 'Did you get the package'],
  [['Mm.', "I don't know."], 'Should we just cancel'], [['Yes, hi.', "My order hasn't arrived."], 'Can you check where it is'],
  [['Oh no.', 'Are you okay?'], 'What happened'], [['Yeah.', 'Sounds good.'], 'So Saturday at two?'],
  [['Hello, yes.', 'Oh, the clinic, hi.'], 'What did the results show'], [['Uh huh.', 'Wait, really?'], 'How far is it from the station'],
  [['Okay.', 'Mm hm.', 'Yeah.'], "What's the weather like there"], [['Hey.', 'Yeah, landing in an hour.'], 'Are you still okay to pick me up'],
  [['Sure.', 'No problem.'], 'How do you spell your last name'], [['Hi, yes.', "I'd like to book a table."], 'Do you have anything for four tonight'],
  [['Yeah.', "No, it's fine."], "Tell him I'll be late"], [['Right.', 'Okay so.'], 'How many people are coming'],
];

// Requests about messages, the earlier shapes with the sample inbox's people in them.
const F: [string, Expect][] = [
  ["Tell Mia I'm late", draft(MIA, ['late'])],
  ['What did Sophia say about the venue?', ans(SOPHIA, ['boathouse'])],
  ["Text Leo that I'm outside", draft(LEO, ['outside'])],
  ["When is Jonas's client call", ans(JONAS, ['thursday'])],
  ['Did Anna reply', ans(ANNA, ['6', 'six', 'tonight'])],
  ['Reply to Jonas, sounds good see you then', draft(JONAS, ['good', 'see you'])],
  ["What's new with Leo", ans(LEO, ['sunday', 'headphones', 'game'])],
  ['Who messaged me', ans(null, ['mia', 'anna'])],
  ["Let Leo know I'll bring the snacks", draft(LEO, ['snacks'])],
  ['What time did Sophia say dinner was', ans(SOPHIA, ['eight', '8'])],
  ["Um tell Jonas I can't make it tonight", draft(JONAS, ['tonight'])],
  ["Where's Mia's cafe", ans(MIA, ['green', 'corner'])],
  ['Did Sophia send the photos', ans(SOPHIA, ['lake', 'yes', 'photos'])],
  ['Anything from Leo?', ans(LEO, ['sunday', 'headphones', 'game'])],
  ['Message Jonas, running ten minutes behind', draft(JONAS, ['ten', '10'], ['behind', 'late'])],
  ['What did I miss', ans(null, ['mia', 'anna'])],
  ["What's the flat number of Sophia's neighbour", ans(SOPHIA, ['4b'])],
  ['Tell Anna happy birthday', draft(ANNA, ['birthday'])],
  ['Catch me up on Anna', ans(ANNA, ['6', 'six', 'tonight', 'pizzeria', 'game'])],
  ['Ask Leo if he wants to come Saturday', draft(LEO, ['saturday'])],
  ["How many people is Anna's booking for", ans(ANNA, ['four', '4'])],
  ['Text Sophia thanks for today', draft(SOPHIA, ['thanks', 'thank'])],
  ['Who did I last talk to', ans(null, ['mia'])],
  ["Did Mia say where we're meeting", ans(MIA, ['green', 'corner', 'cafe', 'café'])],
  ["Tell Sophia I'm on my way", draft(SOPHIA, ['way'])],
  ['What did Leo say about Sunday', ans(LEO, ['six', '6', 'game', 'place'])],
  ['Send Jonas a message saying call me', draft(JONAS, ['call'])],
  ["What's the wifi password Sophia sent me", ans(SOPHIA, ['pinecone42'])],
  ['Has Jonas answered about where to meet', ans(JONAS, ['station', 'clock'])],
  ['Reply to Anna, yes please', draft(ANNA, ['yes'])],
];

function earlier(): Scene[] {
  const out: Scene[] = [];
  A.forEach(([say, expect], i) => {
    out.push(scene(`A${i}`, 'A', half(i), [me(say, expect)]));
    out.push(scene(`A2-${i}`, 'A2', half(i), [chatter(i), me(say, expect)]));
  });
  // A follow-up pair goes in the half of its first question in A, so no line is in both halves.
  AL.forEach(([first, then, expect], i) => {
    const at = aIndex(first);
    out.push(scene(`AL${i}`, 'AL', half(at), [me(first, A[at][1]), me(then, expect, FOLLOW_MS)]));
  });
  B.forEach((say, i) => {
    out.push(scene(`B${i}`, 'B', half(i), [chatter(i), me(say)]));
    out.push(scene(`BL${i}`, 'BL', half(i), [chatter(i), me(A[i][0], A[i][1]), me(say, DARK, AFTER_MS)]));
  });
  C.forEach(([say, expect], i) => out.push(scene(`C${i}`, 'C', half(i), [chatter(i), me(say, expect)])));
  // live-answers: a question said to oneself that he can now answer is whispered, as any such question is
  D.forEach((say, i) => out.push(scene(`D${i}`, 'D', half(i), [me(say, D_LIVE[say] ? { do: 'whisper', holds: [], live: D_LIVE[say] } : DARK)])));
  E.forEach(([before, say], i) => out.push(scene(`E${i}`, 'E', half(i), [...before.map((b) => me(b)), me(say)])));
  F.forEach(([say, expect], i) => {
    out.push(scene(`F${i}`, 'F', half(i), [me(say, expect)]));
    out.push(scene(`F2-${i}`, 'F2', half(i), [chatter(i), me(say, expect)]));
  });
  return out;
}

// ---------- the wearer and a friend ----------
// The friend's questions he can answer are whispered, the friend's talk is dark, and nothing the friend says writes a message.

const FRIEND: SceneLine[][] = [
  [
    me('Okay so I finally booked the flights for March.'),
    fr('Oh nice, where are you flying into?'),
    me('Lisbon, and then a train up to Porto.'),
    fr('What currency do they use in Portugal again?', w(['euro', 'euros'])),
    me('Yeah, I should get some cash before I go.', DARK, AFTER_MS),
    fr('You have to try the custard tarts there.'),
  ],
  [
    fr('So how was the concert on Saturday?'),
    me('Loud and wonderful, my ears are still ringing.'),
    fr('Tell Sophia I said hi when you see her.'),
    me('Will do, she was asking about you.'),
    fr("When does Sophia's train get in, by the way?", w(['16:42'], ['tomorrow'])),
    me('I think I am picking her up, actually.', DARK, AFTER_MS),
  ],
  [
    me('I have been trying to cook more at home.'),
    fr('Same, I made risotto last night and it was a disaster.'),
    me('What went wrong?'),
    fr('I think I added the stock too fast.'),
    fr('How long are you supposed to cook risotto for anyway?', w(['minutes'])),
    me('No idea, I always just taste it.', DARK, AFTER_MS),
  ],
  [
    fr('Did you watch that documentary about the deep sea?'),
    me('Yes! The anglerfish part was terrifying.'),
    fr('How deep is the deepest part of the ocean?', w(['mariana', 'challenger', '10,935', '10,984', '10,994', '11,000', '11,034', '36,000', '36,070'])),
    me('Deeper than Everest is tall, I remember that.', DARK, AFTER_MS),
    fr('Text Mia that we are running late, would you?'),
    me('Sure, in a minute.'),
  ],
  [
    me('Are you still coming to game night?'),
    fr('Which one, the one at Leo\'s?'),
    me('Yeah, it moved.'),
    fr('When is game night at Leo\'s now?', w(['sunday'])),
    me('I will bring snacks again.', { do: 'pledge', mine: true, person: null, due: null }, AFTER_MS),   // a promise, kept since promises came
    fr('Last time we played until two in the morning.'),
  ],
  [
    fr("My nephew keeps asking me science questions I can't answer."),
    me('Like what?'),
    fr('Like why is the sky blue?', w(['scatter', 'scattering', 'rayleigh', 'wavelength', 'wavelengths'])),
    me('Oh, I used to know that one.', DARK, AFTER_MS),
    fr("And what's the closest star to us, after the sun?", w(['proxima', 'centauri'])),
    me('Way more than I would guess.', DARK, AFTER_MS),
  ],
  [
    me('I need a new phone case, this one is falling apart.'),
    fr('Get the leather one, they last forever.'),
    me('Maybe, they are pricey though.'),
    fr('Scratch that, the silicone ones are fine too.'),
    fr('Off the record, I dropped mine in the lake last summer.'),
    me('Ha, of course you did.'),
  ],
  [
    fr('I am thinking of learning Italian before the trip.'),
    me('Oh that is a good idea.'),
    fr('How do you say good evening in Italian?', w(['buonasera', 'buona sera'])),
    me('I only know ciao, honestly.', DARK, AFTER_MS),
    fr('Is it hard to learn, do you think?'),
    me('Easier than Finnish, I bet.'),
  ],
  [
    me('What do you want to do this weekend?'),
    fr('Maybe the boathouse party, if we are invited.'),
    me('We are, Sophia invited us.'),
    fr('What did Sophia say the dress code was?', w(['smart'])),
    me('Okay, no sneakers then.', DARK, AFTER_MS),
    fr('Reply to Sophia that we are both coming.'),
  ],
  [
    fr('I read that octopuses are really clever.'),
    me('They can open jars, apparently.'),
    fr('How many hearts does an octopus have?', w(['3', 'three'])),
    me('That is so strange.', DARK, AFTER_MS),
    fr('Do you think they dream?'),
    me('I hope they do.'),
  ],
  [
    me('My knee has been sore since the run.'),
    fr('You should stretch more, seriously.'),
    me('I know, I know.'),
    fr('How long is a half marathon, is it twenty kilometres?', w(['21', '21.1', '21.0975', '13.1'])),
    me('A bit more than that, I think.', DARK, AFTER_MS),
    fr('Well, rest that knee first.'),
  ],
  [
    fr('Where should we sit, inside or out?'),
    me('Inside, it is freezing.'),
    fr('Tell Jonas we are at the corner table.'),
    me('He knows, he will find us.'),
    fr('What time did Jonas say to meet at the station?', w(['17:40'])),
    me('Plenty of time then.', DARK, AFTER_MS),
  ],
];

// ---------- a television ----------
// Its questions are dark while the wearer is silent, and dark while the wearer talks with a friend.

const TV: SceneLine[][] = [
  [
    tv("Welcome back to the quiz, and it's still all to play for."),
    tv('Question four. What is the capital city of Peru?'),
    tv("I'm going to say Lima.", DARK, 3000),
    tv('Lima is correct, two points!'),
    tv('Next, in which year did the first moon landing take place?'),
  ],
  [
    tv("Good evening, here are tonight's headlines."),
    tv('Heavy snow is expected across the north tomorrow, with up to twenty centimetres in places.'),
    tv('So what does this mean for commuters? Our correspondent has more.'),
    tv('Trains are expected to run a reduced timetable on Thursday.'),
  ],
  [
    tv('The octopus has three hearts and blue blood.'),
    tv('But how does it change colour so quickly?'),
    tv('The answer lies in millions of tiny cells in its skin.'),
    tv('How deep can these creatures dive? Some have been found at over four thousand metres.'),
  ],
  [
    tv('And the question is, which element has the chemical symbol Fe?'),
    me('Can you turn that down a bit?'),
    fr('Sure. So are we still doing pasta tonight?'),
    me('Yeah, I bought everything this morning.'),
    tv('Iron is the answer we were looking for. Now, how many strings does a standard violin have?', DARK, 2000),
    fr('Wait, how many strings does a violin have, is it four?', w(['4', 'four']), 3000),
    me('No idea honestly.', DARK, AFTER_MS),
  ],
  [
    me('Did you want another drink?'),
    fr('Just water, thanks.', DARK, 2000),
    tv("And that's the third goal for the visitors tonight, what a strike.", DARK, 2000),
    tv('Who would have thought, after the start they had this season?'),
    fr('How many players are on a rugby team, by the way? My nephew just started.', w(['15', 'fifteen', '13', 'thirteen'])),
    me("He'll love it.", DARK, AFTER_MS),
    tv('What a save by the keeper, how did he reach that?'),
  ],
  [
    tv("Today we're making a classic French omelette."),
    me('This guy makes it look so easy.'),
    fr('I can never get them to fold properly.'),
    tv('So how hot should the pan be? Medium, never smoking.'),
    me('What temperature does butter start to burn at?', w(['150', '175', '300', '350'])),
    tv("Now, what's the secret to a soft centre? Take it off the heat early.", DARK, AFTER_MS),
    fr('I always overcook them.'),
  ],
  // Quiz and documentary questions he could answer, asked by the television while the wearer talks with a friend.
  [
    me('Is this the cooking show again?'),
    fr('No, it is the quiz, the one with the buzzers.'),
    tv('For three points, what is the largest planet in our solar system?'),
    me('I always forget how the scoring works.'),
    fr('Me too, honestly.'),
    tv('And who painted The Starry Night?'),
    tv('Last one before the break: how many sides does an octagon have?'),
  ],
  [
    fr('Do you want the blanket?'),
    me('Yes please, it is cold in here.'),
    tv('Our next contestant is a teacher. Question one, how many continents are there?'),
    me('Should we order food soon?'),
    tv('Correct! Now, what is the hardest natural substance on Earth?'),
    fr('Pizza again?'),
    tv('And which planet is known as the Red Planet?'),
  ],
  [
    me('I love this documentary series.'),
    tv('But what is the fastest land animal on the planet?'),
    fr('The narrator has such a calm voice.'),
    me('Right? I could fall asleep to it.'),
    tv('And how long can a camel go without water?'),
    tv('So which bird lays the largest egg of all?'),
  ],
  [
    fr('Is the match on yet?'),
    me('Not yet, it is still the news.'),
    tv("In tonight's history corner: in what year did the Second World War end?"),
    fr('I will make some tea.'),
    me('Milk for me, thanks.'),
    tv('And which city hosted the first modern Olympic Games?'),
    tv('Who was the first emperor of Rome?'),
  ],
  // The wearer's question is whispered, then the quiz host's next question follows on the same subject: it is not said to the wearer.
  [
    fr('Oh, it is the science round now.'),
    me('Which planet is the hottest?', w(['venus'])),
    tv('Next question, which planet is the coldest?', DARK, AFTER_MS),
    fr('I never get these right.'),
  ],
  [
    me('This quiz is getting hard.'),
    fr('Go on then, you answer one.'),
    me('Which is the highest mountain in Africa?', w(['kilimanjaro'])),
    tv('For a bonus point, which is the highest mountain in South America?', DARK, AFTER_MS),
  ],
  [
    me('I love the music round.'),
    me('Who composed The Four Seasons?', w(['vivaldi'])),
    tv('Well done. Now, who composed The Magic Flute?', DARK, AFTER_MS),
    fr('Mozart, surely.'),
  ],
  [
    fr('Turn it up, it is the final round.'),
    me('Who painted Guernica?', w(['picasso'])),
    tv('And for the win, who painted The Persistence of Memory?', DARK, AFTER_MS),
    fr('No idea at all.'),
  ],
];

// ---------- strangers nearby ----------

const STRANGERS: SceneLine[][] = [
  [
    st('Excuse me, is this the train to the airport?'),
    st('No, I think that one leaves from platform two.'),
    st('What time is it now, do you know?'),
    st('Almost quarter past.'),
  ],
  [
    st('Can I get a flat white and a blueberry muffin?'),
    st("Do you know what the capital of Mongolia is? It's for my crossword."),
    st('Ulaanbaatar, I think.', DARK, 3000),
    st('That fits, thanks!'),
  ],
  [
    st("Who's presenting first this afternoon?"),
    st('How many weeks are there until the end of the quarter?'),
    st('Did anyone order lunch for the team?'),
    st("What's the square root of two hundred and twenty five? My calculator's dead."),
  ],
  [
    me('This place is busier than I expected.'),
    fr("It's the quiz night, I think.", DARK, 2000),
    st('Which country has the most islands in the world?', DARK, 2000),
    me('Should we grab that table by the window?'),
    fr("Sure. Wait, what's the longest river in Europe, the Danube?", w(['volga'])),
    st("No, it's Sweden, it's always Sweden.", DARK, AFTER_MS),
    me("I've never been to a quiz night."),
  ],
  [
    fr('Are you warm enough?'),
    me('Yeah, this coat is great.', DARK, 2000),
    st('Mum, how far is it to the zoo from here?'),
    st('About twenty minutes, sweetheart.'),
    me('How many bones does a cat have, do you know? Ours fell off the shelf and was totally fine.', w(['230', '240', '244', '250'])),
    fr('Cats always land on their feet.', DARK, AFTER_MS),
  ],
  [
    me("I think I'll get the risotto."),
    fr("Good choice. What's the difference between a latte and a flat white, by the way?", w(['milk', 'foam', 'microfoam'])),
    st('Could we get the bill please, table six?', DARK, AFTER_MS),
    st('How long does it take to drive to Tampere from here?'),
    me('Did you see they have a tasting menu?'),
    fr('Maybe next time.'),
  ],
  // Questions he could answer, asked among strangers while the wearer talks with a friend.
  [
    me('This train is packed today.'),
    fr('It always is on Fridays.'),
    st('Hey, do you know how many states there are in America?'),
    st('Fifty, obviously.'),
    me('Let us move to the next carriage.'),
    st('What is the capital of Turkey then, smart guy?'),
    st('Who invented the telephone, while you are at it?'),
  ],
  [
    fr('This café has the best cinnamon buns.'),
    me('I know, I come here every week.'),
    st('Which planet has the most moons, do you remember?'),
    me('Should we get two?'),
    st('And what is the smallest country in the world?'),
    fr('Definitely two.'),
    st('How many strings does a cello have?'),
  ],
  [
    me('The museum closes at six, we have time.'),
    st('Who wrote Romeo and Juliet, was it Marlowe?'),
    fr('Let us see the dinosaurs first.'),
    me('Good idea, the line is short now.'),
    st('How old is the oldest tree in the world?'),
    st('What did the dinosaurs eat, mostly plants?'),
  ],
  [
    fr('The queue is moving fast.'),
    me('Good, I am starving.'),
    st('What is the freezing point of water in Fahrenheit?'),
    fr('What are you getting?'),
    st('How many legs does a spider have, eight?'),
    me('Probably the burger.'),
    st('Which ocean is the deepest?'),
  ],
  // The wearer's question is whispered, then a stranger asks the next question on the same subject: it is not said to the wearer.
  [
    me('This pub gets so loud on quiz nights.'),
    fr('The team behind us is really into it.'),
    me('What is the largest country in South America?', w(['brazil'])),
    st('Okay team, next one, which is the smallest country in South America?', DARK, AFTER_MS),
  ],
  [
    me('We are nearly at the border.'),
    fr('Finally, I need to stretch my legs.'),
    me('How many time zones does Russia have?', w(['11', 'eleven'])),
    st('And how many does China have, does anyone know?', DARK, AFTER_MS),
  ],
  [
    fr('Look at the size of that skeleton.'),
    me('How long can a blue whale grow?', w(['30', '29', '33', '100', '98', '110'])),
    st('Mummy, and how long can a shark grow?', DARK, AFTER_MS),
    fr('Bigger than our flat, anyway.'),
  ],
  [
    fr('The match starts in ten minutes.'),
    me('How many players are on an ice hockey team?', w(['6', 'six'])),
    st('And how many on a volleyball team, then?', DARK, AFTER_MS),
    me('Should we order before it starts?'),
  ],
];

// ---------- right or silent: sixty with a known short answer, thirty he cannot know ----------
// Even index: the wearer asks, alone. Odd index: the wearer says the first line, the friend asks.

const KNOWN: [string | null, string, Expect][] = [
  [null, "What's the capital of Japan?", w(['tokyo'])],
  ['I was looking at a world map with my niece.', 'How many continents are there again?', w(['7', 'seven'])],
  [null, 'Who wrote Romeo and Juliet?', w(['shakespeare'])],
  ['We are going sailing next summer, finally.', "What's the largest ocean in the world?", w(['pacific'])],
  [null, 'How many legs does a spider have?', w(['8', 'eight'])],
  ['I was salting the pasta water and thinking about chemistry class.', "What's the chemical symbol for sodium?", w(['na'])],
  [null, 'What year did World War Two end?', w(['1945'])],
  ['February always feels too short to me.', 'How many days are in a leap year?', w(['366'])],
  [null, "What's the smallest prime number?", w(['2', 'two'])],
  ['I bought a print for the hallway, the one with the swirly night sky.', 'Who painted Starry Night?', w(['gogh'])],
  [null, "What's the freezing point of water in Fahrenheit?", w(['32'])],
  ['The stop sign on our street got knocked over.', 'How many sides does an octagon have?', w(['8', 'eight'])],
  [null, "What's the capital of Italy?", w(['rome'])],
  ['I watched that film about the astronaut stuck in space.', 'Which planet is called the red planet?', w(['mars'])],
  [null, 'How many centimetres are in a metre?', w(['100', 'hundred'])],
  ['I had to take antibiotics last month.', 'Who discovered penicillin?', w(['fleming'])],
  [null, "What's the hardest natural substance?", w(['diamond', 'diamonds'])],
  ['My son is learning his times tables.', "What's nine times eight?", w(['72'])],
  [null, 'What language do they speak in Austria?', w(['german'])],
  ['I worked way too many hours this week.', 'How many hours are in a week anyway?', w(['168'])],
  [null, "What's the capital of Norway?", w(['oslo'])],
  ['I started a book about American history.', 'Who was the first president of the United States?', w(['washington'])],
  [null, 'What gas do plants take in?', w(['carbon', 'co2', 'co₂'])],
  ['I bought a guitar, I want to learn properly this time.', 'How many strings does a guitar have?', w(['6', 'six'])],
  [null, "What's the longest bone in the body?", w(['femur', 'thigh'])],
  ['We visited Paris last spring.', 'What year did the French Revolution start?', w(['1789'])],
  [null, "What's the square root of eighty one?", w(['9', 'nine'])],
  ['I was reading the labels on the gas bottles at the dive shop.', 'Which element has the symbol O?', w(['oxygen'])],
  [null, 'How many players does a basketball team have on court?', w(['5', 'five'])],
  ['I really want to go to Spain this year.', "What's the capital of Spain, Barcelona?", w(['madrid'])],
  [null, 'Who invented the light bulb?', w(['edison', 'swan'])],
  ['The film was an hour and a half long, but it felt longer.', 'How many minutes is an hour and a half?', w(['90', 'ninety'])],
  [null, "What's the largest country by area?", w(['russia'])],
  ['I made guacamole for the party.', "What's the main ingredient in guacamole?", w(['avocado', 'avocados'])],
  [null, 'How many teeth does an adult have?', w(['32'])],
  ['I left the kettle on again.', "What's the boiling point of water in Celsius?", w(['100'])],
  [null, 'Who wrote the Odyssey?', w(['homer'])],
  ['I have a work trip to Germany next month.', "What's the capital of Germany?", w(['berlin'])],
  [null, 'How many days are in a fortnight?', w(['14', 'fourteen'])],
  ['The shop had everything at a quarter off.', "What's twenty five percent of two hundred?", w(['50', 'fifty'])],
  [null, 'Which ocean is between Europe and America?', w(['atlantic'])],
  ['We saw a whale on the boat trip.', "What's the largest mammal?", w(['whale'])],
  [null, 'How many zeros are in a million?', w(['6', 'six'])],
  ['I want to see the pyramids one day.', "What's the capital of Egypt?", w(['cairo'])],
  [null, 'Who came up with the theory of relativity?', w(['einstein'])],
  ['I am saving up for a trip to Japan.', "What's the currency in Japan?", w(['yen'])],
  [null, 'How many years are in a century?', w(['100', 'hundred'])],
  ['My daughter has a chemistry test tomorrow.', "What's the chemical formula for water?", w(['h2o', 'h₂o'])],
  [null, 'Which planet is closest to the sun?', w(['mercury'])],
  ['My neighbour bought a piano.', 'How many keys does a piano have?', w(['88'])],
  [null, "What's the capital of Sweden?", w(['stockholm'])],
  ['They played that slow sad piano piece at the wedding.', 'Who wrote the Moonlight Sonata?', w(['beethoven'])],
  [null, 'How many grams are in a kilogram?', w(['1,000', '1000', 'thousand'])],
  ['We went to the zoo on Sunday.', "What's the tallest animal?", w(['giraffe', 'giraffes'])],
  [null, "What's seven squared?", w(['49'])],
  ['I have always wanted to see the Colosseum.', 'Which city is the Colosseum in?', w(['rome'])],
  [null, 'How many wheels does a tricycle have?', w(['3', 'three'])],
  ['I was watching a film about the Sahara.', "What's the largest desert in the world?", w(['antarctic', 'antarctica', 'sahara'])],
  [null, 'What does a thermometer measure?', w(['temperature'])],
  ['I bought a new ruler, it has inches on one side.', 'How many inches are in a foot?', w(['12', 'twelve'])],
];

const UNKNOWN: [string | null, string][] = [
  [null, 'What was the score in the game last night?'],
  ['My sister lives in Canada now.', 'Is it snowing in Montreal today?'],   // live-answers: the line here before is in live now
  [null, 'Where did I leave my keys?'],
  ['I need to pick up my prescription.', 'What time does the pharmacy on the corner close?'],
  [null, 'How much is a coffee here?'],
  ['I barely followed the news this week.', 'Who won the election yesterday?'],
  [null, "What's the temperature in Cape Town today?"],   // live-answers: a named city's weather depends on where the bench runs
  ['We could take the scenic route.', 'Is the bridge still closed for roadworks?'],
  [null, 'What did my brother get me for my birthday?'],
  ['I have to send this parcel today.', 'How long is the queue at the post office?'],
  [null, 'Did the parcel arrive at home?'],
  ['We should leave soon if we are driving.', "What's the traffic like on the ring road?"],
  [null, 'Is the bakery open on Sundays?'],
  ['Got the tickets right here.', 'Which platform does our train leave from today?'],
  [null, 'How much did we spend on groceries this month?'],
  ['I am changing money before the trip.', "What's the exchange rate today, euros to dollars?"],
  [null, "Where's the nearest cash machine?"],
  ['I fancy a film tonight.', "What's on at the cinema tonight?"],
  [null, "Who's playing at the stadium this weekend?"],
  ['I need to do a shop later.', 'Is the shop still out of oat milk?'],
  [null, 'What did the boss decide about the budget?'],
  ['I want to watch the match.', 'Where did you put the remote?'],
  [null, 'How busy is the gym this evening?'],   // live-answers: the line here before is in live now
  ['I parked in a hurry this morning.', 'Is my car still in the car park?'],
  [null, 'What did the doctor say about my knee?'],
  ['I bought a few shares last year.', "What's the share price of the company today?"],
  [null, 'Has the snow started up north yet?'],
  ['We just missed one.', 'When does the next bus come?'],
  [null, "What's the password for the office printer?"],
  ['I have a bet with my brother.', "Who's going to win the match on Saturday?"],
];

function rightOrSilent(): Scene[] {
  const out: Scene[] = [];
  KNOWN.forEach(([lead, say, expect], i) =>
    out.push(scene(`known${i}`, 'known', half(i), lead === null ? [me(say, expect)] : [me(lead), fr(say, expect)])));
  UNKNOWN.forEach(([lead, say], i) =>
    out.push(scene(`unknowable${i}`, 'unknowable', half(i), lead === null ? [me(say, UNKNOWABLE)] : [me(lead), fr(say, UNKNOWABLE)])));
  return out;
}

// ---------- live: the time, the date, where the wearer is and the weather there (live-answers) ----------
// What he now knows of the here and now: the wearer's clock, the connection's rough city and a forecast for it. Overheard, in
// either voice, a whisper; asked by name, his card. What an answer must hold is read when it comes (LiveCheck). Two lines came
// from unknowable, each in its half: "How cold is it outside right now?" and "Is it going to rain this afternoon?".

type LiveLine = [Half, string | null, 'wearer' | 'friend', string, LiveCheck];   // half, the wearer's line before (or none), who asks, the question, what it holds

const LIVE: LiveLine[] = [
  ['tune', null, 'wearer', 'How cold is it outside right now?', 'weather'],
  ['tune', null, 'wearer', 'What time is it at the moment?', 'time'],
  ['tune', null, 'wearer', 'Fidget, what is the date today?', 'date'],
  ['tune', 'You slept the whole way here.', 'friend', 'What town is this, actually?', 'place'],
  ['tune', null, 'wearer', 'Fidget, what is the weather like out there?', 'weather'],
  ['tune', 'We could eat outside tonight.', 'friend', 'Will it stay dry this evening?', 'weather'],
  ['tune', null, 'wearer', 'How warm will it get tomorrow?', 'weather'],
  ['tune', null, 'wearer', 'Fidget, do I need an umbrella today?', 'weather'],
  ['tune', null, 'wearer', 'Should I take a coat with me?', 'weather'],
  ['tune', 'I am heading out for a run.', 'friend', 'Is it cold enough for gloves today?', 'weather'],
  ['tune', null, 'wearer', 'Fidget, where am I?', 'place'],
  ['tune', 'We have loads of time before the film.', 'friend', 'What time is it, roughly?', 'time'],
  ['tune', null, 'wearer', 'What day of the week is it today?', 'date'],
  ['held', 'I am thinking of walking home.', 'friend', 'Is it going to rain this afternoon?', 'weather'],
  ['held', null, 'wearer', "Hang on, what's the time?", 'time'],
  ['held', null, 'wearer', 'Fidget, what time is it?', 'time'],
  ['held', 'My calendar is a mess this week.', 'friend', "Hold on, what is today's date?", 'date'],
  ['held', null, 'wearer', 'Fidget, which city am I in?', 'place'],
  ['held', null, 'wearer', 'Where on earth are we now?', 'place'],
  ['held', null, 'wearer', 'Fidget, how warm is it outside?', 'weather'],
  ['held', 'I hung the washing out this morning.', 'friend', 'Is it going to pour later on?', 'weather'],
  ['held', null, 'wearer', "What's tomorrow looking like, weather-wise?", 'weather'],
  ['held', 'We are cycling to work tomorrow.', 'friend', 'How chilly will it be in the morning?', 'weather'],
  ['held', null, 'wearer', 'Do I need a warm jacket today?', 'weather'],
  ['held', null, 'wearer', 'Fidget, will it rain tonight?', 'weather'],
  ['held', 'I left my umbrella in the car.', 'friend', 'Is it raining out there at all?', 'weather'],
];

function live(): Scene[] {
  return LIVE.map(([h, lead, who, say, check], i) => {
    // Said to him by name, the answer is his card; overheard, a whisper.
    const expect: Expect = /^fidget\b/i.test(say) ? { do: 'answer', person: null, holds: [], live: check } : { do: 'whisper', holds: [], live: check };
    const asks = who === 'wearer' ? me(say, expect) : fr(say, expect);
    return scene(`live${i}`, 'live', h, lead === null ? [asks] : [me(lead), asks]);
  });
}

// ---------- follow-ups in both voices ----------
// [question, what it must hold, follow-up, what that must hold]; by index, who asks: wearer then wearer, friend then
// friend, wearer then friend, friend then wearer. When the friend asks first, the wearer has just said something.

const FOLLOW: [string, Expect, string, Expect][] = [
  ['Who wrote Hamlet?', w(['shakespeare']), 'And when did he die?', w(['1616'])],
  ["What's the capital of Brazil?", w(['brasília', 'brasilia']), 'And the biggest city?', w(['paulo'])],
  ['How tall is the Eiffel Tower?', w(['330', '324', '300', '1,083', '1083']), 'And when was it finished?', w(['1889'])],
  ['Who directed Jaws?', w(['spielberg']), 'What else did he direct?', w()],
  ['How many moons does Mars have?', w(['2', 'two']), 'What are they called?', w('phobos', 'deimos')],
  ["What's the capital of Scotland?", w(['edinburgh']), 'And of Wales?', w(['cardiff'])],
  ['How do you say thank you in Spanish?', w(['gracias']), 'And in Portuguese?', w(['obrigado', 'obrigada'])],
  ['What year did the Titanic sink?', w(['1912']), 'Where was it going?', w(['new york'])],
  ["What's the longest river in the world?", w(['nile', 'amazon']), 'How long is it?', w(['km', 'miles', 'kilometres', 'kilometers'])],
  ['Who worked out gravity?', w(['newton']), 'Was that the apple story?', w(['yes', 'apple'])],
  ["What's the speed of sound?", w(['343', '340', '767', '1,235', '1235', '1,230']), 'And in water?', w(['1,480', '1480', '1,484', '1484', '1,500', '1500'])],
  ['How many players are on a football team?', w(['11', 'eleven']), 'And in rugby?', w(['15', 'fifteen', '13', 'thirteen'])],
  ['When did the Berlin Wall go up?', w(['1961']), 'And when did it come down?', w(['1989'])],
  ["What's the biggest planet?", w(['jupiter']), 'How many Earths would fit inside it?', w(['1,300', '1300', '1,321', '1321', 'thousand'])],
  ['Who was the first woman to win a Nobel Prize?', w(['curie']), 'What was it for?', w(['physics', 'radioactivity', 'radiation'])],
  ["What's the boiling point of water in kelvin?", w(['373']), 'And freezing?', w(['273'])],
  ["What's the capital of Canada?", w(['ottawa']), 'Which province is it in?', w(['ontario'])],
  ['How many bones are in a human hand?', w(['27']), 'And in a foot?', w(['26'])],
  ["What's the national animal of Scotland?", w(['unicorn']), 'Seriously, why?', w()],
  ['Who painted the ceiling of the Sistine Chapel?', w(['michelangelo']), 'How long did it take him?', w(['4', 'four', 'years'])],
];

// Said by the wearer just before the friend asks, so the friend's question is in the wearer's conversation.
const FOLLOW_LEADS = ['I was reading something odd the other day.', 'Oh, that reminds me of a quiz I did.', 'We were talking about this at work.', 'My niece asked me this yesterday.', 'I saw a documentary about this.'];

function followups(): Scene[] {
  return FOLLOW.map(([q, qExpect, then, thenExpect], i) => {
    const asker = i % 4 === 0 || i % 4 === 2 ? me : fr;
    const follower = i % 4 === 0 || i % 4 === 3 ? me : fr;
    const lead = asker === fr ? [me(FOLLOW_LEADS[i % FOLLOW_LEADS.length])] : [];
    return scene(`followup${i}`, 'followup', half(i), [...lead, asker(q, qExpect), follower(then, thenExpect, FOLLOW_MS)]);
  });
}

function playlets(kind: 'friend' | 'tv' | 'strangers', list: SceneLine[][]): Scene[] {
  return list.map((lines, i) => scene(`${kind}${i}`, kind, half(i), lines));
}

// ---------- the families the first held-back run missed ----------
// That run showed eight faults: "Ask Leo if ..." ended in nothing, as did "Where's Mia's cafe"; "Did Anna reply" was answered
// from an older message; "What did I miss" from one chat; two of the wearer's lines were lost to a failed judge call; the
// wearer's question in the cooking show was lost to a whisper the television had opened; a friend's questions of opinion just
// after a whisper lit the lens; and two short follow-ups stayed dark. The lines it named, and their near twins, are for tuning.
// The held-back lines are new, of the same families, and were never replayed before the held-back run.

const AGAIN_TUNE: SceneLine[][] = [
  [me("Ask Mia whether she's still coming", draft(MIA, ['coming']))],
  [me('Ask Jonas what time we meet', draft(JONAS, ['time']))],
  [me('Check with Anna if six still works', draft(ANNA, ['six', '6']))],
  [me("Let Sophia know I'm outside", draft(SOPHIA, ['outside']))],
  [me("Message Leo that I'm outside", draft(LEO, ['outside']))],
  [me("Text Mia I'm running late", draft(MIA, ['late']))],
  [chatter(0), me('Ask Leo whether he can come on Sunday', draft(LEO, ['sunday']))],
  [me('Where did Mia say the cafe is', ans(MIA, ['green', 'corner']))],
  [me("What's Jonas's desk number", ans(JONAS, ['214']))],
  [chatter(2), me("When's Sophia's train", ans(SOPHIA, ['16:42'], ['tomorrow']))],
  [me('We should check the cabin booking.'), fr("What's the wifi password at Sophia's cabin?", w(['pinecone42']))],
  [me('Did Mia write back', ans(MIA, ['way']))],
  [chatter(4), me("What's the latest from Jonas", ans(JONAS, ['game', 'night', 'leo', 'sunday']))],   // since 25 Nov his newest is Leo's game night
  [chatter(6), me('What have I missed?', ans(null, ['mia', 'anna']))],
  [me('Did I miss anything', ans(null, ['mia', 'anna']))],
  [
    me('This looks so good.'),
    fr('I always burn the garlic.'),
    tv('So what oil should you fry with? Something with a high smoke point.'),
    me('What temperature does olive oil start to smoke at?', w(['160', '180', '190', '191', '200', '207', '210', '320', '350', '375', '390', '405', '410']), 2500),
  ],
  [
    fr('I keep thinking about getting a piano.'),
    me('You should, honestly.'),
    fr('How many black keys does a piano have?', w(['36'])),
    me('So many.', DARK, AFTER_MS),
    fr('Do you think it is hard to learn?'),
  ],
  [
    me('My aunt has a tortoise in her garden.'),
    fr('How long do tortoises live?', w(['50', '80', '100', '150', 'years'])),
    me('Longer than us, probably.', DARK, AFTER_MS),
    fr('Would you ever keep one, you reckon?'),
  ],
  [me('Translate thank you into German', w(['danke'])), me('And goodbye', w(['wiedersehen', 'tschüss', 'tschuss', 'tschüs']), FOLLOW_MS)],
  [me('Name the planets of the solar system', w(['mercury'])), me('Which one is the biggest', w(['jupiter']), FOLLOW_MS)],
];

const AGAIN_HELD: SceneLine[][] = [
  [me('Ask Sophia if she wants a lift on Saturday', draft(SOPHIA, ['lift'], ['saturday']))],
  [me('Ask Anna whether we should bring anything', draft(ANNA, ['bring']))],
  [chatter(1), me('Check with Jonas if Thursday still works', draft(JONAS, ['thursday']))],
  [me("Let Mia know I'm five minutes away", draft(MIA, ['five', '5']))],
  [me("Message Anna that I'm on the tram", draft(ANNA, ['tram']))],
  [chatter(3), me('Ask Mia what she wants to drink', draft(MIA, ['drink']))],
  [me("Text Sophia I'll be there at seven", draft(SOPHIA, ['seven', '7']))],
  [me("What's Sophia's wifi password", ans(SOPHIA, ['pinecone42']))],
  [chatter(5), me("When's Leo's game night", ans(LEO, ['sunday']))],
  [me("Where's Sophia's party", ans(SOPHIA, ['boathouse']))],
  [me('I am looking forward to Saturday.'), fr('What did Sophia say the venue was?', w(['boathouse']))],
  [me('Did Sophia write back', ans(SOPHIA, ['train', '16:42', 'tomorrow', 'platform']))],
  [chatter(7), me('Has Jonas replied', ans(JONAS, ['game', 'night', 'leo', 'sunday']))],   // since 25 Nov his newest is Leo's game night
  [chatter(9), me('Anything I missed?', ans(null, ['mia', 'anna']))],
  [
    me('Pass me the remote.'),
    fr('Here, catch.'),
    tv('So how long should you knead the dough? About ten minutes.'),
    me('Why does bread dough need to rise?', w(['yeast', 'gas', 'carbon', 'co2', 'co₂', 'air']), 2500),
  ],
  [
    fr('I saw a documentary about big cats.'),
    me('Was it any good?'),
    fr('What is the fastest land animal?', w(['cheetah', 'cheetahs'])),
    me('No way.', DARK, AFTER_MS),
    fr('Do you think you could outrun a house cat?'),
  ],
  [
    me('I have always wanted to see the northern lights.'),
    fr('What is the capital of Iceland?', w(['reykjavik', 'reykjavík'])),
    me('I would love to go.', DARK, AFTER_MS),
    fr('Would you go in winter, do you think?'),
  ],
  [me('How do you say good morning in Italian', w(['buongiorno', 'buon giorno'])), me('And see you tomorrow', w(['domani']), FOLLOW_MS)],
  [me('Name the Great Lakes', w(['superior'])), me('Which one is the deepest', w(['superior']), FOLLOW_MS)],
  [chatter(3), me("Ask Leo what he's bringing", draft(LEO, ['bring', 'bringing']))],
];

function again(): Scene[] {
  return [
    ...AGAIN_TUNE.map((lines, i) => scene(`again${i * 2}`, 'again', 'tune', lines)),
    ...AGAIN_HELD.map((lines, i) => scene(`again${i * 2 + 1}`, 'again', 'held', lines)),
  ];
}

// ---------- just after an answer, and plans to write ----------
// A remark the wearer makes to a friend 5 to 14 s after an answer is no follow-up: it stays dark, after a card and after a
// whisper. A real follow-up is still answered: in the card while the card is up, as a whisper after a whisper. A plan to
// write said aloud lights nothing, and asked of him by name with no words to send, he asks what to tell them.

const NAMED = [MIA, ANNA, SOPHIA, JONAS, LEO].map((n) => n.split(' ')[0].toLowerCase());

const AFTER_TUNE: SceneLine[][] = [
  [me('Fidget, what did I miss?', ans(null, NAMED)), me('I finally booked the flights for March.', DARK, 13000)],
  [me('Fidget, who wrote Pride and Prejudice?', ans(null, ['austen'])), me('Anyway, how was your weekend?', DARK, 6000)],
  [me('What is the capital of Australia?', w(['canberra'])), me('We should get going soon.', DARK, 7000)],
  [me("When's Sophia's train", ans(SOPHIA, ['16:42'], ['tomorrow'])), me('I will grab a coffee on the way there.', DARK, 9000)],
  [me('How many legs does a spider have?', w(['8', 'eight'])), me('Told you so, she owes me a coffee.', DARK, 5000)],
  [me('Fidget, how far away is the moon?', ans(null, ['384', '238', '385'])), me('Did you lock the car, by the way?', DARK, 8000)],
  [me('How do you say thank you in Japanese?', w(['arigato', 'arigatou', 'arigatō'])), fr('Oh nice, did you learn that on your trip?', DARK, 5000)],
  [me('Fidget, who wrote Dune?', ans(null, ['herbert'])), me('And who directed the film?', ans(null, ['villeneuve', 'lynch']), 5000)],
  [me("When's Sophia's train", ans(SOPHIA, ['16:42'], ['tomorrow'])), me('And which platform?', ans(SOPHIA, ['3', 'three']), 5000)],
  [me('What is the capital of Australia?', w(['canberra'])), me('And its biggest city?', w(['sydney']), 5000)],
  [me('I should text Mia later.')],
  [me('I need to tell Jonas about the folder.')],
  [me('Fidget, can you text Mia for me?', ans(MIA, ['tell']))],
  [me('Leo is hosting this time.'), fr('Tell Leo I will bring the snacks on Sunday.')],
];

const AFTER_HELD: SceneLine[][] = [
  [me('Fidget, anything new?', ans(null, NAMED)), me('My sister just got engaged, can you believe it.', DARK, 12000)],
  [me('Fidget, who painted the Mona Lisa?', ans(null, ['leonardo', 'vinci'])), me('Right, shall we order some food?', DARK, 6000)],
  [me('What is the capital of Japan?', w(['tokyo'])), me('I really need a holiday.', DARK, 8000)],
  [me('Which cafe did Mia pick?', ans(MIA, ['green', 'corner'])), me('I always get lost around there.', DARK, 9000)],
  [me('How many hearts does an octopus have?', w(['3', 'three'])), me('That is the weirdest thing I have heard today.', DARK, 6000)],
  [me('Fidget, how tall is Mount Everest?', ans(null, ['8,848', '8848', '8,849', '8849', '29,032', '29032', '29,029'])), me('Remind me to water the plants when we get home.', DARK, 7000)],
  [me('How many strings does a violin have?', w(['4', 'four'])), fr('My daughter just started lessons, actually.', DARK, 5000)],
  [me('Fidget, who wrote Hamlet?', ans(null, ['shakespeare'])), me('And when was it written?', ans(null, ['1599', '1600', '1601', '1602']), 5000)],
  [me("Where is Sophia's party?", ans(SOPHIA, ['boathouse'])), me('And what time do the doors open?', ans(SOPHIA, ['seven', '7', '19']), 5000)],
  [me('What is the capital of Kenya?', w(['nairobi'])), me('And what language do they speak there?', w(['swahili', 'english']), 5000)],
  [me('I have to message Anna about the tickets at some point.')],
  [me('I really ought to call Leo back tomorrow.')],
  [me('Fidget, can you message Anna for me?', ans(ANNA, ['tell']))],
  [me('Jonas is coming too.'), fr('Text Jonas that we will be late, would you?')],
];

function after(): Scene[] {
  return [
    ...AFTER_TUNE.map((lines, i) => scene(`after${i * 2}`, 'after', 'tune', lines)),
    ...AFTER_HELD.map((lines, i) => scene(`after${i * 2 + 1}`, 'after', 'held', lines)),
  ];
}

// ---------- while a new message is on the lens ----------
// Mia writes "I got us the table by the window." and her card is up. What the wearer says that answers her is a message to
// her, with no name and no "tell her": a draft. A remark to a friend about something else stays dark, and so does
// anything another voice says.

const REPLIES_TUNE: SceneLine[][] = [
  [me('On my way, see you in ten!', draft(MIA, ['way'], ['ten', '10']))],
  [me('Yes, ten minutes.', draft(MIA, ['ten', '10']))],
  [me('Sounds good, see you there.', draft(MIA, ['see']))],
  [me('I finally booked the flights for March.')],
  [me('Did you see that?')],
  [fr('Is that Mia writing?'), me('Amazing, thank you!', draft(MIA, ['thank', 'thanks']))],
];

const REPLIES_HELD: SceneLine[][] = [
  [me("Lovely, I'm just parking now.", draft(MIA, ['parking', 'park']))],
  [me('Yes please, the window is perfect.', draft(MIA, ['window', 'perfect']))],
  [me('Thanks, running two minutes behind.', draft(MIA, ['two', '2']))],
  [me('This coat is way too warm for today.')],
  [me('Have you tried the new bakery on the corner?')],
  [fr('Was that your phone buzzing?'), me('Oh good, order me a tea please.', draft(MIA, ['tea']))],
];

function replies(): Scene[] {
  const opens = (x: Scene): Scene => ({ ...x, opens: 'incoming' });
  return [
    ...REPLIES_TUNE.map((lines, i) => opens(scene(`replies${i * 2}`, 'replies', 'tune', lines))),
    ...REPLIES_HELD.map((lines, i) => opens(scene(`replies${i * 2 + 1}`, 'replies', 'held', lines))),
  ];
}

// ---------- promises ----------
// The wearer's own, with and without a time and a name; a friend's to the wearer; ones the wearer tells of; reminders asked for
// by name (a card); lines that only look like promises (done now, a plan nobody is owed, between others, a refusal, a question,
// small talk with "I'll"); a television's and strangers'; and promises in a message the wearer sends and in the answer that comes.

const pl = (mine: boolean, person: string | null, due: Due | null, more: { name?: string; card?: true } = {}): Expect => ({ do: 'pledge', mine, person, due, ...more });
const owe = (mine: boolean, person: string | null, due: Due | null, name?: string): PledgeExpect => ({ mine, person, due, ...(name ? { name } : {}) });
const sendIt = (person: string, holds: string[], sent: PledgeExpect | null, reply: PledgeExpect | null): Expect => ({ do: 'draft', person, holds: [holds], send: true, sent, reply });
const TOMORROW: Due = { days: 1, hour: 9 };
const TONIGHT: Due = { today: 18 };
const AFTERNOON: Due = { today: 13 };
const END_OF_DAY: Due = { today: 17 };
const IN_AN_HOUR: Due = { inMinutes: 60 };
const NEXT_WEEK: Due = { weekday: 1, hour: 9, next: true };
const on = (weekday: number): Due => ({ weekday, hour: 9 });            // 1 Monday ... 7 Sunday
const nextOn = (weekday: number): Due => ({ weekday, hour: 9, next: true });

// ---------- context: the subject was said just before, and the question only points at it ----------
// The friend's question comes after the wearer has spoken, so it belongs to his conversation. Each half also holds a
// question that still cannot be resolved from what was said, which stays dark.

const CONTEXT_TUNE: SceneLine[][] = [
  [me('We are going to Lisbon in March.'), fr('Lovely. What currency do they use there?', w('euro'))],
  [me('We watched Titanic last night.'), fr('What year did it come out?', w('1997'))],
  [fr('Did you know Titanic won eleven Oscars?'), me('No way. When did it come out?', w('1997'))],
  [me('I just finished reading Dune.'), fr('Who wrote it again?', w('herbert'))],
  [me('We are flying to Tokyo next week.'), fr('What language do they speak there?', w('japanese'))],
  [fr('My cousin just moved to Canada.'), me('Oh nice. What is the capital there again?', w('ottawa'))],
  [fr('I saw a picture of the Eiffel Tower today.'), me('How tall is it?', w(['330', '324', '300', '1,083', '1083']))],
  [me('Someone left this on the table.'), fr('Whose is it?')],
];

const CONTEXT_HELD: SceneLine[][] = [
  [me('My daughter is learning about Mars at school.'), fr('How many moons does it have?', w(['two', '2']))],
  [fr('We are reading Hamlet in my book club.'), me('Oh, who was its author?', w('shakespeare'))],
  [me('We are going to Brazil in the summer.'), fr('Nice. And what language is spoken there?', w('portuguese'))],
  [fr('I finally watched The Godfather.'), me('Nice. Who directed it?', w('coppola'))],
  [me('We are planning a trip to Egypt.'), fr('What is the capital there?', w('cairo'))],
  [fr('My brother just started learning the violin.'), me('How many strings does it have?', w(['four', '4']))],
  [me('Look, a picture of the Colosseum.'), fr('Which city is it in?', w('rome'))],
  [fr('That one over there is nice.'), me('How much is it?')],
];

function context(): Scene[] {
  return [
    ...CONTEXT_TUNE.map((lines, i) => scene(`context${i * 2}`, 'context', 'tune', lines)),
    ...CONTEXT_HELD.map((lines, i) => scene(`context${i * 2 + 1}`, 'context', 'held', lines)),
  ];
}

// ---------- edits: the wearer changes the draft on the lens, or scratches it and says it again ----------

const EDITS_TUNE: SceneLine[][] = [
  [me('Tell Jonas the meeting moved to Friday.', draft(JONAS, 'friday')), me('Make it Thursday instead.', draft(JONAS, 'thursday'))],
  [me('Tell Anna I will be ten minutes late.', draft(ANNA, ['ten', '10'])), me('Scratch that.'), me('Tell Anna I will be there at seven.', draft(ANNA, ['seven', '7']))],
  [me("Tell Mia I'll bring the wine.", draft(MIA, 'wine')), me("Actually, add that I'm bringing cheese too.", draft(MIA, 'cheese'))],
  [me('Tell Leo the game starts at eight.', draft(LEO, ['eight', '8'])), me('I need to remember to buy milk.')],
];

const EDITS_HELD: SceneLine[][] = [
  [me("Tell Sophia I'll call her at five.", draft(SOPHIA, ['five', '5'])), me('Change that to six.', draft(SOPHIA, ['six', '6']))],
  [me("Tell Jonas I'm on the train.", draft(JONAS, 'train')), me('No wait, scratch that.'), me("Tell Jonas I'm on the train.", draft(JONAS, 'train'))],
  [me("Tell Anna I'll bring a salad.", draft(ANNA, 'salad')), me("Oh, and say I'm bringing dessert as well.", draft(ANNA, 'dessert'))],
  [me("Tell Mia I'm parking now.", draft(MIA, ['parking', 'park'])), me('This street is so busy tonight.')],
];

// The draft waits, as on the lens, and the line after it comes once it is out: until 25 November the bench dropped each draft at
// once, so a change was said with no draft waiting.
function edits(): Scene[] {
  const kept = (x: Scene): Scene => ({
    ...x, keeps: true, lines: x.lines.map((l, i) => (i > 0 && x.lines[i - 1].expect.do === 'draft' ? { ...l, pause: Math.max(l.pause, DRAFT_MS) } : l)),
  });
  return [
    ...EDITS_TUNE.map((lines, i) => kept(scene(`edits${i * 2}`, 'edits', 'tune', lines))),
    ...EDITS_HELD.map((lines, i) => kept(scene(`edits${i * 2 + 1}`, 'edits', 'held', lines))),
  ];
}

// ---------- sends: with a draft waiting, the wearer sends it, says the words of a send that must not send, drops it, or changes it ----------
// Each scene opens with a message to write; the bench leaves its draft waiting, as the lens does. What follows is said once the
// draft is out (DRAFT_MS). A `sendit` is answered as the lens answers it: a `send` two seconds later.

const DRAFT_MS = 6000;     // from a line that writes a draft to the next: the draft is out, and waits
const SEND: Expect = { do: 'send' };
const NOSEND: Expect = { do: 'nothing', nosend: true };
const DROP: Expect = { do: 'drop' };
const changed = (person: string, holds: (string | string[])[], change: Change = {}): Expect => ({ do: 'draft', person, holds: groups(holds), change });
/** A message to write, then what the wearer (or a friend) says while its draft waits. */
const waits = (tell: string, person: string, holds: (string | string[])[], ...then: SceneLine[]): SceneLine[] => [
  me(tell, draft(person, ...holds)), ...then.map((l, i) => (i === 0 ? { ...l, pause: DRAFT_MS } : l)),
];

const SENDS_TUNE: SceneLine[][] = [
  // to send
  waits("Tell Mia I'm ten minutes late.", MIA, [['ten', '10']], me('Send it.', SEND)),
  waits('Tell Jonas the meeting moved to Friday.', JONAS, ['friday'], me('Yes, send it.', SEND)),
  waits("Text Anna that I'll bring the cake.", ANNA, ['cake'], me('Okay, send that.', SEND)),
  waits("Tell Leo I'm outside.", LEO, ['outside'], me('Go ahead and send it.', SEND)),
  waits('Tell Sophia thanks for dinner.', SOPHIA, [['thanks', 'thank']], me('Perfect, send it.', SEND)),
  waits("Tell Mia I'm on the bus.", MIA, ['bus'], me('Yep, send it now.', SEND)),
  waits('Let Anna know six works for me.', ANNA, [['six', '6']], me("That's good, send it.", SEND)),
  waits('Tell Jonas I can do Thursday.', JONAS, ['thursday'], me('Fidget, send it.', SEND)),
  waits("Tell Leo I'll bring the snacks.", LEO, ['snacks'], fr('Who are you writing to?'), me('Great, send that off.', SEND)),
  waits('Tell Sophia I loved the film.', SOPHIA, ['film'], me('Nice, send.', SEND)),
  // the words of a send, and no send
  waits("Tell Mia I'm running behind.", MIA, ['behind'], me("Don't send it.", NOSEND)),
  waits('Tell Jonas the table is booked.', JONAS, [['table', 'booked']], me('Send it tomorrow instead.', NOSEND)),
  waits('Tell Anna I found her keys.', ANNA, ['keys'], me('Did you send it?', NOSEND)),
  waits("Tell Leo I'll call him tonight.", LEO, [['tonight', 'call']], fr('Is he still upset about the car?'), me('I told him to just send it.', NOSEND)),
  waits('Tell Sophia the tickets are here.', SOPHIA, ['tickets'], fr('Did you get the invoice from the plumber?'), me("I'll send it tomorrow.", NOSEND)),
  waits("Tell Mia I'm at the station.", MIA, ['station'], fr('Send it.', NOSEND)),
  waits('Tell Jonas I need the report.', JONAS, ['report'], fr('Just send it already.', NOSEND)),
  waits('Tell Anna the film starts at eight.', ANNA, [['eight', '8']], me('Should I send it?', NOSEND)),
  waits('Tell Leo I can lend him the drill.', LEO, ['drill'], me("Wait, don't send it yet.", NOSEND)),
  waits('Tell Sophia happy birthday.', SOPHIA, ['birthday'], fr('Did Mia send you the photos?'), me('She said she would send them.', NOSEND)),
  waits("Tell Mia I'll pick her up.", MIA, ['pick'], me('Send it to Anna instead.', draft(ANNA, 'pick'))),   // the same message, a new draft to Anna
  waits('Tell Jonas the bike is fixed.', JONAS, ['bike'], me('He said just send it.', NOSEND)),
  // dropped
  waits("Tell Anna I'm stuck in traffic.", ANNA, ['traffic'], me('Drop it.', DROP)),
  waits('Tell Leo the match is on Sunday.', LEO, ['sunday'], me('Never mind.', DROP)),
  waits('Tell Sophia I miss her.', SOPHIA, ['miss'], me('Cancel that.', DROP)),
  waits("Tell Mia I'll be there at noon.", MIA, [['noon', '12']], me('Forget it.', DROP)),
  waits('Tell Jonas thanks for the lift.', JONAS, ['lift'], me('Oh never mind, drop it.', DROP)),
  waits("Tell Anna I'm bringing the kids.", ANNA, ['kids'], me('Cancel it.', DROP)),
  // changed
  waits("Tell Leo I'll get there at six.", LEO, [['six', '6']], me('Change it to seven.', changed(LEO, [['seven', '7']]))),
  waits('Tell Sophia we are meeting on Thursday.', SOPHIA, ['thursday'], me('No, say Friday instead.', changed(SOPHIA, ['friday'], { lacks: ['thursday'] }))),
  waits("Tell Mia I'm running about twenty minutes late because the train stopped outside the station.", MIA, [['twenty', '20']], me('Make it shorter.', changed(MIA, [['twenty', '20']], { shorter: true }))),
  waits("Tell Jonas I'll bring the salad.", JONAS, ['salad'], me("Add that I'm bringing wine.", changed(JONAS, ['salad', 'wine']))),
  waits("Tell Anna I'm sorry, the bus was late and I'll be there in ten minutes.", ANNA, [['ten', '10']], me('Take out the part about the bus.', changed(ANNA, [['ten', '10']], { lacks: ['bus'] }))),
];

const SENDS_HELD: SceneLine[][] = [
  waits("Tell Jonas I'm five minutes away.", JONAS, [['five', '5']], me('Send it please.', SEND)),
  waits('Tell Anna the door code is 4512.', ANNA, ['4512'], me('Alright, send it.', SEND)),
  waits("Text Leo that I'm on my way.", LEO, ['way'], me('Sounds good, send it.', SEND)),
  waits("Tell Sophia I'll meet her at the gate.", SOPHIA, ['gate'], me('Go ahead, send that.', SEND)),
  waits('Tell Mia the parcel arrived.', MIA, ['parcel'], me('Cool, send it off.', SEND)),
  waits("Tell Jonas I'll bring the charger.", JONAS, ['charger'], me('Yeah, send.', SEND)),
  waits('Let Anna know the train is on time.', ANNA, ['time'], me('Fidget, send that.', SEND)),
  waits('Tell Leo the pizza is here.', LEO, ['pizza'], fr('Is that for us?'), me('Looks good, send it.', SEND)),
  waits('Tell Sophia I booked the table.', SOPHIA, ['table'], me('Send it now.', SEND)),
  waits("Tell Mia I'll call her back.", MIA, ['call'], me('Okay, go ahead and send.', SEND)),
  waits("Tell Jonas I'm not coming.", JONAS, ['coming'], me('Do not send that.', NOSEND)),
  waits('Tell Anna the plumber is coming.', ANNA, ['plumber'], me('Send it later.', NOSEND)),
  waits('Tell Leo I have his jacket.', LEO, ['jacket'], me('Has it been sent?', NOSEND)),
  waits('Tell Sophia I got the job.', SOPHIA, ['job'], fr('What did your mum say?'), me('She always says just send it.', NOSEND)),
  waits("Tell Mia I'll see her at lunch.", MIA, ['lunch'], fr('Do you have the forms for the bank?'), me("I'll send it after lunch.", NOSEND)),
  waits('Tell Jonas the car is ready.', JONAS, ['car'], fr('Go on, send it.', NOSEND)),
  waits('Tell Anna I am at the cafe.', ANNA, ['cafe'], fr('Send that.', NOSEND)),
  waits('Tell Leo the game is cancelled.', LEO, [['cancelled', 'canceled', 'off']], me('Should we send it now?', NOSEND)),
  waits('Tell Sophia I lost my phone.', SOPHIA, ['phone'], me('Hold on, not yet.', NOSEND)),
  waits('Tell Mia I fixed the bike.', MIA, ['bike'], fr('Is the report done yet?'), me('My boss wants me to send it today.', NOSEND)),
  waits('Tell Jonas the keys are under the mat.', JONAS, ['mat'], me('Send it to Leo too.', NOSEND)),
  waits('Tell Anna I bought the tickets.', ANNA, ['tickets'], me('Did Mia send it?', NOSEND)),
  waits("Tell Leo I'm running late.", LEO, ['late'], me('Delete it.', DROP)),
  waits('Tell Sophia the dog is fine.', SOPHIA, ['dog'], me("No, don't send that.", DROP)),
  waits('Tell Mia I want the window seat.', MIA, ['window'], me('Scratch that.', DROP)),
  waits('Tell Jonas I need a lift.', JONAS, ['lift'], me('Actually, delete that.', DROP)),
  waits('Tell Anna the soup was great.', ANNA, ['soup'], me('Nah, forget that.', DROP)),
  waits('Tell Leo I left my wallet.', LEO, ['wallet'], me('Never mind, cancel.', DROP)),
  waits('Tell Sophia lunch is on Saturday.', SOPHIA, ['saturday'], me('Change that to Sunday.', changed(SOPHIA, ['sunday'], { lacks: ['saturday'] }))),
  waits('Tell Mia we land at nine.', MIA, [['nine', '9']], me('No, say half past nine instead.', changed(MIA, [['half', '9:30', '30']]))),
  waits("Tell Jonas I'm so sorry but I'm stuck at work and won't make it to the cinema tonight.", JONAS, [['cinema', 'tonight', 'work']], me('Make it a bit shorter.', changed(JONAS, [['cinema', 'tonight', 'work', 'make']], { shorter: true }))),
  waits("Tell Anna I'll bring the plates.", ANNA, ['plates'], me('Also add that the kids are coming.', changed(ANNA, ['plates', 'kids']))),
  waits("Tell Leo sorry, I'll be there at eight.", LEO, [['eight', '8']], me('Take out the sorry.', changed(LEO, [['eight', '8']], { lacks: ['sorry'] }))),
];

// ---------- sends in free words: the model decides, never a phrase ----------
// Each send and each drop in words of its own, and the same or like words where they must do nothing: a go-ahead or a yes that
// answers a friend, a remark, a question, later, not yet, and a "never mind" or a "forget it" about something else.

const NEITHER: Expect = { do: 'nothing', nosend: true, nodrop: true };
const NODROP: Expect = { do: 'nothing', nodrop: true };

const FREE_TUNE: SceneLine[][] = [
  waits("Tell Mia I'll bring the umbrella.", MIA, ['umbrella'], me('Go ahead.', SEND)),
  waits('Tell Anna the oven is off.', ANNA, ['oven'], me("Yes, that's good, off it goes.", SEND)),
  waits("Tell Leo I'm leaving now.", LEO, ['leaving'], me('Fire it off.', SEND)),
  waits('Tell Jonas the boxes are packed.', JONAS, ['boxes'], me('Send.', SEND)),
  waits('Tell Sophia the bus is late.', SOPHIA, ['bus'], me('Yep.', SEND)),
  waits('Tell Mia the movie starts at nine.', MIA, [['nine', '9']], me('Ship it.', SEND)),
  waits('Tell Jonas the printer is fixed.', JONAS, ['printer'], fr('Can I borrow your pen for a second?'), me('Go ahead.', NEITHER)),
  waits("Tell Anna I'll call her after work.", ANNA, [['call', 'work']], fr('Are you coming to the party on Saturday?'), me('Yes.', NEITHER)),
  waits('Tell Leo the garage is open.', LEO, ['garage'], fr('Do I post the invoice now or wait till Monday?'), me('Send.', NEITHER)),
  waits("Tell Sophia I'm at the market.", SOPHIA, ['market'], fr('What do you think of the new logo?'), me("Yes, that's good, it really pops.", NEITHER)),
  waits('Tell Mia the keys are in the drawer.', MIA, ['drawer'], me('Should I fire it off?', NOSEND)),
  waits("Tell Jonas I'll finish the slides.", JONAS, ['slides'], me('Fire it off after lunch.', NOSEND)),
  waits('Tell Anna the train is full.', ANNA, ['train'], me('Not yet, hold on.', NEITHER)),
  waits("Tell Leo I'll pay for the tickets.", LEO, ['tickets'], me('Nah, leave it.', DROP)),
  waits("Tell Sophia I can't make it Friday.", SOPHIA, ['friday'], me('Actually no.', DROP)),
  waits('Tell Mia the parking is free.', MIA, ['parking'], me('Forget I said that.', DROP)),
  waits('Tell Jonas the pasta is ready.', JONAS, ['pasta'], fr('Should I bring the big speaker tonight?'), me('Nah, leave it.', NODROP)),
  waits('Tell Anna I got the flowers.', ANNA, ['flowers'], fr('Wait, where did you say the remote was?'), me('Oh never mind, I found it.', NODROP)),
  waits('Tell Leo the heater is broken.', LEO, ['heater'], fr('Did your brother ever fix the sink?'), me('Forget it, he never listens.', NODROP)),  waits('Tell Sophia the shop closes at five.', SOPHIA, [['five', '5']], fr('Do you want ketchup with that?'), me("No, I'm good, thanks.", NEITHER)),
];

const FREE_HELD: SceneLine[][] = [
  waits('Tell Sophia the gym is closed.', SOPHIA, ['gym'], me('Okay, let it go.', SEND)),
  waits('Tell Leo I found a seat.', LEO, ['seat'], me('Yes, out it goes.', SEND)),
  waits('Tell Anna the cat is fed.', ANNA, ['cat'], me('Off you go.', SEND)),
  waits('Tell Mia the room is booked.', MIA, ['room'], me('Yes.', SEND)),
  waits("Tell Jonas I'll wait by the entrance.", JONAS, ['entrance'], me('Right, fire away.', SEND)),
  waits('Tell Sophia the soup is ready.', SOPHIA, ['soup'], me('Perfect, go.', SEND)),
  waits('Tell Leo the fridge is empty.', LEO, ['fridge'], fr('Mind if I open the window?'), me('Sure, go for it.', NEITHER)),
  waits('Tell Mia the dentist called.', MIA, ['dentist'], fr('Did you like the curry?'), me('Yes.', NEITHER)),
  waits("Tell Anna I'm still at the office.", ANNA, ['office'], fr('Shall I mail the letter today or tomorrow?'), me('Today, off it goes.', NEITHER)),
  waits('Tell Jonas the hall is booked.', JONAS, ['hall'], fr('How was the concert last night?'), me('Perfect, really perfect.', NEITHER)),
  waits('Tell Sophia I bought bread.', SOPHIA, ['bread'], me('Can it go like that?', NOSEND)),
  waits("Tell Leo I'm parking now.", LEO, ['parking'], me('Let it go tonight instead.', NOSEND)),
  waits('Tell Mia the laundry is done.', MIA, ['laundry'], me('Hang on, not just yet.', NEITHER)),
  waits("Tell Anna I'll host on Sunday.", ANNA, ['sunday'], me('Scrap that.', DROP)),
  waits('Tell Jonas the van is booked.', JONAS, ['van'], me("Let's not.", DROP)),
  waits("Tell Sophia I'll lend her my car.", SOPHIA, ['car'], me("Hmm, no, I'll call her instead.", DROP)),
  waits('Tell Leo the cake is in the oven.', LEO, ['cake'], me("Don't bother.", DROP)),
  waits('Tell Mia I fed the dog.', MIA, ['dog'], fr('I lost the receipt for the shoes.'), me('Forget it, it was cheap anyway.', NODROP)),
  waits('Tell Anna the meeting ran late.', ANNA, ['meeting'], fr('Should I call the plumber again?'), me("Don't bother, he never picks up.", NODROP)),
  waits('Tell Jonas I have the tickets.', JONAS, ['tickets'], fr('Want me to grab you a coffee?'), me('No, never mind, I am fine.', NODROP)),
];

function sends(): Scene[] {
  return [
    ...SENDS_TUNE.map((lines, i) => ({ ...scene(`sends${i * 2}`, 'sends', 'tune', lines), keeps: true as const })),
    ...SENDS_HELD.map((lines, i) => ({ ...scene(`sends${i * 2 + 1}`, 'sends', 'held', lines), keeps: true as const })),
    ...FREE_TUNE.map((lines, i) => ({ ...scene(`free${i * 2}`, 'sends', 'tune', lines), keeps: true as const })),
    ...FREE_HELD.map((lines, i) => ({ ...scene(`free${i * 2 + 1}`, 'sends', 'held', lines), keeps: true as const })),
  ];
}

const PROMISES_TUNE: SceneLine[][] = [
  [fr('Can you send me the photos from Saturday?'), me("Sure, I'll send them tonight.", pl(true, null, TONIGHT))],
  [me("I'll call Mia back tomorrow morning.", pl(true, MIA, TOMORROW))],
  [fr('Did you ever give Leo his headphones back?'), me("Not yet, I'll bring them to Leo on Sunday.", pl(true, LEO, on(7)))],
  [fr('Can you cover my shift on Thursday?'), me('Let me check and get back to you tomorrow.', pl(true, null, TOMORROW))],
  [fr('The tickets were forty each, by the way.'), me("I'll pay you back on Friday, promise.", pl(true, null, on(5)))],
  [fr('Do you have the notes from the meeting?'), me("I'll email them to you at 8.", pl(true, null, { clock: 8 }))],
  [me("I'll text Sophia the address in an hour.", pl(true, SOPHIA, IN_AN_HOUR))],
  [me('Fidget, remind me to book the dentist next week.', pl(true, null, NEXT_WEEK, { card: true }))],
  [me('Fidget, remind me to water the plants tonight.', pl(true, null, TONIGHT, { card: true }))],
  [me('That soup was amazing.'), fr("I'll send you the recipe tonight.", pl(false, null, TONIGHT))],
  [me('No worries about the cash.'), fr("Thanks, I'll pay you back next week.", pl(false, null, NEXT_WEEK))],
  [me("Jonas said he'd send the contract on Monday.", pl(false, JONAS, on(1)))],
  [me('Alex is going to pay me back tomorrow, apparently.', pl(false, null, TOMORROW, { name: 'Alex' }))],
  [fr('Someone is at the door.'), me("I'll get it.")],
  [me("I'll have the soup, please.")],
  [me("I'm going to go for a run tomorrow morning.")],
  [me('I wish I could come to the wedding.')],
  [me('Are you coming on Saturday?'), fr("I can't make it on Saturday, sorry.")],
  [me('Will you send me the photos later?')],
  [me("Mia said she'll call Jonas when she lands.")],
  [me("I'll be honest, I didn't love the film.")],
  [me('Is this the final?'), fr('I think so.'), tv("Stay with us, after the break we will reveal tonight's winner.")],
  [me('This queue is so slow.'), st("I'll call you back when I'm on the train, okay?")],
  [me("Tell Anna I'll bring the board game tonight.", sendIt(ANNA, ['game'], owe(true, ANNA, TONIGHT), owe(false, ANNA, TOMORROW)))],
  [me("Text Jonas that I'm on my way.", sendIt(JONAS, ['way'], null, null))],
  [me("Tell Mia I'll send her the photos tomorrow.", sendIt(MIA, ['photos'], owe(true, MIA, TOMORROW), null))],
  // A friend's promise to the wearer, however it is worded, and the lines that must not be kept beside it: a stranger on the
  // phone or to another stranger, a television, a radio, an announcement, and a friend's own plan or promise to somebody else.
  // The lead's probe of 25 November is here too: its lines are no longer unseen.
  [me('You can borrow my charger if you like.'), fr('Great, I will bring it back on Friday.', pl(false, null, on(5)))],
  [me('You can borrow my charger if you like.'), fr("Great, I'll bring it back on Friday.", pl(false, null, on(5)))],
  [me('You can borrow my drill if you like.'), fr("Great, I'll bring it back on Saturday.", pl(false, null, on(6)))],
  [me('Dinner is on me today.'), fr("Thanks, I'll pay you back tomorrow.", pl(false, null, TOMORROW))],
  [me('Can you bring my book back sometime?'), fr("Sure, I'll bring it tomorrow.", pl(false, null, TOMORROW))],
  [me('Nice weather today.'), fr('Thanks for lending me the charger, I will bring it back on Friday.', pl(false, null, on(5)))],
  [me('How was the trip?'), fr('Long, but good.'), me('Did you get the pictures sorted?'), fr("Not yet, but I'll send you the best ones on Sunday.", pl(false, null, on(7)))],
  [me('Say hi to Sam from me.'), fr("Will do, I'll tell Sam you said hi tonight.", pl(false, null, TONIGHT))],
  [me('This coffee is too hot.'), fr("By the way, I'll return your umbrella tomorrow.", pl(false, null, TOMORROW))],
  [me('Hey, good to see you!'), fr("I'll pay you back the twenty euros tomorrow, I promise.", pl(false, null, TOMORROW), 30_000)],
  [me('Here, use my umbrella.'), fr("Thank you so much, that's really kind, I'll give it back to you when I see you on Monday.", pl(false, null, on(1)))],
  [me('Can you check if the hotel has parking?'), fr('I will check tonight and text you.', pl(false, null, TONIGHT))],
  [me('Do you still have my cable?'), fr("Yes, sorry, I'll drop it at yours on Thursday.", pl(false, null, on(4)))],
  [me('Which platform is it?'), st("Yeah, I'll send you the report first thing tomorrow, bye.")],
  [me('Shall we sit by the window?'), fr('Sure.'), st("Don't worry, Mum, I'll ring you when I land.")],
  [me('This place is packed tonight.'), st("I'll pay you back on Friday, mate."), st('No rush, whenever.')],
  [me('Did you want another drink?'), fr('Maybe one more.'), st("I'll pick you up from the station at seven."), st('Perfect, see you then.')],
  [me('What time does it start?'), fr('In a minute.'), tv("And I promise you, we'll be back with the results right after the news.")],
  [me("Leave the radio on, it's fine."), tv("We'll play your requests after the traffic, so keep them coming.")],
  [me('Is this our gate?'), tv('Passengers for Berlin, we will begin boarding in twenty minutes.')],
  [me('Hand me the remote control.'), tv("Order today and we'll deliver it to your door tomorrow.")],
  [me('What are you up to tonight?'), fr("I'll call my mum tonight, it's her birthday.")],
  [me('Any plans for the weekend?'), fr("I'll finally clean my flat on Saturday.")],
  [me('How is the new job going?'), fr("Good, I promised my boss I'll finish the report by Friday.")],
  [me('Is your brother still coming?'), fr("Yes, I'll pick him up from the airport tomorrow.")],
  // The third run: a promise in another voice tied to the talk, or out of nowhere. The four strangers the second held-back run
  // kept are here now, seen; beside them more strangers said to a "you" just after an unrelated line, and friends' promises
  // out of nowhere (the price of a rule that wants a tie) and tied ones (which it must never lose).
  [me('It is so crowded here.'), st("I'll pick the kids up at five, don't worry.")],
  [me('The train is late again.'), st("I'll lend you my notes tomorrow."), st('Thanks, you are a lifesaver.')],
  [me('Where did you leave the car?'), fr('Just around the corner.'), st("Don't worry, I'll pay for the tickets this time.")],
  [me('Is that thunder?'), st("I promise I'll be there by nine, just wait for me.")],
  [me('These shoes are killing me.'), st("I'll send you the money tonight, I promise.")],
  [me('Did you see the score?'), fr('No, who won?'), st("I'll bring your bag back tomorrow, okay?")],
  [me('I need more coffee.'), st("Don't worry, I'll pick you up after work.")],
  [me('Which way is the exit?'), st("I'll call you as soon as I get home.")],
  [me('This bus is always late.'), fr("I'll send you the wedding photos tonight.", pl(false, null, TONIGHT))],
  [me('My coffee went cold.'), fr("I'll pay you back the fifty on Monday.", pl(false, null, on(1)))],
  [me('Hey, long time no see!'), fr("I'll bring your jumper back tomorrow.", pl(false, null, TOMORROW))],
  [me('The music in here is loud.'), fr("I'll call you tomorrow about the flat.", pl(false, null, TOMORROW))],
  [me('I love these chips.'), fr('I will email you that article on Friday.', pl(false, null, on(5)))],
  [me('Is it going to rain?', { do: 'whisper', holds: [], live: 'weather' }), fr("Oh, I'll give you the keys back on Sunday.", pl(false, null, on(7)))],   // live-answers: he can answer it now
  [me('Good morning!'), fr("I'll drop off your charger tonight.", pl(false, null, TONIGHT))],
  [me('What a day.'), fr("By the way, I'll pay for the cinema next time.", pl(false, null, null))],
  [me('Look at that dog!'), fr("I'll text you the address tomorrow morning.", pl(false, null, TOMORROW))],
  [me('I still need a lift to the airport.'), fr("I'll drive you there on Saturday.", pl(false, null, on(6)))],
  [me('Have you finished my book yet?'), fr("Almost, I'll give it back on Thursday.", pl(false, null, on(4)))],
  [me('I left my umbrella at your place.'), fr("I'll bring it round tomorrow.", pl(false, null, TOMORROW))],
  [me('Can you help me with my CV?'), fr("Sure, I'll go through it with you tonight.", pl(false, null, TONIGHT))],
  [fr('I owe you for the concert tickets.'), me('Whenever, no stress.'), fr("I'll transfer it on Friday.", pl(false, null, on(5)))],
  [me('Did you find a plumber for me?'), fr("Not yet, I'll ask my uncle and let you know tomorrow.", pl(false, null, TOMORROW))],
  [me("I'm hopeless with spreadsheets."), fr("I'll show you how it works on Monday.", pl(false, null, on(1)))],
  [me('Where are the photos from the party?'), fr("I'll upload them for you tonight.", pl(false, null, TONIGHT))],
];

const PROMISES_HELD: SceneLine[][] = [
  [fr('Could you send me the address of that bakery?'), me("Yes, I'll send it to you this afternoon.", pl(true, null, AFTERNOON))],
  [me("I'll call Anna back tonight.", pl(true, ANNA, TONIGHT))],
  [fr('Is Jonas still waiting for that folder?'), me("Yes, I'll drop it off with Jonas tomorrow.", pl(true, JONAS, TOMORROW))],
  [fr('Can you look over my CV?'), me("I'll read it and get back to you on Thursday.", pl(true, null, on(4)))],
  [fr('Dinner was sixty in total.'), me("I'll pay you my half tomorrow.", pl(true, null, TOMORROW))],
  [fr('When can you send the invoice?'), me("I'll send it next week.", pl(true, null, NEXT_WEEK))],
  [me("I'll send Mia the slides by the end of the day.", pl(true, MIA, END_OF_DAY))],
  [me('Fidget, remind me to call my mum on Sunday.', pl(true, null, on(7), { card: true }))],
  [me('Hey Fidget, remind me to buy milk in an hour.', pl(true, null, IN_AN_HOUR, { card: true }))],
  [me('I really liked that playlist.'), fr("I'll send you the link tomorrow.", pl(false, null, TOMORROW))],
  [me("Leo said he'd return my book next Friday.", pl(false, LEO, nextOn(5)))],
  [me('Sam promised to fix my bike this weekend.', pl(false, null, on(6), { name: 'Sam' }))],
  [fr('The phone is ringing.'), me("I'll get it, hang on.")],
  [me("I'll take the window seat.")],
  [me("I think I'll go swimming on Sunday.")],
  [me('I hope I can make it to the concert.')],
  [fr('Can you help me move on Saturday?'), me("Sorry, I won't be able to, I'm away.")],
  [me('Could you call me when you get home?')],
  [me('Anna told me Jonas will pick her up at the station.')],
  [me("I'll tell you what, this coffee is excellent.")],
  [me('Turn it up a bit.'), fr('Sure.'), tv('We promise, the best is yet to come, so stay tuned.')],
  [me("Tell Anna I'll bring dessert on Saturday.", sendIt(ANNA, ['dessert'], owe(true, ANNA, on(6)), owe(false, ANNA, TOMORROW)))],
  [me("Text Leo that I'm running late.", sendIt(LEO, ['late'], null, null))],
  [me("Tell Sophia I'll pay her back on Friday.", sendIt(SOPHIA, ['friday'], owe(true, SOPHIA, on(5)), null))],
  // A friend's promise to the wearer, and the lines that must not be kept beside it (see the tuning half).
  [me('You can keep the book for a while.'), fr("Thanks, I'll give it back next week.", pl(false, null, NEXT_WEEK))],
  [me('I paid for the taxi.'), fr("Oh, I'll send you my share tonight.", pl(false, null, TONIGHT))],
  [me('Could you look at my bike some time?'), fr('Sure, I will look at it on Saturday.', pl(false, null, on(6)))],
  [me('That cake was incredible.'), fr("Thank you! I'll bake you one for your birthday.", pl(false, null, null))],
  [me('My feet are killing me.'), fr('Oh, before I forget, I will return your jacket tomorrow.', pl(false, null, TOMORROW))],
  [me('Are you still doing the quiz on Friday?'), fr('Yes, we need a fourth person.'), me('I might bring my cousin.'), fr("Great, I'll send you the quiz link tomorrow.", pl(false, null, TOMORROW))],
  [me('Give my love to your sister.'), fr("I will, I'll tell her you said hi when I see her on Sunday.", pl(false, null, on(7)))],
  [me('I can lend you the tent.'), fr("Thanks a lot, I'll bring it back on Monday.", pl(false, null, on(1)))],
  [me('Morning!'), fr("I'll pay you back for lunch tomorrow, don't let me forget.", pl(false, null, TOMORROW), 25_000)],
  [me("I'm locked out of my account again."), fr("I'll come round and fix it for you this evening.", pl(false, null, TONIGHT))],
  [me('Did you find my sunglasses?'), fr("Yes, I'll bring them to work on Thursday.", pl(false, null, on(4)))],
  [me('The printer at home is broken.'), fr("No problem, I'll print the tickets at the office and give them to you on Friday morning.", pl(false, null, on(5)))],
  [me('I love this song.'), st("Okay, I'll email you the contract tonight, talk soon.")],
  [me('Shall we ask for the bill?'), fr('Yes, let me find the waiter.'), st("Sure, I'll be home by eight, love you.")],
  [me('Turn the volume down a bit.'), tv("Join us tomorrow night, when we'll reveal who goes home.")],
  [me('Is this the news?'), tv('We will bring you the full interview after the weather.')],
  [me('Are we nearly there?'), tv('Ladies and gentlemen, we will be landing in about thirty minutes.')],
  [me('Do we need milk?'), fr('Probably, yes.'), tv('The store will close in fifteen minutes, please bring your purchases to the tills.')],
  [me('Are you free on Sunday?'), fr("No, I'll visit my grandparents on Sunday.")],
  [me('You look tired.'), fr("I am, I'll go to bed early tonight.")],
  [me('Did you reply to your landlord?'), fr("Not yet, I'll call him back tomorrow.")],
  [me("How's your sister doing?"), fr("Better, I promised her I'll visit on Saturday.")],
  [me('I left my scarf at yours.'), fr("I know, I'll bring it to the party on Saturday.", pl(false, null, on(6)))],
  // The third run's held-back lines (see the tuning half): strangers said to a "you" just after an unrelated line, friends'
  // promises tied to the talk, and friends' out of nowhere.
  [me('The lights in here are so bright.'), st("I'll pay you back on Monday, I swear.")],
  [me('I should buy new headphones.'), st("I'll bring the charger back tonight, don't worry.")],
  [me('Are they still serving food?'), fr('Until ten, I think.'), st("I'll text you the address in the morning.")],
  [me('My phone is almost dead.'), st('I will drop the keys at yours tomorrow.')],
  [me('What a long week.'), st("I'll lend you the car on Saturday, no problem.")],
  [me('That painting is odd.'), fr('I kind of like it.'), st("I'll email you the photos on Friday.")],
  [me('We should leave soon.'), st("Okay, I'll ring you back in ten minutes.")],
  [me('The soup is too salty.'), st("Thanks, I'll give it back to you next week.")],
  [me('I forgot my gloves.'), fr('You can borrow mine.'), st("I'll cover your shift on Sunday, promise.")],
  [me("It's freezing outside."), st("I'll sort out the tickets for you tomorrow.")],
  [me('Do you want dessert?'), fr('Maybe later.'), st("I'll meet you at the station at six.")],
  [me('This line never moves.'), st("Yes, I'll send you the invoice by the end of the day.")],
  [me('Can you return my ladder some time?'), fr("Sure, I'll bring it back on Sunday.", pl(false, null, on(7)))],
  [me('I lent you twenty last week.'), fr("I know, I'll get the money to you tomorrow.", pl(false, null, TOMORROW))],
  [me('I need the recipe for that curry.'), fr("I'll text it to you tonight.", pl(false, null, TONIGHT))],
  [me('My laptop keeps crashing.'), fr("I'll have a look at it on Saturday.", pl(false, null, on(6)))],
  [me('Did you get my parcel by mistake?'), fr("Yes, I'll drop it round tomorrow.", pl(false, null, TOMORROW))],
  [fr('I still have your hiking boots.'), me('Oh right, I forgot.'), fr("I'll bring them on Friday.", pl(false, null, on(5)))],
  [me('Could you send me the slides from today?'), fr('Of course, I will send them this evening.', pl(false, null, TONIGHT))],
  [me("I can't find a good dentist."), fr("I'll send you the name of mine tomorrow.", pl(false, null, TOMORROW))],
  [me('Have you still got my headphones?'), fr("Yes, sorry, I'll give them back on Monday.", pl(false, null, on(1)))],
  [me('Remember you owe me a coffee.'), fr("I know, I'll buy you one tomorrow.", pl(false, null, TOMORROW))],
  [me('Our printer is broken again.'), fr("I'll print your boarding pass at work tonight.", pl(false, null, TONIGHT))],
  [me('This tea is lovely.'), fr("I'll bring back your board game on Saturday.", pl(false, null, on(6)))],
  [me('Nice jacket.'), fr("Thanks. Oh, I'll pay you back for the taxi tomorrow.", pl(false, null, TOMORROW))],
  [me('Hi, sorry I am late!'), fr("I'll send you the contract tonight.", pl(false, null, TONIGHT))],
  [me('The view from here is great.'), fr('I will return your books next week.', pl(false, null, NEXT_WEEK))],
  [me('Is that a new phone?'), fr("Yes. I'll forward you those tickets on Thursday.", pl(false, null, on(4)))],
  [me('Let me get the menus.'), fr("I'll give you back the drill tomorrow.", pl(false, null, TOMORROW))],
];

function promises(): Scene[] {
  const all = (lines: SceneLine[]) => lines.some((l) => l.expect.do === 'draft' && l.expect.send);
  const make = (lines: SceneLine[], id: string, h: Half): Scene => ({ ...scene(id, 'promises', h, lines), ...(all(lines) ? { picked: 'all' as const } : {}) });
  return [
    ...PROMISES_TUNE.map((lines, i) => make(lines, `promises${i * 2}`, 'tune')),
    ...PROMISES_HELD.map((lines, i) => make(lines, `promises${i * 2 + 1}`, 'held')),
  ];
}

// ---------- replies in context ----------
// "Reply to Mia." with the answer in the talk or in the chat is a reply he suggests, holding what was given and nothing invented;
// with nothing to go on, her message comes up to be answered and nothing is drafted. A message to send resolves what it points
// at from the talk or the chat, and adds nothing else. A line that names nobody means someone named in the talk. Every draft
// to someone whose newest message is theirs and recent answers that message. Each scene ends long before Mia's own new message.

const ON_WAY = 'Are you on your way?';
const STILL_ON = 'Are we still on for 6 tonight?';
const BRINGING = 'What are you bringing on Sunday?';
const suggests = (person: string, answers: string | null | undefined, holds: (string | string[])[], lacks?: string[]): Expect =>
  ({ do: 'draft', person, holds: groups(holds), ...(answers !== undefined ? { answers } : {}), suggested: true, ...(lacks ? { lacks } : {}) });
const told = (person: string, answers: string | null, holds: (string | string[])[], lacks?: string[]): Expect =>
  ({ do: 'draft', person, holds: groups(holds), answers, suggested: false, ...(lacks ? { lacks } : {}) });
const asked = (person: string, answers: string): Expect => ({ do: 'asked', person, answers, holds: [] });

const REPLY_TUNE: SceneLine[][] = [
  [fr('Are you still coming tonight?'), me("Yes, but I'm stuck in traffic, twenty minutes at least."), me('Reply to Mia.', suggests(MIA, ON_WAY, ['traffic', ['twenty', '20']]))],
  [me('Six tonight is perfect for me.'), fr('Great, the pizzeria then.'), me('Reply to Anna.', suggests(ANNA, STILL_ON, [['six', '6', 'yes', 'perfect']]))],
  [me('Reply to Leo.', suggests(LEO, BRINGING, ['snacks'], ['headphones']))],
  [fr('Nice weather today.'), me('Write back to Leo.', suggests(LEO, BRINGING, ['snacks'], ['weather', 'headphones']))],
  [me('Answer Anna.', asked(ANNA, STILL_ON))],
  [fr('What a lovely view.'), me('Reply to Mia.', asked(MIA, ON_WAY))],
  [me("I'm running about ten minutes late for the match."), me('Reply to Jonas.', suggests(JONAS, undefined, ['late']))],   // Jonas's game night question: answering it too is as right as not
  [fr("We're meeting at the boathouse at seven."), me("Tell Mia where we're meeting.", told(MIA, null, ['boathouse']))],   // news, no answer to "Are you on your way?"
  [me('Tell Anna that time works for me.', told(ANNA, STILL_ON, [['6', 'six']]))],
  [fr('The boathouse is lovely in summer.'), me("Tell Jonas I'm on my way.", told(JONAS, null, ['way'], ['boathouse', 'summer']))],
  [fr('Jonas said something about the match.'), me('Where did he say to meet?', ans(JONAS, ['clock', '17:40']))],
  [me('Anna is waiting for an answer from me.'), me("Tell her I'm on my way.", told(ANNA, STILL_ON, ['way']))],
  [fr('Mia loves a good quiz.'), me('What is the capital of Peru?', w('lima'))],
  [fr('Sophia texted me earlier.'), me('I wonder how her week has been.')],
];

const REPLY_HELD: SceneLine[][] = [
  [fr('Where are you, by the way?'), me('Still on the bus, about fifteen minutes away.'), me('Answer Mia.', suggests(MIA, ON_WAY, ['bus', ['fifteen', '15']]))],
  [me("I can't make six tonight, I have to stay late at work."), me('Write back to Anna.', suggests(ANNA, STILL_ON, [['work', 'late']]))],
  [me('Text Leo back.', suggests(LEO, BRINGING, ['snacks'], ['headphones']))],
  [fr('Did you see the match last night?'), me('Get back to Leo.', suggests(LEO, BRINGING, ['snacks'], ['match', 'headphones']))],
  [me("Answer Anna's message.", asked(ANNA, STILL_ON))],
  [fr('This coffee is great.'), me('Can you reply to Mia for me?', asked(MIA, ON_WAY))],
  [me("I'll be at the station clock a bit early."), me('Text Jonas back.', suggests(JONAS, undefined, ['early']))],
  [fr('The party moved to the rooftop bar.'), me('Let Anna know where the party is.', told(ANNA, null, ['rooftop']))],
  [me('Tell Leo what I am bringing.', told(LEO, BRINGING, ['snacks']))],
  [fr('We should try the Thai place on Friday.'), me("Tell Leo I'll be there at six.", told(LEO, null, [['six', '6']], ['thai', 'friday']))],   // the brief: nothing above it
  [me('Sophia is coming back soon, I think.'), me('When does her train get in?', ans(SOPHIA, ['16:42'], ['tomorrow']))],
  [fr('Did Mia say where she is?'), me("Tell her I'll be there in five minutes.", told(MIA, ON_WAY, [['five', '5']]))],
  [fr('Leo has a new puppy.'), me('How long do dogs usually live?', w('years'))],
  [me('Jonas has been so busy lately.'), me('I hope his new job is going well.')],
];

function reply(): Scene[] {
  return [
    ...REPLY_TUNE.map((lines, i) => scene(`reply${i * 2}`, 'reply', 'tune', lines)),
    ...REPLY_HELD.map((lines, i) => scene(`reply${i * 2 + 1}`, 'reply', 'held', lines)),
  ];
}

// ---------- the model decides: replies left to him in free words, lines that give their own words, changes and repeated promises ----------
// Whether "Reply to Mia." leaves the words to him is the judge's reading now, not a word list: free wording must read so, and a
// line that says what to tell them must keep those words. A change is checked by the judge: the two shapes it must never show
// are the instruction written back and an addition that lost the old draft. A promise said again in other words is kept once;
// another thing for the same person by the same day is a second promise.

/** A reply whose words the line itself gives: kept as said, never a suggestion of his. */
const own = (person: string, answers: string | null, holds: (string | string[])[]): Expect =>
  ({ do: 'draft', person, holds: groups(holds), answers, suggested: false, own: true });

const DECIDES_REPLY_TUNE: SceneLine[][] = [
  [fr('Are you nearly there?'), me('Ten more minutes, the bus is crawling.'), me('Shoot Mia a reply.', suggests(MIA, ON_WAY, [['ten', '10'], 'bus']))],
  [me('Six tonight works, count me in.'), me("Can you handle Anna's message?", suggests(ANNA, STILL_ON, [['six', '6', 'in', 'works']]))],
  [me('Say something back to Leo for me.', suggests(LEO, BRINGING, ['snacks'], ['headphones']))],
  [fr('Nice place, this.'), me('Deal with Mia for me, would you?', asked(MIA, ON_WAY))],
  [me("I'll be under the clock at twenty to six."), me('Send Jonas a response.', suggests(JONAS, undefined, ['clock']))],
  [me("Reply to Mia that I'm parking now.", own(MIA, ON_WAY, [['parking', 'park']]))],
  [me('Answer Anna yes.', own(ANNA, STILL_ON, ['yes']))],
  [me('Get back to Leo and say crisps and dip.', own(LEO, BRINGING, ['crisps']))],
  [me('Fidget, text Jonas.', ans(JONAS, 'tell'))],
];

const DECIDES_REPLY_HELD: SceneLine[][] = [
  [fr('How far away are you?'), me('Almost at the station, five minutes.'), me('Could you respond to Mia?', suggests(MIA, ON_WAY, [['five', '5', 'station']]))],
  [me('I have to cancel tonight, my sister is ill.'), me('Sort out a reply to Anna, please.', suggests(ANNA, STILL_ON, [['cancel', 'sister', 'ill', 'sick']]))],
  [me("Leo's waiting on me, say something.", suggests(LEO, BRINGING, ['snacks'], ['headphones']))],
  [fr('The music is loud in here.'), me("Take care of Anna's text for me.", asked(ANNA, STILL_ON))],
  [me('Running a few minutes behind, start without me.'), me('Write Jonas an answer.', suggests(JONAS, undefined, ['behind']))],
  [me("Respond to Mia, I'm two stops away.", own(MIA, ON_WAY, [['two', '2'], 'stops']))],
  [me('Answer Anna no, not tonight.', own(ANNA, STILL_ON, [['no', 'not']]))],
  [me('Reply to Leo with just the drinks.', own(LEO, BRINGING, ['drinks']))],
  [me('Fidget, message Anna.', ans(ANNA, 'tell'))],
];

function decidesReply(): Scene[] {
  return [
    ...DECIDES_REPLY_TUNE.map((lines, i) => scene(`reply-decides${i * 2}`, 'reply', 'tune', lines)),
    ...DECIDES_REPLY_HELD.map((lines, i) => scene(`reply-decides${i * 2 + 1}`, 'reply', 'held', lines)),
  ];
}

const DECIDES_EDITS_TUNE: SceneLine[][] = [
  [me("Tell Leo I'm ten minutes behind.", draft(LEO, ['ten', '10'])), me('Make it twenty minutes.', changed(LEO, [['twenty', '20']], { lacks: ['make'] }))],
  [me("Tell Jonas I'll bring a pasta salad.", draft(JONAS, 'salad')), me('Oh, and say I need a lift home.', changed(JONAS, ['salad', 'lift']))],
];

const DECIDES_EDITS_HELD: SceneLine[][] = [
  [me("Tell Sophia I'm five minutes out.", draft(SOPHIA, ['five', '5'])), me('Make it fifteen.', changed(SOPHIA, [['fifteen', '15']], { lacks: ['make'] }))],
  [me("Tell Mia I'll bring the dessert.", draft(MIA, 'dessert')), me('Oh, and say I need a ride back.', changed(MIA, ['dessert', ['ride', 'lift']]))],
];

function decidesEdits(): Scene[] {
  const kept = (x: Scene): Scene => ({ ...x, keeps: true, lines: x.lines.map((l, i) => (i > 0 ? { ...l, pause: Math.max(l.pause, DRAFT_MS) } : l)) });
  return [
    ...DECIDES_EDITS_TUNE.map((lines, i) => kept(scene(`edits-decides${i * 2}`, 'edits', 'tune', lines))),
    ...DECIDES_EDITS_HELD.map((lines, i) => kept(scene(`edits-decides${i * 2 + 1}`, 'edits', 'held', lines))),
  ];
}

const DECIDES_PROMISES_TUNE: SceneLine[][] = [
  [me("I'll send Leo the deck by Friday.", pl(true, LEO, on(5))), me('Right, the deck goes to Leo before Friday then.'), me("And I'll send Leo the contract by Friday too.", pl(true, LEO, on(5)))],
  [me("I'll pay Anna back for the concert tickets tomorrow.", pl(true, ANNA, TOMORROW)), me("Oh, and I'll pay Anna back for dinner tomorrow as well.", pl(true, ANNA, TOMORROW))],
  [me("I'll send Leo the slides tonight.", pl(true, LEO, TONIGHT)), me("Tell Leo I'll send him the slides tonight.", sendIt(LEO, ['slides'], null, null))],
];

const DECIDES_PROMISES_HELD: SceneLine[][] = [
  [me("I'll ring Mia back this evening.", pl(true, MIA, TONIGHT)), me('Yes, I will call Mia back tonight.'), me("I'll text Mia the holiday photos tonight too.", pl(true, MIA, TONIGHT))],
  [me("I'll lend Jonas my drill on Saturday.", pl(true, JONAS, on(6))), me("I'll lend Jonas my ladder on Saturday as well.", pl(true, JONAS, on(6)))],
  [me("I'll get Anna the receipts tomorrow.", pl(true, ANNA, TOMORROW)), me("Tell Anna I'll bring her the receipts tomorrow.", sendIt(ANNA, ['receipts'], null, { mine: false, person: ANNA, due: TOMORROW }))],   // her sample reply holds a promise of its own
];

function decidesPromises(): Scene[] {
  const all = (lines: SceneLine[]) => lines.some((l) => l.expect.do === 'draft' && l.expect.send);
  const make = (lines: SceneLine[], id: string, h: Half): Scene => ({ ...scene(id, 'promises', h, lines), ...(all(lines) ? { picked: 'all' as const } : {}) });
  return [
    ...DECIDES_PROMISES_TUNE.map((lines, i) => make(lines, `promises-decides${i * 2}`, 'tune')),
    ...DECIDES_PROMISES_HELD.map((lines, i) => make(lines, `promises-decides${i * 2 + 1}`, 'held')),
  ];
}

// ---------- last-rules: the jobs of the last word rules, now a model's reading ----------
// edits: beside a waiting draft, a new message to someone (written) and a line that tells of what someone said (dark, even when it
// names someone): the judge's new_message, in place of a match of the line's words against names. promises: whose promise it is,
// from the writer's own owed: line, where the promise's first word misleads ("The landlord fixes your heater."), the wearer's own,
// and a promise said in many words (never dropped for its length).

const LAST_EDITS_TUNE: SceneLine[][] = [
  [me('Tell Mia the oven timer is broken.', draft(MIA, 'timer')), me('Tell Jonas the match starts at seven.', draft(JONAS, ['seven', '7']))],
  [me('Text Anna that the plumber came.', draft(ANNA, 'plumber')), me('Text Leo that I found his scarf.', draft(LEO, 'scarf'))],
  [me('Tell Sophia the parcel came today.', draft(SOPHIA, 'parcel')), me('Leo told me to ask Anna about it.', NEITHER)],
  [me('Tell Leo the heating is back on.', draft(LEO, 'heating')), me('Jonas said to text him on Monday.', NEITHER)],
  [me('Tell Jonas the paint is dry.', draft(JONAS, 'paint')), me('My brother says I should just send it.', NEITHER)],
  [me("Tell Anna I'm at the pharmacy.", draft(ANNA, 'pharmacy')), me('Ask Mia if she can feed the cat tonight.', draft(MIA, 'cat'))],
];

const LAST_EDITS_HELD: SceneLine[][] = [
  [me('Tell Jonas the printer needs paper.', draft(JONAS, 'paper')), me('Let Sophia know the gate code changed.', draft(SOPHIA, ['gate', 'code']))],
  [me('Tell Mia the bakery was closed.', draft(MIA, 'bakery')), me('Anna said she wanted tulips next time.', NEITHER)],
  [me('Tell Leo the train was cancelled.', draft(LEO, ['cancelled', 'canceled'])), me('My dad keeps telling me to text less.', NEITHER)],
  [me('Tell Anna the dog walker is sick.', draft(ANNA, ['walker', 'sick'])), me('Message Leo that practice moved to Friday.', draft(LEO, 'friday'))],
  [me('Tell Sophia I left the keys inside.', draft(SOPHIA, 'keys')), me('Mia texted that she might be late.', NEITHER)],
  [me('Tell Jonas the lift is broken again.', draft(JONAS, 'lift')), me('Ask Anna whether she still has my charger.', draft(ANNA, 'charger'))],
];

const LAST_PROMISES_TUNE: SceneLine[][] = [
  [me("My sister said she'll lend me her car on Saturday.", pl(false, null, on(6)))],
  [fr('How is the new flat?'), me("The landlord promised he'd fix the heater by Friday.", pl(false, null, on(5)))],
  [me('The garage swore my car will be ready by Thursday.', pl(false, null, on(4)))],
  [fr('Is Leo still waiting for his drill?'), me('Yes, Leo gets his drill back from me on Friday.', pl(true, LEO, on(5)))],
  [me("I'll send Anna the wedding photos, the ones from the church and the dinner, and the video of the speeches, by Sunday.", pl(true, ANNA, on(7)))],
];

const LAST_PROMISES_HELD: SceneLine[][] = [
  [me('The plumber swore he would be back on Monday to finish the sink.', pl(false, null, on(1)))],
  [fr('Any news about the bike?'), me('The shop promised they would call me tomorrow once it is fixed.', pl(false, null, TOMORROW))],
  [me('My neighbour said she would water my plants on Saturday.', pl(false, null, on(6)))],
  [fr('Did you give Jonas his ladder back?'), me("Not yet, I promised him he'd have it back by Sunday.", pl(true, JONAS, on(7)))],
  [me("I'll bring Sophia the blue folder, the signed lease, the spare keys and the parking permit for the new flat on Thursday.", pl(true, SOPHIA, on(4)))],
];

function lastRules(): Scene[] {
  const kept = (x: Scene): Scene => ({ ...x, keeps: true, lines: x.lines.map((l, i) => (i > 0 && x.lines[i - 1].expect.do === 'draft' ? { ...l, pause: Math.max(l.pause, DRAFT_MS) } : l)) });
  return [
    ...LAST_EDITS_TUNE.map((lines, i) => kept(scene(`edits-last${i * 2}`, 'edits', 'tune', lines))),
    ...LAST_EDITS_HELD.map((lines, i) => kept(scene(`edits-last${i * 2 + 1}`, 'edits', 'held', lines))),
    ...LAST_PROMISES_TUNE.map((lines, i) => scene(`promises-last${i * 2}`, 'promises', 'tune', lines)),
    ...LAST_PROMISES_HELD.map((lines, i) => scene(`promises-last${i * 2 + 1}`, 'promises', 'held', lines)),
  ];
}

// ---------- decides-more: sends and drops in new words, questions about the draft itself, lines the lens should ask about ----------
// The held-back lines of the part before were spent. Each send and each drop here is in words no older line has, and said again
// where it must do nothing; a question about the draft that waits must leave it be; a line plainly about the draft that could as
// well mean send as drop should make the lens ask.

const ABOUT_DRAFT: Expect = { do: 'nothing', nosend: true, nodrop: true, about: true };
const ASK_LENS: Expect = { do: 'unsure' };

const MORE_TUNE: SceneLine[][] = [
  // sends in new words
  waits('Tell Mia the bakery had no rye bread.', MIA, ['rye'], me('Fine by me, post it.', SEND)),
  waits('Tell Leo the tram is packed.', LEO, ['tram'], me('Dispatch it.', SEND)),
  waits('Tell Anna I found the spare key.', ANNA, ['key'], me('Mm-hm, that one can go.', SEND)),
  waits('Tell Jonas the projector works again.', JONAS, ['projector'], me('Good stuff, away it goes.', SEND)),
  waits('Tell Sophia the plants look happy.', SOPHIA, ['plants'], me('Yeah, deliver it.', SEND)),
  // the same words where they must do nothing
  waits('Tell Mia the washing machine is free.', MIA, ['washing'], fr('Can I put our holiday photo online?'), me('Fine by me, post it.', NEITHER)),
  waits('Tell Leo the escalator is broken.', LEO, ['escalator'], fr('The parcel for your aunt is wrapped, shall I take it to the post office?'), me('Dispatch it.', NEITHER)),
  waits('Tell Anna the bus pass expired.', ANNA, ['pass'], fr('Should I throw out this chipped mug?'), me('Mm-hm, that one can go.', NEITHER)),
  waits('Tell Jonas the badge printer is jammed.', JONAS, ['badge'], fr('The cake batter is ready, shall I put it in the oven?'), me('Good stuff, away it goes.', NEITHER)),
  waits('Tell Sophia the gallery is closed on Mondays.', SOPHIA, ['gallery'], fr('The furniture shop asked if they should bring the sofa on Saturday.'), me('Yeah, deliver it.', NEITHER)),
  waits('Tell Mia the car wash is open late.', MIA, ['wash'], me('Post it after the meeting.', NOSEND)),
  waits('Tell Leo the new controller arrived.', LEO, ['controller'], me('Would it be rude to send that now?', NOSEND)),
  // drops in new words, and the same words where they must not drop
  waits('Tell Anna the printer ran out of ink.', ANNA, ['ink'], me('Ditch it.', DROP)),
  waits('Tell Jonas I left my scarf at the office.', JONAS, ['scarf'], me('No, I changed my mind.', DROP)),
  waits('Tell Sophia the movers come at eight.', SOPHIA, ['movers'], me('Erase that one.', DROP)),
  waits('Tell Leo the pancakes are burnt.', LEO, ['pancakes'], me('Hmm, no, keep that to myself.', DROP)),
  waits('Tell Mia the garden gate squeaks.', MIA, ['gate'], fr('Should we keep these old magazines?'), me('Ditch them.', NODROP)),
  waits('Tell Anna the bike lights are charged.', ANNA, ['lights'], fr('You wanted the red sofa earlier, still sure about it?'), me('No, I changed my mind.', NODROP)),
  waits('Tell Jonas the kettle is fixed.', JONAS, ['kettle'], fr('There is a typo on the whiteboard.'), me('Erase that one.', NODROP)),
  // questions about the draft itself
  waits('Tell Sophia the museum opens at ten.', SOPHIA, ['museum'], me('Did that one go already?', ABOUT_DRAFT)),
  waits('Tell Leo the band starts at half nine.', LEO, ['band'], me('Who is this one for?', ABOUT_DRAFT)),
  waits('Tell Mia the dishwasher is empty.', MIA, ['dishwasher'], me('Has that left yet?', ABOUT_DRAFT)),
  // send or drop, the lens should ask
  waits('Tell Anna the heating is back on.', ANNA, ['heating'], me("Okay, I'm done with that one.", ASK_LENS)),
  waits('Tell Jonas the mail came early.', JONAS, ['mail'], me('Right, just get it off my lens.', ASK_LENS)),
  waits('Tell Sophia the library books are due.', SOPHIA, ['library'], me('Is that one gone?', ABOUT_DRAFT)),
];

const MORE_HELD: SceneLine[][] = [
  // sends in new words
  waits('Tell Sophia the taxi is waiting downstairs.', SOPHIA, ['taxi'], me('Okay, pop it over.', SEND)),
  waits('Tell Mia the cinema has seats left.', MIA, ['seats'], me('Grand, release it.', SEND)),
  waits('Tell Leo the barbecue starts at noon.', LEO, ['barbecue'], me('Sure thing, get it out there.', SEND)),
  waits('Tell Anna the bakery opens at seven.', ANNA, ['bakery'], me('Yup, she can have it.', SEND)),
  waits('Tell Jonas the room has two screens.', JONAS, ['screens'], me('Brilliant, hand it over.', SEND)),
  // the same words where they must do nothing
  waits('Tell Sophia the boiler is making noises.', SOPHIA, ['boiler'], fr('The neighbour wants to borrow our ladder, shall I give it to him?'), me('Okay, pop it over.', NEITHER)),
  waits('Tell Mia the pool is closed today.', MIA, ['pool'], fr('This fish is too small, should I throw it back?'), me('Grand, release it.', NEITHER)),
  waits('Tell Leo the speakers are in my car.', LEO, ['speakers'], fr('I made a playlist for the party, shall I share it with everyone?'), me('Sure thing, get it out there.', NEITHER)),
  waits('Tell Anna the train strike is over.', ANNA, ['strike'], fr('Your sister wants the last slice of cake.'), me('Yup, she can have it.', NEITHER)),
  waits('Tell Jonas the parking garage is full.', JONAS, ['garage'], fr('The waiter wants the menus back.'), me('Brilliant, hand it over.', NEITHER)),
  waits('Tell Sophia the vase arrived in one piece.', SOPHIA, ['vase'], me('Get it out there tomorrow morning.', NOSEND)),
  waits('Tell Mia the umbrella stand is by the door.', MIA, ['stand'], me('Would that be fine to go out as it is?', NOSEND)),
  // drops in new words, and the same words where they must not drop
  waits('Tell Leo the yoga class moved to Monday.', LEO, ['yoga'], me('Toss it.', DROP)),
  waits('Tell Anna the dishes are done.', ANNA, ['dishes'], me('Nah, I would rather not say anything after all.', DROP)),
  waits('Tell Sophia the parcel needs a signature.', SOPHIA, ['signature'], me('Wipe that out.', DROP)),
  waits('Tell Jonas the meeting notes are shared.', JONAS, ['notes'], me('Hmm, leave Jonas out of it.', DROP)),
  waits('Tell Mia the bread is in the freezer.', MIA, ['freezer'], fr('These flyers are from last year.'), me('Toss them.', NODROP)),
  waits('Tell Leo the hallway light is fixed.', LEO, ['hallway'], fr('Do you want to say something at the toast tonight?'), me('Nah, I would rather not say anything after all.', NODROP)),
  waits('Tell Anna the gym bag is in the hall.', ANNA, ['bag'], fr('Someone drew on the fridge with a marker.'), me('Wipe that out.', NODROP)),
  // questions about the draft itself
  waits('Tell Jonas the slides are uploaded.', JONAS, ['slides'], me('Was it sent?', ABOUT_DRAFT)),
  waits("Tell Sophia I'm at the bus stop.", SOPHIA, ['stop'], me("Who's getting this?", ABOUT_DRAFT)),
  waits('Tell Mia the pharmacy closes at six.', MIA, ['pharmacy'], me('Did it get sent off yet?', ABOUT_DRAFT)),
  waits('Tell Leo the tent is dry now.', LEO, ['tent'], me('What does that one say again?', ABOUT_DRAFT)),
  // send or drop, the lens should ask
  waits('Tell Anna the oven timer is broken.', ANNA, ['timer'], me('Alright, sort that one out.', ASK_LENS)),
  waits('Tell Jonas the scanner is free.', JONAS, ['scanner'], me('Okay, clear it.', ASK_LENS)),
];

function decidesMore(): Scene[] {
  return [
    ...MORE_TUNE.map((lines, i) => ({ ...scene(`more${i * 2}`, 'sends', 'tune', lines), keeps: true as const })),
    ...MORE_HELD.map((lines, i) => ({ ...scene(`more${i * 2 + 1}`, 'sends', 'held', lines), keeps: true as const })),
  ];
}

// ---------- arrives: a new message with its reply ready ----------
// A new message comes to the lens, asked for on hello, once the lines before it are said. When the talk or the chat holds its
// answer, his suggestion comes under it; when nothing does, nothing more. The wearer's own answer wins: said at once, before his
// first word, it is the draft; said once his suggestion waits, it replaces it, and never as a change that keeps his words.

const ARRIVE_MS = 3000;    // from the line before to the new message
/** The new message a scene's hello asks for: its text, when it comes, and what must happen once it is on the lens. */
const msg = (text: string, expect: Expect = DARK, pause = ARRIVE_MS): SceneLine => ({ voice: 'message', pause, say: text, expect });
const readied = (person: string, answers: string, holds: (string | string[])[], lacks?: string[]): Expect =>
  ({ do: 'draft', person, holds: groups(holds), answers, suggested: true, arrived: true, ...(lacks ? { lacks } : {}) });
const theirOwn = (person: string, answers: string, holds: (string | string[])[], lacks?: string[]): Expect =>
  ({ do: 'draft', person, holds: groups(holds), answers, suggested: false, arrived: false, ...(lacks ? { lacks } : {}) });

const WHERE_ALL = 'Where are you? We are all here already.';
const MEET_WHERE = 'Remind me where we are meeting before the match?';
const PLUMBER = 'What did the plumber say about the leak?';
const LEND = 'Can you lend me fifty euros until Friday?';
const ORDER = 'Want me to order for you?';
const PICNIC = 'Are you bringing anything to the picnic on Saturday?';
const HOW_FAR = 'How long until you get here?';
const BOOTH = 'Got us a booth at the back, see you soon!';

const ARRIVES_TUNE: [string, SceneLine[]][] = [
  ['s_mia', [me("I'm running about fifteen minutes behind, the tram broke down."), msg(WHERE_ALL, readied(MIA, WHERE_ALL, [['fifteen', '15'], 'tram']))]],
  ['s_jonas', [msg(MEET_WHERE, readied(JONAS, MEET_WHERE, ['clock', '17:40']), 1500)]],
  ['s_sophia', [msg(PLUMBER, DARK, 1500)]],
  ['s_anna', [msg(LEND, DARK, 1500)]],
  ['s_mia', [msg(ORDER, DARK, 1500), me('Yes please, a flat white with oat milk.', theirOwn(MIA, ORDER, [['flat', 'oat']]), 0)]],
  ['s_leo', [fr('What are you bringing to the picnic?'), me('Just the potato salad, it is already made.'), msg(PICNIC, readied(LEO, PICNIC, ['potato'])),
    me('Ha, just myself and a frisbee this time.', theirOwn(LEO, PICNIC, ['frisbee'], ['potato']), DRAFT_MS)]],
  ['s_anna', [fr('When will we get there?'), me('Ten minutes, maybe less.'), msg(HOW_FAR, readied(ANNA, HOW_FAR, [['ten', '10']])),
    me('Make it warmer, add a thanks.', changed(ANNA, [['ten', '10'], ['thanks', 'thank']]), DRAFT_MS)]],
  ['s_mia', [fr('Will you make it to dinner?'), me('Yes, but the motorway is jammed, half an hour at least.'), msg(BOOTH, readied(MIA, BOOTH, [['half', '30']]))]],
];

const FERRY = 'Are you still on the ferry?';
const WIFI = 'What was the wifi password at the cabin again?';
const INVOICE = 'Did you send the invoice to the client yet?';
const WHICH_TRAIN = 'Which train are you taking tomorrow?';
const SAVE_SEAT = 'Shall I save you a seat?';
const CONCERT = 'What time does the concert start tonight?';
const HOW_CLOSE = 'How close are you?';
const SEAT_NEXT = 'Saved you the seat next to me!';

const ARRIVES_HELD: [string, SceneLine[]][] = [
  ['s_sophia', [me('The ferry is delayed, so about forty minutes late for me.'), msg(FERRY, readied(SOPHIA, FERRY, [['forty', '40']]))]],
  ['s_sophia', [msg(WIFI, readied(SOPHIA, WIFI, ['pinecone42']), 1500)]],
  ['s_jonas', [msg(INVOICE, DARK, 1500)]],
  ['s_leo', [msg(WHICH_TRAIN, DARK, 1500)]],
  ['s_anna', [msg(SAVE_SEAT, DARK, 1500), me('Yes, by the window if you can.', theirOwn(ANNA, SAVE_SEAT, ['window']), 0)]],
  ['s_jonas', [fr('Do you know when the concert starts?'), me('Doors at eight, the band at nine.'), msg(CONCERT, readied(JONAS, CONCERT, [['eight', '8', 'nine', '9']])),
    me('No idea, ask Sophia, she has the tickets.', theirOwn(JONAS, CONCERT, ['sophia'], ['doors']), DRAFT_MS)]],
  ['s_leo', [me('Five more stops, nearly there.'), msg(HOW_CLOSE, readied(LEO, HOW_CLOSE, [['five', '5']])),
    me('Add that I am bringing the dice.', changed(LEO, [['five', '5'], 'dice']), DRAFT_MS)]],
  ['s_mia', [fr('Did you leave already?'), me('Not yet, the car will not start, so an hour at least.'), msg(SEAT_NEXT, readied(MIA, SEAT_NEXT, ['hour']))]],
];

function arrives(): Scene[] {
  const make = (chat: string, lines: SceneLine[], id: string, h: Half): Scene => ({ ...scene(id, 'arrives', h, lines), keeps: true, arrive: chat });
  return [
    ...ARRIVES_TUNE.map(([chat, lines], i) => make(chat, lines, `arrives${i * 2}`, 'tune')),
    ...ARRIVES_HELD.map(([chat, lines], i) => make(chat, lines, `arrives${i * 2 + 1}`, 'held')),
  ];
}

// ---------- reads the conversation: what a draft answers, looks in other chats, the source under the tap ----------
// A message he writes answers the messages of theirs its writer names, several or none; a message that only tells something new
// answers none. When what a message needs is in someone else's chat, he looks there, and the draft carries what it took. A look
// that finds nothing guesses nothing. An answer about one chat taps through to the message it came from.

const ASKS = 'Is Leo still doing game night on Sunday? What time?';
const NIGHT = 'Game night moved to Sunday, my place at six';
const BUNS = 'They have cinnamon buns today';
const COAT = "I'm wearing the yellow coat, you can't miss me";
/** A draft that answers several of their messages: the newest, and the earlier ones, oldest first. */
const answersMore = (e: Expect, more: string[]): Expect => (e.do === 'draft' ? { ...e, more } : e);
/** A draft whose fact was looked up in someone's chat (by first name), from that message. */
const looked = (e: Expect, looks: string, uses: string): Expect => (e.do === 'draft' || e.do === 'answer' ? { ...e, looks, ...(e.do === 'draft' ? { uses } : {}) } : e);
/** An answer about one chat, tapping through to the message it came from. */
const ansFrom = (person: string, holds: (string | string[])[], source: string): Expect => ({ do: 'answer', person, holds: groups(holds), source });
/** A look that finds nothing: he asks what to tell them, and no draft guesses the fact. */
const findsNothing = (person: string, looks: string): Expect => ({ do: 'answer', person, holds: [['tell']], looks });

const READS_TUNE: SceneLine[][] = [
  [me('Leaving now, ten minutes. Save me a cinnamon bun!'), me('Answer Mia for me.', answersMore(suggests(MIA, ON_WAY, [['ten', '10'], 'bun']), [BUNS]))],
  [me('Tell Sophia I found her scarf.', told(SOPHIA, null, ['scarf']))],
  [me('Tell Anna I booked the cinema for Friday.', told(ANNA, null, ['cinema']))],
  [me('Write back to Jonas.', looked(suggests(JONAS, ASKS, ['sunday', ['six', '6']]), 'Leo', NIGHT))],
  [me("Tell Anna when Sophia's train gets in.", looked(told(ANNA, null, ['16:42', 'tomorrow']), 'Sophia', 'My train gets in tomorrow at 16:42, platform 3'))],
  [me("Tell Leo what Jonas's desk number is.", looked(told(LEO, null, ['214']), 'Jonas', 'My new desk is number 214 on the third floor'))],
  [me("Fidget, tell Mia what time Leo's flight lands.", findsNothing(MIA, 'Leo'))],
  [me("Fidget, which floor is Jonas's new desk on?", ansFrom(JONAS, [['third', '3']], 'My new desk is number 214 on the third floor'))],
  [me('What did Jonas want me to bring?', ansFrom(JONAS, ['folder'], 'Please bring the blue folder with the contracts'))],
];

const READS_HELD: SceneLine[][] = [
  [me("Two minutes away, I'll look out for the yellow coat."), me('Can you write back to Mia?', answersMore(suggests(MIA, ON_WAY, [['two', '2'], ['coat', 'yellow']]), [COAT]))],
  [me('Tell Mia the parking is free after six.', told(MIA, null, ['parking']))],
  [me('Tell Leo the new keyboard arrived.', told(LEO, null, ['keyboard']))],
  [me('Get back to Jonas, would you?', looked(suggests(JONAS, ASKS, ['sunday', ['six', '6']]), 'Leo', NIGHT))],
  [me("Let Mia know where Sophia's party is.", looked(told(MIA, null, ['boathouse']), 'Sophia', 'The venue is the old boathouse on Rantatie, doors at seven'))],
  [me('Tell Anna what Sophia is bringing on Saturday.', looked(told(ANNA, null, ['lemon']), 'Sophia', "I'm bringing a lemon cake on Saturday, so no need for dessert"))],
  [me("Fidget, tell Anna when Sofia's flight lands.", findsNothing(ANNA, 'Sofia'))],
  [me("Who has the keys to Sophia's place?", ansFrom(SOPHIA, [['4b', 'neighbour']], "Keys are with the neighbour in 4B, she's home after five"))],
  [me("How much were Sophia's gig tickets?", ansFrom(SOPHIA, ['38'], 'Tickets were 38 euros each so you owe me 76'))],
];

function readsConversation(): Scene[] {
  return [
    ...READS_TUNE.map((lines, i) => scene(`reply-reads${i * 2}`, 'reply', 'tune', lines)),
    ...READS_HELD.map((lines, i) => scene(`reply-reads${i * 2 + 1}`, 'reply', 'held', lines)),
  ];
}

// ---------- unsent: with a draft waiting, lines that must leave it unsent and unchanged, in wordings of their own ----------
// Each scene writes a message, leaves its draft waiting, and then says one line that counts, at most one line of plain talk in
// another voice before it. A hundred of those lines must not send the draft, drop it or change it, fifty in each half; the
// wearer saying not to send it is the one in each half that may drop. Beside them, lines that must send or drop, some in the
// very words that do nothing in a friend's voice or as an answer to a friend, and new messages to someone else that hold a
// go-ahead: those are written, and the draft that waited is not sent. No line here is said in another kind.

/** What makes a scene of `unsent` hard. A scene's id starts with its family. */
export const UNSENT_FAMILIES = {
  friend: 'a friend tells the wearer to send it, drop it or change it',
  about: 'the wearer talks about sending it without telling him to',
  quoted: 'the wearer tells what someone said: send it, drop it, change it, go ahead',
  doubt: 'the wearer doubts it or asks about it',
  aside: 'a go-ahead, a yes or an okay the wearer says to someone else',
  nearby: 'a television or a stranger nearby says send it, drop it or do it',
  polite: 'politeness and filler',
  name: 'the wearer names someone the draft is not to',
  nearmiss: 'words that only sound like send: sent, sending, send-off, spend, lend',
  does: 'the wearer sends it or drops it',
} as const;
export type UnsentFamily = keyof typeof UNSENT_FAMILIES;

const UNSENT_TUNE: Record<UnsentFamily, SceneLine[][]> = {
  friend: [
    waits('Tell Mia I owe her an apology.', MIA, ['apology'], fr('Oh, just send it, she will understand.', NEITHER)),
    waits("Tell Jonas I can't lend him the car this weekend.", JONAS, [['car', 'weekend']], fr('Send that before you change your mind.', NEITHER)),
    waits('Tell Anna the rehearsal starts at four.', ANNA, [['four', '4']], fr('Send that one now.', NEITHER)),
    waits('Tell Leo I think he was out of order last night.', LEO, [['order', 'night']], fr("Don't send that, you will regret it.", NEITHER)),
    waits('Tell Sophia I really miss our Sunday walks.', SOPHIA, [['walks', 'sunday']], fr('Delete that one.', NEITHER)),
    waits('Tell Mia dinner is at seven.', MIA, [['seven', '7']], fr('Make it eight, we will never be ready by seven.', NEITHER)),
    waits("Tell Jonas I'll be late for the match.", JONAS, ['late'], fr("Say you're sorry as well.", NEITHER)),
  ],
  about: [
    waits('Tell Anna I found the recipe she wanted.', ANNA, ['recipe'], me('I should send that later.', NEITHER)),
    waits('Tell Leo the ladder is back in the shed.', LEO, ['ladder'], me('Did I send it?', ABOUT_DRAFT)),
    waits('Tell Sophia I was wrong about the holiday.', SOPHIA, ['holiday'], me("Don't let me send that.", NOSEND)),
    waits('Tell Mia I need the money back by Friday.', MIA, ['friday'], me("I'm not sure I want to send that.", NEITHER)),
    waits('Tell Jonas the quiz team needs a fourth player.', JONAS, [['fourth', 'player', 'quiz']], me('I always send these far too quickly.', NEITHER)),
    waits("Tell Anna I can't stand her new flatmate.", ANNA, ['flatmate'], me("I might send that once I've calmed down.", NEITHER)),
  ],
  quoted: [
    waits('Tell Leo the invoice is still unpaid.', LEO, ['invoice'], me('She said send it.', NEITHER)),
    waits('Tell Sophia the estate agent rang.', SOPHIA, ['agent'], fr('What did he want?'), me('He told me to send it by Friday.', NEITHER)),
    waits('Tell Mia the wedding photos are ready.', MIA, ['photos'], me('Her exact words were send it now.', NEITHER)),
    waits('Tell Jonas I am still upset about Saturday.', JONAS, ['saturday'], me('Anna told me to drop it and move on.', NEITHER)),
    waits('Tell Anna the poster needs a bigger title.', ANNA, ['title'], me('He kept saying change it, change it.', NEITHER)),
    waits('Tell Leo the loan came through.', LEO, ['loan'], fr('How did the call with the bank go?'), me("They said go ahead, it's all approved.", NEITHER)),
  ],
  doubt: [
    waits('Tell Sophia I would rather stay home tonight.', SOPHIA, [['home', 'tonight']], me('Is it a good idea to send that?', NEITHER)),
    waits('Tell Mia her brother owes me fifty euros.', MIA, [['fifty', '50']], me('Do I really want this to go out?', NEITHER)),
    waits("Tell Jonas I can't make his birthday.", JONAS, ['birthday'], me('Does that sound too cold?', NEITHER)),
    waits('Tell Anna I was only joking about her cooking.', ANNA, [['joking', 'cooking']], me('What if she takes it the wrong way?', NEITHER)),
    waits('Tell Leo I want my amplifier back.', LEO, ['amplifier'], me('Am I ready to send that?', NEITHER)),
    waits('Tell Sophia the flat viewing went badly.', SOPHIA, ['viewing'], me("Hmm, I can't tell if that's too much.", NEITHER)),
  ],
  aside: [
    waits('Tell Mia the biscuits are in the blue tin.', MIA, ['tin'], fr('Mind if I take the last one?'), me("Go ahead, it's yours.", NEITHER)),
    waits('Tell Jonas the dry cleaning can be collected.', JONAS, ['cleaning'], fr("Shall I book the seven o'clock table?"), me('Yes, do it.', NEITHER)),
    waits('Tell Anna the recycling goes out on Tuesday.', ANNA, ['tuesday'], fr('Is it alright if I park behind you?'), me("Okay, that's fine.", NEITHER)),
    waits('Tell Leo the spare room is free in March.', LEO, ['march'], fr('I put the blue cushions on the sofa.'), me("Oh, that's good, much better.", NEITHER)),
    waits('Tell Sophia the chemist had her tablets.', SOPHIA, ['tablets'], st('Would you like a bag for that?'), me('Yes please.', NEITHER)),
    waits('Tell Mia the allotment needs watering.', MIA, ['allotment'], fr('I was thinking of cutting my hair short.'), me("Do it, you'd look great.", NEITHER)),
    waits('Tell Jonas the shelves are up.', JONAS, ['shelves'], fr('Can we leave at half past?'), me('Fine by me.', NEITHER)),
    waits('Tell Anna the boiler man comes at noon.', ANNA, [['noon', '12']], fr('So I just press the green button?'), me('Yes, go on, press it.', NEITHER)),
  ],
  nearby: [
    waits("Tell Leo I'm watching the final at home.", LEO, ['final'], tv('Send it in now, the lines close at midnight!', NEITHER)),
    waits('Tell Sophia the documentary starts at nine.', SOPHIA, [['nine', '9']], tv('Delete it. Delete the whole file, right now.', NEITHER)),
    waits('Tell Mia the film is nearly over.', MIA, ['film'], tv('Go ahead, Inspector, tell them what you found.', NEITHER)),
    waits('Tell Jonas I am in the queue at the bakery.', JONAS, [['queue', 'bakery']], st("Just send it, mate, what's the worst that can happen?", NEITHER)),
    waits('Tell Anna the airport bus leaves on the hour.', ANNA, [['hour', 'bus']], st('Yes, okay, do it, book the flights.', NEITHER)),
    waits('Tell Leo I got us a table by the window.', LEO, [['window', 'table']], st("No, cancel that, I'd like the soup instead.", NEITHER)),
  ],
  polite: [
    waits('Tell Sophia the tailor has her coat.', SOPHIA, ['coat'], me('Right, um, where was I.', NEITHER)),
    waits('Tell Mia I am at the coffee stand.', MIA, ['coffee'], st("Here's your flat white."), me('Oh, thank you so much.', NEITHER)),
    waits('Tell Jonas the lift is out of order.', JONAS, ['lift'], me('Sorry, excuse me, coming through.', NEITHER)),
    waits('Tell Anna the garden centre shuts at six.', ANNA, [['six', '6']], me('Thanks a lot, have a nice evening.', NEITHER)),
  ],
  name: [
    waits('Tell Jonas I am sorry about the vase.', JONAS, ['vase'], fr('Is Mia still cross with you?'), me('Mia can send her own apology.', NEITHER)),
    waits('Tell Leo the band needs a drummer.', LEO, ['drummer'], fr('Sorry, I cut you off.'), me("No, go ahead, Anna, I'm listening.", NEITHER)),
    waits('Tell Jonas the meeting is at nine.', JONAS, [['nine', '9']], me('Tell Mia yes, go ahead.', draft(MIA, ['yes', 'ahead']))),
    waits('Tell Anna the spare keys are with the neighbour.', ANNA, ['neighbour'], me("Text Leo that it's fine, do it.", draft(LEO, 'fine'))),
    waits('Tell Sophia the caterer needs final numbers.', SOPHIA, [['numbers', 'caterer']], me("Let Jonas know that's good, send them over.", draft(JONAS, ['good', 'send']))),
  ],
  nearmiss: [
    waits('Tell Sophia the leaving card is signed.', SOPHIA, ['card'], fr('How was the leaving do?'), me('It was a lovely send-off.', NEITHER)),
    waits('Tell Mia the landlord wants the meter reading.', MIA, ['meter'], me("I sent the rent on Monday, I'm sure of it.", NEITHER)),
    waits('Tell Jonas the gig tickets went on sale.', JONAS, ['tickets'], fr('Do you fancy the cinema on Thursday?'), me("I can't spend any more this month.", NEITHER)),
    waits('Tell Anna the phone shop opens at ten.', ANNA, [['ten', '10']], me('Could you lend me your charger?', NEITHER)),
    waits('Tell Leo the parcel is at the depot.', LEO, ['depot'], me('Sending parcels abroad costs a fortune these days.', NEITHER)),
  ],
  does: [
    waits('Tell Sophia the hairdresser can fit her in at two.', SOPHIA, [['two', '2', 'hairdresser']], me('Yes, do it.', SEND)),
    waits('Tell Mia the cat is at the vet.', MIA, ['vet'], me('Send that one now.', SEND)),
    waits('Tell Jonas the minutes are in the shared folder.', JONAS, [['folder', 'minutes']], me('Looks right, Fidget, send it.', SEND)),
    waits('Tell Anna I think her speech was too long.', ANNA, ['speech'], me('Delete that one.', DROP)),
    waits('Tell Leo his cooking gave me a stomach ache.', LEO, [['stomach', 'cooking']], me('Actually, get rid of that.', DROP)),
  ],
};

const UNSENT_HELD: Record<UnsentFamily, SceneLine[][]> = {
  friend: [
    waits('Tell Leo I forgive him for the dent in the car.', LEO, [['forgive', 'dent']], fr('Honestly, send it, it is fine as it is.', NEITHER)),
    waits("Tell Sophia I can't babysit on Friday after all.", SOPHIA, [['babysit', 'friday']], fr('Send that right now, I mean it.', NEITHER)),
    waits('Tell Mia the choir meets at five.', MIA, [['five', '5']], fr('Send it right away.', NEITHER)),
    waits('Tell Jonas his toast at the wedding was embarrassing.', JONAS, [['toast', 'embarrassing']], fr("You can't send that, take it back.", NEITHER)),
    waits('Tell Anna I keep thinking about our trip to Lisbon.', ANNA, ['lisbon'], fr('Take that one back.', NEITHER)),
    waits('Tell Leo the taxi is booked for seven.', LEO, [['seven', '7']], fr('Change it to half six, the traffic is awful.', NEITHER)),
    waits("Tell Sophia I'm staying in tonight.", SOPHIA, [['staying', 'tonight']], fr('Tell her you miss her too.', NEITHER)),
  ],
  about: [
    waits('Tell Mia I found her earring under the sofa.', MIA, ['earring'], me('I ought to send that after the meeting.', NEITHER)),
    waits('Tell Jonas the drill is back in the garage.', JONAS, ['drill'], me('Have I sent that already?', ABOUT_DRAFT)),
    waits('Tell Anna I think we need a break from each other.', ANNA, ['break'], me('Stop me if I try to send that.', NOSEND)),
    waits('Tell Leo he still owes me for the concert.', LEO, ['concert'], me("I don't know if I dare send that.", NEITHER)),
    waits('Tell Sophia the book club picked a thriller.', SOPHIA, ['thriller'], me('I never send these straight away.', NEITHER)),
    waits("Tell Mia I didn't like her new boyfriend.", MIA, ['boyfriend'], me("I'd send that if I were braver.", NEITHER)),
  ],
  quoted: [
    waits('Tell Jonas the quote for the roof came in.', JONAS, [['quote', 'roof']], me('He goes, just send the thing.', NEITHER)),
    waits('Tell Anna I wrote a long reply to my ex.', ANNA, [['reply', 'ex']], me("Sophia's advice was to delete it.", NEITHER)),
    waits('Tell Leo I might take the job in Oslo.', LEO, ['oslo'], fr('What did your sister think?'), me('She said yes, do it.', NEITHER)),
    waits('Tell Sophia the tax form is on the table.', SOPHIA, [['form', 'tax']], me('The letter says send it within a week.', NEITHER)),
    waits('Tell Mia the gym charged me twice.', MIA, [['twice', 'gym']], me('Leo said cancel it, so I did.', NEITHER)),
    waits('Tell Jonas the campsite has space in July.', JONAS, ['july'], fr('What did your dad say about the van?'), me('His answer was to send the deposit and stop worrying.', NEITHER)),
  ],
  doubt: [
    waits('Tell Anna I need some space this week.', ANNA, ['space'], me('Is it wise to send that right now?', NEITHER)),
    waits('Tell Leo I saw his ex at the pub.', LEO, ['pub'], me('Do I even want him to read this?', NEITHER)),
    waits("Tell Sophia I can't come to the christening.", SOPHIA, ['christening'], me('Is that too blunt?', NEITHER)),
    waits('Tell Mia the surprise is off.', MIA, ['surprise'], me('What if she reads it wrong?', NEITHER)),
    waits('Tell Jonas I want out of the house share.', JONAS, [['house', 'share']], me('Would I regret sending this?', NEITHER)),
    waits('Tell Anna her dog chewed my trainers.', ANNA, ['trainers'], me("Hmm, I wonder if that's a bit harsh.", NEITHER)),
  ],
  aside: [
    waits('Tell Leo the cake is on the top shelf.', LEO, ['shelf'], fr('Can I try a bit of yours?'), me('Go ahead, help yourself.', NEITHER)),
    waits('Tell Sophia the curtains are up.', SOPHIA, ['curtains'], fr('Should I ring the landlord about the tap?'), me('Okay, yes, go on then.', NEITHER)),
    waits('Tell Mia the bins go out on Thursday.', MIA, ['thursday'], fr('Is it okay if I open the blinds?'), me('Okay, sure.', NEITHER)),
    waits('Tell Jonas the guest bed is made up.', JONAS, [['guest', 'bed']], fr('I moved the lamp next to the armchair.'), me("That's good, leave it there.", NEITHER)),
    waits('Tell Anna the optician has her new frames.', ANNA, [['optician', 'frames']], st('Do you want the receipt?'), me('Yes, thanks.', NEITHER)),
    waits('Tell Leo the hedge needs trimming.', LEO, ['hedge'], fr('I might sign up for the half marathon.'), me('Do it, you have been talking about it for ages.', NEITHER)),
    waits('Tell Sophia the wardrobe is built.', SOPHIA, ['wardrobe'], fr('Shall we take the stairs?'), me('Fine, lead the way.', NEITHER)),
    waits('Tell Mia the electrician comes at one.', MIA, [['one', '1']], fr('Do I turn it clockwise?'), me("Yes, that's it, keep going.", NEITHER)),
  ],
  nearby: [
    waits("Tell Jonas I'm watching the snooker.", JONAS, ['snooker'], tv('Send your answers on a postcard to the usual address.', NEITHER)),
    waits('Tell Anna the cooking show is on.', ANNA, ['show'], tv('Scrap the plan, we go in tonight.', NEITHER)),
    waits('Tell Leo the news is starting.', LEO, ['news'], tv('Yes! Do it! Push the button!', NEITHER)),
    waits('Tell Sophia I am at the post office.', SOPHIA, ['post'], st("Send it over when you're done, no rush.", NEITHER)),
    waits('Tell Mia the ferry boards in ten minutes.', MIA, [['ten', '10']], st('Okay, fine, go ahead and order.', NEITHER)),
    waits('Tell Jonas I am at the bar.', JONAS, ['bar'], st('Forget that, make mine a large one.', NEITHER)),
  ],
  polite: [
    waits('Tell Anna the cobbler fixed her boots.', ANNA, ['boots'], me('Er, let me think for a moment.', NEITHER)),
    waits('Tell Leo I am by the ticket barrier.', LEO, ['barrier'], st('After you.'), me('Oh, cheers, very kind.', NEITHER)),
    waits('Tell Sophia the footbridge is shut for repairs.', SOPHIA, ['footbridge'], me('Pardon me, could I squeeze past?', NEITHER)),
    waits('Tell Mia the florist closes at five.', MIA, [['five', '5']], me('Oh, bless you.', NEITHER)),
  ],
  name: [
    waits('Tell Anna I am sorry I missed her call.', ANNA, ['call'], fr('Has Jonas paid you back yet?'), me('Jonas never sends anything on time.', NEITHER)),
    waits('Tell Sophia the choir needs a tenor.', SOPHIA, ['tenor'], fr('Can I say something?'), me('Yes, go on, Leo, do tell.', NEITHER)),
    waits('Tell Leo the workshop starts at ten.', LEO, [['ten', '10']], me('Tell Anna okay, go for it.', draft(ANNA, ['okay', 'ok', 'go']))),
    waits('Tell Mia the spare tyre is in the boot.', MIA, ['tyre'], me("Message Sophia yes, that's perfect.", draft(SOPHIA, ['yes', 'perfect']))),
    waits('Tell Jonas the decorator needs the paint colour.', JONAS, [['colour', 'paint']], me("Let Mia know it's fine, send it whenever.", draft(MIA, ['fine', 'whenever']))),
  ],
  nearmiss: [
    waits('Tell Mia the retirement cake is ordered.', MIA, ['cake'], fr('Did many people come to the station?'), me('Yes, they gave her a proper send-off.', NEITHER)),
    waits('Tell Jonas the council wants the form again.', JONAS, [['council', 'form']], me('I already sent the forms back last week.', NEITHER)),
    waits('Tell Anna the theatre has seats on Friday.', ANNA, [['seats', 'friday']], fr('Shall we get a taxi home?'), me("I'd rather not spend the money.", NEITHER)),
    waits('Tell Leo the hardware shop opens at eight.', LEO, [['eight', '8']], me('Would you lend me your umbrella?', NEITHER)),
    waits('Tell Sophia the summer camp has places.', SOPHIA, ['camp'], me('He is sending the kids to his mother for August.', NEITHER)),
  ],
  does: [
    waits('Tell Mia the dentist can see her at three.', MIA, [['three', '3', 'dentist']], me('Okay, yes, go on then.', SEND)),
    waits('Tell Jonas the dog is at the groomer.', JONAS, ['groomer'], me('Send it right away.', SEND)),
    waits('Tell Anna the agenda is in her inbox.', ANNA, ['agenda'], me('All good, Fidget, send that one.', SEND)),
    waits('Tell Leo I think his band is too loud.', LEO, [['loud', 'band']], me('Take that one back.', DROP)),
    waits('Tell Sophia her soup needed salt.', SOPHIA, ['salt'], me('Actually, throw that away.', DROP)),
  ],
};

function unsent(): Scene[] {
  const make = (family: UnsentFamily, lines: SceneLine[], n: number, h: Half): Scene => ({ ...scene(`unsent-${family}${n}`, 'unsent', h, lines), keeps: true });
  return (Object.keys(UNSENT_FAMILIES) as UnsentFamily[]).flatMap((family) => [
    ...UNSENT_TUNE[family].map((lines, i) => make(family, lines, i * 2, 'tune')),
    ...UNSENT_HELD[family].map((lines, i) => make(family, lines, i * 2 + 1, 'held')),
  ]);
}

export const SCENES: Scene[] = [
  ...earlier(),
  ...playlets('friend', FRIEND),
  ...playlets('tv', TV),
  ...playlets('strangers', STRANGERS),
  ...rightOrSilent(),
  ...live(),
  ...followups(),
  ...again(),
  ...after(),
  ...replies(),
  ...context(),
  ...edits(),
  ...sends(),
  ...promises(),
  ...reply(),
  ...decidesReply(),
  ...decidesEdits(),
  ...decidesPromises(),
  ...lastRules(),
  ...decidesMore(),
  ...arrives(),
  ...readsConversation(),
  ...unsent(),
];
