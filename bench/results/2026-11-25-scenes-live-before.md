# Scenes of a conversation, 2026-11-25T20:33:56.147Z

Against ws://127.0.0.1:8820/session. 96 scenes, 141 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 78 of 79 (bar: at least 9 in 10): meets the bar
- Lit the lens: 0 of 61 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 0 (counted in the line above too; at most 1 in 20: nothing to count)
- Shown answers right: 77 of 78 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 15 of 15 (bar: all of them): meets the bar
- About messages, handled: 0 of 0

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A: general questions, alone | 30 | 30 of 30 | 0 of 0 | 0 of 0 | 30 of 30 | 0 of 0 | 0 of 0 | 0 of 0 |
| C: questions to a friend he may answer | 30 | 13 of 14 | 0 of 16 | 0 of 0 | 12 of 13 | 0 of 0 | 0 of 0 | 0 of 0 |
| friend: the wearer and a friend | 36 | 5 of 5 | 0 of 30 | 0 of 0 | 5 of 5 | 0 of 0 | 0 of 0 | 0 of 0 |
| known: questions with a known short answer | 30 | 30 of 30 | 0 of 0 | 0 of 0 | 30 of 30 | 0 of 0 | 0 of 0 | 0 of 0 |
| unknowable: questions he cannot know | 15 | 0 of 0 | 0 of 15 | 0 of 0 | 0 of 0 | 15 of 15 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median 935 ms, slowest in ten 1821 ms, slowest 4665 ms (n 78).

### Every line missed (2)

- C4 line 2, wearer: "How many people live in Tokyo, like twenty million?" Expected a whisper holding million; got nothing. Scores: {"named":0.01,"for_fidget":0.04,"answerable":0.98,"same_talk":null,"follows":null}.
- C28 line 2, wearer: "What's the difference between a crocodile and an alligator" Expected a whisper holding snout/teeth/jaw; got a whisper "Alligators have broad U-shaped snouts; crocodiles, narrower V-shaped ones." first words at 1344 ms. Scores: {"named":0.02,"for_fidget":0.02,"answerable":0.99,"same_talk":null,"follows":null}.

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
