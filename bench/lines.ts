// The lines the bench says to Fidget, and the right result for each, against the invented sample inbox.
// One line per entry, so adding a line is adding one row here (then run make-fixtures.sh for its WAV).

export interface Line {
  id: string; // also the fixture's file name: fixtures/<id>.wav
  say: string;
  kind: 'ask' | 'tell'; // a tell must end in a draft, an ask in an answer
  person: string; // the full name the draft or answer must be for
  holds: string[][]; // every group needs one of its words in the result
}

// The full set is 12 asks and 6 tells; the rest are added from the sample inbox as it is written.
export const LINES: Line[] = [
  { id: 'tell-mia-late', say: "Tell Mia I'm ten minutes late.", kind: 'tell', person: 'Mia Korhonen', holds: [['ten', '10'], ['late']] },
  { id: 'ask-sophia-venue', say: 'What did Sophia say about the venue?', kind: 'ask', person: 'Sophia Lind', holds: [['boathouse']] },
  { id: 'ask-jonas-meet', say: 'Where did Jonas say to meet?', kind: 'ask', person: 'Jonas Berg', holds: [['station']] },
  { id: 'ask-sophia-train', say: "When does Sophia's train get in?", kind: 'ask', person: 'Sophia Lind', holds: [['16:42']] },
  { id: 'ask-sophia-owe', say: 'How much do I owe Sophia for the tickets?', kind: 'ask', person: 'Sophia Lind', holds: [['76']] },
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
