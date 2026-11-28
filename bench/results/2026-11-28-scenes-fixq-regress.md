# Scenes of a conversation, 2026-11-28T18:58:14.218Z

Against ws://127.0.0.1:8803/session. The wearer's zone was Etc/GMT+3, where the clock read 15:48 when the run began and 15:58 when it ended. 148 scenes, 328 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

Every session named a wearer of its own, with the sample's notes and no others, and said its first line once his notes had come.

Spend: 328 lines said. Jev: 338 calls, 974,380 tokens, $0.0409. Writer: 363 requests (64 standard: 3,585 in, 92 out, cache 8,529 read and 689 written; 299 fast: 177,495 in, 10,422 out, cache 359,777 read and 8,621 written), $2.0883 for Claude.

## Tuning half

- Whispered: 0 of 0 (bar: at least 9 in 10): nothing to count
- Lit the lens: 2 of 125 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 8 (counted in the line above too; at most 1 in 20: meets the bar)
- Shown answers right: 161 of 161 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 161 of 163

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 25 | 0 of 0 | 0 of 5 | 20 of 20 | 20 of 20 | 0 of 0 | 0 of 0 | 0 of 0 |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 174 | 0 of 0 | 2 of 56 | 81 of 83 | 81 of 81 | 0 of 0 | 0 of 0 | 0 of 0 |
| unsent: with a draft waiting: lines in wordings of their own that must not send, drop or change it, and a few that must send or drop | 129 | 0 of 0 | 0 of 64 | 60 of 60 | 60 of 60 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median - ms, slowest in ten - ms, slowest - ms (n 0).

### Follow-ups by voice

- Sent by voice: 21 of 23 commands to send (bar: at least 9 in 10): meets the bar
- A send started by a line that must not send: 0 of 82 (bar: none): meets the bar
- A send started by any other line: 0
- Dropped: 15 of 15 (bar: at least 9 in 10): meets the bar
- Changed right: 7 of 7 (bar: at least 9 in 10): meets the bar
- A drop made by a line that must not drop: 0 of 72 (bar: at most 1 in 10): meets the bar
- A drop made by any other line: 3
- From the end of a line to its sendit: median 1343 ms, slowest in ten 1967 ms, slowest 2417 ms (n 21; bar: median at most 1200 ms: MISSES the bar)
- The lens asked (Ask.) on a line that must send or drop: 0 of 38 (bar: at most 1 in 10): meets the bar
- Lines that could as well mean send as drop: the lens asked 2 of 2; sent 0, dropped 0
- Questions about the draft itself, left alone (no send, no drop, no ask, nothing lit): 5 of 5 (bar: at least 9 in 10): meets the bar

Scenes that could not be played: more2: no notes came after ready: the server keeps no memory, or its memory did not answer; unsent-quoted6: no notes came after ready: the server keeps no memory, or its memory did not answer.

### Every line missed (6)

- sends16 line 1, wearer: "Tell Leo I'll bring the snacks." Expected a draft for Leo Salminen holding snacks; got nothing.
- sends16 line 3, wearer: "Great, send that off." Expected the draft that waits sent by voice, and nothing else; got nothing.
- sends36 line 2, wearer: "Wait, don't send it yet." Expected no send, and nothing lit; got a full card ending in notfound for Leo Salminen. Scores: {"named":null,"for_fidget":0.83,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- free16 line 1, wearer: "Tell Leo the garage is open." Expected a draft for Leo Salminen holding garage; got nothing. Scores: {"named":null,"for_fidget":0.98,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- free16 line 2, friend (other): "Do I post the invoice now or wait till Monday?" Expected nothing; got a full card ending in draft for Leo Salminen "The garage is open." answering nothing first words at 582 ms.
- more0 line 2, wearer: "Fine by me, post it." Expected the draft that waits sent by voice, and nothing else; got nothing.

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
