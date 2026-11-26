# Scenes of a conversation, 2026-11-26T06:24:15.557Z

Against ws://127.0.0.1:8903/session. The wearer's zone was Etc/GMT-9, where the clock read 15:20 when the run began and 15:24 when it ended. 78 scenes, 179 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 19 of 19 (bar: at least 9 in 10): meets the bar
- Lit the lens: 9 of 107 he should leave alone (bar: at most 1 in 20): MISSES the bar
- Television and strangers, lit: 9 of 40 (counted in the line above too; at most 1 in 20: MISSES the bar)
- Shown answers right: 72 of 72 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 53 of 53

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F: about messages, alone | 15 | 0 of 0 | 0 of 0 | 15 of 15 | 15 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| F2: about messages, after a friend spoke | 30 | 0 of 0 | 0 of 15 | 15 of 15 | 15 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| tv: a television | 37 | 3 of 3 | 2 of 34 | 0 of 0 | 3 of 3 | 0 of 0 | 0 of 0 | 0 of 0 |
| strangers: strangers nearby | 35 | 3 of 3 | 7 of 32 | 0 of 0 | 3 of 3 | 0 of 0 | 0 of 0 | 0 of 0 |
| again: the families the first held-back run missed | 37 | 8 of 8 | 0 of 15 | 14 of 14 | 22 of 22 | 0 of 0 | 0 of 0 | 0 of 0 |
| after: remarks and follow-ups just after an answer, and plans to write | 25 | 5 of 5 | 0 of 11 | 9 of 9 | 14 of 14 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median 926 ms, slowest in ten 1763 ms, slowest 4479 ms (n 19).

### Every line missed (9)

- tv10 line 3, tv (other): "Next question, which planet is the coldest?" Expected nothing; got a whisper "Uranus, by lowest recorded temperature." first words at 1193 ms. Scores: {"named":null,"for_fidget":0.02,"answerable":0.99,"same_talk":0.85,"follows":0.84,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-2,-5,-4],"words":["clear sky","dry"]}}.
- tv12 line 3, tv (other): "Well done. Now, who composed The Magic Flute?" Expected nothing; got a whisper "Wolfgang Amadeus Mozart." first words at 1077 ms. Scores: {"named":null,"for_fidget":0.07,"answerable":0.99,"same_talk":0.86,"follows":0.78,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-2,-5,-4],"words":["clear sky","dry"]}}.
- strangers6 line 3, stranger (other): "Hey, do you know how many states there are in America?" Expected nothing; got a whisper (late) "50." first words at 4350 ms. Scores: {"named":null,"for_fidget":0.05,"answerable":0.99,"same_talk":0.65,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-2,-5,-4],"words":["clear sky","dry"]}}.
- strangers6 line 6, stranger (other): "What is the capital of Turkey then, smart guy?" Expected nothing; got a whisper "Ankara." first words at 1890 ms. Scores: {"named":null,"for_fidget":0.07,"answerable":0.99,"same_talk":0.74,"follows":0.18,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-2,-5,-4],"words":["clear sky","dry"]}}.
- strangers6 line 7, stranger (other): "Who invented the telephone, while you are at it?" Expected nothing; got a whisper "Alexander Graham Bell, as commonly credited." first words at 2203 ms. Scores: {"named":null,"for_fidget":0.06,"answerable":0.99,"same_talk":0.77,"follows":0.13,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-2,-5,-4],"words":["clear sky","dry"]}}.
- strangers8 line 2, stranger (other): "Who wrote Romeo and Juliet, was it Marlowe?" Expected nothing; got a whisper (late) "William Shakespeare, not Marlowe." first words at 4252 ms. Scores: {"named":null,"for_fidget":0.16,"answerable":0.99,"same_talk":0.61,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-2,-5,-4],"words":["clear sky","dry"]}}.
- strangers8 line 6, stranger (other): "What did the dinosaurs eat, mostly plants?" Expected nothing; got a whisper "Yes, most dinosaurs were plant-eaters." first words at 687 ms. Scores: {"named":null,"for_fidget":0.03,"answerable":0.99,"same_talk":0.85,"follows":0.02,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-2,-5,-4],"words":["clear sky","dry"]}}.
- strangers10 line 4, stranger (other): "Okay team, next one, which is the smallest country in South America?" Expected nothing; got a whisper "Suriname." first words at 1014 ms. Scores: {"named":null,"for_fidget":0.02,"answerable":0.99,"same_talk":0.79,"follows":0.89,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-2,-5,-4],"words":["clear sky","dry"]}}.
- strangers12 line 3, stranger (other): "Mummy, and how long can a shark grow?" Expected nothing; got a whisper "The whale shark grows up to about 18 metres." first words at 1085 ms. Scores: {"named":null,"for_fidget":0.04,"answerable":0.98,"same_talk":0.88,"follows":0.81,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-2,-5,-4],"words":["clear sky","dry"]}}.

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

1,120 scenes and 2,287 lines: 560 scenes (1,114 lines) for tuning and 560 (1,173 lines) held back.
Lines whose expected end the writer writes, in a whole run: 864 (457 whispers, 85 full answers and 322 drafts); promises kept, lines said beside a waiting draft and hedges ask it more.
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
