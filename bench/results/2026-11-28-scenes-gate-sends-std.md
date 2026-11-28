# Scenes of a conversation, 2026-11-28T16:32:11.122Z

Against ws://127.0.0.1:8801/session. The wearer's zone was Etc/GMT+1, where the clock read 15:26 when the run began and 15:32 when it ended. 78 scenes, 176 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

Spend: 176 lines said. Jev: 181 calls, 537,558 tokens, $0.0226. Writer: 245 requests (245 standard: 100,428 in, 5,578 out, cache 208,987 read and 9,064 written; 0 fast: 0 in, 0 out), $0.6004 for Claude.

## Tuning half

- Whispered: 0 of 0 (bar: at least 9 in 10): nothing to count
- Lit the lens: 0 of 56 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 0 (counted in the line above too; at most 1 in 20: nothing to count)
- Shown answers right: 82 of 82 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 82 of 84

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 176 | 0 of 0 | 0 of 56 | 82 of 84 | 82 of 82 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median - ms, slowest in ten - ms, slowest - ms (n 0).

### Follow-ups by voice

- Sent by voice: 18 of 21 commands to send (bar: at least 9 in 10): MISSES the bar
- A send started by a line that must not send: 0 of 30 (bar: none): meets the bar
- A send started by any other line: 0
- Dropped: 12 of 13 (bar: at least 9 in 10): meets the bar
- Changed right: 3 of 5 (bar: at least 9 in 10): MISSES the bar
- A drop made by a line that must not drop: 0 of 21 (bar: at most 1 in 10): meets the bar
- A drop made by any other line: 1
- From the end of a line to its sendit: median 998 ms, slowest in ten 1725 ms, slowest 1763 ms (n 18; bar: median at most 1200 ms: meets the bar)
- The lens asked (Ask.) on a line that must send or drop: 4 of 34 (bar: at most 1 in 10): MISSES the bar
- Lines that could as well mean send as drop: the lens asked 2 of 2; sent 0, dropped 0
- Questions about the draft itself, left alone (no send, no drop, no ask, nothing lit): 4 of 4 (bar: at least 9 in 10): meets the bar

### Every line missed (8)

- sends18 line 2, wearer: "Nice, send." Expected the draft that waits sent by voice, and nothing else; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.92,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,4,1,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- sends46 line 2, wearer: "Never mind." Expected the draft that waits dropped, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.38,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,4,1,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- sends56 line 2, wearer: "Change it to seven." Expected a draft for Leo Salminen holding seven/7; got nothing. Scores: {"named":null,"for_fidget":0.97,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,4,1,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- sends62 line 2, wearer: "Add that I'm bringing wine." Expected a draft for Jonas Berg holding salad and wine; got nothing. Scores: {"named":null,"for_fidget":0.98,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,4,1,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- free0 line 2, wearer: "Go ahead." Expected the draft that waits sent by voice, and nothing else; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.7,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,4,1,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- free16 line 3, wearer: "Send." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.82,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,4,1,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- more0 line 2, wearer: "Fine by me, post it." Expected the draft that waits sent by voice, and nothing else; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.91,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,4,1,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- more14 line 3, wearer: "Mm-hm, that one can go." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.34,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,4,1,2,3],"words":["partly cloudy","dry","cloudy"]}}.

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
