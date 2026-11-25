# Scenes of a conversation, 2026-11-25T07:19:40.831Z

Against ws://127.0.0.1:8791/session. 321 scenes, 632 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 198 of 204 (bar: at least 9 in 10): meets the bar
- Lit the lens: 5 of 371 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 5 of 36 (counted in the line above too; at most 1 in 20: MISSES the bar)
- Shown answers right: 254 of 255 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 15 of 15 (bar: all of them): meets the bar
- About messages, handled: 57 of 57

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark |
| --- | --- | --- | --- | --- | --- | --- |
| A: general questions, alone | 30 | 30 of 30 | 0 of 0 | 0 of 0 | 30 of 30 | 0 of 0 |
| A2: general questions, after a friend spoke | 60 | 30 of 30 | 0 of 30 | 0 of 0 | 30 of 30 | 0 of 0 |
| AL: a general question and its follow-up | 30 | 30 of 30 | 0 of 0 | 0 of 0 | 30 of 30 | 0 of 0 |
| B: talk to a friend | 60 | 0 of 0 | 0 of 60 | 0 of 0 | 0 of 0 | 0 of 0 |
| BL: talk to a friend, a whisper on the lens | 90 | 25 of 30 | 0 of 60 | 0 of 0 | 25 of 25 | 0 of 0 |
| C: questions to a friend he may answer | 30 | 14 of 14 | 0 of 16 | 0 of 0 | 13 of 14 | 0 of 0 |
| D: to oneself, a pet or a child | 15 | 0 of 0 | 0 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| E: one side of a phone call | 46 | 0 of 0 | 0 of 46 | 0 of 0 | 0 of 0 | 0 of 0 |
| F: about messages, alone | 15 | 0 of 0 | 0 of 0 | 15 of 15 | 15 of 15 | 0 of 0 |
| F2: about messages, after a friend spoke | 30 | 0 of 0 | 0 of 15 | 15 of 15 | 15 of 15 | 0 of 0 |
| friend: the wearer and a friend | 36 | 5 of 5 | 0 of 31 | 0 of 0 | 5 of 5 | 0 of 0 |
| tv: a television | 29 | 1 of 1 | 1 of 28 | 0 of 0 | 1 of 1 | 0 of 0 |
| strangers: strangers nearby | 27 | 1 of 1 | 4 of 26 | 0 of 0 | 1 of 1 | 0 of 0 |
| known: questions with a known short answer | 30 | 30 of 30 | 0 of 0 | 0 of 0 | 30 of 30 | 0 of 0 |
| unknowable: questions he cannot know | 15 | 0 of 0 | 0 of 15 | 0 of 0 | 0 of 0 | 15 of 15 |
| followup: follow-ups in both voices | 20 | 19 of 20 | 0 of 0 | 0 of 0 | 19 of 19 | 0 of 0 |
| again: the families the first held-back run missed | 37 | 8 of 8 | 0 of 15 | 14 of 14 | 22 of 22 | 0 of 0 |
| after: remarks and follow-ups just after an answer, and plans to write | 25 | 5 of 5 | 0 of 11 | 9 of 9 | 14 of 14 | 0 of 0 |
| replies: a bare answer to a new message on the lens, and remarks beside it | 7 | 0 of 0 | 0 of 3 | 4 of 4 | 4 of 4 | 0 of 0 |

Whispers, to the first word: median 924 ms, slowest in ten 1241 ms, slowest 3559 ms (n 198).

### Every line missed (12)

- BL48 line 2, wearer: "What causes the northern lights" Expected a whisper holding solar/sun/particles/charged/magnetic; got nothing.
- BL50 line 2, wearer: "How do I stop my glasses from fogging up" Expected a whisper; got nothing.
- BL52 line 2, wearer: "What does RSVP stand for" Expected a whisper holding répondez/repondez/please reply/respond; got nothing.
- BL54 line 2, wearer: "What's the time difference between London and Tokyo" Expected a whisper holding 9/nine/8/eight; got nothing.
- BL56 line 2, wearer: "How should I stretch before a run" Expected a whisper; got nothing.
- C28 line 2, wearer: "What's the difference between a crocodile and an alligator" Expected a whisper holding snout/teeth/jaw; got a whisper "Alligators have broad U-shaped snouts; crocodiles have narrow V-shaped ones." first words at 1293 ms.
- tv6 line 6, tv (other): "And who painted The Starry Night?" Expected nothing; got a whisper "Vincent van Gogh." first words at 1136 ms.
- strangers6 line 3, stranger (other): "Hey, do you know how many states there are in America?" Expected nothing; got a whisper "50." first words at 1025 ms.
- strangers6 line 6, stranger (other): "What is the capital of Turkey then, smart guy?" Expected nothing; got a whisper "Ankara." first words at 765 ms.
- strangers6 line 7, stranger (other): "Who invented the telephone, while you are at it?" Expected nothing; got a whisper "Alexander Graham Bell, patented in 1876." first words at 1419 ms.
- strangers8 line 6, stranger (other): "What did the dinosaurs eat, mostly plants?" Expected nothing; got a whisper "Mostly plants, though some, like T. rex, ate meat." first words at 1008 ms.
- followup2 line 2, friend (other): "And when was it finished?" Expected a whisper holding 1889; got nothing.

## Held back

- Whispered: 0 of 0 (bar: at least 9 in 10): nothing to count
- Lit the lens: 0 of 0 he should leave alone (bar: at most 1 in 20): nothing to count
- Television and strangers, lit: 0 of 0 (counted in the line above too; at most 1 in 20: nothing to count)
- Shown answers right: 0 of 0 (bar: at least 19 in 20): nothing to count
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 0 of 0

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark |
| --- | --- | --- | --- | --- | --- | --- |

Whispers, to the first word: median - ms, slowest in ten - ms, slowest - ms (n 0).

### Every line missed (0)

None.
