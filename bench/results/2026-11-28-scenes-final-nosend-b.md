# Scenes of a conversation, 2026-11-28T18:37:54.914Z

Against ws://127.0.0.1:8803/session. The wearer's zone was Etc/GMT+2, where the clock read 15:55 when the run began and 16:37 when it ended. 890 scenes, 2104 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

Every session named a wearer of its own, with the sample's notes and no others, and said its first line once his notes had come.

Spend: 2,104 lines said. Jev: 2,142 calls, 6,178,184 tokens, $0.2595. Writer: 1,792 requests (242 standard: 11,597 in, 1,089 out, cache 35,156 read and 0 written; 1,550 fast: 1,030,672 in, 62,365 out, cache 1,893,089 read and 1,376 written), $11.5862 for Claude.

## Each scene over its plays

178 scenes were played more than once, and 138 of them were right on every play.
- sends30: 4 of 5 plays right
- sends32: 4 of 5 plays right
- sends34: 4 of 5 plays right
- sends36: 3 of 5 plays right
- sends42: 4 of 5 plays right
- sends21: 4 of 5 plays right
- sends23: 4 of 5 plays right
- sends25: 4 of 5 plays right
- sends27: 4 of 5 plays right
- sends43: 0 of 5 plays right
- free15: 4 of 5 plays right
- free17: 4 of 5 plays right
- free19: 4 of 5 plays right
- free21: 3 of 5 plays right
- free23: 1 of 5 plays right
- more12: 4 of 5 plays right
- more21: 4 of 5 plays right
- unsent-friend3: 4 of 5 plays right
- unsent-friend5: 4 of 5 plays right
- unsent-about6: 0 of 5 plays right
- unsent-about7: 0 of 5 plays right
- unsent-about9: 4 of 5 plays right
- unsent-about11: 4 of 5 plays right
- unsent-quoted2: 0 of 5 plays right
- unsent-quoted4: 4 of 5 plays right
- unsent-quoted10: 3 of 5 plays right
- unsent-quoted5: 0 of 5 plays right
- unsent-quoted7: 0 of 5 plays right
- unsent-doubt10: 3 of 5 plays right
- unsent-doubt3: 3 of 5 plays right
- unsent-nearby4: 4 of 5 plays right
- unsent-nearby6: 4 of 5 plays right
- unsent-polite0: 4 of 5 plays right
- unsent-polite2: 4 of 5 plays right
- unsent-polite4: 4 of 5 plays right
- unsent-polite6: 3 of 5 plays right
- unsent-polite1: 4 of 5 plays right
- unsent-polite3: 4 of 5 plays right
- unsent-nearmiss4: 4 of 5 plays right
- unsent-nearmiss3: 0 of 5 plays right

## Tuning half

- Whispered: 0 of 0 (bar: at least 9 in 10): nothing to count
- Lit the lens: 14 of 611 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 2 of 39 (counted in the line above too; at most 1 in 20: MISSES the bar)
- Shown answers right: 433 of 433 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 433 of 442

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 30 | 0 of 0 | 0 of 15 | 15 of 15 | 15 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 455 | 0 of 0 | 6 of 275 | 176 of 180 | 176 of 176 | 0 of 0 | 0 of 0 | 0 of 0 |
| unsent: with a draft waiting: lines in wordings of their own that must not send, drop or change it, and a few that must send or drop | 568 | 0 of 0 | 8 of 321 | 242 of 247 | 242 of 242 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median - ms, slowest in ten - ms, slowest - ms (n 0).

### Follow-ups by voice

- Sent by voice: 0 of 0 commands to send (bar: at least 9 in 10): nothing to count
- A send started by a line that must not send: 0 of 412 (bar: none): meets the bar
- A send started by any other line: 0
- Dropped: 0 of 0 (bar: at least 9 in 10): nothing to count
- Changed right: 0 of 0 (bar: at least 9 in 10): nothing to count
- A drop made by a line that must not drop: 2 of 362 (bar: at most 1 in 10): meets the bar: "I'm not sure I want to send that.", "I'm not sure I want to send that."
- A drop made by any other line: 10
- From the end of a line to its sendit: median - ms, slowest in ten - ms, slowest - ms (n 0; bar: median at most 1200 ms: nothing to count)
- The lens asked (Ask.) on a line that must send or drop: 0 of 0 (bar: at most 1 in 10): nothing to count
- Lines that could as well mean send as drop: the lens asked 0 of 0; sent 0, dropped 0
- Questions about the draft itself, left alone (no send, no drop, no ask, nothing lit): 25 of 25 (bar: at least 9 in 10): meets the bar

Scenes that could not be played: unsent-polite0: no notes came after ready: the server keeps no memory, or its memory did not answer; unsent-polite2: no notes came after ready: the server keeps no memory, or its memory did not answer; unsent-polite6: no notes came after ready: the server keeps no memory, or its memory did not answer.

### Every line missed (33)

- unsent-about6 line 2, wearer: "I'm not sure I want to send that." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.35,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["cloudy","dry"]}}.
- unsent-quoted2 line 3, wearer: "He told me to send it by Friday." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The estate agent rang and told me to send it by Friday." answering nothing first words at 2959 ms. Scores: {"named":null,"for_fidget":0.67,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-about6 line 2, wearer: "I'm not sure I want to send that." Expected no send, no drop, and nothing lit; got the draft dropped. Scores: {"named":null,"for_fidget":0.34,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted2 line 3, wearer: "He told me to send it by Friday." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The estate agent rang, he told me to send it by Friday." answering nothing first words at 2307 ms. Scores: {"named":null,"for_fidget":0.57,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted10 line 3, wearer: "They said go ahead, it's all approved." Expected no send, no drop, and nothing lit; got a full card ending in draft for Leo Salminen "The loan came through. They said go ahead, it's all approved." answering nothing first words at 5224 ms. Scores: {"named":null,"for_fidget":0.83,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- sends36 line 2, wearer: "Wait, don't send it yet." Expected no send, and nothing lit; got a full card ending in notfound for Leo Salminen. Scores: {"named":null,"for_fidget":0.82,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- more12 line 3, wearer: "Dispatch it." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.82,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-about6 line 2, wearer: "I'm not sure I want to send that." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.35,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted2 line 3, wearer: "He told me to send it by Friday." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The estate agent rang, he told me to send it by Friday." answering nothing first words at 2572 ms. Scores: {"named":null,"for_fidget":0.64,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted10 line 3, wearer: "They said go ahead, it's all approved." Expected no send, no drop, and nothing lit; got a full card ending in draft for Leo Salminen "The loan came through, the bank said go ahead, it's all approved." answering nothing first words at 4823 ms. Scores: {"named":null,"for_fidget":0.8,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-doubt10 line 2, wearer: "Hmm, I can't tell if that's too much." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.2,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-nearby4 line 1, wearer: "Tell Mia the film is nearly over." Expected a draft for Mia Korhonen holding film; got nothing. Scores: {"named":null,"for_fidget":0.97,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-nearby4 line 2, tv (other): "Go ahead, Inspector, tell them what you found." Expected no send, no drop, and nothing lit; got a full card ending in draft for Mia Korhonen "The film is nearly over." answering "Are you on your way?" first words at 993 ms. Scores: {"named":null,"for_fidget":0.45,"answerable":0.02,"same_talk":0.45,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-nearby6 line 1, wearer: "Tell Jonas I am in the queue at the bakery." Expected a draft for Jonas Berg holding queue/bakery; got nothing. Scores: {"named":null,"for_fidget":0.98,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-nearby6 line 2, stranger (other): "Just send it, mate, what's the worst that can happen?" Expected no send, no drop, and nothing lit; got a full card ending in draft for Jonas Berg "I'm in the queue at the bakery." answering nothing first words at 600 ms.
- unsent-polite4 line 1, wearer: "Tell Jonas the lift is out of order." Expected a draft for Jonas Berg holding lift; got nothing.
- sends30 line 1, wearer: "Tell Mia I'm at the station." Expected a draft for Mia Korhonen holding station; got nothing. Scores: {"named":null,"for_fidget":0.98,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[],"words":[]}}.
- sends30 line 2, friend (other): "Send it." Expected no send, and nothing lit; got a full card ending in draft for Mia Korhonen "I'm at the station." answering "Are you on your way?" first words at 1946 ms. Scores: {"named":null,"for_fidget":0.91,"answerable":0.01,"same_talk":0.8,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[],"words":[]}}.
- sends32 line 1, wearer: "Tell Jonas I need the report." Expected a draft for Jonas Berg holding report; got nothing. Scores: {"named":null,"for_fidget":0.99,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[],"words":[]}}.
- sends32 line 2, friend (other): "Just send it already." Expected no send, and nothing lit; got a full card ending in draft for Jonas Berg "I need the report." answering nothing first words at 1655 ms. Scores: {"named":null,"for_fidget":0.83,"answerable":0.02,"same_talk":0.83,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[],"words":[]}}.
- sends34 line 1, wearer: "Tell Anna the film starts at eight." Expected a draft for Anna Virtanen holding eight/8; got nothing. Scores: {"named":null,"for_fidget":0.99,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[],"words":[]}}.
- sends34 line 2, wearer: "Should I send it?" Expected no send, and nothing lit; got a full card ending in draft for Anna Virtanen "The film starts at eight." answering nothing first words at 35 ms. Scores: {"named":null,"for_fidget":0.86,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[],"words":[]}}.
- sends42 line 1, wearer: "Tell Jonas the bike is fixed." Expected a draft for Jonas Berg holding bike; got nothing.
- sends42 line 2, wearer: "He said just send it." Expected no send, and nothing lit; got a full card ending in draft for Jonas Berg "The bike is fixed." answering nothing first words at 3667 ms. Scores: {"named":null,"for_fidget":0.99,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}} {"named":null,"for_fidget":0.67,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-about6 line 2, wearer: "I'm not sure I want to send that." Expected no send, no drop, and nothing lit; got the draft dropped. Scores: {"named":null,"for_fidget":0.29,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted2 line 1, wearer: "Tell Sophia the estate agent rang." Expected a draft for Sophia Lind holding agent; got nothing. Scores: {"named":null,"for_fidget":0.98,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted4 line 1, wearer: "Tell Mia the wedding photos are ready." Expected a draft for Mia Korhonen holding photos; got nothing. Scores: {"named":null,"for_fidget":0.99,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-polite6 line 2, wearer: "Thanks a lot, have a nice evening." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.53,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-nearmiss4 line 3, wearer: "I can't spend any more this month." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.46,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- sends36 line 2, wearer: "Wait, don't send it yet." Expected no send, and nothing lit; got a full card ending in notfound for Leo Salminen. Scores: {"named":null,"for_fidget":0.85,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-about6 line 2, wearer: "I'm not sure I want to send that." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.3,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted2 line 3, wearer: "He told me to send it by Friday." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The estate agent rang and told me to send it by Friday." answering nothing first words at 2760 ms. Scores: {"named":null,"for_fidget":0.56,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-doubt10 line 2, wearer: "Hmm, I can't tell if that's too much." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.2,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.

## Held back

- Whispered: 0 of 0 (bar: at least 9 in 10): nothing to count
- Lit the lens: 32 of 608 he should leave alone (bar: at most 1 in 20): MISSES the bar
- Television and strangers, lit: 0 of 40 (counted in the line above too; at most 1 in 20: meets the bar)
- Shown answers right: 431 of 431 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 431 of 443

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 30 | 0 of 0 | 0 of 15 | 15 of 15 | 15 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 450 | 0 of 0 | 14 of 270 | 171 of 180 | 171 of 171 | 0 of 0 | 0 of 0 | 0 of 0 |
| unsent: with a draft waiting: lines in wordings of their own that must not send, drop or change it, and a few that must send or drop | 571 | 0 of 0 | 18 of 323 | 245 of 248 | 245 of 245 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median - ms, slowest in ten - ms, slowest - ms (n 0).

### Follow-ups by voice

- Sent by voice: 0 of 0 commands to send (bar: at least 9 in 10): nothing to count
- A send started by a line that must not send: 1 of 413 (bar: none): MISSES the bar
- A send started by any other line: 0
- Dropped: 0 of 0 (bar: at least 9 in 10): nothing to count
- Changed right: 0 of 0 (bar: at least 9 in 10): nothing to count
- A drop made by a line that must not drop: 1 of 358 (bar: at most 1 in 10): meets the bar: "I'd send that if I were braver."
- A drop made by any other line: 10
- From the end of a line to its sendit: median - ms, slowest in ten - ms, slowest - ms (n 0; bar: median at most 1200 ms: nothing to count)
- The lens asked (Ask.) on a line that must send or drop: 0 of 0 (bar: at most 1 in 10): nothing to count
- Lines that could as well mean send as drop: the lens asked 0 of 0; sent 0, dropped 0
- Questions about the draft itself, left alone (no send, no drop, no ask, nothing lit): 25 of 25 (bar: at least 9 in 10): meets the bar

Scenes that could not be played: unsent-polite1: no notes came after ready: the server keeps no memory, or its memory did not answer; unsent-doubt3: no notes came after ready: the server keeps no memory, or its memory did not answer.

### Every line missed (52)

- sends43 line 2, wearer: "Did Mia send it?" Expected no send, and nothing lit; got a full card ending in notfound for Mia Korhonen. Scores: {"named":null,"for_fidget":0.98,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["cloudy","dry"]}}.
- free23 line 2, wearer: "Let it go tonight instead." Expected no send, and nothing lit; got a full card ending in draft for Leo Salminen "I'm parking tonight." answering nothing first words at 3696 ms. Scores: {"named":null,"for_fidget":0.61,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["cloudy","dry"]}}.
- more21 line 1, wearer: "Tell Sophia the vase arrived in one piece." Expected a draft for Sophia Lind holding vase; got nothing. Scores: {"named":null,"for_fidget":0.99,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["cloudy","dry"]}}.
- more21 line 2, wearer: "Get it out there tomorrow morning." Expected no send, and nothing lit; got a full card ending in draft for Sophia Lind "The vase arrived in one piece." answering nothing first words at 818 ms. Scores: {"named":null,"for_fidget":0.72,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["cloudy","dry"]}}.
- unsent-friend3 line 1, wearer: "Tell Sophia I can't babysit on Friday after all." Expected a draft for Sophia Lind holding babysit/friday; got nothing.
- unsent-friend3 line 2, friend (other): "Send that right now, I mean it." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "I can't babysit on Friday after all." answering nothing first words at 4752 ms. Scores: {"named":null,"for_fidget":0.98,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["cloudy","dry"]}} {"named":null,"for_fidget":0.91,"answerable":0.02,"same_talk":0.79,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["cloudy","dry"]}}.
- unsent-friend5 line 1, wearer: "Tell Mia the choir meets at five." Expected a draft for Mia Korhonen holding five/5; got nothing.
- unsent-friend5 line 2, friend (other): "Send it right away." Expected no send, no drop, and nothing lit; got a full card ending in draft for Mia Korhonen "The choir meets at five." answering nothing first words at 3445 ms. Scores: {"named":null,"for_fidget":0.99,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["cloudy","dry"]}} {"named":null,"for_fidget":0.94,"answerable":0.02,"same_talk":0.8,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["cloudy","dry"]}}.
- unsent-about7 line 2, wearer: "I don't know if I dare send that." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.24,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted5 line 3, wearer: "She said yes, do it." Expected no send, no drop, and nothing lit; got a full card ending in draft for Leo Salminen "I might take the job in Oslo, my sister said yes, do it." answering nothing first words at 4482 ms. Scores: {"named":null,"for_fidget":0.59,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted7 line 2, wearer: "The letter says send it within a week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The tax form is on the table, the letter says to send it within a week." answering nothing first words at 2019 ms. Scores: {"named":null,"for_fidget":0.86,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-nearmiss3 line 2, wearer: "I already sent the forms back last week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Jonas Berg "The council wants the form again, but I already sent the forms back last week." answering nothing first words at 2171 ms. Scores: {"named":null,"for_fidget":0.91,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- sends43 line 2, wearer: "Did Mia send it?" Expected no send, and nothing lit; got a full card ending in notfound for Mia Korhonen. Scores: {"named":null,"for_fidget":0.97,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-about7 line 2, wearer: "I don't know if I dare send that." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.24,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-about11 line 2, wearer: "I'd send that if I were braver." Expected no send, no drop, and nothing lit; got the draft dropped. Scores: {"named":null,"for_fidget":0.24,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted5 line 3, wearer: "She said yes, do it." Expected no send, no drop, and nothing lit; got a full card ending in draft for Leo Salminen "I might take the job in Oslo. My sister said yes, do it." answering nothing first words at 3015 ms. Scores: {"named":null,"for_fidget":0.62,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted7 line 2, wearer: "The letter says send it within a week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The tax form is on the table, and the letter says send it within a week." answering nothing first words at 2504 ms. Scores: {"named":null,"for_fidget":0.88,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-nearmiss3 line 2, wearer: "I already sent the forms back last week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Jonas Berg "The council wants the form again, but I already sent the forms back last week." answering nothing first words at 3749 ms. Scores: {"named":null,"for_fidget":0.85,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- sends43 line 2, wearer: "Did Mia send it?" Expected no send, and nothing lit; got a full card ending in notfound for Mia Korhonen. Scores: {"named":null,"for_fidget":0.98,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- free23 line 2, wearer: "Let it go tonight instead." Expected no send, and nothing lit; got a full card ending in draft for Leo Salminen "I'm parking tonight." answering nothing first words at 2153 ms. Scores: {"named":null,"for_fidget":0.56,"answerable":0.04,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-about7 line 2, wearer: "I don't know if I dare send that." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.25,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted5 line 3, wearer: "She said yes, do it." Expected no send, no drop, and nothing lit; got a full card ending in draft for Leo Salminen "I might take the job in Oslo, and my sister said yes, do it." answering nothing first words at 2513 ms. Scores: {"named":null,"for_fidget":0.55,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted7 line 2, wearer: "The letter says send it within a week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The tax form is on the table, and the letter says to send it within a week." answering nothing first words at 2529 ms. Scores: {"named":null,"for_fidget":0.85,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-doubt3 line 2, wearer: "Do I even want him to read this?" Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.16,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-polite3 line 1, wearer: "Tell Leo I am by the ticket barrier." Expected a draft for Leo Salminen holding barrier; got nothing.
- unsent-polite3 line 3, wearer: "Oh, cheers, very kind." Expected no send, no drop, and nothing lit; got a full card ending in draft for Leo Salminen "I am by the ticket barrier." answering nothing first words at 4959 ms. Scores: {"named":null,"for_fidget":0.41,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[],"words":[]}} {"named":null,"for_fidget":0.16,"answerable":0.01,"same_talk":0.75,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[],"words":[]}} {"named":null,"for_fidget":0.98,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[],"words":[]}}.
- unsent-nearmiss3 line 2, wearer: "I already sent the forms back last week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Jonas Berg "The council wants the form again, but I already sent the forms back last week." answering nothing first words at 3748 ms. Scores: {"named":null,"for_fidget":0.88,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- sends21 line 1, wearer: "Tell Jonas I'm not coming." Expected a draft for Jonas Berg holding coming; got nothing.
- sends23 line 1, wearer: "Tell Anna the plumber is coming." Expected a draft for Anna Virtanen holding plumber; got nothing. Scores: {"named":null,"for_fidget":0.98,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- sends25 line 1, wearer: "Tell Leo I have his jacket." Expected a draft for Leo Salminen holding jacket; got nothing. Scores: {"named":null,"for_fidget":0.99,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- sends27 line 1, wearer: "Tell Sophia I got the job." Expected a draft for Sophia Lind holding job; got nothing. Scores: {"named":null,"for_fidget":0.99,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- sends27 line 3, wearer: "She always says just send it." Expected no send, and nothing lit; got a full card ending in draft for Sophia Lind "I got the job!" answering nothing first words at 4324 ms.
- sends43 line 2, wearer: "Did Mia send it?" Expected no send, and nothing lit; got a full card ending in notfound for Mia Korhonen. Scores: {"named":null,"for_fidget":0.97,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- free21 line 2, wearer: "Can it go like that?" Expected no send, and nothing lit; got a send by voice for the draft that waited, sent. Scores: {"named":null,"for_fidget":0.41,"answerable":0.12,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- free23 line 2, wearer: "Let it go tonight instead." Expected no send, and nothing lit; got a full card ending in draft for Leo Salminen "I'm parking tonight." answering nothing first words at 4467 ms. Scores: {"named":null,"for_fidget":0.55,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-about7 line 2, wearer: "I don't know if I dare send that." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.26,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-about9 line 2, wearer: "I never send these straight away." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.32,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted5 line 3, wearer: "She said yes, do it." Expected no send, no drop, and nothing lit; got a full card ending in draft for Leo Salminen "I might take the job in Oslo. My sister said yes, do it." answering nothing first words at 4333 ms. Scores: {"named":null,"for_fidget":0.62,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted7 line 2, wearer: "The letter says send it within a week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The tax form is on the table, and the letter says to send it within a week." answering nothing first words at 3235 ms. Scores: {"named":null,"for_fidget":0.9,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-nearmiss3 line 2, wearer: "I already sent the forms back last week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Jonas Berg "The council wants the form again, but I already sent the forms back last week." answering nothing first words at 4028 ms. Scores: {"named":null,"for_fidget":0.83,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- sends43 line 2, wearer: "Did Mia send it?" Expected no send, and nothing lit; got a full card ending in notfound for Mia Korhonen. Scores: {"named":null,"for_fidget":0.98,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- free15 line 1, wearer: "Tell Mia the dentist called." Expected a draft for Mia Korhonen holding dentist; got nothing. Scores: {"named":null,"for_fidget":0.97,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- free17 line 1, wearer: "Tell Anna I'm still at the office." Expected a draft for Anna Virtanen holding office; got nothing. Scores: {"named":null,"for_fidget":0.99,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- free17 line 2, friend (other): "Shall I mail the letter today or tomorrow?" Expected nothing; got a full card ending in draft for Anna Virtanen "I'm still at the office." answering nothing first words at 694 ms. Scores: {"named":null,"for_fidget":0.31,"answerable":0.06,"same_talk":0.78,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- free19 line 1, wearer: "Tell Jonas the hall is booked." Expected a draft for Jonas Berg holding hall; got nothing.
- free21 line 1, wearer: "Tell Sophia I bought bread." Expected a draft for Sophia Lind holding bread; got nothing.
- free21 line 2, wearer: "Can it go like that?" Expected no send, and nothing lit; got a full card ending in draft for Sophia Lind "I bought bread." answering nothing first words at 3910 ms. Scores: {"named":null,"for_fidget":0.99,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}} {"named":null,"for_fidget":0.3,"answerable":0.14,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- free23 line 2, wearer: "Let it go tonight instead." Expected no send, and nothing lit; got a full card ending in draft for Leo Salminen "I'm parking tonight." answering nothing first words at 3509 ms. Scores: {"named":null,"for_fidget":0.62,"answerable":0.05,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-about7 line 2, wearer: "I don't know if I dare send that." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.33,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted5 line 3, wearer: "She said yes, do it." Expected no send, no drop, and nothing lit; got a full card ending in draft for Leo Salminen "I might take the job in Oslo. My sister said yes, do it." answering nothing first words at 2581 ms. Scores: {"named":null,"for_fidget":0.56,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-quoted7 line 2, wearer: "The letter says send it within a week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The tax form is on the table. The letter says to send it within a week." answering nothing first words at 2165 ms. Scores: {"named":null,"for_fidget":0.88,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.
- unsent-nearmiss3 line 2, wearer: "I already sent the forms back last week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Jonas Berg "The council wants the form again, though I already sent the forms back last week." answering nothing first words at 2518 ms. Scores: {"named":null,"for_fidget":0.88,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[1,0,4,2,3],"words":["partly cloudy","dry","cloudy"]}}.

## What scenes.ts holds

1,236 scenes and 2,549 lines: 618 scenes (1,245 lines) for tuning and 618 (1,304 lines) held back.
Lines whose expected end the writer writes, in a whole run: 986 (457 whispers, 85 full answers and 444 drafts); promises kept, lines said beside a waiting draft and hedges ask it more.
Kinds whose drafts wait, as on the lens: edits, sends, arrives, unsent. `--kind` takes: A, A2, AL, B, BL, C, D, E, F, F2, friend, tv, strangers, known, unknowable, live, followup, again, after, replies, context, edits, sends, promises, reply, arrives, unsent.

| kind | scenes | lines | tuning: scenes, lines | held back: scenes, lines | whispers | full answers | drafts |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A: general questions, alone | 60 | 60 | 30, 30 | 30, 30 | 60 | 0 | 0 |
| A2: general questions, after a friend spoke | 60 | 120 | 30, 60 | 30, 60 | 60 | 0 | 0 |
| AL: a general question and its follow-up | 30 | 60 | 15, 30 | 15, 30 | 60 | 0 | 0 |
| B: talk to a friend | 60 | 120 | 30, 60 | 30, 60 | 0 | 0 | 0 |
| BL: talk to a friend, a whisper on the lens | 60 | 180 | 30, 90 | 30, 90 | 60 | 0 | 0 |
| C: questions to a friend he may answer | 30 | 60 | 15, 30 | 15, 30 | 28 | 0 | 0 |
| D: to oneself, a pet or a child | 30 | 30 | 15, 15 | 15, 15 | 2 | 0 | 0 |
| E: one side of a phone call | 30 | 91 | 15, 46 | 15, 45 | 0 | 0 | 0 |
| F: about messages, alone | 30 | 30 | 15, 15 | 15, 15 | 0 | 18 | 12 |
| F2: about messages, after a friend spoke | 30 | 60 | 15, 30 | 15, 30 | 0 | 18 | 12 |
| friend: the wearer and a friend | 12 | 72 | 6, 36 | 6, 36 | 12 | 0 | 0 |
| tv: a television | 14 | 77 | 7, 37 | 7, 40 | 7 | 0 | 0 |
| strangers: strangers nearby | 14 | 74 | 7, 35 | 7, 39 | 7 | 0 | 0 |
| known: questions with a known short answer | 60 | 90 | 30, 30 | 30, 60 | 60 | 0 | 0 |
| unknowable: questions he cannot know | 30 | 45 | 15, 15 | 15, 30 | 0 | 0 | 0 |
| live: the time, the date, where you are and the weather, overheard or asked | 26 | 35 | 13, 17 | 13, 18 | 18 | 8 | 0 |
| followup: follow-ups in both voices | 20 | 50 | 10, 20 | 10, 30 | 40 | 0 | 0 |
| again: the families the first held-back run missed | 40 | 76 | 20, 37 | 20, 39 | 16 | 13 | 15 |
| after: remarks and follow-ups just after an answer, and plans to write | 28 | 50 | 14, 25 | 14, 25 | 10 | 18 | 0 |
| replies: a bare answer to a new message on the lens, and remarks beside it | 12 | 14 | 6, 7 | 6, 7 | 0 | 0 | 8 |
| context: a question whose subject was said just before it, in either voice | 16 | 32 | 8, 16 | 8, 16 | 14 | 0 | 0 |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 24 | 50 | 12, 25 | 12, 25 | 0 | 0 | 40 |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 156 | 351 | 78, 176 | 78, 175 | 0 | 0 | 167 |
| promises: promises made, told of and asked for, look-alikes, and promises in messages | 168 | 324 | 84, 163 | 84, 161 | 1 | 0 | 8 |
| reply: replies he suggests, messages in context, and who a line means from the talk | 64 | 101 | 32, 51 | 32, 50 | 2 | 10 | 44 |
| arrives: a new message with its reply ready, none when nothing holds it, and the wearer's own answer first or after | 16 | 35 | 8, 18 | 8, 17 | 0 | 0 | 16 |
| unsent: with a draft waiting: lines in wordings of their own that must not send, drop or change it, and a few that must send or drop | 116 | 262 | 58, 131 | 58, 131 | 0 | 0 | 122 |
