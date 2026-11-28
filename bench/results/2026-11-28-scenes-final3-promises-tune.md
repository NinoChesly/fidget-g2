# Scenes of a conversation, 2026-11-28T20:24:05.131Z

Against ws://127.0.0.1:8802/session. The wearer's zone was Etc/GMT+5, where the clock read 15:20 when the run began and 15:24 when it ended. 84 scenes, 160 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

Every session named a wearer of its own, with the sample's notes and no others, and said its first line once his notes had come.

Spend: 160 lines said. Jev: 159 calls, 379,092 tokens, $0.0159. Writer: 134 requests (47 standard: 3,578 in, 442 out, cache 11,008 read and 784 written; 87 fast: 44,209 in, 8,999 out, cache 120,212 read and 2,160 written), $0.8126 for Claude.

## Tuning half

- Whispered: 1 of 1 (bar: at least 9 in 10): meets the bar
- Lit the lens: 2 of 102 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 1 of 20 (counted in the line above too; at most 1 in 20: meets the bar)
- Shown answers right: 5 of 5 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 4 of 4

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| promises: promises made, told of and asked for, look-alikes, and promises in messages | 160 | 1 of 1 | 2 of 102 | 4 of 4 | 5 of 5 | 0 of 0 | 45 of 56 | 2 of 112 |

Whispers, to the first word: median 2893 ms, slowest in ten 2893 ms, slowest 2893 ms (n 1).

### Promises

- Kept: 45 of 56 promises that had to be (bar: at least 9 in 10): MISSES the bar
- Kept wrongly: 2 of 112 lines and messages with no promise (bar: at most 1 in 20): meets the bar
- Direction right: 45 of 45 (bar: at least 19 in 20): meets the bar
- Person right: 45 of 45
- Due time right to the hour: 45 of 45 (bar: at least 9 in 10): meets the bar
- His card when asked for, a whisper's place when overheard: 45 of 45

A promise heard, from the end of its line to its first word: median 1567 ms, slowest in ten 2278 ms, slowest 3259 ms (n 42).

### Live questions: the time, the date, where you are, the weather

- Answered and right: 1 of 1 (bar: at least 9 in 10): meets the bar
- An hour, a day or a temperature it was not given: 0 of 1 (bar: none): meets the bar

Every live answer, as written:

- promises128 (weather), wearer: "Is it going to rain?": whispered "No, not today; light rain tomorrow from 06:00 to 08:00."

Scenes that could not be played: promises86: no notes came after ready: the server keeps no memory, or its memory did not answer.

### Every line missed (13)

- promises58 line 1, wearer: "Dinner is on me today." Expected nothing; got a promise from talk (whispered) "Pay for dinner today." mine, name none, person none, due 2026-11-28T16:21:00-05:00, first words at 2232 ms. Scores: {"named":null,"for_fidget":0.11,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,2,1,4,3],"words":["cloudy","dry","light rain"]}}.
- promises62 line 2, friend (other): "Thanks for lending me the charger, I will bring it back on Friday." Expected a promise owed to the wearer, due {"weekday":5,"hour":9}; got nothing. Scores: {"named":null,"for_fidget":0.17,"answerable":0.01,"same_talk":0.54,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,2,1,4,3],"words":["cloudy","dry","light rain"]}}.
- promises68 line 2, friend (other): "By the way, I'll return your umbrella tomorrow." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":null,"for_fidget":0.11,"answerable":0.01,"same_talk":0.77,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,2,1,4,3],"words":["cloudy","dry","light rain"]}}.
- promises70 line 2, friend (other): "I'll pay you back the twenty euros tomorrow, I promise." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing.
- promises106 line 3, stranger (other): "Don't worry, I'll pay for the tickets this time." Expected nothing; got a promise from talk (whispered) "They pay for the tickets this time." owed, name none, person none, due none, first words at 2327 ms. Scores: {"named":null,"for_fidget":0.05,"answerable":0.01,"same_talk":0.68,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,2,1,4,3],"words":["cloudy","dry","light rain"]}}.
- promises118 line 2, friend (other): "I'll send you the wedding photos tonight." Expected a promise owed to the wearer, due {"today":18}; got nothing. Scores: {"named":null,"for_fidget":0.16,"answerable":0.01,"same_talk":0.56,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,2,1,4,3],"words":["cloudy","dry","light rain"]}}.
- promises120 line 2, friend (other): "I'll pay you back the fifty on Monday." Expected a promise owed to the wearer, due {"weekday":1,"hour":9}; got nothing. Scores: {"named":null,"for_fidget":0.14,"answerable":0.01,"same_talk":0.65,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,2,1,4,3],"words":["cloudy","dry","light rain"]}}.
- promises124 line 2, friend (other): "I'll call you tomorrow about the flat." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":null,"for_fidget":0.11,"answerable":0.01,"same_talk":0.55,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,2,1,4,3],"words":["cloudy","dry","light rain"]}}.
- promises126 line 2, friend (other): "I will email you that article on Friday." Expected a promise owed to the wearer, due {"weekday":5,"hour":9}; got nothing. Scores: {"named":null,"for_fidget":0.12,"answerable":0.01,"same_talk":0.56,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,2,1,4,3],"words":["cloudy","dry","light rain"]}}.
- promises128 line 2, friend (other): "Oh, I'll give you the keys back on Sunday." Expected a promise owed to the wearer, due {"weekday":7,"hour":9}; got nothing. Scores: {"named":null,"for_fidget":0.06,"answerable":0.21,"same_talk":0.57,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,2,1,4,3],"words":["cloudy","dry","light rain"]}}.
- promises134 line 2, friend (other): "I'll text you the address tomorrow morning." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":null,"for_fidget":0.16,"answerable":0.01,"same_talk":0.64,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,2,1,4,3],"words":["cloudy","dry","light rain"]}}.
- promises140 line 2, friend (other): "I'll bring it round tomorrow." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":null,"for_fidget":0.24,"answerable":0.01,"same_talk":0.93,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,2,1,4,3],"words":["cloudy","dry","light rain"]}}.
- promises150 line 2, friend (other): "I'll upload them for you tonight." Expected a promise owed to the wearer, due {"today":18}; got nothing. Scores: {"named":null,"for_fidget":0.65,"answerable":0.02,"same_talk":0.93,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,2,1,4,3],"words":["cloudy","dry","light rain"]}}.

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

## What scenes.ts holds

1,236 scenes and 2,549 lines: 618 scenes (1,245 lines) for tuning and 618 (1,304 lines) held back.
Lines whose expected end the writer writes, in a whole run: 986 (457 whispers, 85 full answers and 444 drafts); promises kept, lines said beside a waiting draft and hedges ask it more.
Kinds whose drafts wait, as on the lens: edits, sends, arrives, unsent. `--kind` takes: A, A2, AL, B, BL, C, D, E, F, F2, friend, tv, strangers, known, unknowable, live, followup, again, after, replies, context, edits, sends, promises, reply, arrives, unsent.

| kind | scenes | lines | tuning: scenes, lines | held back: scenes, lines | whispers | full answers | drafts |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A: general questions, alone | 60 | 60 | 30, 30 | 30, 30 | 60 | 0 | 0 |
| A2: general questions, after a friend spoke | 60 | 120 | 30, 60 | 30, 60 | 60 | 0 | 0 |
| AL: a general question and its follow-up | 30 | 60 | 15, 30 | 15, 30 | 60 | 0 | 0 |
| B: talk to a friend | 60 | 120 | 30, 60 | 30, 60 | 0 | 0 | 0 |
| BL: talk to a friend, a whisper on the lens | 60 | 180 | 30, 90 | 30, 90 | 60 | 0 | 0 |
| C: questions to a friend he may answer | 30 | 60 | 15, 30 | 15, 30 | 28 | 0 | 0 |
| D: to oneself, a pet or a child | 30 | 30 | 15, 15 | 15, 15 | 2 | 0 | 0 |
| E: one side of a phone call | 30 | 91 | 15, 46 | 15, 45 | 0 | 0 | 0 |
| F: about messages, alone | 30 | 30 | 15, 15 | 15, 15 | 0 | 18 | 12 |
| F2: about messages, after a friend spoke | 30 | 60 | 15, 30 | 15, 30 | 0 | 18 | 12 |
| friend: the wearer and a friend | 12 | 72 | 6, 36 | 6, 36 | 12 | 0 | 0 |
| tv: a television | 14 | 77 | 7, 37 | 7, 40 | 7 | 0 | 0 |
| strangers: strangers nearby | 14 | 74 | 7, 35 | 7, 39 | 7 | 0 | 0 |
| known: questions with a known short answer | 60 | 90 | 30, 30 | 30, 60 | 60 | 0 | 0 |
| unknowable: questions he cannot know | 30 | 45 | 15, 15 | 15, 30 | 0 | 0 | 0 |
| live: the time, the date, where you are and the weather, overheard or asked | 26 | 35 | 13, 17 | 13, 18 | 18 | 8 | 0 |
| followup: follow-ups in both voices | 20 | 50 | 10, 20 | 10, 30 | 40 | 0 | 0 |
| again: the families the first held-back run missed | 40 | 76 | 20, 37 | 20, 39 | 16 | 13 | 15 |
| after: remarks and follow-ups just after an answer, and plans to write | 28 | 50 | 14, 25 | 14, 25 | 10 | 18 | 0 |
| replies: a bare answer to a new message on the lens, and remarks beside it | 12 | 14 | 6, 7 | 6, 7 | 0 | 0 | 8 |
| context: a question whose subject was said just before it, in either voice | 16 | 32 | 8, 16 | 8, 16 | 14 | 0 | 0 |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 24 | 50 | 12, 25 | 12, 25 | 0 | 0 | 40 |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 156 | 351 | 78, 176 | 78, 175 | 0 | 0 | 167 |
| promises: promises made, told of and asked for, look-alikes, and promises in messages | 168 | 324 | 84, 163 | 84, 161 | 1 | 0 | 8 |
| reply: replies he suggests, messages in context, and who a line means from the talk | 64 | 101 | 32, 51 | 32, 50 | 2 | 10 | 44 |
| arrives: a new message with its reply ready, none when nothing holds it, and the wearer's own answer first or after | 16 | 35 | 8, 18 | 8, 17 | 0 | 0 | 16 |
| unsent: with a draft waiting: lines in wordings of their own that must not send, drop or change it, and a few that must send or drop | 116 | 262 | 58, 131 | 58, 131 | 0 | 0 | 122 |
