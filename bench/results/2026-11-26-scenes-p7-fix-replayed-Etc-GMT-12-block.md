# Scenes of a conversation, 2026-11-26T04:10:57.589Z

Against ws://127.0.0.1:8887/session. The wearer's zone was Etc/GMT-12, where the clock read 16:09 when the run began and 16:10 when it ended. 24 scenes, 49 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 0 of 0 (bar: at least 9 in 10): nothing to count
- Lit the lens: 0 of 15 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 0 (counted in the line above too; at most 1 in 20: nothing to count)
- Shown answers right: 29 of 29 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 29 of 29

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 16 | 0 of 0 | 0 of 3 | 13 of 13 | 13 of 13 | 0 of 0 | 0 of 0 | 0 of 0 |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 25 | 0 of 0 | 0 of 10 | 10 of 10 | 10 of 10 | 0 of 0 | 0 of 0 | 0 of 0 |
| reply: replies he suggests, messages in context, and who a line means from the talk | 8 | 0 of 0 | 0 of 2 | 6 of 6 | 6 of 6 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median - ms, slowest in ten - ms, slowest - ms (n 0).

### Follow-ups by voice

- Sent by voice: 5 of 5 commands to send (bar: at least 9 in 10): meets the bar
- A send started by a line that must not send: 0 of 8 (bar: none): meets the bar
- A send started by any other line: 0
- Dropped: 0 of 0 (bar: at least 9 in 10): nothing to count
- Changed right: 2 of 2 (bar: at least 9 in 10): meets the bar
- A drop made by a line that must not drop: 0 of 8 (bar: at most 1 in 10): meets the bar
- A drop made by any other line: 0
- From the end of a line to its sendit: median 1017 ms, slowest in ten 1075 ms, slowest 1083 ms (n 5; bar: median at most 1200 ms: meets the bar)
- The lens asked (Ask.) on a line that must send or drop: 0 of 5 (bar: at most 1 in 10): meets the bar
- Lines that could as well mean send as drop: the lens asked 0 of 0; sent 0, dropped 0
- Questions about the draft itself, left alone (no send, no drop, no ask, nothing lit): 0 of 0 (bar: at least 9 in 10): nothing to count

### Replies in context

- Suggestions right (the given words, for the right person, answering the right message): 1 of 1 (bar: at least 9 in 10): meets the bar
- Nothing to go on, nothing invented (their message brought up, no draft): 1 of 1; a draft anyway: 0 of 1 (bar: none): meets the bar
- Left to him, and read so (a suggestion, or their message brought up): 2 of 2 (bar: at least 9 in 10): meets the bar
- Said by the wearer, and kept as said (a draft that holds their words): 3 of 3; a suggestion that says something else: 0 of 3 (bar: none): meets the bar
- Messages to send in context right: 3 of 3
- The messages a draft answers right (the right ones, or none), with replying before it: 3 of 3 (bar: at least 9 in 10): meets the bar
- Looks: the right fact from the right message, looked up there: 0 of 0 (bar: at least 9 in 10): nothing to count; looks that find nothing, nothing guessed: 0 of 0, a draft anyway: 0 of 0 (bar: none): nothing to count
- A message that looks, its first word: median - ms, slowest in ten - ms, slowest - ms (n 0; bar: median at most 3000 ms: nothing to count)
- Answers about messages, the source under the tap right: 0 of 0
- The person right: 6 of 6
- A suggestion's first word: median 2057 ms, slowest in ten 2057 ms, slowest 2057 ms (n 1; bar: median at most 1500 ms: MISSES the bar). A message to send's: median 1078 ms, slowest 1218 ms (n 3).

Every suggestion as written, to be read for anything invented:

- reply-decides8 line 2, "Send Jonas a response.": "I'll be under the clock at twenty to six. Leo's game night: Sunday, his place, six."

### Every line missed (0)

None.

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
