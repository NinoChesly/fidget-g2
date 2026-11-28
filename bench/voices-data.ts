// The voices bench's speakers and lines (voices.ts plays them, make-fixtures.ts records them): the sample's people, each in a stock
// ElevenLabs voice of their own, saying who they are and then four lines of their own; and four voices nobody knows, three of them
// like one of the people (a lookalike of Jonas, of Leo, and of the wearer).

/** The voice of each speaker, by ElevenLabs' id: Leo's and Sophia's are those of the `knows` script's Leo and of its table. */
export const PEOPLE_VOICES: Record<string, string> = {
  leo: 'bIHbv24MWmeRgasZH58o', mia: 'EXAVITQu4vr4xnSDxMaL', jonas: 'cjVigY5qzO86Huf0OWal', sophia: 'Xb7hH8MSUJpSbSDYk0k2', anna: 'XrExE9yKIg1WjnnlVkGX',
  'stranger-jonas': 'iP95p4xoKVk53GoZ742B', 'stranger-leo': 'TX3LPaxmHKxFdv7VOQHJ', 'stranger-wearer': 'FGY2WhTYpPnrIDTdsKH5', stranger: 'JBFqnCBsd6RMkjVDRZzb',
};
const STRANGER_LINES = ['Could you pass the bread, please?', "I think it's going to rain later.", 'We should order another bottle.', 'My sister lives in Turku now.'];
export const BENCH_VOICES: readonly { who: string; intro: string | null; lines: string[] }[] = [
  { who: 'leo', intro: "Hi, I'm Leo, nice to meet you.", lines: ["My birthday's on the fourteenth of December.", "I'll bring the board game on Sunday.", "We're climbing again on Thursday.", 'Honestly, this lasagne is perfect.'] },
  { who: 'mia', intro: "Hi, I'm Mia, nice to meet you.", lines: ["I'm moving to Tampere in January.", 'Tulips are my favourite, always have been.', 'Can you send me the photos tonight?', "I'm running a bit late tomorrow."] },
  { who: 'jonas', intro: "Hi, I'm Jonas, nice to meet you.", lines: ['My new desk is on the third floor.', "I'm training for the half marathon in May.", 'The match starts at six, by the station.', "I'll call you after work."] },
  { who: 'sophia', intro: "Hi, I'm Sophia, nice to meet you.", lines: ["The gig is on the twelfth, don't forget.", 'My train gets in at four forty two.', 'The venue changed to the old library.', 'I owe you twenty euros, remember.'] },
  { who: 'anna', intro: "Hi, I'm Anna, nice to meet you.", lines: ["I'm allergic to nuts, just so you know.", "We're still on for six?", 'My new flat has a balcony.', 'The kids loved the zoo.'] },
  ...['stranger-jonas', 'stranger-leo', 'stranger-wearer', 'stranger'].map((who) => ({ who, intro: null, lines: STRANGER_LINES })),
];

