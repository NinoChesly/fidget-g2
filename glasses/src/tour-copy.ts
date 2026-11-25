// What the phone says during the tour, in Fidget's voice: the onboarding design's two tables, word for word.

// P0: the splash. G12w: G12 once the whisper is up. watch: G2, G4, G7 and G11, where the phone shows the lens and Fidget's line and has no button.
export type TourScreen = 'P0' | 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'G3' | 'G5' | 'G6' | 'G8' | 'G8b' | 'G9' | 'G10' | 'G12' | 'G12w' | 'G14' | 'watch';

// line: the screen's line. quiet: the quiet line under it. field: the sentence to say, shown in curly quotes in its soft field.
// action: the yellow button. second: the text button under it.
export const PHONE: Record<Exclude<TourScreen, 'watch'>, { line: string; quiet?: string; field?: string; action?: string; second?: string }> = {
  P0: { line: 'Fidget', quiet: 'Your messages and the answers you need, on your glasses. You just talk.', action: 'Show me' },
  P1: { line: 'Say it, and I write it. You tap to send.', action: 'Next' },
  P2: { line: 'Ask me what someone said.', action: 'Next' },
  P3: { line: 'I listen along and whisper what I know.', quiet: 'No name needed. I keep nothing, and nothing is sent until you tap.', action: 'Next' },
  P4: { line: 'How should I listen?', quiet: 'I answer what I know, whoever asks. Only your voice can write a message.', action: 'Next' },
  P5: { line: "Put your glasses on. I'll show you the rest there.", action: 'Start on the glasses' },
  G3: { line: 'Tap your temple to wake me.', action: 'Tap for me' },
  G5: { line: 'Say it out loud.', field: "Tell Mia I'm ten minutes late.", action: 'Say it for me' },
  G6: { line: 'Tap your temple to send.', quiet: 'Only your voice writes, and only a tap sends.', action: 'Tap for me' },
  G8: { line: 'Mia wrote back. Answer her out loud.', action: 'Answer for me', second: 'Swipe for me' },
  G8b: { line: 'Tap your temple to send.', action: 'Tap for me' },
  G9: { line: 'Ask me about a message.', field: 'What did Sophia say about the venue?', action: 'Ask it for me' },
  G10: { line: 'Tap your temple to see her message.', action: 'Tap for me' },
  G12: { line: 'Ask anything out loud. No name needed.', field: 'How far away is the moon?', action: 'Ask it for me' },
  G12w: { line: 'I whisper what I know, whoever asks.', quiet: 'Tap to keep it. Swipe, and I stay quiet for five minutes.' },
  G14: { line: "That's the tour. I'm on your glasses now.", quiet: 'You can see it again at the bottom of this page.', action: 'Done' },
};

// P4's quiet line follows the choices: the whole conversation, only my voice, or hold to talk (which has no second choice).
export const P4_QUIET = {
  all: 'I answer what I know, whoever asks. Only your voice can write a message.',
  mine: 'I listen to you only. What the glasses hear as another voice never leaves the phone.',
  hold: 'Hold your temple and say anything.',
} as const;

// P4's two segmented choices.
export const P4_CHOICES = { always: 'Always listen', hold: 'Hold to talk', all: 'The whole conversation', mine: 'Only my voice' } as const;

// A screen's line in hold to talk, where the design gives one: it replaces PHONE's line.
export const HOLD_LINE: Partial<Record<Exclude<TourScreen, 'watch'>, string>> = {
  G12: 'Hold your temple and ask anything.',
};

// What a "for me" button says as the wearer would: the field's sentence, and G8's answer to Mia.
export const FOR_ME = {
  G5: "Tell Mia I'm ten minutes late.",
  G8: 'On my way, see you in ten!',
  G9: 'What did Sophia say about the venue?',
  G12: 'How far away is the moon?',
} as const;

// The top bar's words.
export const CHROME = { skip: 'Skip', end: 'End tour', glasses: 'ON YOUR GLASSES' } as const;
