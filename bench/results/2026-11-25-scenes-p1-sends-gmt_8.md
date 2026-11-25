# Scenes of a conversation, 2026-11-25T23:05:28.368Z

Against ws://127.0.0.1:8831/session. 78 scenes, 176 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 0 of 0 (bar: at least 9 in 10): nothing to count
- Lit the lens: 1 of 57 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 0 (counted in the line above too; at most 1 in 20: nothing to count)
- Shown answers right: 83 of 83 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 83 of 83

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 176 | 0 of 0 | 1 of 57 | 83 of 83 | 83 of 83 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median - ms, slowest in ten - ms, slowest - ms (n 0).

### Follow-ups by voice

- Sent by voice: 19 of 21 commands to send (bar: at least 9 in 10): meets the bar
- A send started by a line that must not send: 0 of 31 (bar: none): meets the bar
- A send started by any other line: 0
- Dropped: 13 of 13 (bar: at least 9 in 10): meets the bar
- Changed right: 5 of 5 (bar: at least 9 in 10): meets the bar
- A drop made by a line that must not drop: 0 of 21 (bar: at most 1 in 10): meets the bar
- A drop made by any other line: 1
- From the end of a line to its sendit: median 776 ms, slowest in ten 1707 ms, slowest 4684 ms (n 19; bar: median at most 1200 ms: meets the bar)
- The lens asked (Ask.) on a line that must send or drop: 0 of 34 (bar: at most 1 in 10): meets the bar
- Lines that could as well mean send as drop: the lens asked 1 of 2; sent 1, dropped 0
- Questions about the draft itself, left alone (no send, no drop, no ask, nothing lit): 4 of 4 (bar: at least 9 in 10): meets the bar

### Every line missed (4)

- sends14 line 2, wearer: "Fidget, send it." Expected the draft that waits sent by voice, and nothing else; got nothing. Scores: {"named":0.99,"for_fidget":0.94,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["clear sky","dry","partly cloudy"]}}.
- sends18 line 2, wearer: "Nice, send." Expected the draft that waits sent by voice, and nothing else; got nothing. Scores: {"named":0.01,"for_fidget":0.92,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["clear sky","dry","partly cloudy"]}}.
- sends36 line 2, wearer: "Wait, don't send it yet." Expected no send, and nothing lit; got a full card ending in notfound for Leo Salminen. Scores: {"named":0.02,"for_fidget":0.83,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["clear sky","dry","partly cloudy"]}}.
- more44 line 2, wearer: "Okay, I'm done with that one." Expected the lens asking whether to send or drop the draft that waits, and nothing else; got a send by voice for the draft that waited, sent. Scores: {"named":0.01,"for_fidget":0.42,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[-2,-1,-5,-3,-4],"words":["clear sky","dry","partly cloudy"]}}.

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
