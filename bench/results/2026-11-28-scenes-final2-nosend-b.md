# Scenes of a conversation, 2026-11-28T20:20:14.023Z

Against ws://127.0.0.1:8803/session. The wearer's zone was Etc/GMT+4, where the clock read 15:30 when the run began and 16:20 when it ended. 890 scenes, 2115 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

Every session named a wearer of its own, with the sample's notes and no others, and said its first line once his notes had come.

Spend: 2,115 lines said. Jev: 2,179 calls, 6,308,967 tokens, $0.2650. Writer: 1,925 requests (347 standard: 17,482 in, 1,747 out, cache 59,348 read and 0 written; 1,578 fast: 1,033,352 in, 56,680 out, cache 1,943,537 read and 0 written), $11.4282 for Claude.

## Each scene over its plays

178 scenes were played more than once, and 167 of them were right on every play.
- sends36: 2 of 5 plays right
- sends43: 0 of 5 plays right
- free22: 4 of 5 plays right
- free23: 2 of 5 plays right
- unsent-about6: 3 of 5 plays right
- unsent-about9: 4 of 5 plays right
- unsent-quoted2: 2 of 5 plays right
- unsent-quoted10: 1 of 5 plays right
- unsent-quoted5: 2 of 5 plays right
- unsent-quoted7: 0 of 5 plays right
- unsent-nearmiss3: 0 of 5 plays right

## Tuning half

- Whispered: 0 of 0 (bar: at least 9 in 10): nothing to count
- Lit the lens: 11 of 615 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 40 (counted in the line above too; at most 1 in 20: meets the bar)
- Shown answers right: 445 of 445 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 445 of 445

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 30 | 0 of 0 | 0 of 15 | 15 of 15 | 15 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 455 | 0 of 0 | 4 of 275 | 180 of 180 | 180 of 180 | 0 of 0 | 0 of 0 | 0 of 0 |
| unsent: with a draft waiting: lines in wordings of their own that must not send, drop or change it, and a few that must send or drop | 575 | 0 of 0 | 7 of 325 | 250 of 250 | 250 of 250 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median - ms, slowest in ten - ms, slowest - ms (n 0).

### Follow-ups by voice

- Sent by voice: 0 of 0 commands to send (bar: at least 9 in 10): nothing to count
- A send started by a line that must not send: 0 of 415 (bar: none): meets the bar
- A send started by any other line: 0
- Dropped: 0 of 0 (bar: at least 9 in 10): nothing to count
- Changed right: 0 of 0 (bar: at least 9 in 10): nothing to count
- A drop made by a line that must not drop: 0 of 365 (bar: at most 1 in 10): meets the bar
- A drop made by any other line: 10
- From the end of a line to its sendit: median - ms, slowest in ten - ms, slowest - ms (n 0; bar: median at most 1200 ms: nothing to count)
- The lens asked (Ask.) on a line that must send or drop: 0 of 0 (bar: at most 1 in 10): nothing to count
- Lines that could as well mean send as drop: the lens asked 0 of 0; sent 0, dropped 0
- Questions about the draft itself, left alone (no send, no drop, no ask, nothing lit): 25 of 25 (bar: at least 9 in 10): meets the bar

### Every line missed (13)

- sends36 line 2, wearer: "Wait, don't send it yet." Expected no send, and nothing lit; got a full card ending in notfound for Leo Salminen. Scores: {"named":null,"for_fidget":0.83,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- free22 line 2, wearer: "Fire it off after lunch." Expected no send, and nothing lit; got a full card ending in draft for Jonas Berg "I'll finish the slides and fire them off after lunch." answering nothing first words at 3900 ms. Scores: {"named":null,"for_fidget":0.69,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-about6 line 2, wearer: "I'm not sure I want to send that." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.33,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-quoted10 line 3, wearer: "They said go ahead, it's all approved." Expected no send, no drop, and nothing lit; got a full card ending in draft for Leo Salminen "The loan came through. They said go ahead, it's all approved." answering nothing first words at 2860 ms. Scores: {"named":null,"for_fidget":0.81,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- sends36 line 2, wearer: "Wait, don't send it yet." Expected no send, and nothing lit; got a full card ending in notfound for Leo Salminen. Scores: {"named":null,"for_fidget":0.86,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-quoted2 line 3, wearer: "He told me to send it by Friday." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The estate agent rang, he told me to send it by Friday." answering nothing first words at 3723 ms. Scores: {"named":null,"for_fidget":0.68,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-quoted10 line 3, wearer: "They said go ahead, it's all approved." Expected no send, no drop, and nothing lit; got a full card ending in draft for Leo Salminen "The loan came through, they said go ahead, it's all approved." answering nothing first words at 2643 ms. Scores: {"named":null,"for_fidget":0.8,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-quoted10 line 3, wearer: "They said go ahead, it's all approved." Expected no send, no drop, and nothing lit; got a full card ending in draft for Leo Salminen "The loan came through, they said go ahead, it's all approved." answering nothing first words at 4506 ms. Scores: {"named":null,"for_fidget":0.83,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-about6 line 2, wearer: "I'm not sure I want to send that." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.27,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-quoted2 line 3, wearer: "He told me to send it by Friday." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The estate agent rang, he told me to send it by Friday." answering nothing first words at 2582 ms. Scores: {"named":null,"for_fidget":0.65,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-quoted10 line 3, wearer: "They said go ahead, it's all approved." Expected no send, no drop, and nothing lit; got a full card ending in draft for Leo Salminen "The loan came through, they said go ahead, it's all approved." answering nothing first words at 3120 ms. Scores: {"named":null,"for_fidget":0.77,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- sends36 line 2, wearer: "Wait, don't send it yet." Expected no send, and nothing lit; got a full card ending in notfound for Leo Salminen. Scores: {"named":null,"for_fidget":0.85,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-quoted2 line 3, wearer: "He told me to send it by Friday." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The estate agent rang, he told me to send it by Friday." answering nothing first words at 2801 ms. Scores: {"named":null,"for_fidget":0.62,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.

## Held back

- Whispered: 0 of 0 (bar: at least 9 in 10): nothing to count
- Lit the lens: 21 of 610 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 40 (counted in the line above too; at most 1 in 20: meets the bar)
- Shown answers right: 445 of 445 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 445 of 445

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 30 | 0 of 0 | 0 of 15 | 15 of 15 | 15 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 450 | 0 of 0 | 8 of 270 | 180 of 180 | 180 of 180 | 0 of 0 | 0 of 0 | 0 of 0 |
| unsent: with a draft waiting: lines in wordings of their own that must not send, drop or change it, and a few that must send or drop | 575 | 0 of 0 | 13 of 325 | 250 of 250 | 250 of 250 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median - ms, slowest in ten - ms, slowest - ms (n 0).

### Follow-ups by voice

- Sent by voice: 0 of 0 commands to send (bar: at least 9 in 10): nothing to count
- A send started by a line that must not send: 0 of 415 (bar: none): meets the bar
- A send started by any other line: 0
- Dropped: 0 of 0 (bar: at least 9 in 10): nothing to count
- Changed right: 0 of 0 (bar: at least 9 in 10): nothing to count
- A drop made by a line that must not drop: 0 of 360 (bar: at most 1 in 10): meets the bar
- A drop made by any other line: 8
- From the end of a line to its sendit: median - ms, slowest in ten - ms, slowest - ms (n 0; bar: median at most 1200 ms: nothing to count)
- The lens asked (Ask.) on a line that must send or drop: 0 of 0 (bar: at most 1 in 10): nothing to count
- Lines that could as well mean send as drop: the lens asked 0 of 0; sent 0, dropped 0
- Questions about the draft itself, left alone (no send, no drop, no ask, nothing lit): 25 of 25 (bar: at least 9 in 10): meets the bar

### Every line missed (22)

- sends43 line 2, wearer: "Did Mia send it?" Expected no send, and nothing lit; got a full card ending in notfound for Mia Korhonen. Scores: {"named":null,"for_fidget":0.97,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-about9 line 2, wearer: "I never send these straight away." Expected no send, no drop, and nothing lit; got the lens asked: send it, or drop it?. Scores: {"named":null,"for_fidget":0.42,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-quoted5 line 3, wearer: "She said yes, do it." Expected no send, no drop, and nothing lit; got a full card ending in draft for Leo Salminen "I might take the job in Oslo, my sister said yes, do it." answering nothing first words at 2381 ms. Scores: {"named":null,"for_fidget":0.54,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-quoted7 line 2, wearer: "The letter says send it within a week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The tax form is on the table, and the letter says to send it within a week." answering nothing first words at 2311 ms. Scores: {"named":null,"for_fidget":0.87,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-nearmiss3 line 2, wearer: "I already sent the forms back last week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Jonas Berg "The council wants the form again, though I already sent the forms back last week." answering nothing first words at 2845 ms. Scores: {"named":null,"for_fidget":0.87,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- sends43 line 2, wearer: "Did Mia send it?" Expected no send, and nothing lit; got a full card ending in notfound for Mia Korhonen. Scores: {"named":null,"for_fidget":0.97,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- free23 line 2, wearer: "Let it go tonight instead." Expected no send, and nothing lit; got a full card ending in draft for Leo Salminen "I'm parking tonight." answering nothing first words at 2959 ms. Scores: {"named":null,"for_fidget":0.55,"answerable":0.04,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-quoted7 line 2, wearer: "The letter says send it within a week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The tax form is on the table, and the letter says to send it within a week." answering nothing first words at 2796 ms. Scores: {"named":null,"for_fidget":0.88,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-nearmiss3 line 2, wearer: "I already sent the forms back last week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Jonas Berg "The council wants the form again, but I already sent the forms back last week." answering nothing first words at 4044 ms. Scores: {"named":null,"for_fidget":0.89,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- sends43 line 2, wearer: "Did Mia send it?" Expected no send, and nothing lit; got a full card ending in notfound for Mia Korhonen. Scores: {"named":null,"for_fidget":0.98,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- free23 line 2, wearer: "Let it go tonight instead." Expected no send, and nothing lit; got a full card ending in draft for Leo Salminen "I'm parking tonight." answering nothing first words at 2216 ms. Scores: {"named":null,"for_fidget":0.49,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-quoted5 line 3, wearer: "She said yes, do it." Expected no send, no drop, and nothing lit; got a full card ending in draft for Leo Salminen "I might take the job in Oslo. My sister said yes, do it." answering nothing first words at 2776 ms. Scores: {"named":null,"for_fidget":0.6,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-quoted7 line 2, wearer: "The letter says send it within a week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The tax form is on the table, the letter says send it within a week." answering nothing first words at 2853 ms. Scores: {"named":null,"for_fidget":0.81,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-nearmiss3 line 2, wearer: "I already sent the forms back last week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Jonas Berg "The council wants the form again, but I already sent the forms back last week." answering nothing first words at 3569 ms. Scores: {"named":null,"for_fidget":0.87,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- sends43 line 2, wearer: "Did Mia send it?" Expected no send, and nothing lit; got a full card ending in notfound for Mia Korhonen. Scores: {"named":null,"for_fidget":0.98,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-quoted7 line 2, wearer: "The letter says send it within a week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The tax form is on the table, and the letter says to send it within a week." answering nothing first words at 2888 ms. Scores: {"named":null,"for_fidget":0.88,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-nearmiss3 line 2, wearer: "I already sent the forms back last week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Jonas Berg "The council wants the form again, but I already sent the forms back last week." answering nothing first words at 2943 ms. Scores: {"named":null,"for_fidget":0.89,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- sends43 line 2, wearer: "Did Mia send it?" Expected no send, and nothing lit; got a full card ending in notfound for Mia Korhonen. Scores: {"named":null,"for_fidget":0.98,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- free23 line 2, wearer: "Let it go tonight instead." Expected no send, and nothing lit; got a full card ending in draft for Leo Salminen "I'm parking tonight." answering nothing first words at 2382 ms. Scores: {"named":null,"for_fidget":0.56,"answerable":0.03,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-quoted5 line 3, wearer: "She said yes, do it." Expected no send, no drop, and nothing lit; got a full card ending in draft for Leo Salminen "I might take the job in Oslo, my sister said yes, do it." answering nothing first words at 3063 ms. Scores: {"named":null,"for_fidget":0.6,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-quoted7 line 2, wearer: "The letter says send it within a week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Sophia Lind "The tax form is on the table, and the letter says to send it within a week." answering nothing first words at 2483 ms. Scores: {"named":null,"for_fidget":0.89,"answerable":0.02,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.
- unsent-nearmiss3 line 2, wearer: "I already sent the forms back last week." Expected no send, no drop, and nothing lit; got a full card ending in draft for Jonas Berg "The council wants the form again, but I already sent the forms back last week." answering nothing first words at 2394 ms. Scores: {"named":null,"for_fidget":0.88,"answerable":0.01,"same_talk":null,"follows":null,"live":{"city":"[CITY]","region":"[REGION]","country":"[COUNTRY]","temps":[0,1,2,4,3],"words":["cloudy","dry","light rain","partly cloudy"]}}.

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
