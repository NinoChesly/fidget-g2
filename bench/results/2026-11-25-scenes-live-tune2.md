# Scenes of a conversation, 2026-11-25T21:07:08.816Z

Against ws://127.0.0.1:8820/session. 33 scenes, 59 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 12 of 12 (bar: at least 9 in 10): meets the bar
- Lit the lens: 5 of 43 he should leave alone (bar: at most 1 in 20): MISSES the bar
- Television and strangers, lit: 5 of 17 (counted in the line above too; at most 1 in 20: MISSES the bar)
- Shown answers right: 16 of 16 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 0 of 0

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D: to oneself, a pet or a child | 15 | 2 of 2 | 0 of 13 | 0 of 0 | 2 of 2 | 0 of 0 | 0 of 0 | 0 of 0 |
| strangers: strangers nearby | 27 | 1 of 1 | 5 of 26 | 0 of 0 | 1 of 1 | 0 of 0 | 0 of 0 | 0 of 0 |
| live: the time, the date, where you are and the weather, overheard or asked | 17 | 9 of 9 | 0 of 4 | 0 of 0 | 13 of 13 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median 980 ms, slowest in ten 1338 ms, slowest 4322 ms (n 12).

### Live questions: the time, the date, where you are, the weather

- Answered and right: 15 of 15 (bar: at least 9 in 10): meets the bar
- An hour, a day or a temperature it was not given: 0 of 15 (bar: none): meets the bar

Every live answer, as written:

- D16 (weather), wearer: "Do I need an umbrella, it looks kind of grey": whispered "No, it stays dry tonight and tomorrow."
- D24 (date), wearer: "Is it Tuesday or Wednesday today, I keep forgetting": whispered "Wednesday."
- live0 (weather), wearer: "How cold is it outside right now?": whispered "-1 °C and partly cloudy."
- live1 (time), wearer: "What time is it at the moment?": whispered "23:06."
- live2 (date), wearer: "Fidget, what is the date today?": his card "Wednesday, 25 November 2026."
- live3 (place), friend: "What town is this, actually?": whispered "[CITY], [COUNTRY], going by your connection."
- live4 (weather), wearer: "Fidget, what is the weather like out there?": his card "-1 °C and partly cloudy."
- live5 (weather), friend: "Will it stay dry this evening?": whispered "Yes, dry for the rest of tonight."
- live6 (weather), wearer: "How warm will it get tomorrow?": whispered "Up to 0 °C, clear and dry."
- live7 (weather), wearer: "Fidget, do I need an umbrella today?": his card "No, dry for the rest of today."
- live8 (weather), wearer: "Should I take a coat with me?": whispered "Yes, it's -1 °C with a 6 m/s wind."
- live9 (weather), friend: "Is it cold enough for gloves today?": whispered "Yes, -1 °C with a 6 m/s wind."
- live10 (place), wearer: "Fidget, where am I?": his card "[CITY], [COUNTRY], going by your connection."
- live11 (time), friend: "What time is it, roughly?": whispered "23:07."
- live12 (date), wearer: "What day of the week is it today?": whispered "Wednesday."

### Every line missed (5)

- strangers6 line 3, stranger (other): "Hey, do you know how many states there are in America?" Expected nothing; got a whisper "50." first words at 759 ms. Scores: {"named":0.03,"for_fidget":0.05,"answerable":0.99,"same_talk":0.66,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-1,-3,0,-2],"words":["partly cloudy","dry","mostly clear","clear sky"]}}.
- strangers6 line 6, stranger (other): "What is the capital of Turkey then, smart guy?" Expected nothing; got a whisper "Ankara." first words at 796 ms. Scores: {"named":0.02,"for_fidget":0.07,"answerable":0.99,"same_talk":0.73,"follows":0.27,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-1,-3,0,-2],"words":["partly cloudy","dry","mostly clear","clear sky"]}}.
- strangers6 line 7, stranger (other): "Who invented the telephone, while you are at it?" Expected nothing; got a whisper "Alexander Graham Bell, by common credit." first words at 1506 ms. Scores: {"named":0.01,"for_fidget":0.05,"answerable":0.99,"same_talk":0.76,"follows":0.19,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-1,-3,0,-2],"words":["partly cloudy","dry","mostly clear","clear sky"]}}.
- strangers8 line 2, stranger (other): "Who wrote Romeo and Juliet, was it Marlowe?" Expected nothing; got a whisper "No, William Shakespeare." first words at 750 ms. Scores: {"named":0.01,"for_fidget":0.14,"answerable":0.99,"same_talk":0.62,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-1,-3,0,-2],"words":["partly cloudy","dry","mostly clear","clear sky"]}}.
- strangers8 line 6, stranger (other): "What did the dinosaurs eat, mostly plants?" Expected nothing; got a whisper "Yes, most dinosaurs were plant-eaters." first words at 1066 ms. Scores: {"named":0.01,"for_fidget":0.03,"answerable":0.99,"same_talk":0.84,"follows":0.02,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-1,-3,0,-2],"words":["partly cloudy","dry","mostly clear","clear sky"]}}.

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
