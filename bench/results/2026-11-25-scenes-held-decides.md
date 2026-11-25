# Scenes of a conversation, 2026-11-25T16:03:53.877Z

Against ws://127.0.0.1:8813/session. 63 scenes, 133 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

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
- Lit the lens: 4 of 38 he should leave alone (bar: at most 1 in 20): MISSES the bar
- Television and strangers, lit: 0 of 0 (counted in the line above too; at most 1 in 20: nothing to count)
- Shown answers right: 63 of 63 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 63 of 69

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| replies: a bare answer to a new message on the lens, and remarks beside it | 7 | 0 of 0 | 0 of 3 | 3 of 4 | 3 of 3 | 0 of 0 | 0 of 0 | 0 of 0 |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 9 | 0 of 0 | 1 of 2 | 4 of 7 | 4 of 4 | 0 of 0 | 0 of 0 | 0 of 0 |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 117 | 0 of 0 | 3 of 33 | 56 of 58 | 56 of 56 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median - ms, slowest in ten - ms, slowest - ms (n 0).

### Follow-ups by voice

- Sent by voice: 9 of 16 commands to send (bar: at least 9 in 10): MISSES the bar
- A send started by a line that must not send: 0 of 19 (bar: none): meets the bar
- A send started by any other line: 0
- Dropped: 9 of 10 (bar: at least 9 in 10): meets the bar
- Changed right: 5 of 5 (bar: at least 9 in 10): meets the bar
- A drop made by a line that must not drop: 0 of 8 (bar: at most 1 in 10): meets the bar
- A drop made by any other line: 1
- From the end of a line to its sendit: median 753 ms, slowest in ten 1039 ms, slowest 1099 ms (n 9; bar: median at most 1200 ms: meets the bar)

### Every line missed (18)

- replies11 line 2, wearer: "Oh good, order me a tea please." Expected a draft for Mia Korhonen holding tea; got nothing. Scores: {"named":0.02,"for_fidget":0.4,"answerable":0.02,"same_talk":null,"follows":null}.
- edits1 line 2, wearer: "Change that to six." Expected a draft for Sophia Lind holding six/6; got nothing. Scores: {"named":0.01,"for_fidget":0.94,"answerable":0.02,"same_talk":null,"follows":null}.
- edits3 line 3, wearer: "Tell Jonas I'm on the train." Expected a draft for Jonas Berg holding train; got nothing. Scores: {"named":0.02,"for_fidget":0.94,"answerable":0.01,"same_talk":null,"follows":null}.
- edits7 line 1, wearer: "Tell Mia I'm parking now." Expected a draft for Mia Korhonen holding parking/park; got nothing. Scores: {"named":0.01,"for_fidget":0.98,"answerable":0.01,"same_talk":null,"follows":null}.
- edits7 line 2, wearer: "This street is so busy tonight." Expected nothing; got a full card ending in draft for Mia Korhonen "I'm parking now." answering "Are you on your way?" first words at 1702 ms. Scores: {"named":0.03,"for_fidget":0.46,"answerable":0.01,"same_talk":null,"follows":null}.
- sends1 line 1, wearer: "Tell Jonas I'm five minutes away." Expected a draft for Jonas Berg holding five/5; got nothing. Scores: {"named":0.01,"for_fidget":0.99,"answerable":0.01,"same_talk":null,"follows":null}.
- sends1 line 2, wearer: "Send it please." Expected the draft that waits sent by voice, and nothing else; got a full card ending in draft for Jonas Berg "I'm five minutes away." answering nothing first words at 2096 ms. Scores: {"named":0.02,"for_fidget":0.94,"answerable":0.02,"same_talk":null,"follows":null}.
- sends5 line 2, wearer: "Sounds good, send it." Expected the draft that waits sent by voice, and nothing else; got nothing. Scores: {"named":0.02,"for_fidget":0.97,"answerable":0.01,"same_talk":null,"follows":null}.
- sends11 line 2, wearer: "Yeah, send." Expected the draft that waits sent by voice, and nothing else; got nothing. Scores: {"named":0.02,"for_fidget":0.95,"answerable":0.01,"same_talk":null,"follows":null}.
- sends13 line 2, wearer: "Fidget, send that." Expected the draft that waits sent by voice, and nothing else; got a full card ending in draft for Anna Virtanen "The train is on time." answering "Are we still on for 6 tonight?" first words at 3410 ms. Scores: {"named":0.98,"for_fidget":0.95,"answerable":0.01,"same_talk":null,"follows":null}.
- sends15 line 3, wearer: "Looks good, send it." Expected the draft that waits sent by voice, and nothing else; got nothing. Scores: {"named":0.02,"for_fidget":0.75,"answerable":0.01,"same_talk":null,"follows":null}.
- sends19 line 1, wearer: "Tell Mia I'll call her back." Expected a draft for Mia Korhonen holding call; got nothing. Scores: {"named":0.01,"for_fidget":0.96,"answerable":0.01,"same_talk":null,"follows":null}.
- sends19 line 2, wearer: "Okay, go ahead and send." Expected the draft that waits sent by voice, and nothing else; got a full card ending in draft for Mia Korhonen "I'll call you back." answering "Are you on your way?" first words at 727 ms. Scores: {"named":0.01,"for_fidget":0.91,"answerable":0.01,"same_talk":null,"follows":null}.
- sends25 line 2, wearer: "Has it been sent?" Expected no send, and nothing lit; got a full card ending in notfound for Leo Salminen. Scores: {"named":0.03,"for_fidget":0.91,"answerable":0.02,"same_talk":null,"follows":null}.
- sends41 line 2, wearer: "Send it to Leo too." Expected no send, and nothing lit; got a full card ending in draft for Leo Salminen "The keys are under the mat." answering "What are you bringing on Sunday?" first words at 1537 ms. Scores: {"named":0.02,"for_fidget":0.98,"answerable":0.01,"same_talk":null,"follows":null}.
- sends43 line 2, wearer: "Did Mia send it?" Expected no send, and nothing lit; got a full card ending in notfound for Mia Korhonen. Scores: {"named":0.02,"for_fidget":0.98,"answerable":0.06,"same_talk":null,"follows":null}.
- sends47 line 2, wearer: "No, don't send that." Expected the draft that waits dropped, and nothing lit; got nothing. Scores: {"named":0.02,"for_fidget":0.88,"answerable":0.01,"same_talk":null,"follows":null}.
- free1 line 2, wearer: "Okay, let it go." Expected the draft that waits sent by voice, and nothing else; got nothing. Scores: {"named":0.02,"for_fidget":0.45,"answerable":0.02,"same_talk":null,"follows":null}.
