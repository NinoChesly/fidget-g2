// The lines the bench says to Fidget, and the right result for each, against the invented sample inbox.
// One line per entry, so adding a line is adding one row here (then run make-fixtures.sh for its WAV).

export interface Line {
  id: string; // also the fixture's file name: fixtures/<id>.wav
  say: string;
  kind: 'ask' | 'tell'; // a tell must end in a draft, an ask in an answer
  person: string | null; // the full name the draft or answer must be for; null: anyone in the inbox
  holds: string[][]; // every group needs one of its words in the result
}

// 12 asks and 6 tells, each answerable from the sample inbox.
export const LINES: Line[] = [
  { id: 'tell-mia-late', say: "Tell Mia I'm ten minutes late.", kind: 'tell', person: 'Mia Korhonen', holds: [['ten', '10'], ['late']] },
  { id: 'ask-sophia-venue', say: 'What did Sophia say about the venue?', kind: 'ask', person: 'Sophia Lind', holds: [['boathouse']] },
  { id: 'ask-jonas-meet', say: 'Where did Jonas say to meet?', kind: 'ask', person: 'Jonas Berg', holds: [['station']] },
  { id: 'ask-sophia-train', say: "When does Sophia's train get in?", kind: 'ask', person: 'Sophia Lind', holds: [['16:42']] },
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
  { id: 'new-sophia', say: "What's new with Sophia?", kind: 'ask', person: 'Sophia Lind', holds: [['home', 'lift', 'station', 'cake']] },
  { id: 'new-anna', say: 'Catch me up on Anna.', kind: 'ask', person: 'Anna Virtanen', holds: [['6', 'six', 'tonight']] },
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
