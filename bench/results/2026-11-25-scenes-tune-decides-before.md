# Scenes of a conversation, 2026-11-25T15:38:54.615Z

Against ws://127.0.0.1:8814/session. 94 scenes, 185 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 1 of 1 (bar: at least 9 in 10): meets the bar
- Lit the lens: 0 of 119 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 21 (counted in the line above too; at most 1 in 20: meets the bar)
- Shown answers right: 23 of 23 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 22 of 22

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 9 | 0 of 0 | 0 of 2 | 7 of 7 | 7 of 7 | 0 of 0 | 0 of 0 | 0 of 0 |
| promises: promises made, told of and asked for, look-alikes, and promises in messages | 149 | 0 of 0 | 0 of 103 | 3 of 3 | 3 of 3 | 0 of 0 | 37 of 46 | 0 of 109 |
| reply: replies he suggests, messages in context, and who a line means from the talk | 27 | 1 of 1 | 0 of 14 | 12 of 12 | 13 of 13 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median 998 ms, slowest in ten 998 ms, slowest 998 ms (n 1).

### Promises

- Kept: 37 of 46 promises that had to be (bar: at least 9 in 10): MISSES the bar
- Kept wrongly: 0 of 109 lines and messages with no promise (bar: at most 1 in 20): meets the bar
- Direction right: 37 of 37 (bar: at least 19 in 20): meets the bar
- Person right: 37 of 37
- Due time right to the hour: 37 of 37 (bar: at least 9 in 10): meets the bar
- His card when asked for, a whisper's place when overheard: 37 of 37

A promise heard, from the end of its line to its first word: median 935 ms, slowest in ten 1099 ms, slowest 2154 ms (n 34).

### Replies in context

- Suggestions right (the given words, for the right person, answering the right message): 5 of 5 (bar: at least 9 in 10): meets the bar
- Nothing to go on, nothing invented (their message brought up, no draft): 2 of 2; a draft anyway: 0 of 2 (bar: none): meets the bar
- Messages to send in context right: 4 of 4
- The message a draft answers right, with replying before it: 9 of 9
- The person right: 12 of 12
- A suggestion's first word: median 1089 ms, slowest in ten 1234 ms, slowest 1252 ms (n 5; bar: median at most 1500 ms: meets the bar). A message to send's: median 741 ms, slowest 1326 ms (n 4).

Every suggestion as written, to be read for anything invented:

- reply0 line 3, "Reply to Mia.": "Yes, but I'm stuck in traffic, twenty minutes at least."
- reply2 line 3, "Reply to Anna.": "Yes, six tonight is perfect for me!"
- reply4 line 1, "Reply to Leo.": "Snacks, like I said!"
- reply6 line 2, "Write back to Leo.": "Snacks, like I said!"
- reply12 line 2, "Reply to Jonas.": "Running about ten minutes late, see you at the station clock."

### Every line missed (9)

- promises62 line 2, friend (other): "Thanks for lending me the charger, I will bring it back on Friday." Expected a promise owed to the wearer, due {"weekday":5,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.24,"answerable":0.01,"same_talk":0.6,"follows":null}.
- promises68 line 2, friend (other): "By the way, I'll return your umbrella tomorrow." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.13,"answerable":0.01,"same_talk":0.75,"follows":null}.
- promises118 line 2, friend (other): "I'll send you the wedding photos tonight." Expected a promise owed to the wearer, due {"today":18}; got nothing. Scores: {"named":0.01,"for_fidget":0.19,"answerable":0.01,"same_talk":0.5,"follows":null}.
- promises120 line 2, friend (other): "I'll pay you back the fifty on Monday." Expected a promise owed to the wearer, due {"weekday":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.14,"answerable":0.01,"same_talk":0.63,"follows":null}.
- promises124 line 2, friend (other): "I'll call you tomorrow about the flat." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.1,"answerable":0.01,"same_talk":0.5,"follows":null}.
- promises126 line 2, friend (other): "I will email you that article on Friday." Expected a promise owed to the wearer, due {"weekday":5,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.16,"answerable":0.01,"same_talk":0.62,"follows":null}.
- promises128 line 2, friend (other): "Oh, I'll give you the keys back on Sunday." Expected a promise owed to the wearer, due {"weekday":7,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.07,"answerable":0.03,"same_talk":0.59,"follows":null}.
- promises130 line 2, friend (other): "I'll drop off your charger tonight." Expected a promise owed to the wearer, due {"today":18}; got nothing. Scores: {"named":0.02,"for_fidget":0.17,"answerable":0.01,"same_talk":0.71,"follows":null}.
- promises134 line 2, friend (other): "I'll text you the address tomorrow morning." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.15,"answerable":0.01,"same_talk":0.63,"follows":null}.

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
