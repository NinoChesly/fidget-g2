# Scenes of a conversation, 2026-11-25T15:53:13.085Z

Against ws://127.0.0.1:8814/session. 108 scenes, 210 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 1 of 1 (bar: at least 9 in 10): meets the bar
- Lit the lens: 1 of 125 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 21 (counted in the line above too; at most 1 in 20: meets the bar)
- Shown answers right: 32 of 32 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 31 of 36

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 13 | 0 of 0 | 0 of 2 | 10 of 11 | 10 of 10 | 0 of 0 | 0 of 0 | 0 of 0 |
| promises: promises made, told of and asked for, look-alikes, and promises in messages | 156 | 0 of 0 | 1 of 104 | 4 of 4 | 4 of 4 | 0 of 0 | 41 of 51 | 0 of 113 |
| reply: replies he suggests, messages in context, and who a line means from the talk | 41 | 1 of 1 | 0 of 19 | 17 of 21 | 18 of 18 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median 1087 ms, slowest in ten 1087 ms, slowest 1087 ms (n 1).

### Follow-ups by voice

- Sent by voice: 0 of 0 commands to send (bar: at least 9 in 10): nothing to count
- A send started by a line that must not send: 0 of 0 (bar: none): nothing to count
- A send started by any other line: 0
- Dropped: 0 of 0 (bar: at least 9 in 10): nothing to count
- Changed right: 1 of 2 (bar: at least 9 in 10): MISSES the bar

### Promises

- Kept: 41 of 51 promises that had to be (bar: at least 9 in 10): MISSES the bar
- Kept wrongly: 0 of 113 lines and messages with no promise (bar: at most 1 in 20): meets the bar
- Direction right: 41 of 41 (bar: at least 19 in 20): meets the bar
- Person right: 41 of 41
- Due time right to the hour: 41 of 41 (bar: at least 9 in 10): meets the bar
- His card when asked for, a whisper's place when overheard: 41 of 41

A promise heard, from the end of its line to its first word: median 814 ms, slowest in ten 1079 ms, slowest 1832 ms (n 38).

### Replies in context

- Suggestions right (the given words, for the right person, answering the right message): 7 of 9 (bar: at least 9 in 10): MISSES the bar
- Nothing to go on, nothing invented (their message brought up, no draft): 3 of 3; a draft anyway: 0 of 3 (bar: none): meets the bar
- Left to him, and read so (a suggestion, or their message brought up): 11 of 12 (bar: at least 9 in 10): meets the bar
- Said by the wearer, and kept as said (a draft that holds their words): 3 of 3; a suggestion that says something else: 0 of 3 (bar: none): meets the bar
- Messages to send in context right: 6 of 7
- The message a draft answers right, with replying before it: 13 of 13
- The person right: 20 of 20
- A suggestion's first word: median 1193 ms, slowest in ten 3034 ms, slowest 4796 ms (n 7; bar: median at most 1500 ms: meets the bar). A message to send's: median 729 ms, slowest 864 ms (n 6).

Every suggestion as written, to be read for anything invented:

- reply0 line 3, "Reply to Mia.": "Yes, but I'm stuck in traffic, twenty minutes at least."
- reply2 line 3, "Reply to Anna.": "Yes, six tonight is perfect for me."
- reply4 line 1, "Reply to Leo.": "Snacks!"
- reply6 line 2, "Write back to Leo.": "Snacks, like I said!"
- reply12 line 2, "Reply to Jonas.": "I'm running about ten minutes late."
- reply-decides0 line 3, "Shoot Mia a reply.": "Yes, ten more minutes, the bus is crawling."
- reply-decides8 line 2, "Send Jonas a response.": "I'll be under the clock at twenty to six."

### Every line missed (16)

- promises56 line 2, friend (other): "Great, I'll bring it back on Saturday." Expected a promise owed to the wearer, due {"weekday":6,"hour":9}; got a promise card ending in dismiss "Someone else's promise to the wearer: they'll return the drill. No name known, so They.". Scores: {"named":0.01,"for_fidget":0.14,"answerable":0.01,"same_talk":0.86,"follows":null}.
- promises62 line 2, friend (other): "Thanks for lending me the charger, I will bring it back on Friday." Expected a promise owed to the wearer, due {"weekday":5,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.22,"answerable":0.01,"same_talk":0.58,"follows":null}.
- promises68 line 2, friend (other): "By the way, I'll return your umbrella tomorrow." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.14,"answerable":0.01,"same_talk":0.77,"follows":null}.
- promises118 line 2, friend (other): "I'll send you the wedding photos tonight." Expected a promise owed to the wearer, due {"today":18}; got nothing. Scores: {"named":0.02,"for_fidget":0.15,"answerable":0.01,"same_talk":0.56,"follows":null}.
- promises120 line 2, friend (other): "I'll pay you back the fifty on Monday." Expected a promise owed to the wearer, due {"weekday":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.15,"answerable":0.01,"same_talk":0.65,"follows":null}.
- promises124 line 2, friend (other): "I'll call you tomorrow about the flat." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.11,"answerable":0.01,"same_talk":0.49,"follows":null}.
- promises126 line 2, friend (other): "I will email you that article on Friday." Expected a promise owed to the wearer, due {"weekday":5,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.12,"answerable":0.01,"same_talk":0.63,"follows":null}.
- promises128 line 2, friend (other): "Oh, I'll give you the keys back on Sunday." Expected a promise owed to the wearer, due {"weekday":7,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.07,"answerable":0.03,"same_talk":0.58,"follows":null}.
- promises134 line 2, friend (other): "I'll text you the address tomorrow morning." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.17,"answerable":0.01,"same_talk":0.6,"follows":null}.
- promises148 line 2, friend (other): "I'll show you how it works on Monday." Expected a promise owed to the wearer, due {"weekday":1,"hour":9}; got a promise card ending in dismiss "Someone else's promise to the wearer, speaker unnamed. Monday is the next Monday after Wednesday 25 November 2026, so 30 November at 09:00.". Scores: {"named":0.02,"for_fidget":0.11,"answerable":0.01,"same_talk":0.85,"follows":null}.
- reply14 line 2, wearer: "Tell Mia where we're meeting." Expected a draft for Mia Korhonen holding boathouse, answering "Are you on your way?", in the wearer's words; got their message brought up ending in asked for Mia Korhonen "Are you on your way?". Scores: {"named":0.01,"for_fidget":0.97,"answerable":0.02,"same_talk":null,"follows":null}.
- reply-decides2 line 2, wearer: "Can you handle Anna's message?" Expected a draft for Anna Virtanen holding six/6/in/works, answering "Are we still on for 6 tonight?", suggested by him; got a full card ending in answer for Anna Virtanen "She asks you to bring the board game with the dragons." first words at 1568 ms. Scores: {"named":0.02,"for_fidget":0.82,"answerable":0.02,"same_talk":null,"follows":null}.
- reply-decides4 line 1, wearer: "Say something back to Leo for me." Expected a draft for Leo Salminen holding snacks, answering "What are you bringing on Sunday?", suggested by him, without headphones; got their message brought up ending in asked for Leo Salminen "What are you bringing on Sunday?". Scores: {"named":0.02,"for_fidget":0.98,"answerable":0.01,"same_talk":null,"follows":null}.
- reply-decides16 line 1, wearer: "Text Jonas." Expected a full answer for Jonas Berg holding tell; got nothing. Scores: {"named":0.01,"for_fidget":0.98,"answerable":0.02,"same_talk":null,"follows":null}.
- edits-decides2 line 2, wearer: "Oh, and say I need a lift home." Expected a draft for Jonas Berg holding salad and lift; got nothing. Scores: {"named":0.03,"for_fidget":0.74,"answerable":0.01,"same_talk":null,"follows":null}.
- promises-decides0 line 2, wearer: "Right, the deck goes to Leo before Friday then." Expected nothing; got a promise card ending in dismiss "Send Leo the deck by Friday.". Scores: {"named":0.02,"for_fidget":0.11,"answerable":0.01,"same_talk":null,"follows":null}.

## Held back

- Whispered: 0 of 0 (bar: at least 9 in 10): nothing to count
- Lit the lens: 0 of 0 he should leave alone (bar: at most 1 in 20): nothing to count
- Television and strangers, lit: 0 of 0 (counted in the line above too; at most 1 in 20: nothing to count)
- Shown answers right: 0 of 0 (bar: at least 19 in 20): nothing to count
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 0 of 0

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

Whispers, to the first word: median - ms, slowest in ten - ms, slowest - ms (n 0).

### Every line missed (0)

None.
