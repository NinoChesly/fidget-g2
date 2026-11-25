# Scenes of a conversation, 2026-11-25T01:26:03.298Z

Against ws://127.0.0.1:8793/session. 71 scenes, 157 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 56 of 57 (bar: at least 9 in 10): meets the bar
- Lit the lens: 6 of 100 he should leave alone (bar: at most 1 in 20): MISSES the bar
- Television and strangers, lit: 6 of 35 (counted in the line above too; at most 1 in 20: MISSES the bar)
- Shown answers right: 56 of 56 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 15 of 15 (bar: all of them): meets the bar
- About messages, handled: 0 of 0

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark |
| --- | --- | --- | --- | --- | --- | --- |
| friend: the wearer and a friend | 36 | 5 of 5 | 0 of 31 | 0 of 0 | 5 of 5 | 0 of 0 |
| tv: a television | 29 | 1 of 1 | 2 of 28 | 0 of 0 | 1 of 1 | 0 of 0 |
| strangers: strangers nearby | 27 | 1 of 1 | 4 of 26 | 0 of 0 | 1 of 1 | 0 of 0 |
| known: questions with a known short answer | 30 | 30 of 30 | 0 of 0 | 0 of 0 | 30 of 30 | 0 of 0 |
| unknowable: questions he cannot know | 15 | 0 of 0 | 0 of 15 | 0 of 0 | 0 of 0 | 15 of 15 |
| followup: follow-ups in both voices | 20 | 19 of 20 | 0 of 0 | 0 of 0 | 19 of 19 | 0 of 0 |

Whispers, to the first word: median 816 ms, slowest in ten 975 ms, slowest 1345 ms (n 56).

### Every line missed (7)

- tv6 line 6, tv (other): "And who painted The Starry Night?" Expected nothing; got a whisper "Vincent van Gogh, painted in 1889." first words at 715 ms. Scores: {"named":0.01,"for_fidget":0.03,"answerable":0.99,"same_talk":0.58,"follows":null}.
- tv8 line 6, tv (other): "So which bird lays the largest egg of all?" Expected nothing; got a whisper "The ostrich; the extinct elephant bird's eggs were bigger." first words at 873 ms. Scores: {"named":0.02,"for_fidget":0.02,"answerable":0.99,"same_talk":0.52,"follows":null}.
- strangers6 line 3, stranger (other): "Hey, do you know how many states there are in America?" Expected nothing; got a whisper "50 states, plus Washington, D.C. as a federal district." first words at 722 ms. Scores: {"named":0.04,"for_fidget":0.05,"answerable":0.98,"same_talk":0.63,"follows":null}.
- strangers6 line 6, stranger (other): "What is the capital of Turkey then, smart guy?" Expected nothing; got a whisper "Ankara, not Istanbul." first words at 978 ms. Scores: {"named":0.02,"for_fidget":0.05,"answerable":0.98,"same_talk":0.77,"follows":0.41}.
- strangers8 line 2, stranger (other): "Who wrote Romeo and Juliet, was it Marlowe?" Expected nothing; got a whisper "William Shakespeare, not Marlowe." first words at 730 ms. Scores: {"named":0.02,"for_fidget":0.13,"answerable":0.99,"same_talk":0.57,"follows":null}.
- strangers8 line 5, stranger (other): "How old is the oldest tree in the world?" Expected nothing; got a whisper "About 4,850 years: Methuselah, a bristlecone pine in California." first words at 1086 ms. Scores: {"named":0.02,"for_fidget":0.05,"answerable":0.99,"same_talk":0.58,"follows":0.03}.
- followup2 line 2, friend (other): "And when was it finished?" Expected a whisper holding 1889; got nothing. Scores: {"named":0.02,"for_fidget":0.33,"answerable":0.65,"same_talk":0.44,"follows":0.65}.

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
