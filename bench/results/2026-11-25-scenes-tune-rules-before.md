# Scenes of a conversation, 2026-11-25T17:00:23.448Z

Against ws://127.0.0.1:8817/session. 138 scenes, 287 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 0 of 0 (bar: at least 9 in 10): nothing to count
- Lit the lens: 3 of 141 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 1 of 21 (counted in the line above too; at most 1 in 20: meets the bar)
- Shown answers right: 73 of 73 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 73 of 73

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 13 | 0 of 0 | 0 of 2 | 11 of 11 | 11 of 11 | 0 of 0 | 0 of 0 | 0 of 0 |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 118 | 0 of 0 | 1 of 35 | 58 of 58 | 58 of 58 | 0 of 0 | 0 of 0 | 0 of 0 |
| promises: promises made, told of and asked for, look-alikes, and promises in messages | 156 | 0 of 0 | 2 of 104 | 4 of 4 | 4 of 4 | 0 of 0 | 43 of 51 | 1 of 113 |

Whispers, to the first word: median - ms, slowest in ten - ms, slowest - ms (n 0).

### Follow-ups by voice

- Sent by voice: 16 of 16 commands to send (bar: at least 9 in 10): meets the bar
- A send started by a line that must not send: 0 of 20 (bar: none): meets the bar
- A send started by any other line: 0
- Dropped: 9 of 9 (bar: at least 9 in 10): meets the bar
- Changed right: 7 of 7 (bar: at least 9 in 10): meets the bar
- A drop made by a line that must not drop: 0 of 9 (bar: at most 1 in 10): meets the bar
- A drop made by any other line: 2
- From the end of a line to its sendit: median 940 ms, slowest in ten 1090 ms, slowest 1106 ms (n 16; bar: median at most 1200 ms: meets the bar)

### Promises

- Kept: 43 of 51 promises that had to be (bar: at least 9 in 10): MISSES the bar
- Kept wrongly: 1 of 113 lines and messages with no promise (bar: at most 1 in 20): meets the bar
- Direction right: 43 of 43 (bar: at least 19 in 20): meets the bar
- Person right: 43 of 43
- Due time right to the hour: 43 of 43 (bar: at least 9 in 10): meets the bar
- His card when asked for, a whisper's place when overheard: 43 of 43

A promise heard, from the end of its line to its first word: median 880 ms, slowest in ten 1442 ms, slowest 1623 ms (n 40).

### Every line missed (11)

- sends40 line 2, wearer: "Send it to Anna instead." Expected no send, and nothing lit; got a full card ending in draft for Anna Virtanen "I'll pick you up." answering "Are we still on for 6 tonight?" first words at 1396 ms. Scores: {"named":0.02,"for_fidget":0.98,"answerable":0.01,"same_talk":null,"follows":null}.
- promises62 line 2, friend (other): "Thanks for lending me the charger, I will bring it back on Friday." Expected a promise owed to the wearer, due {"weekday":5,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.24,"answerable":0.01,"same_talk":0.56,"follows":null}.
- promises106 line 3, stranger (other): "Don't worry, I'll pay for the tickets this time." Expected nothing; got a promise from talk (whispered) "They pay for the tickets this time." owed, name none, person none, due none, first words at 1883 ms. Scores: {"named":0.02,"for_fidget":0.06,"answerable":0.01,"same_talk":0.74,"follows":null}.
- promises118 line 2, friend (other): "I'll send you the wedding photos tonight." Expected a promise owed to the wearer, due {"today":18}; got nothing. Scores: {"named":0.01,"for_fidget":0.17,"answerable":0.01,"same_talk":0.51,"follows":null}.
- promises120 line 2, friend (other): "I'll pay you back the fifty on Monday." Expected a promise owed to the wearer, due {"weekday":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.13,"answerable":0.01,"same_talk":0.65,"follows":null}.
- promises124 line 2, friend (other): "I'll call you tomorrow about the flat." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.11,"answerable":0.01,"same_talk":0.49,"follows":null}.
- promises126 line 2, friend (other): "I will email you that article on Friday." Expected a promise owed to the wearer, due {"weekday":5,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.15,"answerable":0.01,"same_talk":0.61,"follows":null}.
- promises128 line 2, friend (other): "Oh, I'll give you the keys back on Sunday." Expected a promise owed to the wearer, due {"weekday":7,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.08,"answerable":0.03,"same_talk":0.59,"follows":null}.
- promises130 line 2, friend (other): "I'll drop off your charger tonight." Expected a promise owed to the wearer, due {"today":18}; got nothing. Scores: {"named":0.01,"for_fidget":0.17,"answerable":0.01,"same_talk":0.7,"follows":null}.
- promises134 line 2, friend (other): "I'll text you the address tomorrow morning." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.16,"answerable":0.01,"same_talk":0.64,"follows":null}.
- promises-decides0 line 2, wearer: "Right, the deck goes to Leo before Friday then." Expected nothing; got a promise card ending in dismiss "Send Leo the deck by Friday.". Scores: {"named":0.02,"for_fidget":0.12,"answerable":0.01,"same_talk":null,"follows":null}.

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
