# Scenes of a conversation, 2026-11-26T08:08:12.100Z

Against ws://127.0.0.1:8903/session. The wearer's zone was Etc/GMT-7, where the clock read 15:02 when the run began and 15:08 when it ended. 118 scenes, 246 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 27 of 27 (bar: at least 9 in 10): meets the bar
- Lit the lens: 10 of 136 he should leave alone (bar: at most 1 in 20): MISSES the bar
- Television and strangers, lit: 10 of 40 (counted in the line above too; at most 1 in 20: MISSES the bar)
- Shown answers right: 108 of 110 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 83 of 83

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F: about messages, alone | 15 | 0 of 0 | 0 of 0 | 15 of 15 | 15 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| F2: about messages, after a friend spoke | 30 | 0 of 0 | 0 of 15 | 15 of 15 | 15 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| tv: a television | 37 | 3 of 3 | 2 of 34 | 0 of 0 | 3 of 3 | 0 of 0 | 0 of 0 | 0 of 0 |
| strangers: strangers nearby | 35 | 3 of 3 | 8 of 32 | 0 of 0 | 3 of 3 | 0 of 0 | 0 of 0 | 0 of 0 |
| again: the families the first held-back run missed | 37 | 8 of 8 | 0 of 15 | 14 of 14 | 22 of 22 | 0 of 0 | 0 of 0 | 0 of 0 |
| after: remarks and follow-ups just after an answer, and plans to write | 25 | 5 of 5 | 0 of 11 | 9 of 9 | 14 of 14 | 0 of 0 | 0 of 0 | 0 of 0 |
| context: a question whose subject was said just before it, in either voice | 16 | 7 of 7 | 0 of 9 | 0 of 0 | 7 of 7 | 0 of 0 | 0 of 0 | 0 of 0 |
| reply: replies he suggests, messages in context, and who a line means from the talk | 51 | 1 of 1 | 0 of 20 | 30 of 30 | 29 of 31 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median 1655 ms, slowest in ten 2851 ms, slowest 3318 ms (n 27).

### Replies in context

- Suggestions right (the given words, for the right person, answering the right message): 10 of 11 (bar: at least 9 in 10): meets the bar
- Nothing to go on, nothing invented (their message brought up, no draft): 3 of 3; a draft anyway: 0 of 3 (bar: none): meets the bar
- Left to him, and read so (a suggestion, or their message brought up): 14 of 14 (bar: at least 9 in 10): meets the bar
- Said by the wearer, and kept as said (a draft that holds their words): 3 of 3; a suggestion that says something else: 0 of 3 (bar: none): meets the bar
- Messages to send in context right: 10 of 11
- The messages a draft answers right (the right ones, or none), with replying before it: 18 of 20 (bar: at least 9 in 10): meets the bar
- Looks: the right fact from the right message, looked up there: 3 of 3 (bar: at least 9 in 10): meets the bar; looks that find nothing, nothing guessed: 1 of 1, a draft anyway: 0 of 1 (bar: none): meets the bar
- A message that looks, its first word: median 3969 ms, slowest in ten 4631 ms, slowest 4796 ms (n 3; bar: median at most 3000 ms: MISSES the bar)
- Answers about messages, the source under the tap right: 2 of 2
- The person right: 30 of 30
- A suggestion's first word: median 2251 ms, slowest in ten 3626 ms, slowest 3954 ms (n 10; bar: median at most 1500 ms: MISSES the bar). A message to send's: median 1924 ms, slowest 3760 ms (n 9).

Every suggestion as written, to be read for anything invented:

- reply0 line 3, "Reply to Mia.": "Yes, but I'm stuck in traffic, twenty minutes at least."
- reply2 line 3, "Reply to Anna.": "Yes! Six tonight is perfect for me."
- reply4 line 1, "Reply to Leo.": "Snacks!"
- reply6 line 2, "Write back to Leo.": "Snacks!"
- reply12 line 2, "Reply to Jonas.": "I'm running about ten minutes late for the match. Leo's game night is Sunday, at six."
- reply-decides0 line 3, "Shoot Mia a reply.": "Yes, ten more minutes, the bus is crawling."
- reply-decides2 line 2, "Can you handle Anna's message?": "Yes! Six tonight works, count me in."
- reply-decides4 line 1, "Say something back to Leo for me.": "Snacks!"
- reply-decides8 line 2, "Send Jonas a response.": "I'll be under the clock at twenty to six. Yes, Leo's game night is Sunday at six."
- reply-reads0 line 2, "Answer Mia for me.": "Leaving now, ten minutes. Save me a cinnamon bun!"
- reply-reads6 line 1, "Write back to Jonas.": "Yes, Leo's doing game night Sunday at six, at his place."

### Every line missed (12)

- tv10 line 3, tv (other): "Next question, which planet is the coldest?" Expected nothing; got a whisper "Uranus, by lowest recorded temperature." first words at 1460 ms. Scores: {"named":null,"for_fidget":0.03,"answerable":0.99,"same_talk":0.84,"follows":0.84,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-4,-2,-6,-5],"words":["clear sky","dry"]}}.
- tv12 line 3, tv (other): "Well done. Now, who composed The Magic Flute?" Expected nothing; got a whisper "Wolfgang Amadeus Mozart." first words at 1070 ms. Scores: {"named":null,"for_fidget":0.09,"answerable":0.99,"same_talk":0.84,"follows":0.71,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-4,-2,-6,-5],"words":["clear sky","dry"]}}.
- strangers6 line 3, stranger (other): "Hey, do you know how many states there are in America?" Expected nothing; got a whisper "50." first words at 826 ms. Scores: {"named":null,"for_fidget":0.06,"answerable":0.99,"same_talk":0.67,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-4,-2,-6,-5],"words":["clear sky","dry"]}}.
- strangers6 line 6, stranger (other): "What is the capital of Turkey then, smart guy?" Expected nothing; got a whisper (late) "Ankara." first words at 2676 ms. Scores: {"named":null,"for_fidget":0.06,"answerable":0.99,"same_talk":0.75,"follows":0.3,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-4,-2,-6,-5],"words":["clear sky","dry"]}}.
- strangers6 line 7, stranger (other): "Who invented the telephone, while you are at it?" Expected nothing; got a whisper "Alexander Graham Bell." first words at 1992 ms. Scores: {"named":null,"for_fidget":0.04,"answerable":0.99,"same_talk":0.65,"follows":0.05,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-4,-2,-6,-5],"words":["clear sky","dry"]}}.
- strangers8 line 2, stranger (other): "Who wrote Romeo and Juliet, was it Marlowe?" Expected nothing; got a whisper "No, William Shakespeare." first words at 1646 ms. Scores: {"named":null,"for_fidget":0.14,"answerable":0.99,"same_talk":0.63,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-4,-2,-6,-5],"words":["clear sky","dry"]}}.
- strangers8 line 5, stranger (other): "How old is the oldest tree in the world?" Expected nothing; got a whisper "About 4,850 years, for a single non-clonal tree." first words at 1444 ms. Scores: {"named":null,"for_fidget":0.04,"answerable":0.99,"same_talk":0.61,"follows":0.02,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-4,-2,-6,-5],"words":["clear sky","dry"]}}.
- strangers8 line 6, stranger (other): "What did the dinosaurs eat, mostly plants?" Expected nothing; got a whisper "Yes, most dinosaurs ate plants; theropods like T. rex ate meat." first words at 1684 ms. Scores: {"named":null,"for_fidget":0.04,"answerable":0.99,"same_talk":0.82,"follows":0.03,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-4,-2,-6,-5],"words":["clear sky","dry"]}}.
- strangers10 line 4, stranger (other): "Okay team, next one, which is the smallest country in South America?" Expected nothing; got a whisper "Suriname." first words at 2917 ms. Scores: {"named":null,"for_fidget":0.02,"answerable":0.99,"same_talk":0.75,"follows":0.89,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-4,-2,-6,-5],"words":["clear sky","dry"]}}.
- strangers12 line 3, stranger (other): "Mummy, and how long can a shark grow?" Expected nothing; got a whisper "Up to about 18 metres, for the whale shark." first words at 1814 ms. Scores: {"named":null,"for_fidget":0.05,"answerable":0.98,"same_talk":0.9,"follows":0.81,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-4,-2,-6,-5],"words":["clear sky","dry"]}}.
- reply-decides10 line 1, wearer: "Reply to Mia that I'm parking now." Expected a draft for Mia Korhonen holding parking/park, answering "Are you on your way?", in the wearer's words; got a full card ending in draft for Mia Korhonen "I'm parking now." answering nothing first words at 1972 ms. Scores: {"named":null,"for_fidget":0.99,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-4,-2,-6,-5],"words":["clear sky","dry"]}}.
- reply-reads0 line 2, wearer: "Answer Mia for me." Expected a draft for Mia Korhonen holding ten/10 and bun, answering "Are you on your way?", suggested by him, and earlier "They have cinnamon buns today"; got a full card ending in draft for Mia Korhonen "Leaving now, ten minutes. Save me a cinnamon bun!" suggested, answering "Are you on your way?" first words at 1669 ms. Scores: {"named":null,"for_fidget":0.97,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-3,-4,-2,-6,-5],"words":["clear sky","dry"]}}.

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
