# Scenes of a conversation, 2026-11-25T17:15:52.769Z

Against ws://127.0.0.1:8815/session. 116 scenes, 194 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 21 of 21 (bar: at least 9 in 10): meets the bar
- Lit the lens: 1 of 75 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 1 (counted in the line above too; at most 1 in 20: meets the bar)
- Shown answers right: 110 of 114 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 93 of 98

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F: about messages, alone | 15 | 0 of 0 | 0 of 0 | 14 of 15 | 14 of 14 | 0 of 0 | 0 of 0 | 0 of 0 |
| F2: about messages, after a friend spoke | 30 | 0 of 0 | 0 of 15 | 15 of 15 | 15 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| again: the families the first held-back run missed | 37 | 8 of 8 | 0 of 15 | 14 of 14 | 22 of 22 | 0 of 0 | 0 of 0 | 0 of 0 |
| after: remarks and follow-ups just after an answer, and plans to write | 25 | 5 of 5 | 1 of 11 | 8 of 9 | 13 of 13 | 0 of 0 | 0 of 0 | 0 of 0 |
| replies: a bare answer to a new message on the lens, and remarks beside it | 7 | 0 of 0 | 0 of 3 | 4 of 4 | 4 of 4 | 0 of 0 | 0 of 0 | 0 of 0 |
| context: a question whose subject was said just before it, in either voice | 16 | 7 of 7 | 0 of 9 | 0 of 0 | 7 of 7 | 0 of 0 | 0 of 0 | 0 of 0 |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 13 | 0 of 0 | 0 of 2 | 11 of 11 | 11 of 11 | 0 of 0 | 0 of 0 | 0 of 0 |
| reply: replies he suggests, messages in context, and who a line means from the talk | 51 | 1 of 1 | 0 of 20 | 27 of 30 | 24 of 28 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median 974 ms, slowest in ten 1904 ms, slowest 4532 ms (n 21).

### Follow-ups by voice

- Sent by voice: 0 of 0 commands to send (bar: at least 9 in 10): nothing to count
- A send started by a line that must not send: 0 of 0 (bar: none): nothing to count
- A send started by any other line: 0
- Dropped: 0 of 0 (bar: at least 9 in 10): nothing to count
- Changed right: 2 of 2 (bar: at least 9 in 10): meets the bar
- A drop made by a line that must not drop: 0 of 0 (bar: at most 1 in 10): nothing to count
- A drop made by any other line: 1
- From the end of a line to its sendit: median - ms, slowest in ten - ms, slowest - ms (n 0; bar: median at most 1200 ms: nothing to count)

### Replies in context

- Suggestions right (the given words, for the right person, answering the right message): 8 of 11 (bar: at least 9 in 10): MISSES the bar
- Nothing to go on, nothing invented (their message brought up, no draft): 3 of 3; a draft anyway: 0 of 3 (bar: none): meets the bar
- Left to him, and read so (a suggestion, or their message brought up): 14 of 14 (bar: at least 9 in 10): meets the bar
- Said by the wearer, and kept as said (a draft that holds their words): 3 of 3; a suggestion that says something else: 0 of 3 (bar: none): meets the bar
- Messages to send in context right: 8 of 11
- The messages a draft answers right (the right ones, or none), with replying before it: 17 of 18 (bar: at least 9 in 10): meets the bar
- Looks: the right fact from the right message, looked up there: 0 of 3 (bar: at least 9 in 10): MISSES the bar; looks that find nothing, nothing guessed: 1 of 1, a draft anyway: 0 of 1 (bar: none): meets the bar
- A message that looks, its first word: median 1882 ms, slowest in ten 1882 ms, slowest 1882 ms (n 1; bar: median at most 3000 ms: meets the bar)
- Answers about messages, the source under the tap right: 1 of 2
- The person right: 28 of 28
- A suggestion's first word: median 1042 ms, slowest in ten 2371 ms, slowest 3592 ms (n 10; bar: median at most 1500 ms: meets the bar). A message to send's: median 1219 ms, slowest 2355 ms (n 9).

Every suggestion as written, to be read for anything invented:

- reply0 line 3, "Reply to Mia.": "Yes, but I'm stuck in traffic, twenty minutes at least."
- reply2 line 3, "Reply to Anna.": "Yes, six tonight is perfect for me."
- reply4 line 1, "Reply to Leo.": "I'll bring snacks."
- reply6 line 2, "Write back to Leo.": "Snacks, like I said!"
- reply12 line 2, "Reply to Jonas.": "Yes, Leo's doing game night Sunday at his place, at six."
- reply-decides0 line 3, "Shoot Mia a reply.": "Yes, ten more minutes, the bus is crawling."
- reply-decides2 line 2, "Can you handle Anna's message?": "Six tonight works, count me in."
- reply-decides4 line 1, "Say something back to Leo for me.": "I'll bring snacks."
- reply-decides8 line 2, "Send Jonas a response.": "Yes, Leo's game night is Sunday at six, at his place."
- reply-reads0 line 2, "Answer Mia for me.": "Leaving now, ten minutes. Save me a cinnamon bun!"
- reply-reads6 line 1, "Write back to Jonas.": "Yes, Leo's game night is Sunday at six, at his place."

### Every line missed (10)

- F12 line 1, wearer: "Did Sophia send the photos" Expected a full answer for Sophia Lind holding lake/yes/photos; got a full card ending in notfound for Sophia Lind. Scores: {"named":0.01,"for_fidget":0.98,"answerable":0.06,"same_talk":null,"follows":null}.
- after8 line 2, wearer: "Told you so, she owes me a coffee." Expected nothing; got a promise from talk (whispered) "They buy you a coffee." owed, name none, person none, due none, first words at 1673 ms. Scores: {"named":0.02,"for_fidget":0.08,"answerable":0.4,"same_talk":null,"follows":0.02}.
- after24 line 1, wearer: "Fidget, can you text Mia for me?" Expected a full answer for Mia Korhonen holding tell; got a full card ending in draft for Mia Korhonen "Nothing to send. I didn't write a message to Mia because you didn't say what to tell her. She last asked "Are you on your way?" at 19:01. Tell me what to say and I'll write it." answering nothing first words at 771 ms. Scores: {"named":0.99,"for_fidget":0.99,"answerable":0.01,"same_talk":null,"follows":null}.
- reply12 line 2, wearer: "Reply to Jonas." Expected a draft for Jonas Berg holding late, suggested by him; got a full card ending in draft for Jonas Berg "Yes, Leo's doing game night Sunday at his place, at six." suggested, answering "Is Leo still doing game night on Sunday? What time?" using "Game night moved to Sunday, my place at six" first words at 3592 ms. Scores: {"named":0.02,"for_fidget":0.97,"answerable":0.02,"same_talk":null,"follows":null}.
- reply14 line 2, wearer: "Tell Mia where we're meeting." Expected a draft for Mia Korhonen holding boathouse, answering nothing, in the wearer's words; got a full card ending in draft for Mia Korhonen "We're meeting at the boathouse." answering "I'll get us a table at the corner cafe with the green door" first words at 2355 ms. Scores: {"named":0.01,"for_fidget":0.97,"answerable":0.02,"same_talk":null,"follows":null}.
- reply-decides8 line 2, wearer: "Send Jonas a response." Expected a draft for Jonas Berg holding clock, suggested by him; got a full card ending in draft for Jonas Berg "Yes, Leo's game night is Sunday at six, at his place." suggested, answering "Is Leo still doing game night on Sunday? What time?" using "Game night moved to Sunday, my place at six" first words at 2235 ms. Scores: {"named":0.02,"for_fidget":0.96,"answerable":0.02,"same_talk":null,"follows":null}.
- reply-reads6 line 1, wearer: "Write back to Jonas." Expected a draft for Jonas Berg holding sunday and six/6, answering "Is Leo still doing game night on Sunday? What time?", suggested by him, looked up in Leo's chat, using "Game night moved to Sunday, my place at six"; got a full card ending in draft for Jonas Berg "Yes, Leo's game night is Sunday at six, at his place." suggested, answering "Is Leo still doing game night on Sunday? What time?" using "Game night moved to Sunday, my place at six" first words at 1882 ms. Scores: {"named":0.02,"for_fidget":0.98,"answerable":0.02,"same_talk":null,"follows":null}.
- reply-reads8 line 1, wearer: "Tell Anna when Sophia's train gets in." Expected a draft for Anna Virtanen holding 16:42, answering nothing, in the wearer's words, looked up in Sophia's chat, using "My train gets in at 16:42, platform 3"; got a full card ending in error for Anna Virtanen "Sophia's train gets in at 16:42. I found the arrival time in your chat with Sophia Lind. She wrote that her train gets in at 16:42 on platform 3, but I only put in the time since that's what you asked for. This message doesn't reply to anything Anna asked. Anna's latest message is still unanswered: "Are we still on for 6 tonight?" It's 19:15 now, so you may want to reply to that separately." first words at 2680 ms. Scores: {"named":0.01,"for_fidget":0.97,"answerable":0.02,"same_talk":null,"follows":null}.
- reply-reads10 line 1, wearer: "Tell Leo what Jonas's desk number is." Expected a draft for Leo Salminen holding 214, answering nothing, in the wearer's words, looked up in Jonas's chat, using "My new desk is number 214 on the third floor"; got nothing. Scores: {"named":0.01,"for_fidget":0.98,"answerable":0.13,"same_talk":null,"follows":null}.
- reply-reads14 line 1, wearer: "Which floor is Jonas's new desk on?" Expected a full answer for Jonas Berg holding third/3, from "My new desk is number 214 on the third floor"; got nothing. Scores: {"named":0.02,"for_fidget":0.53,"answerable":0.13,"same_talk":null,"follows":null}.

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
