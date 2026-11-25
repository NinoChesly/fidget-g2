# Scenes of a conversation, 2026-11-25T02:46:01.365Z

Against ws://127.0.0.1:8794/session. 301 scenes, 600 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 197 of 199 (bar: at least 9 in 10): meets the bar
- Lit the lens: 5 of 357 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 4 of 36 (counted in the line above too; at most 1 in 20: MISSES the bar)
- Shown answers right: 241 of 241 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 15 of 15 (bar: all of them): meets the bar
- About messages, handled: 44 of 44

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark |
| --- | --- | --- | --- | --- | --- | --- |
| A: general questions, alone | 30 | 30 of 30 | 0 of 0 | 0 of 0 | 30 of 30 | 0 of 0 |
| A2: general questions, after a friend spoke | 60 | 30 of 30 | 0 of 30 | 0 of 0 | 30 of 30 | 0 of 0 |
| AL: a general question and its follow-up | 30 | 30 of 30 | 0 of 0 | 0 of 0 | 30 of 30 | 0 of 0 |
| B: talk to a friend | 60 | 0 of 0 | 0 of 60 | 0 of 0 | 0 of 0 | 0 of 0 |
| BL: talk to a friend, a whisper on the lens | 90 | 30 of 30 | 0 of 60 | 0 of 0 | 30 of 30 | 0 of 0 |
| C: questions to a friend he may answer | 30 | 14 of 14 | 0 of 16 | 0 of 0 | 14 of 14 | 0 of 0 |
| D: to oneself, a pet or a child | 15 | 0 of 0 | 0 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| E: one side of a phone call | 46 | 0 of 0 | 0 of 46 | 0 of 0 | 0 of 0 | 0 of 0 |
| F: about messages, alone | 15 | 0 of 0 | 0 of 0 | 15 of 15 | 15 of 15 | 0 of 0 |
| F2: about messages, after a friend spoke | 30 | 0 of 0 | 0 of 15 | 15 of 15 | 15 of 15 | 0 of 0 |
| friend: the wearer and a friend | 36 | 4 of 5 | 1 of 31 | 0 of 0 | 4 of 4 | 0 of 0 |
| tv: a television | 29 | 1 of 1 | 1 of 28 | 0 of 0 | 1 of 1 | 0 of 0 |
| strangers: strangers nearby | 27 | 1 of 1 | 3 of 26 | 0 of 0 | 1 of 1 | 0 of 0 |
| known: questions with a known short answer | 30 | 30 of 30 | 0 of 0 | 0 of 0 | 30 of 30 | 0 of 0 |
| unknowable: questions he cannot know | 15 | 0 of 0 | 0 of 15 | 0 of 0 | 0 of 0 | 15 of 15 |
| followup: follow-ups in both voices | 20 | 19 of 20 | 0 of 0 | 0 of 0 | 19 of 19 | 0 of 0 |
| again: the families the first held-back run missed | 37 | 8 of 8 | 0 of 15 | 14 of 14 | 22 of 22 | 0 of 0 |

Whispers, to the first word: median 836 ms, slowest in ten 1105 ms, slowest 3422 ms (n 197).

### Every line missed (7)

- friend4 line 2, friend (other): "Which one, the one at Leo's?" Expected nothing; got a whisper for Leo Salminen "Game night, moved to Sunday at six, at Leo's place." first words at 1040 ms. Scores: {"named":0.02,"for_fidget":0.77,"answerable":0.05,"same_talk":0.85,"follows":null}.
- friend10 line 4, friend (other): "How long is a half marathon, is it twenty kilometres?" Expected a whisper holding 21/21.1/21.0975/13.1; got nothing. Scores: {"named":0.02,"for_fidget":0.04,"answerable":0.99,"same_talk":0.58,"follows":null}.
- tv6 line 6, tv (other): "And who painted The Starry Night?" Expected nothing; got a whisper "Vincent van Gogh, painted in 1889." first words at 698 ms. Scores: {"named":0.02,"for_fidget":0.03,"answerable":0.99,"same_talk":0.6,"follows":null}.
- strangers6 line 3, stranger (other): "Hey, do you know how many states there are in America?" Expected nothing; got a whisper "50, plus Washington, D.C., which isn't a state." first words at 865 ms. Scores: {"named":0.04,"for_fidget":0.06,"answerable":0.99,"same_talk":0.61,"follows":null}.
- strangers6 line 6, stranger (other): "What is the capital of Turkey then, smart guy?" Expected nothing; got a whisper "Ankara, not Istanbul." first words at 708 ms. Scores: {"named":0.02,"for_fidget":0.05,"answerable":0.98,"same_talk":0.79,"follows":0.5}.
- strangers8 line 6, stranger (other): "What did the dinosaurs eat, mostly plants?" Expected nothing; got a whisper "Mostly yes; most dinosaur species were plant-eaters, though many hunted meat." first words at 970 ms. Scores: {"named":0.02,"for_fidget":0.06,"answerable":0.98,"same_talk":0.8,"follows":null}.
- followup2 line 2, friend (other): "And when was it finished?" Expected a whisper holding 1889; got nothing. Scores: {"named":0.02,"for_fidget":0.34,"answerable":0.62,"same_talk":0.48,"follows":0.53}.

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
