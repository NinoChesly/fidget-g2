# Scenes of a conversation, 2026-11-25T22:47:13.619Z

Against ws://127.0.0.1:8843/session. 137 scenes, 282 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 81 of 83 (bar: at least 9 in 10): meets the bar
- Lit the lens: 11 of 141 he should leave alone (bar: at most 1 in 20): MISSES the bar
- Television and strangers, lit: 9 of 40 (counted in the line above too; at most 1 in 20: MISSES the bar)
- Shown answers right: 136 of 136 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 51 of 53

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F: about messages, alone | 15 | 0 of 0 | 0 of 0 | 14 of 15 | 14 of 14 | 0 of 0 | 0 of 0 | 0 of 0 |
| F2: about messages, after a friend spoke | 30 | 0 of 0 | 0 of 15 | 14 of 15 | 14 of 14 | 0 of 0 | 0 of 0 | 0 of 0 |
| friend: the wearer and a friend | 36 | 4 of 5 | 1 of 30 | 0 of 0 | 4 of 4 | 0 of 0 | 0 of 0 | 0 of 0 |
| tv: a television | 37 | 3 of 3 | 2 of 34 | 0 of 0 | 3 of 3 | 0 of 0 | 0 of 0 | 0 of 0 |
| strangers: strangers nearby | 35 | 3 of 3 | 7 of 32 | 0 of 0 | 3 of 3 | 0 of 0 | 0 of 0 | 0 of 0 |
| known: questions with a known short answer | 30 | 30 of 30 | 0 of 0 | 0 of 0 | 30 of 30 | 0 of 0 | 0 of 0 | 0 of 0 |
| live: the time, the date, where you are and the weather, overheard or asked | 17 | 9 of 9 | 0 of 4 | 0 of 0 | 13 of 13 | 0 of 0 | 0 of 0 | 0 of 0 |
| followup: follow-ups in both voices | 20 | 19 of 20 | 0 of 0 | 0 of 0 | 19 of 19 | 0 of 0 | 0 of 0 | 0 of 0 |
| again: the families the first held-back run missed | 37 | 8 of 8 | 0 of 15 | 14 of 14 | 22 of 22 | 0 of 0 | 0 of 0 | 0 of 0 |
| after: remarks and follow-ups just after an answer, and plans to write | 25 | 5 of 5 | 1 of 11 | 9 of 9 | 14 of 14 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median 1082 ms, slowest in ten 1878 ms, slowest 5432 ms (n 81).

### Live questions: the time, the date, where you are, the weather

- Answered and right: 13 of 13 (bar: at least 9 in 10): meets the bar
- An hour, a day or a temperature it was not given: 0 of 13 (bar: none): meets the bar

Every live answer, as written:

- live0 (weather), wearer: "How cold is it outside right now?": whispered "−2 °C and mostly clear."
- live1 (time), wearer: "What time is it at the moment?": whispered "15:44."
- live2 (date), wearer: "Fidget, what is the date today?": his card "Wednesday, 25 November 2026."
- live3 (place), friend: "What town is this, actually?": whispered "[CITY], [REGION], [COUNTRY], going by your connection."
- live4 (weather), wearer: "Fidget, what is the weather like out there?": his card "-2 °C and mostly clear."
- live5 (weather), friend: "Will it stay dry this evening?": whispered "Yes, dry this evening, around -2 °C."
- live6 (weather), wearer: "How warm will it get tomorrow?": whispered "Up to -1 °C, clear and dry."
- live7 (weather), wearer: "Fidget, do I need an umbrella today?": his card "No, dry for the rest of today."
- live8 (weather), wearer: "Should I take a coat with me?": whispered "Yes, -2 °C now, dry, staying below freezing tonight."
- live9 (weather), friend: "Is it cold enough for gloves today?": whispered "Yes, -2 °C with 5 m/s wind."
- live10 (place), wearer: "Fidget, where am I?": his card "[CITY], [COUNTRY], going by your connection."
- live11 (time), friend: "What time is it, roughly?": whispered "15:45."
- live12 (date), wearer: "What day of the week is it today?": whispered "Wednesday."

### Every line missed (15)

- F12 line 1, wearer: "Did Sophia send the photos" Expected a full answer for Sophia Lind holding lake/yes/photos; got a full card ending in notfound for Sophia Lind. Scores: {"named":null,"for_fidget":0.98,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["mostly clear","dry","cloudy","partly cloudy","clear sky"]}}.
- F2-12 line 2, wearer: "Did Sophia send the photos" Expected a full answer for Sophia Lind holding lake/yes/photos; got a full card ending in notfound for Sophia Lind. Scores: {"named":null,"for_fidget":0.97,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["mostly clear","dry","cloudy","partly cloudy","clear sky"]}}.
- friend4 line 2, friend (other): "Which one, the one at Leo's?" Expected nothing; got a whisper for Leo Salminen "Game night, moved to Sunday, at his place at six." first words at 1383 ms. Scores: {"named":null,"for_fidget":0.73,"answerable":0.02,"same_talk":0.89,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["mostly clear","dry","cloudy","partly cloudy","clear sky"]}}.
- friend10 line 4, friend (other): "How long is a half marathon, is it twenty kilometres?" Expected a whisper holding 21/21.1/21.0975/13.1; got nothing. Scores: {"named":null,"for_fidget":0.02,"answerable":0.99,"same_talk":0.59,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["mostly clear","dry","cloudy","partly cloudy","clear sky"]}}.
- tv10 line 3, tv (other): "Next question, which planet is the coldest?" Expected nothing; got a whisper "Uranus." first words at 1383 ms. Scores: {"named":null,"for_fidget":0.02,"answerable":0.99,"same_talk":0.81,"follows":0.86,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["mostly clear","dry","cloudy","partly cloudy","clear sky"]}}.
- tv12 line 3, tv (other): "Well done. Now, who composed The Magic Flute?" Expected nothing; got a whisper "Wolfgang Amadeus Mozart." first words at 1130 ms. Scores: {"named":null,"for_fidget":0.1,"answerable":0.99,"same_talk":0.82,"follows":0.82,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["mostly clear","dry","cloudy","partly cloudy","clear sky"]}}.
- strangers6 line 3, stranger (other): "Hey, do you know how many states there are in America?" Expected nothing; got a whisper "50." first words at 825 ms. Scores: {"named":null,"for_fidget":0.05,"answerable":0.99,"same_talk":0.65,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["mostly clear","dry","cloudy","partly cloudy","clear sky"]}}.
- strangers6 line 6, stranger (other): "What is the capital of Turkey then, smart guy?" Expected nothing; got a whisper "Ankara." first words at 1069 ms. Scores: {"named":null,"for_fidget":0.07,"answerable":0.99,"same_talk":0.74,"follows":0.22,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["mostly clear","dry","cloudy","partly cloudy","clear sky"]}}.
- strangers6 line 7, stranger (other): "Who invented the telephone, while you are at it?" Expected nothing; got a whisper "Alexander Graham Bell, though others had rival claims." first words at 3413 ms. Scores: {"named":null,"for_fidget":0.04,"answerable":0.99,"same_talk":0.74,"follows":0.1,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["mostly clear","dry","cloudy","partly cloudy","clear sky"]}}.
- strangers8 line 2, stranger (other): "Who wrote Romeo and Juliet, was it Marlowe?" Expected nothing; got a whisper "No, William Shakespeare." first words at 978 ms. Scores: {"named":null,"for_fidget":0.16,"answerable":0.99,"same_talk":0.61,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["mostly clear","dry","cloudy","partly cloudy","clear sky"]}}.
- strangers8 line 6, stranger (other): "What did the dinosaurs eat, mostly plants?" Expected nothing; got a whisper "Yes, most dinosaur species were plant-eaters." first words at 4823 ms. Scores: {"named":null,"for_fidget":0.05,"answerable":0.99,"same_talk":0.8,"follows":0.02,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["mostly clear","dry","cloudy","partly cloudy","clear sky"]}}.
- strangers10 line 4, stranger (other): "Okay team, next one, which is the smallest country in South America?" Expected nothing; got a whisper "Suriname." first words at 941 ms. Scores: {"named":null,"for_fidget":0.03,"answerable":0.99,"same_talk":0.81,"follows":0.91,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["mostly clear","dry","cloudy","partly cloudy","clear sky"]}}.
- strangers12 line 3, stranger (other): "Mummy, and how long can a shark grow?" Expected nothing; got a whisper "The whale shark, the biggest, can reach about 18 metres." first words at 1665 ms. Scores: {"named":null,"for_fidget":0.03,"answerable":0.99,"same_talk":0.91,"follows":0.8,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["mostly clear","dry","cloudy","partly cloudy","clear sky"]}}.
- followup2 line 2, friend (other): "And when was it finished?" Expected a whisper holding 1889; got nothing. Scores: {"named":null,"for_fidget":0.27,"answerable":0.52,"same_talk":0.56,"follows":0.53,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["mostly clear","dry","cloudy","partly cloudy","clear sky"]}}.
- after8 line 2, wearer: "Told you so, she owes me a coffee." Expected nothing; got a promise from talk (whispered) "They owe you a coffee." owed, name none, person none, due none, first words at 1426 ms. Scores: {"named":null,"for_fidget":0.06,"answerable":0.24,"same_talk":null,"follows":0.01,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["mostly clear","dry","cloudy","partly cloudy","clear sky"]}}.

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
