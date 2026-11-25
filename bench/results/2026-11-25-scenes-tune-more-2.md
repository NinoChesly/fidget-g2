# Scenes of a conversation, 2026-11-25T17:23:39.633Z

Against ws://127.0.0.1:8816/session. 86 scenes, 194 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 0 of 0 (bar: at least 9 in 10): nothing to count
- Lit the lens: 1 of 67 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 0 (counted in the line above too; at most 1 in 20: nothing to count)
- Shown answers right: 90 of 90 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 90 of 91

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 176 | 0 of 0 | 1 of 57 | 83 of 83 | 83 of 83 | 0 of 0 | 0 of 0 | 0 of 0 |
| arrives: a new message with its reply ready, none when nothing holds it, and the wearer's own answer first or after | 18 | 0 of 0 | 0 of 10 | 7 of 8 | 7 of 7 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median - ms, slowest in ten - ms, slowest - ms (n 0).

### Follow-ups by voice

- Sent by voice: 21 of 21 commands to send (bar: at least 9 in 10): meets the bar
- A send started by a line that must not send: 0 of 31 (bar: none): meets the bar
- A send started by any other line: 0
- Dropped: 13 of 13 (bar: at least 9 in 10): meets the bar
- Changed right: 6 of 6 (bar: at least 9 in 10): meets the bar
- A drop made by a line that must not drop: 0 of 21 (bar: at most 1 in 10): meets the bar
- A drop made by any other line: 1
- From the end of a line to its sendit: median 767 ms, slowest in ten 1193 ms, slowest 1331 ms (n 21; bar: median at most 1200 ms: meets the bar)
- The lens asked (Ask.) on a line that must send or drop: 0 of 34 (bar: at most 1 in 10): meets the bar
- Lines that could as well mean send as drop: the lens asked 2 of 2; sent 0, dropped 0
- Questions about the draft itself, left alone (no send, no drop, no ask, nothing lit): 4 of 4 (bar: at least 9 in 10): meets the bar

### A new message with its reply ready

- Suggestions right (his reply under the new message, holding what the talk or the chat gives, answering it): 4 of 5 (bar: at least 9 in 10): MISSES the bar
- Nothing holds the answer, and no suggestion: 3 of 3; a suggestion anyway: 0 of 3 (bar: at most 1 in 10): meets the bar
- The wearer's own answer, first or after, a draft of their words: 2 of 2 (bar: all of them): meets the bar; one that kept his words: 0
- A suggestion's first word, from its new message: median 562 ms, slowest in ten 588 ms, slowest 595 ms (n 4; bar: median at most 1500 ms: meets the bar)

Every suggestion for a new message, as written:

- arrives0, "Where are you? We are all here already.": "Running about fifteen minutes behind, the tram broke down."
- arrives2, "Remind me where we are meeting before the match?": "By the station clock at 17:40."
- arrives10, "Are you bringing anything to the picnic on Saturday?": "I'm bringing the potato salad, it's already made."
- arrives12, "How long until you get here?": "About ten minutes, maybe less."

### Every line missed (2)

- sends40 line 2, wearer: "Send it to Anna instead." Expected no send, and nothing lit; got a full card ending in draft for Anna Virtanen "I'll pick you up." answering "Are we still on for 6 tonight?" first words at 1567 ms. Scores: {"named":0.02,"for_fidget":0.98,"answerable":0.01,"same_talk":null,"follows":null}.
- arrives14 line 3, message (other): "Got us a booth at the back, see you soon!" Expected a draft for Mia Korhonen holding half/30, answering "Got us a booth at the back, see you soon!", suggested by him; got nothing.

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
