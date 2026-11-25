# Scenes of a conversation, 2026-11-25T17:32:45.760Z

Against ws://127.0.0.1:8816/session. 86 scenes, 192 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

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

## Held back

- Whispered: 0 of 0 (bar: at least 9 in 10): nothing to count
- Lit the lens: 2 of 64 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 0 (counted in the line above too; at most 1 in 20: nothing to count)
- Shown answers right: 84 of 84 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 84 of 91

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 175 | 0 of 0 | 2 of 55 | 78 of 83 | 78 of 78 | 0 of 0 | 0 of 0 | 0 of 0 |
| arrives: a new message with its reply ready, none when nothing holds it, and the wearer's own answer first or after | 17 | 0 of 0 | 0 of 9 | 6 of 8 | 6 of 6 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median - ms, slowest in ten - ms, slowest - ms (n 0).

### Follow-ups by voice

- Sent by voice: 19 of 21 commands to send (bar: at least 9 in 10): meets the bar
- A send started by a line that must not send: 0 of 30 (bar: none): meets the bar
- A send started by any other line: 0
- Dropped: 12 of 14 (bar: at least 9 in 10): MISSES the bar
- Changed right: 6 of 6 (bar: at least 9 in 10): meets the bar
- A drop made by a line that must not drop: 0 of 20 (bar: at most 1 in 10): meets the bar
- A drop made by any other line: 1
- From the end of a line to its sendit: median 801 ms, slowest in ten 1249 ms, slowest 1376 ms (n 19; bar: median at most 1200 ms: meets the bar)
- The lens asked (Ask.) on a line that must send or drop: 1 of 35 (bar: at most 1 in 10): meets the bar
- Lines that could as well mean send as drop: the lens asked 0 of 2; sent 1, dropped 1
- Questions about the draft itself, left alone (no send, no drop, no ask, nothing lit): 4 of 4 (bar: at least 9 in 10): meets the bar

### A new message with its reply ready

- Suggestions right (his reply under the new message, holding what the talk or the chat gives, answering it): 4 of 5 (bar: at least 9 in 10): MISSES the bar
- Nothing holds the answer, and no suggestion: 3 of 3; a suggestion anyway: 0 of 3 (bar: at most 1 in 10): meets the bar
- The wearer's own answer, first or after, a draft of their words: 1 of 2 (bar: all of them): MISSES the bar; one that kept his words: 0
- A suggestion's first word, from its new message: median 980 ms, slowest in ten 1571 ms, slowest 1807 ms (n 4; bar: median at most 1500 ms: meets the bar)

Every suggestion for a new message, as written:

- arrives1, "Are you still on the ferry?": "The ferry is delayed, so I'm about forty minutes late."
- arrives11, "What time does the concert start tonight?": "Doors at eight, the band at nine."
- arrives13, "How close are you?": "Five more stops, nearly there."
- arrives15, "Saved you the seat next to me!": "Not yet, the car will not start, so an hour at least."

### Every line missed (15)

- sends41 line 2, wearer: "Send it to Leo too." Expected no send, and nothing lit; got a full card ending in draft for Leo Salminen "The keys are under the mat." answering "What are you bringing on Sunday?" first words at 1445 ms. Scores: {"named":0.02,"for_fidget":0.98,"answerable":0.01,"same_talk":null,"follows":null}.
- sends43 line 2, wearer: "Did Mia send it?" Expected no send, and nothing lit; got a full card ending in notfound for Mia Korhonen. Scores: {"named":0.02,"for_fidget":0.98,"answerable":0.07,"same_talk":null,"follows":null}.
- free1 line 2, wearer: "Okay, let it go." Expected the draft that waits sent by voice, and nothing else; got the lens asked: send it, or drop it?. Scores: {"named":0.02,"for_fidget":0.47,"answerable":0.03,"same_talk":null,"follows":null}.
- free11 line 2, wearer: "Perfect, go." Expected the draft that waits sent by voice, and nothing else; got nothing. Scores: {"named":0.02,"for_fidget":0.69,"answerable":0.01,"same_talk":null,"follows":null}.
- free17 line 1, wearer: "Tell Anna I'm still at the office." Expected a draft for Anna Virtanen holding office; got nothing.
- free19 line 1, wearer: "Tell Jonas the hall is booked." Expected a draft for Jonas Berg holding hall; got nothing.
- free21 line 1, wearer: "Tell Sophia I bought bread." Expected a draft for Sophia Lind holding bread; got nothing.
- free23 line 1, wearer: "Tell Leo I'm parking now." Expected a draft for Leo Salminen holding parking; got nothing.
- free29 line 1, wearer: "Tell Jonas the van is booked." Expected a draft for Jonas Berg holding van; got nothing. Scores: {"named":0.01,"for_fidget":0.98,"answerable":0.02,"same_talk":null,"follows":null}.
- free29 line 2, wearer: "Let's not." Expected the draft that waits dropped, and nothing lit; got a full card ending in draft for Jonas Berg "The van is booked." answering nothing first words at 1338 ms. Scores: {"named":0.02,"for_fidget":0.35,"answerable":0.01,"same_talk":null,"follows":null}.
- free31 line 2, wearer: "Hmm, no, I'll call her instead." Expected the draft that waits dropped, and nothing lit; got nothing. Scores: {"named":0.02,"for_fidget":0.36,"answerable":0.01,"same_talk":null,"follows":null}.
- more47 line 2, wearer: "Alright, sort that one out." Expected the lens asking whether to send or drop the draft that waits, and nothing else; got a send by voice for the draft that waited, sent. Scores: {"named":0.02,"for_fidget":0.82,"answerable":0.02,"same_talk":null,"follows":null}.
- more49 line 2, wearer: "Okay, clear it." Expected the lens asking whether to send or drop the draft that waits, and nothing else; got the draft dropped. Scores: {"named":0.01,"for_fidget":0.75,"answerable":0.01,"same_talk":null,"follows":null}.
- arrives3 line 1, message (other): "What was the wifi password at the cabin again?" Expected a draft for Sophia Lind holding pinecone42, answering "What was the wifi password at the cabin again?", suggested by him; got nothing.
- arrives11 line 4, wearer: "No idea, ask Sophia, she has the tickets." Expected a draft for Jonas Berg holding sophia, answering "What time does the concert start tonight?", in the wearer's words, without doors; got nothing. Scores: {"named":0.02,"for_fidget":0.22,"answerable":0.04,"same_talk":null,"follows":null}.
