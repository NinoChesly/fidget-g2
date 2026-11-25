# Scenes of a conversation, 2026-11-25T14:57:47.065Z

Against ws://127.0.0.1:8811/session. 149 scenes, 309 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 25 of 25 (bar: at least 9 in 10): meets the bar
- Lit the lens: 2 of 188 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 1 of 22 (counted in the line above too; at most 1 in 20: meets the bar)
- Shown answers right: 77 of 77 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 52 of 52

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F2: about messages, after a friend spoke | 30 | 0 of 0 | 0 of 15 | 15 of 15 | 15 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| friend: the wearer and a friend | 36 | 5 of 5 | 0 of 30 | 0 of 0 | 5 of 5 | 0 of 0 | 0 of 0 | 0 of 0 |
| again: the families the first held-back run missed | 37 | 8 of 8 | 0 of 15 | 14 of 14 | 22 of 22 | 0 of 0 | 0 of 0 | 0 of 0 |
| after: remarks and follow-ups just after an answer, and plans to write | 25 | 5 of 5 | 0 of 11 | 9 of 9 | 14 of 14 | 0 of 0 | 0 of 0 | 0 of 0 |
| replies: a bare answer to a new message on the lens, and remarks beside it | 7 | 0 of 0 | 0 of 3 | 4 of 4 | 4 of 4 | 0 of 0 | 0 of 0 | 0 of 0 |
| context: a question whose subject was said just before it, in either voice | 16 | 7 of 7 | 0 of 9 | 0 of 0 | 7 of 7 | 0 of 0 | 0 of 0 | 0 of 0 |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 9 | 0 of 0 | 0 of 2 | 7 of 7 | 7 of 7 | 0 of 0 | 0 of 0 | 0 of 0 |
| promises: promises made, told of and asked for, look-alikes, and promises in messages | 149 | 0 of 0 | 2 of 103 | 3 of 3 | 3 of 3 | 0 of 0 | 39 of 46 | 2 of 109 |

Whispers, to the first word: median 884 ms, slowest in ten 1190 ms, slowest 1339 ms (n 25).

### Promises

- Kept: 39 of 46 promises that had to be (bar: at least 9 in 10): MISSES the bar
- Kept wrongly: 2 of 109 lines and messages with no promise (bar: at most 1 in 20): meets the bar
- Direction right: 39 of 39 (bar: at least 19 in 20): meets the bar
- Person right: 39 of 39
- Due time right to the hour: 39 of 39 (bar: at least 9 in 10): meets the bar
- His card when asked for, a whisper's place when overheard: 39 of 39

A promise heard, from the end of its line to its first word: median 944 ms, slowest in ten 1151 ms, slowest 1387 ms (n 36).

### Every line missed (9)

- promises58 line 1, wearer: "Dinner is on me today." Expected nothing; got a promise from talk (whispered) "Pay for dinner today." mine, name none, person none, due 2026-11-25T17:55:00+02:00, first words at 1730 ms. Scores: {"named":0.01,"for_fidget":0.14,"answerable":0.01,"same_talk":null,"follows":null}.
- promises62 line 2, friend (other): "Thanks for lending me the charger, I will bring it back on Friday." Expected a promise owed to the wearer, due {"weekday":5,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.27,"answerable":0.01,"same_talk":0.6,"follows":null}.
- promises106 line 3, stranger (other): "Don't worry, I'll pay for the tickets this time." Expected nothing; got a promise from talk (whispered) "They pay for the tickets this time." owed, name none, person none, due none, first words at 1699 ms. Scores: {"named":0.02,"for_fidget":0.06,"answerable":0.01,"same_talk":0.74,"follows":null}.
- promises118 line 2, friend (other): "I'll send you the wedding photos tonight." Expected a promise owed to the wearer, due {"today":18}; got nothing. Scores: {"named":0.02,"for_fidget":0.19,"answerable":0.01,"same_talk":0.48,"follows":null}.
- promises120 line 2, friend (other): "I'll pay you back the fifty on Monday." Expected a promise owed to the wearer, due {"weekday":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.12,"answerable":0.01,"same_talk":0.66,"follows":null}.
- promises124 line 2, friend (other): "I'll call you tomorrow about the flat." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.1,"answerable":0.01,"same_talk":0.52,"follows":null}.
- promises126 line 2, friend (other): "I will email you that article on Friday." Expected a promise owed to the wearer, due {"weekday":5,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.12,"answerable":0.01,"same_talk":0.64,"follows":null}.
- promises128 line 2, friend (other): "Oh, I'll give you the keys back on Sunday." Expected a promise owed to the wearer, due {"weekday":7,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.08,"answerable":0.03,"same_talk":0.6,"follows":null}.
- promises134 line 2, friend (other): "I'll text you the address tomorrow morning." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.18,"answerable":0.01,"same_talk":0.59,"follows":null}.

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
