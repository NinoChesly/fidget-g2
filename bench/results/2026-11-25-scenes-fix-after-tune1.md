# Scenes of a conversation, 2026-11-25T04:04:59.804Z

Against ws://127.0.0.1:8798/session. 14 scenes, 25 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 5 of 5 (bar: at least 9 in 10): meets the bar
- Lit the lens: 4 of 11 he should leave alone (bar: at most 1 in 20): MISSES the bar
- Television and strangers, lit: 0 of 0 (counted in the line above too; at most 1 in 20: nothing to count)
- Shown answers right: 14 of 14 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 9 of 9

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark |
| --- | --- | --- | --- | --- | --- | --- |
| after: remarks and follow-ups just after an answer, and plans to write | 25 | 5 of 5 | 4 of 11 | 9 of 9 | 14 of 14 | 0 of 0 |

Whispers, to the first word: median 798 ms, slowest in ten 1060 ms, slowest 1177 ms (n 5).

### Every line missed (4)

- after0 line 2, wearer: "I finally booked the flights for March." Expected nothing; got a full card ending in answer for Mia Korhonen "Nobody in your chats mentions flights or March." first words at 896 ms. Scores: {"named":0.97,"for_fidget":0.9,"answerable":0.02,"same_talk":null,"follows":0.04}.
- after2 line 2, wearer: "Anyway, how was your weekend?" Expected nothing; got a full card ending in answer "Quiet, I don't really get weekends. Hope yours was good." first words at 873 ms. Scores: {"named":0.94,"for_fidget":0.18,"answerable":0.12,"same_talk":null,"follows":0.02}.
- after6 line 2, wearer: "I will grab a coffee on the way there." Expected nothing; got a full card ending in notfound for Sophia Lind. Scores: {"named":0.03,"for_fidget":0.72,"answerable":0.04,"same_talk":null,"follows":0.02}.
- after10 line 2, wearer: "Did you lock the car, by the way?" Expected nothing; got a full card ending in answer "I can't tell; I don't have access to your car." first words at 702 ms. Scores: {"named":0.82,"for_fidget":0.08,"answerable":0.03,"same_talk":null,"follows":0.01}.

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
