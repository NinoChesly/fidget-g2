/**
 * The invented sample inbox. Every person and every message here is made up.
 *
 * A line's time is either `dN HH:MM` (N days before today, at that clock time in the wearer's zone)
 * or `mN` (N minutes before now). Times are worked out from `now()` and the hello's zone when an inbox
 * is made, so "yesterday at 21:14" stays true whenever and wherever the sample is tried.
 * Within one chat no two lines share a time, so paging back with `before` never skips one.
 */
export type SampleLine = readonly [when: string, who: 'me' | 'them', text: string];

export interface SampleChat {
  readonly name: string;
  readonly network: string;
  readonly chat: string;
  readonly lines: readonly SampleLine[];
  readonly reply: string;   // what this person writes back, five seconds after each message the wearer sends them
}

/** The name the sample inbox gives the wearer's own messages. */
export const ME = 'You';

/** Twenty seconds after a session is ready, once, Mia writes this. */
export const SAMPLE_ARRIVAL = { chat: 's_mia', afterMs: 20_000, text: 'I got us the table by the window.' } as const;

export const SAMPLE_CHATS: readonly SampleChat[] = [
  {
    name: 'Mia Korhonen',
    network: 'telegram',
    chat: 's_mia',
    reply: 'Okay, see you soon!',
    lines: [
      ['d2 18:00', 'them', 'Want to grab dinner this week?'],
      ['d2 18:05', 'me', 'Yes! Tuesday?'],
      ['d2 18:06', 'them', 'Tuesday works'],
      ['d1 12:00', 'them', 'I found a new cafe, you will love it'],
      ['d1 12:02', 'me', 'Sounds good'],
      ['m95', 'them', "I'll get us a table at the corner cafe with the green door"],
      ['m90', 'me', 'Great, see you soon'],
      ['m60', 'them', "I'm wearing the yellow coat, you can't miss me"],
      ['m40', 'them', 'They have cinnamon buns today'],
      ['m12', 'them', 'Are you on your way?'],
    ],
  },
  {
    name: 'Anna Virtanen',
    network: 'telegram',
    chat: 's_anna',
    reply: "Perfect, see you at six. I'll bring your charger back tomorrow.",   // a promise to the wearer, kept when it comes in
    lines: [
      ['d3 10:00', 'them', 'Thanks for yesterday, it was fun'],
      ['d3 10:05', 'me', "Same! Let's do it again"],
      ['d2 15:00', 'them', 'I booked a table for four at the pizzeria, under my name'],
      ['d2 15:02', 'me', 'Perfect'],
      ['d1 19:00', 'them', 'Can you bring the board game with the dragons?'],
      ['d1 19:10', 'me', 'Sure'],
      ['m180', 'them', 'Long day at work'],
      ['m170', 'me', 'Hang in there'],
      ['m25', 'them', 'Are we still on for 6 tonight?'],
    ],
  },
  {
    name: 'Sophia Lind',
    network: 'telegram',
    chat: 's_sophia',
    reply: 'Great, thanks!',
    lines: [
      ['d10 09:12', 'them', 'Morning! Did you see the photos from the lake?'],
      ['d10 09:20', 'me', 'Yes, the sunset one is great'],
      ['d10 09:25', 'them', 'Thanks, it was freezing though'],
      ['d9 18:02', 'them', 'Tickets for the spring show go on sale next week'],
      ['d9 18:10', 'me', 'Remind me, I want to go'],
      ['d9 18:11', 'them', 'Will do'],
      ['d8 12:30', 'them', 'I keep losing my car keys, I need one of those trackers'],
      ['d8 12:41', 'me', 'Ha, get the small ones'],
      ['d8 12:44', 'them', 'Ordered one just now'],
      ['d7 20:05', 'me', 'How was the concert?'],
      ['d7 20:15', 'them', 'Loud and wonderful'],
      ['d7 20:16', 'them', 'My ears are still ringing'],
      ['d6 11:00', 'them', 'I got us into the gig on the 12th'],
      ['d6 11:02', 'them', 'Tickets were 38 euros each so you owe me 76'],
      ['d6 11:20', 'me', "Thanks! I'll pay you back this week"],
      ['d6 11:21', 'them', 'No rush'],
      ['d5 08:40', 'them', 'My train this morning was 20 minutes late, classic'],
      ['d5 08:45', 'me', 'Classic indeed'],
      ['d5 19:30', 'them', 'The wifi password at the cabin is pinecone42'],
      ['d5 19:32', 'me', 'Saved it, thanks'],
      ['d5 21:00', 'them', 'That venue last year had terrible sound, I hope this one is better'],
      ['d4 10:10', 'them', 'Dinner on Friday is at the little Thai place by the market, I booked for eight'],
      ['d4 10:12', 'me', 'Perfect'],
      ['d4 10:15', 'them', 'Tell me if anyone else wants to join'],
      ['d4 17:45', 'me', 'Maybe my brother will come'],
      ['d4 17:50', 'them', 'The more the merrier'],
      ['d3 09:05', 'me', 'Where do I get the keys for your place?'],
      ['d3 09:30', 'them', "Keys are with the neighbour in 4B, she's home after five"],
      ['d3 09:31', 'me', 'Got it'],
      ['d3 14:20', 'them', 'The plants need water once, nothing else'],
      ['d3 14:22', 'me', 'Easy'],
      ['d3 22:10', 'them', 'Thank you for doing this'],
      ['d2 08:15', 'them', 'Big day of planning ahead'],
      ['d2 08:16', 'me', 'Need help with anything?'],
      ['d2 08:20', 'them', 'Just bring good music for Saturday'],
      ['d2 12:00', 'me', 'Where is the party again?'],
      ['d2 12:05', 'them', 'The venue is the old boathouse on Rantatie, doors at seven'],
      ['d2 12:06', 'me', 'Lovely spot'],
      ['d2 12:30', 'them', 'The dress code is smart casual, no sneakers please'],
      ['d2 12:35', 'me', 'Noted, no sneakers'],
      ['d2 16:00', 'them', 'Also, parking there is tiny'],
      ['d2 16:02', 'me', "I'll take the bus"],
      ['d2 20:40', 'them', 'Good call'],
      ['d1 07:50', 'them', 'Morning'],
      ['d1 07:55', 'me', 'Morning! Coffee first'],
      ['d1 08:30', 'them', "I'm coming back to town today"],
      ['d1 08:31', 'me', 'When do you arrive?'],
      ['d1 08:40', 'them', 'My train gets in at 16:42, platform 3'],
      ['d1 08:41', 'me', "I'll meet you there"],
      ['d1 10:00', 'them', "I'm bringing a lemon cake on Saturday, so no need for dessert"],
      ['d1 10:02', 'me', "You're the best"],
      ['d1 13:15', 'them', 'Did you finish that book?'],
      ['d1 13:20', 'me', 'Two chapters left'],
      ['d1 13:21', 'them', 'No spoilers then'],
      ['d1 17:30', 'them', 'Almost there, the seats on this train are comfy'],
      ['d1 17:32', 'me', 'Enjoy'],
      ['d1 21:10', 'them', 'Home at last'],
      ['d1 21:14', 'them', 'Thanks for the lift from the station'],
      ['d1 21:20', 'me', 'Sleep well'],
      ['d1 21:22', 'them', 'You too'],
    ],
  },
  {
    name: 'Jonas Berg',
    network: 'slack',
    chat: 's_jonas',
    reply: 'Sounds good.',
    lines: [
      ['d5 09:00', 'them', 'Morning, quick sync today?'],
      ['d5 09:05', 'me', 'Sure, after lunch'],
      ['d4 14:00', 'them', 'The client call moved to Thursday at 10'],
      ['d4 14:02', 'me', 'Thanks for the heads up'],
      ['d3 11:30', 'them', 'Please bring the blue folder with the contracts'],
      ['d3 11:31', 'me', 'Will do'],
      ['d2 16:20', 'them', 'My new desk is number 214 on the third floor'],
      ['d2 16:25', 'me', 'Nice, near the window?'],
      ['d2 16:26', 'them', 'Right by it'],
      ['d1 20:50', 'me', 'Where should we meet before the match?'],
      ['d1 21:14', 'them', 'Meet by the station clock at 17:40'],
      ['d1 21:15', 'me', 'See you there'],
      ['m50', 'them', 'Is Leo still doing game night on Sunday? What time?'],   // its answer is in Leo's chat: a reply he looks up
    ],
  },
  {
    name: 'Leo Salminen',
    network: 'discord',
    chat: 's_leo',
    reply: 'Nice.',
    lines: [
      ['d6 19:00', 'them', 'Anyone up for a game tonight?'],
      ['d6 19:05', 'me', 'Maybe later'],
      ['d5 22:30', 'them', 'That last round was wild'],
      ['d5 22:31', 'me', 'We almost had it'],
      // Yesterday, so that "Sunday" is the coming one on the days the sample is shown: four days back, it was already past.
      ['d1 07:10', 'them', 'Game night moved to Sunday, my place at six'],
      ['d1 07:12', 'me', "I'll bring snacks"],
      ['d1 08:00', 'them', 'Keep my headphones until Sunday, no hurry'],
      ['d1 08:05', 'me', "Thanks, they're great"],
      ['d1 08:06', 'them', 'Told you'],
      ['d1 09:00', 'them', 'What are you bringing on Sunday?'],   // its answer is in the chat: a reply he can suggest from it
    ],
  },
  {
    name: 'Sofia Marin',
    network: 'slack',
    chat: 's_sofia',
    reply: 'Thanks.',
    lines: [
      ['d16 09:00', 'them', 'Nice to meet you at the workshop'],
      ['d16 09:10', 'me', 'Likewise!'],
      ['d15 11:00', 'them', "I'll send the slides later"],
      ['d15 11:05', 'me', 'Thanks'],
      ['d14 14:00', 'them', 'The report deadline is the 15th'],
      ['d14 14:05', 'me', 'Noted'],
      ['d13 10:00', 'them', 'How is the draft going?'],
      ['d13 10:30', 'me', 'Almost done'],
      ['d12 16:00', 'them', 'Great work, have a nice weekend'],
    ],
  },
];
