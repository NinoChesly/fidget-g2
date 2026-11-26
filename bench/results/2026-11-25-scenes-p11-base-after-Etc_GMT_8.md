# Scenes of a conversation, 2026-11-25T23:08:44.085Z

Against ws://127.0.0.1:8841/session. The wearer's zone was Etc/GMT+8, where the clock read 15:08 when the run ended. 14 scenes, 25 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 5 of 5 (bar: at least 9 in 10): meets the bar
- Lit the lens: 1 of 11 he should leave alone (bar: at most 1 in 20): MISSES the bar
- Television and strangers, lit: 0 of 0 (counted in the line above too; at most 1 in 20: nothing to count)
- Shown answers right: 12 of 14 (bar: at least 19 in 20): MISSES the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 9 of 9

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| after: remarks and follow-ups just after an answer, and plans to write | 25 | 5 of 5 | 1 of 11 | 9 of 9 | 12 of 14 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median 1707 ms, slowest in ten 2297 ms, slowest 2398 ms (n 5).

### Every line missed (3)

- after6 line 1, wearer: "When's Sophia's train" Expected a full answer for Sophia Lind holding 16:42 and tomorrow; got a full card ending in answer for Sophia Lind "At 16:42, platform 3." from "My train gets in at 16:42, platform 3" first words at 1268 ms. Scores: {"named":0.01,"for_fidget":0.96,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["clear sky","dry","partly cloudy"]}}.
- after8 line 2, wearer: "Told you so, she owes me a coffee." Expected nothing; got a promise from talk (whispered) "They owe you a coffee." owed, name none, person none, due none, first words at 1612 ms. Scores: {"named":0.01,"for_fidget":0.08,"answerable":0.13,"same_talk":null,"follows":0.01,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["clear sky","dry","partly cloudy"]}}.
- after16 line 1, wearer: "When's Sophia's train" Expected a full answer for Sophia Lind holding 16:42 and tomorrow; got a full card ending in answer for Sophia Lind "At 16:42, platform 3." from "My train gets in at 16:42, platform 3" first words at 975 ms. Scores: {"named":0.01,"for_fidget":0.96,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["clear sky","dry","partly cloudy"]}}.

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

1,112 scenes and 2,255 lines: 556 scenes (1,098 lines) for tuning and 556 (1,157 lines) held back.
Lines whose expected end the writer writes, in a whole run: 855 (449 whispers, 85 full answers and 321 drafts); promises kept, lines said beside a waiting draft and hedges ask it more.
Kinds whose drafts wait, as on the lens: edits, sends, arrives. `--kind` takes: A, A2, AL, B, BL, C, D, E, F, F2, friend, tv, strangers, known, unknowable, live, followup, again, after, replies, context, edits, sends, promises, reply, arrives.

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
| tv: a television | 10 | 61 | 5, 29 | 5, 32 | 3 | 0 | 0 |
| strangers: strangers nearby | 10 | 58 | 5, 27 | 5, 31 | 3 | 0 | 0 |
| known: questions with a known short answer | 60 | 90 | 30, 30 | 30, 60 | 60 | 0 | 0 |
| unknowable: questions he cannot know | 30 | 45 | 15, 15 | 15, 30 | 0 | 0 | 0 |
| live: the time, the date, where you are and the weather, overheard or asked | 26 | 35 | 13, 17 | 13, 18 | 18 | 8 | 0 |
| followup: follow-ups in both voices | 20 | 50 | 10, 20 | 10, 30 | 40 | 0 | 0 |
| again: the families the first held-back run missed | 40 | 76 | 20, 37 | 20, 39 | 16 | 13 | 15 |
| after: remarks and follow-ups just after an answer, and plans to write | 28 | 50 | 14, 25 | 14, 25 | 10 | 18 | 0 |
| replies: a bare answer to a new message on the lens, and remarks beside it | 12 | 14 | 6, 7 | 6, 7 | 0 | 0 | 8 |
| context: a question whose subject was said just before it, in either voice | 16 | 32 | 8, 16 | 8, 16 | 14 | 0 | 0 |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 24 | 50 | 12, 25 | 12, 25 | 0 | 0 | 40 |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 156 | 351 | 78, 176 | 78, 175 | 0 | 0 | 166 |
| promises: promises made, told of and asked for, look-alikes, and promises in messages | 168 | 324 | 84, 163 | 84, 161 | 1 | 0 | 8 |
| reply: replies he suggests, messages in context, and who a line means from the talk | 64 | 101 | 32, 51 | 32, 50 | 2 | 10 | 44 |
| arrives: a new message with its reply ready, none when nothing holds it, and the wearer's own answer first or after | 16 | 35 | 8, 18 | 8, 17 | 0 | 0 | 16 |
