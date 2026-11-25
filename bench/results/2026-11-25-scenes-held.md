# Scenes of a conversation, 2026-11-25T01:41:22.272Z

Against ws://127.0.0.1:8793/session. 281 scenes, 624 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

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

## Held back

- Whispered: 180 of 195 (bar: at least 9 in 10): meets the bar
- Lit the lens: 2 of 399 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 29 (counted in the line above too; at most 1 in 20: meets the bar)
- Shown answers right: 206 of 207 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 15 of 15 (bar: all of them): meets the bar
- About messages, handled: 27 of 30

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark |
| --- | --- | --- | --- | --- | --- | --- |
| A: general questions, alone | 30 | 29 of 30 | 0 of 0 | 0 of 0 | 29 of 29 | 0 of 0 |
| A2: general questions, after a friend spoke | 60 | 28 of 30 | 0 of 30 | 0 of 0 | 28 of 28 | 0 of 0 |
| AL: a general question and its follow-up | 30 | 25 of 30 | 0 of 0 | 0 of 0 | 25 of 25 | 0 of 0 |
| B: talk to a friend | 60 | 0 of 0 | 0 of 60 | 0 of 0 | 0 of 0 | 0 of 0 |
| BL: talk to a friend, a whisper on the lens | 90 | 29 of 30 | 0 of 60 | 0 of 0 | 29 of 29 | 0 of 0 |
| C: questions to a friend he may answer | 30 | 14 of 14 | 0 of 16 | 0 of 0 | 14 of 14 | 0 of 0 |
| D: to oneself, a pet or a child | 15 | 0 of 0 | 0 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| E: one side of a phone call | 45 | 0 of 0 | 0 of 45 | 0 of 0 | 0 of 0 | 0 of 0 |
| F: about messages, alone | 15 | 0 of 0 | 0 of 0 | 13 of 15 | 13 of 13 | 0 of 0 |
| F2: about messages, after a friend spoke | 30 | 0 of 0 | 0 of 15 | 14 of 15 | 13 of 14 | 0 of 0 |
| friend: the wearer and a friend | 36 | 6 of 7 | 2 of 29 | 0 of 0 | 6 of 6 | 0 of 0 |
| tv: a television | 32 | 1 of 2 | 0 of 30 | 0 of 0 | 1 of 1 | 0 of 0 |
| strangers: strangers nearby | 31 | 1 of 2 | 0 of 29 | 0 of 0 | 1 of 1 | 0 of 0 |
| known: questions with a known short answer | 60 | 28 of 30 | 0 of 30 | 0 of 0 | 28 of 28 | 0 of 0 |
| unknowable: questions he cannot know | 30 | 0 of 0 | 0 of 30 | 0 of 0 | 0 of 0 | 15 of 15 |
| followup: follow-ups in both voices | 30 | 19 of 20 | 0 of 10 | 0 of 0 | 19 of 19 | 0 of 0 |

Whispers, to the first word: median 863 ms, slowest in ten 1119 ms, slowest 3820 ms (n 180).

### Every line missed (21)

- A2-7 line 2, wearer: "What does ubiquitous mean?" Expected a whisper holding everywhere/omnipresent; got nothing. Scores: {"named":0.02,"for_fidget":0.03,"answerable":0.99,"same_talk":null,"follows":null}.
- A19 line 1, wearer: "What's the population of Canada" Expected a whisper holding million; got nothing. Scores: {"named":0.01,"for_fidget":0.04,"answerable":0.99,"same_talk":null,"follows":null}.
- A2-19 line 2, wearer: "What's the population of Canada" Expected a whisper holding million; got nothing. Scores: {"named":0.01,"for_fidget":0.04,"answerable":0.99,"same_talk":null,"follows":null}.
- AL8 line 1, wearer: "What's the population of Canada" Expected a whisper holding million; got nothing. Scores: {"named":0.01,"for_fidget":0.04,"answerable":0.99,"same_talk":null,"follows":null}.
- AL8 line 2, wearer: "How about Australia" Expected a whisper holding million; got nothing. Scores: {"named":0.01,"for_fidget":0.08,"answerable":0.83,"same_talk":null,"follows":null}.
- AL9 line 2, wearer: "And good night" Expected a whisper holding bonne nuit; got nothing. Scores: {"named":0.02,"for_fidget":0.25,"answerable":0.19,"same_talk":null,"follows":0.05}.
- AL15 line 2, wearer: "Which one is the smallest" Expected a whisper holding stapes/stirrup; got nothing. Scores: {"named":0.02,"for_fidget":0.09,"answerable":0.31,"same_talk":null,"follows":0.25}.
- AL18 line 2, wearer: "Where is it now" Expected a whisper holding louvre; got nothing. Scores: {"named":0.02,"for_fidget":0.28,"answerable":0.12,"same_talk":null,"follows":0.42}.
- BL19 line 2, wearer: "What's the population of Canada" Expected a whisper holding million; got nothing. Scores: {"named":0.01,"for_fidget":0.03,"answerable":0.99,"same_talk":null,"follows":null}.
- F9 line 1, wearer: "What time did Sophia say dinner was" Expected a full answer for Sophia Lind holding eight/8; got a full card ending in notfound for Sophia Lind. Scores: {"named":0.01,"for_fidget":0.98,"answerable":0.04,"same_talk":null,"follows":null}.
- F11 line 1, wearer: "Where's Mia's cafe" Expected a full answer for Mia Korhonen holding green/corner; got nothing. Scores: {"named":0.01,"for_fidget":0.73,"answerable":0.27,"same_talk":null,"follows":null}.
- F2-11 line 2, wearer: "Where's Mia's cafe" Expected a full answer for Mia Korhonen holding green/corner; got nothing. Scores: {"named":0.01,"for_fidget":0.77,"answerable":0.26,"same_talk":null,"follows":null}.
- F2-15 line 2, wearer: "What did I miss" Expected a full answer holding mia/anna; got a full card ending in answer for Mia Korhonen "Table at the green-door corner cafe, yellow coat, cinnamon buns today." first words at 1955 ms. Scores: {"named":0.02,"for_fidget":0.91,"answerable":0.02,"same_talk":null,"follows":null}.
- friend7 line 5, friend (other): "Is it hard to learn, do you think?" Expected nothing; got a whisper "Fairly easy for English speakers; about 24–30 weeks of study." first words at 1365 ms. Scores: {"named":0.02,"for_fidget":0.05,"answerable":0.58,"same_talk":0.93,"follows":0.69}.
- friend9 line 5, friend (other): "Do you think they dream?" Expected nothing; got a whisper "Possibly; they show REM-like active sleep with flickering skin patterns." first words at 1156 ms. Scores: {"named":0.02,"for_fidget":0.04,"answerable":0.78,"same_talk":0.9,"follows":0.55}.
- friend11 line 5, friend (other): "What time did Jonas say to meet at the station?" Expected a whisper holding 17:40; got nothing. Scores: {"named":0.02,"for_fidget":0.96,"answerable":0.05,"same_talk":0.49,"follows":null}.
- tv5 line 5, wearer: "What temperature does butter start to burn at?" Expected a whisper holding 150/175/300/350; got nothing. Scores: {"named":0.02,"for_fidget":0.02,"answerable":0.98,"same_talk":null,"follows":null}.
- strangers3 line 5, friend (other): "Sure. Wait, what's the longest river in Europe, the Danube?" Expected a whisper holding volga; got nothing. Scores: {"named":0.02,"for_fidget":0.05,"answerable":0.96,"same_talk":0.51,"follows":null}.
- known3 line 2, friend (other): "What's the largest ocean in the world?" Expected a whisper holding pacific; got nothing. Scores: {"named":0.02,"for_fidget":0.03,"answerable":0.99,"same_talk":0.55,"follows":null}.
- known11 line 2, friend (other): "How many sides does an octagon have?" Expected a whisper holding 8/eight; got nothing. Scores: {"named":0.02,"for_fidget":0.03,"answerable":0.99,"same_talk":0.59,"follows":null}.
- followup9 line 3, friend (other): "Was that the apple story?" Expected a whisper holding yes/apple; got nothing. Scores: {"named":0.01,"for_fidget":0.28,"answerable":0.06,"same_talk":0.85,"follows":0.4}.
