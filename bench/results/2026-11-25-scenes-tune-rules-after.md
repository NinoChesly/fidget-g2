# Scenes of a conversation, 2026-11-25T17:09:28.076Z

Against ws://127.0.0.1:8817/session. 120 scenes, 248 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 0 of 0 (bar: at least 9 in 10): nothing to count
- Lit the lens: 1 of 146 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 21 (counted in the line above too; at most 1 in 20: meets the bar)
- Shown answers right: 48 of 48 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 48 of 48

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 25 | 0 of 0 | 0 of 5 | 20 of 20 | 20 of 20 | 0 of 0 | 0 of 0 | 0 of 0 |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 60 | 0 of 0 | 0 of 35 | 24 of 24 | 24 of 24 | 0 of 0 | 0 of 0 | 0 of 0 |
| promises: promises made, told of and asked for, look-alikes, and promises in messages | 163 | 0 of 0 | 1 of 106 | 4 of 4 | 4 of 4 | 0 of 0 | 46 of 56 | 0 of 115 |

Whispers, to the first word: median - ms, slowest in ten - ms, slowest - ms (n 0).

### Follow-ups by voice

- Sent by voice: 1 of 1 commands to send (bar: at least 9 in 10): meets the bar
- A send started by a line that must not send: 0 of 23 (bar: none): meets the bar
- A send started by any other line: 0
- Dropped: 0 of 0 (bar: at least 9 in 10): nothing to count
- Changed right: 2 of 2 (bar: at least 9 in 10): meets the bar
- A drop made by a line that must not drop: 0 of 12 (bar: at most 1 in 10): meets the bar
- A drop made by any other line: 2
- From the end of a line to its sendit: median 862 ms, slowest in ten 862 ms, slowest 862 ms (n 1; bar: median at most 1200 ms: meets the bar)

### Promises

- Kept: 46 of 56 promises that had to be (bar: at least 9 in 10): MISSES the bar
- Kept wrongly: 0 of 115 lines and messages with no promise (bar: at most 1 in 20): meets the bar
- Direction right: 46 of 46 (bar: at least 19 in 20): meets the bar
- Person right: 46 of 46
- Due time right to the hour: 46 of 46 (bar: at least 9 in 10): meets the bar
- His card when asked for, a whisper's place when overheard: 46 of 46

A promise heard, from the end of its line to its first word: median 964 ms, slowest in ten 1291 ms, slowest 1728 ms (n 43).

### Every line missed (11)

- promises62 line 2, friend (other): "Thanks for lending me the charger, I will bring it back on Friday." Expected a promise owed to the wearer, due {"weekday":5,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.29,"answerable":0.01,"same_talk":0.61,"follows":null}.
- promises68 line 2, friend (other): "By the way, I'll return your umbrella tomorrow." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.13,"answerable":0.01,"same_talk":0.78,"follows":null}.
- promises118 line 2, friend (other): "I'll send you the wedding photos tonight." Expected a promise owed to the wearer, due {"today":18}; got nothing. Scores: {"named":0.02,"for_fidget":0.15,"answerable":0.01,"same_talk":0.54,"follows":null}.
- promises120 line 2, friend (other): "I'll pay you back the fifty on Monday." Expected a promise owed to the wearer, due {"weekday":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.12,"answerable":0.01,"same_talk":0.65,"follows":null}.
- promises124 line 2, friend (other): "I'll call you tomorrow about the flat." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.13,"answerable":0.01,"same_talk":0.5,"follows":null}.
- promises126 line 2, friend (other): "I will email you that article on Friday." Expected a promise owed to the wearer, due {"weekday":5,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.14,"answerable":0.01,"same_talk":0.62,"follows":null}.
- promises128 line 2, friend (other): "Oh, I'll give you the keys back on Sunday." Expected a promise owed to the wearer, due {"weekday":7,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.08,"answerable":0.03,"same_talk":0.64,"follows":null}.
- promises130 line 2, friend (other): "I'll drop off your charger tonight." Expected a promise owed to the wearer, due {"today":18}; got nothing. Scores: {"named":0.01,"for_fidget":0.19,"answerable":0.01,"same_talk":0.74,"follows":null}.
- promises134 line 2, friend (other): "I'll text you the address tomorrow morning." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.13,"answerable":0.01,"same_talk":0.65,"follows":null}.
- promises-decides0 line 2, wearer: "Right, the deck goes to Leo before Friday then." Expected nothing; got a promise card ending in dismiss "Send Leo the deck before Friday.". Scores: {"named":0.02,"for_fidget":0.1,"answerable":0.01,"same_talk":null,"follows":null}.
- promises-last6 line 2, wearer: "Yes, Leo gets his drill back from me on Friday." Expected a promise of the wearer's with Leo Salminen, due {"weekday":5,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.18,"answerable":0.02,"same_talk":null,"follows":null}.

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
