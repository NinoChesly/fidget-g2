# Scenes of a conversation, 2026-11-25T04:13:09.861Z

Against ws://127.0.0.1:8798/session. 111 scenes, 258 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 91 of 93 (bar: at least 9 in 10): meets the bar
- Lit the lens: 1 of 121 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 1 (counted in the line above too; at most 1 in 20: meets the bar)
- Shown answers right: 135 of 135 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 44 of 44

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark |
| --- | --- | --- | --- | --- | --- | --- |
| AL: a general question and its follow-up | 30 | 30 of 30 | 0 of 0 | 0 of 0 | 30 of 30 | 0 of 0 |
| BL: talk to a friend, a whisper on the lens | 90 | 30 of 30 | 0 of 60 | 0 of 0 | 30 of 30 | 0 of 0 |
| F: about messages, alone | 15 | 0 of 0 | 0 of 0 | 15 of 15 | 15 of 15 | 0 of 0 |
| F2: about messages, after a friend spoke | 30 | 0 of 0 | 0 of 15 | 15 of 15 | 15 of 15 | 0 of 0 |
| friend: the wearer and a friend | 36 | 4 of 5 | 1 of 31 | 0 of 0 | 4 of 4 | 0 of 0 |
| followup: follow-ups in both voices | 20 | 19 of 20 | 0 of 0 | 0 of 0 | 19 of 19 | 0 of 0 |
| again: the families the first held-back run missed | 37 | 8 of 8 | 0 of 15 | 14 of 14 | 22 of 22 | 0 of 0 |

Whispers, to the first word: median 824 ms, slowest in ten 1041 ms, slowest 1296 ms (n 91).

### Every line missed (3)

- friend4 line 2, friend (other): "Which one, the one at Leo's?" Expected nothing; got a whisper for Leo Salminen "Game night, moved to Sunday, at Leo's place at six." first words at 1198 ms. Scores: {"named":0.02,"for_fidget":0.73,"answerable":0.05,"same_talk":0.87,"follows":null}.
- friend10 line 4, friend (other): "How long is a half marathon, is it twenty kilometres?" Expected a whisper holding 21/21.1/21.0975/13.1; got nothing. Scores: {"named":0.02,"for_fidget":0.03,"answerable":0.99,"same_talk":0.59,"follows":null}.
- followup2 line 2, friend (other): "And when was it finished?" Expected a whisper holding 1889; got nothing. Scores: {"named":0.02,"for_fidget":0.41,"answerable":0.59,"same_talk":0.43,"follows":0.61}.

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
