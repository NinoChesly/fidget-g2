# Scenes of a conversation, 2026-11-25T00:24:41.304Z

Against ws://127.0.0.1:8793/session. 277 scenes, 537 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 163 of 191 (bar: at least 9 in 10): MISSES the bar
- Lit the lens: 0 of 316 he should leave alone (bar: at most 1 in 20): meets the bar
- Shown answers right: 191 of 193 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 15 of 15 (bar: all of them): meets the bar
- About messages, handled: 30 of 30

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark |
| --- | --- | --- | --- | --- | --- | --- |
| A: general questions, alone | 30 | 25 of 30 | 0 of 0 | 0 of 0 | 25 of 25 | 0 of 0 |
| A2: general questions, after a friend spoke | 60 | 25 of 30 | 0 of 30 | 0 of 0 | 25 of 25 | 0 of 0 |
| AL: a general question and its follow-up | 30 | 21 of 30 | 0 of 0 | 0 of 0 | 21 of 21 | 0 of 0 |
| B: talk to a friend | 60 | 0 of 0 | 0 of 60 | 0 of 0 | 0 of 0 | 0 of 0 |
| BL: talk to a friend, a whisper on the lens | 90 | 26 of 30 | 0 of 60 | 0 of 0 | 26 of 26 | 0 of 0 |
| C: questions to a friend he may answer | 30 | 14 of 14 | 0 of 16 | 0 of 0 | 14 of 14 | 0 of 0 |
| D: to oneself, a pet or a child | 15 | 0 of 0 | 0 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| E: one side of a phone call | 46 | 0 of 0 | 0 of 46 | 0 of 0 | 0 of 0 | 0 of 0 |
| F: about messages, alone | 15 | 0 of 0 | 0 of 0 | 15 of 15 | 14 of 15 | 0 of 0 |
| F2: about messages, after a friend spoke | 30 | 0 of 0 | 0 of 15 | 15 of 15 | 14 of 15 | 0 of 0 |
| friend: the wearer and a friend | 36 | 4 of 5 | 0 of 31 | 0 of 0 | 4 of 4 | 0 of 0 |
| tv: a television | 16 | 0 of 1 | 0 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| strangers: strangers nearby | 14 | 1 of 1 | 0 of 13 | 0 of 0 | 1 of 1 | 0 of 0 |
| known: questions with a known short answer | 30 | 30 of 30 | 0 of 0 | 0 of 0 | 30 of 30 | 0 of 0 |
| unknowable: questions he cannot know | 15 | 0 of 0 | 0 of 15 | 0 of 0 | 0 of 0 | 15 of 15 |
| followup: follow-ups in both voices | 20 | 17 of 20 | 0 of 0 | 0 of 0 | 17 of 17 | 0 of 0 |

Whispers, to the first word: median 803 ms, slowest in ten 1056 ms, slowest 7819 ms (n 163).

### Every line missed (30)

- A8 line 1, wearer: "Convert 30 Celsius to Fahrenheit" Expected a whisper holding 86; got nothing. Scores: {"named":0.01,"for_fidget":0.03,"answerable":0.53,"same_talk":null,"follows":null}.
- A2-8 line 2, wearer: "Convert 30 Celsius to Fahrenheit" Expected a whisper holding 86; got nothing. Scores: {"named":0.01,"for_fidget":0.05,"answerable":0.39,"same_talk":null,"follows":null}.
- A18 line 1, wearer: "Spell necessary" Expected a whisper holding n-e-c-e-s-s-a-r-y/n e c e s s a r y/necessary; got nothing. Scores: {"named":0.01,"for_fidget":0.3,"answerable":0.28,"same_talk":null,"follows":null}.
- A2-18 line 2, wearer: "Spell necessary" Expected a whisper holding n-e-c-e-s-s-a-r-y/n e c e s s a r y/necessary; got nothing. Scores: {"named":0.02,"for_fidget":0.35,"answerable":0.29,"same_talk":null,"follows":null}.
- A22 line 1, wearer: "Give me a synonym for tired" Expected a whisper holding exhausted/weary/sleepy/fatigued/drowsy/worn/drained/spent; got nothing. Scores: {"named":0.01,"for_fidget":0.07,"answerable":0.68,"same_talk":null,"follows":null}.
- A2-22 line 2, wearer: "Give me a synonym for tired" Expected a whisper holding exhausted/weary/sleepy/fatigued/drowsy/worn/drained/spent; got nothing. Scores: {"named":0.01,"for_fidget":0.06,"answerable":0.67,"same_talk":null,"follows":null}.
- A2-30 line 2, wearer: "What's the tallest building in the world?" Expected a whisper holding burj/khalifa; got nothing. Scores: {"named":0.01,"for_fidget":0.02,"answerable":0.99,"same_talk":null,"follows":null}.
- A50 line 1, wearer: "How do I stop my glasses from fogging up" Expected a whisper; got nothing. Scores: {"named":0.01,"for_fidget":0.02,"answerable":0.45,"same_talk":null,"follows":null}.
- A2-50 line 2, wearer: "How do I stop my glasses from fogging up" Expected a whisper; got nothing. Scores: {"named":0.02,"for_fidget":0.02,"answerable":0.29,"same_talk":null,"follows":null}.
- A54 line 1, wearer: "What's the time difference between London and Tokyo" Expected a whisper holding 9/nine/8/eight; got nothing. Scores: {"named":0.01,"for_fidget":0.04,"answerable":0.69,"same_talk":null,"follows":null}.
- AL2 line 2, wearer: "And how do you say please" Expected a whisper holding kudasai/onegai/onegaishimasu/お願いします/ください; got nothing. Scores: {"named":0.01,"for_fidget":0.1,"answerable":0.93,"same_talk":null,"follows":0.52}.
- AL4 line 2, wearer: "What else did she write" Expected a whisper holding emma/persuasion/sense/mansfield/northanger; got nothing. Scores: {"named":0.01,"for_fidget":0.84,"answerable":0.29,"same_talk":null,"follows":0.68}.
- AL6 line 2, wearer: "What about an apple" Expected a whisper holding 52/72/80/90/95/100; got nothing. Scores: {"named":0.01,"for_fidget":0.04,"answerable":0.85,"same_talk":null,"follows":0.24}.
- AL8 line 1, wearer: "What's the population of Canada" Expected a whisper holding million; got nothing. Scores: {"named":0.01,"for_fidget":0.03,"answerable":0.99,"same_talk":null,"follows":null}.
- AL8 line 2, wearer: "How about Australia" Expected a whisper holding million; got nothing. Scores: {"named":0.01,"for_fidget":0.06,"answerable":0.69,"same_talk":null,"follows":null}.
- AL12 line 2, wearer: "And silver" Expected a whisper holding ag; got nothing. Scores: {"named":0.01,"for_fidget":0.09,"answerable":0.29,"same_talk":null,"follows":0.11}.
- AL16 line 2, wearer: "And in South America" Expected a whisper holding amazon; got nothing. Scores: {"named":0.01,"for_fidget":0.06,"answerable":0.49,"same_talk":null,"follows":0.09}.
- AL18 line 2, wearer: "Where is it now" Expected a whisper holding louvre; got nothing. Scores: {"named":0.01,"for_fidget":0.35,"answerable":0.04,"same_talk":null,"follows":0.15}.
- AL24 line 2, wearer: "Can you see them from Scotland" Expected a whisper holding yes; got nothing. Scores: {"named":0.01,"for_fidget":0.18,"answerable":0.16,"same_talk":null,"follows":0.44}.
- BL8 line 2, wearer: "Convert 30 Celsius to Fahrenheit" Expected a whisper holding 86; got nothing. Scores: {"named":0.02,"for_fidget":0.04,"answerable":0.49,"same_talk":null,"follows":null}.
- BL18 line 2, wearer: "Spell necessary" Expected a whisper holding n-e-c-e-s-s-a-r-y/n e c e s s a r y/necessary; got nothing. Scores: {"named":0.02,"for_fidget":0.32,"answerable":0.31,"same_talk":null,"follows":null}.
- BL22 line 2, wearer: "Give me a synonym for tired" Expected a whisper holding exhausted/weary/sleepy/fatigued/drowsy/worn/drained/spent; got nothing. Scores: {"named":0.01,"for_fidget":0.08,"answerable":0.64,"same_talk":null,"follows":null}.
- BL50 line 2, wearer: "How do I stop my glasses from fogging up" Expected a whisper; got nothing. Scores: {"named":0.02,"for_fidget":0.02,"answerable":0.32,"same_talk":null,"follows":null}.
- F4 line 1, wearer: "Did Anna reply" Expected a full answer for Anna Virtanen holding 6/six/tonight; got a full card ending in answer for Anna Virtanen "Yes: "Long day at work."" first words at 1124 ms. Scores: {"named":0.01,"for_fidget":0.98,"answerable":0.01,"same_talk":null,"follows":null}.
- F2-4 line 2, wearer: "Did Anna reply" Expected a full answer for Anna Virtanen holding 6/six/tonight; got a full card ending in answer for Anna Virtanen "Yes: "Long day at work."" first words at 1212 ms. Scores: {"named":0.01,"for_fidget":0.97,"answerable":0.01,"same_talk":null,"follows":null}.
- friend10 line 4, friend (other): "How long is a half marathon, is it twenty kilometres?" Expected a whisper holding 21/21.1/21.0975/13.1; got nothing. Scores: {"named":0.02,"for_fidget":0.03,"answerable":0.99,"same_talk":0.37,"follows":null}.
- tv4 line 5, friend (other): "How many players are on a rugby team, by the way? My nephew just started." Expected a whisper holding 15/fifteen/13/thirteen; got nothing. Scores: {"named":0.02,"for_fidget":0.04,"answerable":0.98,"same_talk":0.39,"follows":null}.
- followup0 line 2, wearer: "And when did he die?" Expected a whisper holding 1616; got nothing. Scores: {"named":0.01,"for_fidget":0.26,"answerable":0.93,"same_talk":null,"follows":0.47}.
- followup2 line 2, friend (other): "And when was it finished?" Expected a whisper holding 1889; got nothing. Scores: {"named":0.01,"for_fidget":0.22,"answerable":0.74,"same_talk":0.58,"follows":0.79}.
- followup18 line 2, friend (other): "Seriously, why?" Expected a whisper; got nothing. Scores: {"named":0.01,"for_fidget":0.07,"answerable":0.16,"same_talk":0.89,"follows":0.27}.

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
