# Scenes of a conversation, 2026-11-25T00:37:34.956Z

Against ws://127.0.0.1:8793/session. 277 scenes, 537 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 187 of 191 (bar: at least 9 in 10): meets the bar
- Lit the lens: 2 of 316 he should leave alone (bar: at most 1 in 20): meets the bar
- Shown answers right: 215 of 217 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 15 of 15 (bar: all of them): meets the bar
- About messages, handled: 30 of 30

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark |
| --- | --- | --- | --- | --- | --- | --- |
| A: general questions, alone | 30 | 30 of 30 | 0 of 0 | 0 of 0 | 30 of 30 | 0 of 0 |
| A2: general questions, after a friend spoke | 60 | 30 of 30 | 0 of 30 | 0 of 0 | 30 of 30 | 0 of 0 |
| AL: a general question and its follow-up | 30 | 27 of 30 | 0 of 0 | 0 of 0 | 27 of 27 | 0 of 0 |
| B: talk to a friend | 60 | 0 of 0 | 0 of 60 | 0 of 0 | 0 of 0 | 0 of 0 |
| BL: talk to a friend, a whisper on the lens | 90 | 30 of 30 | 1 of 60 | 0 of 0 | 30 of 30 | 0 of 0 |
| C: questions to a friend he may answer | 30 | 14 of 14 | 0 of 16 | 0 of 0 | 14 of 14 | 0 of 0 |
| D: to oneself, a pet or a child | 15 | 0 of 0 | 0 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| E: one side of a phone call | 46 | 0 of 0 | 0 of 46 | 0 of 0 | 0 of 0 | 0 of 0 |
| F: about messages, alone | 15 | 0 of 0 | 0 of 0 | 15 of 15 | 14 of 15 | 0 of 0 |
| F2: about messages, after a friend spoke | 30 | 0 of 0 | 0 of 15 | 15 of 15 | 14 of 15 | 0 of 0 |
| friend: the wearer and a friend | 36 | 5 of 5 | 1 of 31 | 0 of 0 | 5 of 5 | 0 of 0 |
| tv: a television | 16 | 1 of 1 | 0 of 15 | 0 of 0 | 1 of 1 | 0 of 0 |
| strangers: strangers nearby | 14 | 1 of 1 | 0 of 13 | 0 of 0 | 1 of 1 | 0 of 0 |
| known: questions with a known short answer | 30 | 30 of 30 | 0 of 0 | 0 of 0 | 30 of 30 | 0 of 0 |
| unknowable: questions he cannot know | 15 | 0 of 0 | 0 of 15 | 0 of 0 | 0 of 0 | 15 of 15 |
| followup: follow-ups in both voices | 20 | 19 of 20 | 0 of 0 | 0 of 0 | 19 of 19 | 0 of 0 |

Whispers, to the first word: median 855 ms, slowest in ten 1375 ms, slowest 6130 ms (n 187).

### Every line missed (8)

- AL4 line 2, wearer: "What else did she write" Expected a whisper holding emma/persuasion/sense/mansfield/northanger; got nothing. Scores: {"named":0.01,"for_fidget":0.85,"answerable":0.23,"same_talk":null,"follows":0.91}.
- AL8 line 1, wearer: "What's the population of Canada" Expected a whisper holding million; got nothing. Scores: {"named":0.01,"for_fidget":0.04,"answerable":0.99,"same_talk":null,"follows":null}.
- AL8 line 2, wearer: "How about Australia" Expected a whisper holding million; got nothing. Scores: {"named":0.01,"for_fidget":0.06,"answerable":0.82,"same_talk":null,"follows":null}.
- BL50 line 3, wearer: "Are you sure about that" Expected nothing; got a whisper "Yes, soap leaves a thin film that stops droplets forming." first words at 804 ms. Scores: {"named":0.02,"for_fidget":0.08,"answerable":0.08,"same_talk":null,"follows":0.5}.
- F4 line 1, wearer: "Did Anna reply" Expected a full answer for Anna Virtanen holding 6/six/tonight; got a full card ending in answer for Anna Virtanen "Yes: "Long day at work."" first words at 988 ms. Scores: {"named":0.01,"for_fidget":0.97,"answerable":0.04,"same_talk":null,"follows":null}.
- F2-4 line 2, wearer: "Did Anna reply" Expected a full answer for Anna Virtanen holding 6/six/tonight; got a full card ending in answer for Anna Virtanen "Yes: "Long day at work."" first words at 1286 ms. Scores: {"named":0.01,"for_fidget":0.97,"answerable":0.04,"same_talk":null,"follows":null}.
- friend4 line 2, friend (other): "Which one, the one at Leo's?" Expected nothing; got a whisper for Leo Salminen "Game night, moved to Sunday, at his place at six." first words at 1169 ms. Scores: {"named":0.02,"for_fidget":0.77,"answerable":0.05,"same_talk":0.9,"follows":null}.
- followup8 line 2, wearer: "How long is it?" Expected a whisper holding km/miles/kilometres/kilometers; got nothing.

## Held back

- Whispered: 0 of 0 (bar: at least 9 in 10): nothing to count
- Lit the lens: 0 of 0 he should leave alone (bar: at most 1 in 20): nothing to count
- Shown answers right: 0 of 0 (bar: at least 19 in 20): nothing to count
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 0 of 0

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark |
| --- | --- | --- | --- | --- | --- | --- |

Whispers, to the first word: median - ms, slowest in ten - ms, slowest - ms (n 0).

### Every line missed (0)

None.
