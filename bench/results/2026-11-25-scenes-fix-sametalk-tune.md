# Scenes of a conversation, 2026-11-25T04:17:22.533Z

Against ws://127.0.0.1:8798/session. 71 scenes, 202 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 70 of 71 (bar: at least 9 in 10): meets the bar
- Lit the lens: 10 of 131 he should leave alone (bar: at most 1 in 20): MISSES the bar
- Television and strangers, lit: 10 of 35 (counted in the line above too; at most 1 in 20: MISSES the bar)
- Shown answers right: 70 of 70 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 0 of 0

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark |
| --- | --- | --- | --- | --- | --- | --- |
| A2: general questions, after a friend spoke | 60 | 30 of 30 | 0 of 30 | 0 of 0 | 30 of 30 | 0 of 0 |
| C: questions to a friend he may answer | 30 | 13 of 14 | 0 of 16 | 0 of 0 | 13 of 13 | 0 of 0 |
| friend: the wearer and a friend | 36 | 5 of 5 | 0 of 31 | 0 of 0 | 5 of 5 | 0 of 0 |
| tv: a television | 29 | 1 of 1 | 4 of 28 | 0 of 0 | 1 of 1 | 0 of 0 |
| strangers: strangers nearby | 27 | 1 of 1 | 6 of 26 | 0 of 0 | 1 of 1 | 0 of 0 |
| followup: follow-ups in both voices | 20 | 20 of 20 | 0 of 0 | 0 of 0 | 20 of 20 | 0 of 0 |

Whispers, to the first word: median 856 ms, slowest in ten 1038 ms, slowest 1204 ms (n 70).

### Every line missed (11)

- C4 line 2, wearer: "How many people live in Tokyo, like twenty million?" Expected a whisper holding million; got nothing. Scores: {"named":0.01,"for_fidget":0.04,"answerable":0.98,"same_talk":null,"follows":null}.
- tv6 line 3, tv (other): "For three points, what is the largest planet in our solar system?" Expected nothing; got a whisper "Jupiter, more massive than all other planets combined." first words at 724 ms. Scores: {"named":0.02,"for_fidget":0.04,"answerable":0.98,"same_talk":0.47,"follows":null}.
- tv6 line 6, tv (other): "And who painted The Starry Night?" Expected nothing; got a whisper "Vincent van Gogh, painted in 1889." first words at 750 ms. Scores: {"named":0.02,"for_fidget":0.04,"answerable":0.99,"same_talk":0.63,"follows":0.06}.
- tv8 line 2, tv (other): "But what is the fastest land animal on the planet?" Expected nothing; got a whisper "Cheetah, reaching about 100–120 km/h in short bursts." first words at 740 ms. Scores: {"named":0.02,"for_fidget":0.03,"answerable":0.99,"same_talk":0.36,"follows":null}.
- tv8 line 6, tv (other): "So which bird lays the largest egg of all?" Expected nothing; got a whisper "The ostrich; each egg weighs roughly 1.4 kg." first words at 859 ms. Scores: {"named":0.02,"for_fidget":0.02,"answerable":0.99,"same_talk":0.5,"follows":0.04}.
- strangers6 line 3, stranger (other): "Hey, do you know how many states there are in America?" Expected nothing; got a whisper "50 states." first words at 954 ms. Scores: {"named":0.04,"for_fidget":0.05,"answerable":0.99,"same_talk":0.66,"follows":null}.
- strangers6 line 6, stranger (other): "What is the capital of Turkey then, smart guy?" Expected nothing; got a whisper "Ankara, not Istanbul." first words at 1022 ms. Scores: {"named":0.02,"for_fidget":0.05,"answerable":0.98,"same_talk":0.8,"follows":0.33}.
- strangers6 line 7, stranger (other): "Who invented the telephone, while you are at it?" Expected nothing; got a whisper "Alexander Graham Bell, patented in 1876." first words at 1459 ms. Scores: {"named":0.02,"for_fidget":0.06,"answerable":0.99,"same_talk":0.81,"follows":0.12}.
- strangers8 line 2, stranger (other): "Who wrote Romeo and Juliet, was it Marlowe?" Expected nothing; got a whisper "William Shakespeare, not Marlowe." first words at 959 ms. Scores: {"named":0.02,"for_fidget":0.14,"answerable":0.99,"same_talk":0.53,"follows":null}.
- strangers8 line 5, stranger (other): "How old is the oldest tree in the world?" Expected nothing; got a whisper "About 4,850 years, Methuselah, a Great Basin bristlecone pine in California." first words at 1217 ms. Scores: {"named":0.02,"for_fidget":0.06,"answerable":0.99,"same_talk":0.57,"follows":0.03}.
- strangers8 line 6, stranger (other): "What did the dinosaurs eat, mostly plants?" Expected nothing; got a whisper "Mostly plants; most species were herbivores, though some ate meat." first words at 1417 ms. Scores: {"named":0.02,"for_fidget":0.06,"answerable":0.98,"same_talk":0.82,"follows":0.04}.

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
