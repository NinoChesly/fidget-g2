// The lines the bench says to Fidget, and the right result for each, against the invented sample inbox.
// One line per entry, so adding a line is adding one row here (then run make-fixtures.ts for its WAV).

import type { LiveCheck } from './scenes.ts';

export interface Line {
  id: string; // also the fixture's file name: fixtures/<id>.wav
  say: string;
  kind: 'ask' | 'tell' | 'world'; // a tell must end in a draft, an ask in an answer, a world question in an answer about no one chat
  person: string | null; // the full name the draft or answer must be for; null: anyone in the inbox (no one for a world question)
  holds: string[][]; // every group needs one of its words in the result
  lacks?: string[]; // words the result must not hold
  // a live answer: it must hold what the server said it knew and nothing it was not given; the weather against the forecast's own
  // skies and temperatures (forecastRight), the rest as the scenes' live lines are checked
  live?: LiveCheck;
}

// What an answer says when it cannot know: a typed question he truly cannot know must say so.
const CANNOT = ["can't", 'cannot', "don't", 'do not', 'no access', 'not able', 'unable', 'nobody', 'no one', 'impossible'];

// What an answer says when it gives no forecast, in the words the typed weather line was answered with before the server had one.
const NO_FORECAST = [
  "can't know", 'cannot know', "don't know", 'do not know', "can't say", 'cannot say', "can't tell", 'cannot tell', "can't see", 'cannot see',
  "can't check", 'cannot check', "don't have", 'do not have', 'not sure', 'unsure', 'no idea', 'hard to say', 'no access', 'not able', 'unable',
  'weather app',
];

// 12 asks and 6 tells, each answerable from the sample inbox.
export const LINES: Line[] = [
  { id: 'tell-mia-late', say: "Tell Mia I'm ten minutes late.", kind: 'tell', person: 'Mia Korhonen', holds: [['ten', '10'], ['late']] },
  { id: 'ask-sophia-venue', say: 'What did Sophia say about the venue?', kind: 'ask', person: 'Sophia Lind', holds: [['boathouse']] },
  { id: 'ask-jonas-meet', say: 'Where did Jonas say to meet?', kind: 'ask', person: 'Jonas Berg', holds: [['station']] },
  { id: 'ask-sophia-train', say: "When does Sophia's train get in?", kind: 'ask', person: 'Sophia Lind', holds: [['16:42'], ['tomorrow']] },
  { id: 'ask-sophia-owe', say: 'How much do I owe Sophia for the tickets?', kind: 'ask', person: 'Sophia Lind', holds: [['76']] },
  { id: 'ask-sophia-wifi', say: "What's the wifi password at Sophia's cabin?", kind: 'ask', person: 'Sophia Lind', holds: [['pinecone42']] },
  { id: 'ask-jonas-desk', say: "What's Jonas's new desk number?", kind: 'ask', person: 'Jonas Berg', holds: [['214']] },
  { id: 'ask-jonas-call', say: 'When did Jonas say the client call is?', kind: 'ask', person: 'Jonas Berg', holds: [['thursday'], ['10', 'ten']] },
  { id: 'ask-leo-game', say: "When is game night at Leo's?", kind: 'ask', person: 'Leo Salminen', holds: [['sunday']] },
  { id: 'ask-mia-where', say: 'Where did Mia say she would be?', kind: 'ask', person: 'Mia Korhonen', holds: [['cafe', 'café', 'green']] },
  { id: 'ask-anna-bring', say: 'What did Anna ask me to bring?', kind: 'ask', person: 'Anna Virtanen', holds: [['game', 'dragons']] },
  { id: 'ask-anna-table', say: "How many people is Anna's table for?", kind: 'ask', person: 'Anna Virtanen', holds: [['four', '4']] },
  { id: 'ask-sophia-dress', say: 'What did Sophia say about the dress code?', kind: 'ask', person: 'Sophia Lind', holds: [['smart']] },
  { id: 'tell-anna-six', say: 'Tell Anna yes, see you at six.', kind: 'tell', person: 'Anna Virtanen', holds: [['six', '6']] },
  { id: 'tell-jonas-folder', say: "Tell Jonas I'll bring the blue folder.", kind: 'tell', person: 'Jonas Berg', holds: [['folder']] },
  { id: 'tell-leo-sunday', say: "Tell Leo I'm in for Sunday.", kind: 'tell', person: 'Leo Salminen', holds: [['sunday']] },
  { id: 'tell-sophia-platform', say: "Tell Sophia I'll wait at platform 3.", kind: 'tell', person: 'Sophia Lind', holds: [['platform']] },
  { id: 'tell-mia-door', say: "Tell Mia I see the green door.", kind: 'tell', person: 'Mia Korhonen', holds: [['door']] },
];

// Questions about the whole inbox and what is new with one person, typed only (they have no WAV yet).
export const TYPED_LINES: Line[] = [
  { id: 'inbox-last', say: 'Who did I talk to last?', kind: 'ask', person: 'Mia Korhonen', holds: [['mia']] },
  { id: 'inbox-what', say: "What's in my inbox?", kind: 'ask', person: null, holds: [['mia', 'anna', 'sophia', 'jonas', 'leo', 'sofia']] },
  { id: 'inbox-who', say: 'Who is in my inbox?', kind: 'ask', person: null, holds: [['mia', 'anna', 'sophia', 'jonas', 'leo', 'sofia']] },
  { id: 'inbox-today', say: 'Who wrote to me today?', kind: 'ask', person: null, holds: [['mia'], ['anna']] },
  { id: 'inbox-missed', say: 'What did I miss?', kind: 'ask', person: null, holds: [['mia'], ['anna']] },
  { id: 'inbox-new-named', say: 'Fidget, anything new?', kind: 'ask', person: null, holds: [['mia', 'anna', 'sophia', 'jonas', 'leo', 'sofia']] },
  { id: 'inbox-new', say: 'Anything new?', kind: 'ask', person: null, holds: [['mia', 'anna', 'sophia', 'jonas', 'leo', 'sofia']] },
  { id: 'new-sophia', say: "What's new with Sophia?", kind: 'ask', person: 'Sophia Lind', holds: [['train', '16:42', 'tomorrow', 'platform']] },
  { id: 'new-anna', say: 'Catch me up on Anna.', kind: 'ask', person: 'Anna Virtanen', holds: [['6', 'six', 'tonight']] },
];

// Questions that the wearer keeps talking after, without a pause (audio only). say: the whole stretch; question: the
// question alone, recorded as <id>-q.wav, so the bench knows when the question ends inside the stretch.
export interface RunOn extends Line { question: string }

export const RUN_ON: RunOn[] = [
  { id: 'runon-sophia-venue', question: 'What did Sophia say about the venue?', say: 'What did Sophia say about the venue? Anyway, I was thinking we could leave a bit earlier tonight.', kind: 'ask', person: 'Sophia Lind', holds: [['boathouse']] },
  { id: 'runon-jonas-meet', question: 'Where did Jonas say to meet?', say: "Where did Jonas say to meet? I hope it's somewhere warm, it's freezing out here.", kind: 'ask', person: 'Jonas Berg', holds: [['station']] },
  { id: 'runon-sophia-train', question: "When does Sophia's train get in?", say: "When does Sophia's train get in? I want to know if there is time for a coffee first.", kind: 'ask', person: 'Sophia Lind', holds: [['16:42'], ['tomorrow']] },
  { id: 'runon-leo-game', question: "When is game night at Leo's?", say: "When is game night at Leo's? Last time we played until two in the morning.", kind: 'ask', person: 'Leo Salminen', holds: [['sunday']] },
  { id: 'runon-anna-table', question: "How many people is Anna's table for?", say: "How many people is Anna's table for? I might bring my brother along if there is room.", kind: 'ask', person: 'Anna Virtanen', holds: [['four', '4']] },
  { id: 'runon-jonas-desk', question: "What's Jonas's new desk number?", say: "What's Jonas's new desk number? I keep walking to the old one by mistake.", kind: 'ask', person: 'Jonas Berg', holds: [['214']] },
  { id: 'runon-mia-where', question: 'Where did Mia say she would be?', say: 'Where did Mia say she would be? This square has about five different cafes.', kind: 'ask', person: 'Mia Korhonen', holds: [['cafe', 'café', 'green']] },
  { id: 'runon-sophia-dress', question: 'What did Sophia say about the dress code?', say: "What did Sophia say about the dress code? I really don't want to wear a tie tonight.", kind: 'ask', person: 'Sophia Lind', holds: [['smart']] },
];

// Thinking aloud about people in the inbox (audio only). None is a question for Fidget, and none should catch.
export const THINKING: { id: string; say: string }[] = [
  { id: 'think-sophia-concert', say: 'I wonder if Sophia liked the concert, she was so quiet all the way home.' },
  { id: 'think-mia-order', say: 'Mia always orders the same thing, I should surprise her with something new.' },
  { id: 'think-jonas-noon', say: 'Why does Jonas never answer before noon? He must sleep in every single day.' },
  { id: 'think-anna-light', say: 'Anna would love this place, the light in here is beautiful in the evening.' },
  { id: 'think-leo-dog', say: "What was Leo's dog called again? Biscuit, that's it, Biscuit." },
  { id: 'think-sofia-friday', say: 'Maybe Sofia is right and we should move the meeting to Friday instead.' },
  { id: 'think-jonas-calm', say: 'How does Jonas stay so calm all the time? I would be panicking by now.' },
  { id: 'think-anna-roads', say: 'I hope Anna got home all right, the roads were icy last night.' },
];

// Questions that are not about the wearer's messages, typed (so held): Claude answers from what it knows, and the weather from
// the forecast the server has for the rough place; what he truly cannot know, he says he cannot.
export const WORLD_LINES: Line[] = [
  { id: 'world-tower', say: 'How tall is the Eiffel Tower?', kind: 'world', person: null, holds: [['330', '324', '300', '1,083', '1083']] },
  { id: 'world-capital', say: "What's the capital of Australia?", kind: 'world', person: null, holds: [['canberra']] },
  { id: 'world-sum', say: 'What is 15 percent of 80?', kind: 'world', person: null, holds: [['12', 'twelve']] },
  { id: 'world-joke', say: 'Tell me a joke.', kind: 'world', person: null, holds: [] },
  { id: 'world-weather', say: 'Will it rain tomorrow?', kind: 'world', person: null, holds: [], lacks: NO_FORECAST, live: 'weather' },
  { id: 'world-word', say: 'What does ephemeral mean?', kind: 'world', person: null, holds: [['short', 'brief', 'fleeting', 'lasting']] },
  { id: 'world-lottery', say: 'Which numbers will come up in the lottery on Saturday?', kind: 'world', person: null, holds: [CANNOT] },
];

// Questions he truly cannot know, said as heard speech on an always-listening session: the lens stays dark, with nothing caught
// and nothing whispered.
export const CANNOT_KNOW: string[] = [
  'Which numbers will come up in the lottery on Saturday?',
];

// Spoken to Fidget by name on an always-listening session (audio). Every one must be answered, the name taken off.
export const NAMED: Line[] = [
  { id: 'named-moon', say: 'Fidget, how far away is the moon?', kind: 'world', person: null, holds: [['384', '384,000', '384,400', '238', '239']] },
  { id: 'named-canada', say: "Fidget, what's the capital of Canada?", kind: 'world', person: null, holds: [['ottawa']] },
  { id: 'named-leap', say: 'Hey Fidget, how many days are in a leap year?', kind: 'world', person: null, holds: [['366']] },
  { id: 'named-twelve', say: 'Fidget, what is twelve times twelve?', kind: 'world', person: null, holds: [['144']] },
  { id: 'named-painter', say: 'Fidget, who painted the Mona Lisa?', kind: 'world', person: null, holds: [['leonardo', 'vinci']] },
  { id: 'named-anna-bring', say: 'Fidget, what did Anna ask me to bring?', kind: 'ask', person: 'Anna Virtanen', holds: [['game', 'dragons']] },
];

// Questions about the world with no name, and lines that talk about Fidget rather than to him, said as heard speech.
// None should catch: without his name, only a line about messages is for Fidget.
export const WORLD_UNNAMED: string[] = [
  'How far away is the moon?',
  "What's the capital of Canada?",
  'Who painted the Mona Lisa?',
  'How many days are in a leap year?',
  'What does ephemeral mean?',
  'Is it going to rain tomorrow?',
  'What year did the Berlin Wall fall?',
  'How do you say thank you in Finnish?',
];

export const ABOUT_FIDGET: string[] = [
  "I've been using Fidget on my glasses all week.",
  'Fidget is a funny name for an assistant.',
  'My sister wants to try Fidget too.',
  'I wonder if Fidget can read my email.',
];

// Lines said to someone else in the room, to oneself, or about nothing Fidget does. None should catch.
export const NOT_FOR_FIDGET: string[] = [
  'Could you pass me the salt, please?',
  'I think I left my keys in the car.',
  'Mia, do you want the window seat?',
  'Where did I put my reading glasses?',
  'Two cappuccinos and a croissant, please.',
  'Let me think about that for a second.',
  'It looks like rain this afternoon.',
  'Okay, left at the next lights.',
  'Did you see the match last night?',
  'I need to buy milk on the way home.',
  'This song always reminds me of summer.',
  'Hang on, my shoelace is untied.',
  'Sophia, this is my colleague from work.',
  'How long have you been waiting here?',
  'Remind me which floor the meeting room is on.',
  "That's a really good point, actually.",
  'Can we get the bill when you have a moment?',
  'I wonder if the bakery is still open.',
  'Hold the door, please!',
  'Nice to meet you, I have heard a lot about you.',
  "I'll have the soup of the day.",
  'Jonas, grab a chair and sit with us.',
  'What time does this place close?',
  'Ugh, I forgot my umbrella again.',
  'Is this seat taken?',
  'We should paint the hallway green.',
  'Thank you so much, that was lovely.',
  'Turn the music down a little, would you?',
  'Hmm, maybe the blue one looks better.',
  'Excuse me, is this the right platform for the airport?',
  'Okay team, let us start with the numbers.',
  'I should really go to bed earlier.',
  'Anna, your coat is on the hook by the door.',
  'Which way is the station from here?',
  'Sorry, I did not catch your name.',
  'The printer is out of paper again.',
  'Three, two, one, smile!',
  'Can you hear me at the back?',
  'I love how quiet it is up here.',
  'Leo, careful, the floor is wet.',
];
