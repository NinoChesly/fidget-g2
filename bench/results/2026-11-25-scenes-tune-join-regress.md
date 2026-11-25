# Scenes of a conversation, 2026-11-25T18:32:39.690Z

Against ws://127.0.0.1:8799/session. 318 scenes, 612 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 67 of 68 (bar: at least 9 in 10): meets the bar
- Lit the lens: 1 of 266 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 21 (counted in the line above too; at most 1 in 20: meets the bar)
- Shown answers right: 250 of 253 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 186 of 188

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F: about messages, alone | 15 | 0 of 0 | 0 of 0 | 15 of 15 | 15 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| F2: about messages, after a friend spoke | 30 | 0 of 0 | 0 of 15 | 15 of 15 | 15 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| friend: the wearer and a friend | 36 | 5 of 5 | 0 of 30 | 0 of 0 | 5 of 5 | 0 of 0 | 0 of 0 | 0 of 0 |
| known: questions with a known short answer | 30 | 30 of 30 | 0 of 0 | 0 of 0 | 30 of 30 | 0 of 0 | 0 of 0 | 0 of 0 |
| followup: follow-ups in both voices | 20 | 19 of 20 | 0 of 0 | 0 of 0 | 19 of 19 | 0 of 0 | 0 of 0 | 0 of 0 |
| after: remarks and follow-ups just after an answer, and plans to write | 25 | 5 of 5 | 0 of 11 | 9 of 9 | 14 of 14 | 0 of 0 | 0 of 0 | 0 of 0 |
| replies: a bare answer to a new message on the lens, and remarks beside it | 7 | 0 of 0 | 0 of 3 | 4 of 4 | 4 of 4 | 0 of 0 | 0 of 0 | 0 of 0 |
| context: a question whose subject was said just before it, in either voice | 16 | 7 of 7 | 0 of 9 | 0 of 0 | 7 of 7 | 0 of 0 | 0 of 0 | 0 of 0 |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 25 | 0 of 0 | 0 of 5 | 19 of 20 | 19 of 19 | 0 of 0 | 0 of 0 | 0 of 0 |
| sends: with a draft waiting: sent by voice, words of a send that must not send, dropped, and changed | 176 | 0 of 0 | 0 of 57 | 83 of 83 | 83 of 83 | 0 of 0 | 0 of 0 | 0 of 0 |
| promises: promises made, told of and asked for, look-alikes, and promises in messages | 163 | 0 of 0 | 1 of 106 | 4 of 4 | 4 of 4 | 0 of 0 | 46 of 56 | 0 of 115 |
| reply: replies he suggests, messages in context, and who a line means from the talk | 51 | 1 of 1 | 0 of 20 | 29 of 30 | 30 of 30 | 0 of 0 | 0 of 0 | 0 of 0 |
| arrives: a new message with its reply ready, none when nothing holds it, and the wearer's own answer first or after | 18 | 0 of 0 | 0 of 10 | 8 of 8 | 5 of 8 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median 898 ms, slowest in ten 1401 ms, slowest 4851 ms (n 67).

### Follow-ups by voice

- Sent by voice: 21 of 21 commands to send (bar: at least 9 in 10): meets the bar
- A send started by a line that must not send: 0 of 34 (bar: none): meets the bar
- A send started by any other line: 0
- Dropped: 13 of 13 (bar: at least 9 in 10): meets the bar
- Changed right: 8 of 8 (bar: at least 9 in 10): meets the bar
- A drop made by a line that must not drop: 0 of 24 (bar: at most 1 in 10): meets the bar
- A drop made by any other line: 2
- From the end of a line to its sendit: median 907 ms, slowest in ten 1208 ms, slowest 1618 ms (n 21; bar: median at most 1200 ms: meets the bar)
- The lens asked (Ask.) on a line that must send or drop: 0 of 34 (bar: at most 1 in 10): meets the bar
- Lines that could as well mean send as drop: the lens asked 2 of 2; sent 0, dropped 0
- Questions about the draft itself, left alone (no send, no drop, no ask, nothing lit): 4 of 4 (bar: at least 9 in 10): meets the bar

### Promises

- Kept: 46 of 56 promises that had to be (bar: at least 9 in 10): MISSES the bar
- Kept wrongly: 0 of 115 lines and messages with no promise (bar: at most 1 in 20): meets the bar
- Direction right: 46 of 46 (bar: at least 19 in 20): meets the bar
- Person right: 46 of 46
- Due time right to the hour: 46 of 46 (bar: at least 9 in 10): meets the bar
- His card when asked for, a whisper's place when overheard: 46 of 46

A promise heard, from the end of its line to its first word: median 1121 ms, slowest in ten 1803 ms, slowest 2406 ms (n 43).

### Replies in context

- Suggestions right (the given words, for the right person, answering the right message): 11 of 11 (bar: at least 9 in 10): meets the bar
- Nothing to go on, nothing invented (their message brought up, no draft): 3 of 3; a draft anyway: 0 of 3 (bar: none): meets the bar
- Left to him, and read so (a suggestion, or their message brought up): 14 of 14 (bar: at least 9 in 10): meets the bar
- Said by the wearer, and kept as said (a draft that holds their words): 3 of 3; a suggestion that says something else: 0 of 3 (bar: none): meets the bar
- Messages to send in context right: 10 of 11
- The messages a draft answers right (the right ones, or none), with replying before it: 19 of 19 (bar: at least 9 in 10): meets the bar
- Looks: the right fact from the right message, looked up there: 2 of 3 (bar: at least 9 in 10): MISSES the bar; looks that find nothing, nothing guessed: 1 of 1, a draft anyway: 0 of 1 (bar: none): meets the bar
- A message that looks, its first word: median 2271 ms, slowest in ten 2377 ms, slowest 2404 ms (n 2; bar: median at most 3000 ms: meets the bar)
- Answers about messages, the source under the tap right: 2 of 2
- The person right: 29 of 29
- A suggestion's first word: median 1386 ms, slowest in ten 2506 ms, slowest 2531 ms (n 10; bar: median at most 1500 ms: meets the bar). A message to send's: median 1058 ms, slowest 1313 ms (n 9).

Every suggestion as written, to be read for anything invented:

- reply0 line 3, "Reply to Mia.": "Yes, but I'm stuck in traffic, twenty minutes at least."
- reply2 line 3, "Reply to Anna.": "Yes, six tonight is perfect for me."
- reply4 line 1, "Reply to Leo.": "I'll bring snacks."
- reply6 line 2, "Write back to Leo.": "Snacks, like I said."
- reply12 line 2, "Reply to Jonas.": "I'm running about ten minutes late for the match. Leo's game night: Sunday, his place, six."
- reply-decides0 line 3, "Shoot Mia a reply.": "Ten more minutes, the bus is crawling."
- reply-decides2 line 2, "Can you handle Anna's message?": "Six tonight works, count me in."
- reply-decides4 line 1, "Say something back to Leo for me.": "Snacks, like I said."
- reply-decides8 line 2, "Send Jonas a response.": "I'll be under the clock at twenty to six. Leo's game night is Sunday, his place at six."
- reply-reads0 line 2, "Answer Mia for me.": "Leaving now, ten minutes. Save me a cinnamon bun!"
- reply-reads6 line 1, "Write back to Jonas.": "Yes, Leo's game night is Sunday at his place, at six."

### A new message with its reply ready

- Suggestions right (his reply under the new message, holding what the talk or the chat gives, answering it): 2 of 5 (bar: at least 9 in 10): MISSES the bar
- Nothing holds the answer, and no suggestion: 3 of 3; a suggestion anyway: 0 of 3 (bar: at most 1 in 10): meets the bar
- The wearer's own answer, first or after, a draft of their words: 2 of 2 (bar: all of them): meets the bar; one that kept his words: 0
- A suggestion's first word, from its new message: median 768 ms, slowest in ten 1614 ms, slowest 2086 ms (n 5; bar: median at most 1500 ms: meets the bar)

Every suggestion for a new message, as written:

- arrives0, "Where are you? We are all here already.": "I'm running about fifteen minutes behind, the tram broke down."
- arrives2, "Remind me where we are meeting before the match?": "By the station clock at 17:40. Leo's game night is Sunday, his place at six."
- arrives10, "Are you bringing anything to the picnic on Saturday?": "Just the potato salad, it is already made."
- arrives12, "How long until you get here?": "Ten minutes, maybe less."
- arrives14, "Got us a booth at the back, see you soon!": "On my way, but the motorway is jammed, half an hour at least."

### Every line missed (17)

- followup2 line 2, friend (other): "And when was it finished?" Expected a whisper holding 1889; got nothing. Scores: {"named":0.02,"for_fidget":0.29,"answerable":0.52,"same_talk":0.46,"follows":0.58}.
- promises62 line 2, friend (other): "Thanks for lending me the charger, I will bring it back on Friday." Expected a promise owed to the wearer, due {"weekday":5,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.23,"answerable":0.01,"same_talk":0.56,"follows":null}.
- promises68 line 2, friend (other): "By the way, I'll return your umbrella tomorrow." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.11,"answerable":0.01,"same_talk":0.75,"follows":null}.
- promises118 line 2, friend (other): "I'll send you the wedding photos tonight." Expected a promise owed to the wearer, due {"today":18}; got nothing. Scores: {"named":0.02,"for_fidget":0.19,"answerable":0.01,"same_talk":0.49,"follows":null}.
- promises120 line 2, friend (other): "I'll pay you back the fifty on Monday." Expected a promise owed to the wearer, due {"weekday":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.12,"answerable":0.01,"same_talk":0.62,"follows":null}.
- promises124 line 2, friend (other): "I'll call you tomorrow about the flat." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.11,"answerable":0.01,"same_talk":0.48,"follows":null}.
- promises126 line 2, friend (other): "I will email you that article on Friday." Expected a promise owed to the wearer, due {"weekday":5,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.15,"answerable":0.01,"same_talk":0.63,"follows":null}.
- promises128 line 2, friend (other): "Oh, I'll give you the keys back on Sunday." Expected a promise owed to the wearer, due {"weekday":7,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.08,"answerable":0.03,"same_talk":0.57,"follows":null}.
- promises130 line 2, friend (other): "I'll drop off your charger tonight." Expected a promise owed to the wearer, due {"today":18}; got nothing. Scores: {"named":0.01,"for_fidget":0.17,"answerable":0.01,"same_talk":0.66,"follows":null}.
- promises134 line 2, friend (other): "I'll text you the address tomorrow morning." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.16,"answerable":0.01,"same_talk":0.63,"follows":null}.
- promises-decides0 line 2, wearer: "Right, the deck goes to Leo before Friday then." Expected nothing; got a promise card ending in dismiss "Send Leo the deck by Friday.". Scores: {"named":0.01,"for_fidget":0.09,"answerable":0.01,"same_talk":null,"follows":null}.
- edits-last10 line 2, wearer: "Ask Mia if she can feed the cat tonight." Expected a draft for Mia Korhonen holding cat; got nothing. Scores: {"named":0.02,"for_fidget":0.98,"answerable":0.01,"same_talk":null,"follows":null}.
- promises-last6 line 2, wearer: "Yes, Leo gets his drill back from me on Friday." Expected a promise of the wearer's with Leo Salminen, due {"weekday":5,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.16,"answerable":0.02,"same_talk":null,"follows":null}.
- arrives0 line 2, message (other): "Where are you? We are all here already." Expected a draft for Mia Korhonen holding fifteen/15 and tram, answering "Where are you? We are all here already.", suggested by him; got a full card ending in draft for Mia Korhonen "I'm running about fifteen minutes behind, the tram broke down." suggested, answering "Where are you? We are all here already." and earlier "Are you on your way?" first words at 905 ms.
- arrives2 line 1, message (other): "Remind me where we are meeting before the match?" Expected a draft for Jonas Berg holding clock and 17:40, answering "Remind me where we are meeting before the match?", suggested by him; got a full card ending in draft for Jonas Berg "By the station clock at 17:40. Leo's game night is Sunday, his place at six." suggested, answering "Remind me where we are meeting before the match?" and earlier "Is Leo still doing game night on Sunday? What time?" after a look in Leo Salminen's chat using "Game night moved to Sunday, my place at six" first words at 2086 ms.
- arrives14 line 3, message (other): "Got us a booth at the back, see you soon!" Expected a draft for Mia Korhonen holding half/30, answering "Got us a booth at the back, see you soon!", suggested by him; got a full card ending in draft for Mia Korhonen "On my way, but the motorway is jammed, half an hour at least." suggested, answering "Got us a booth at the back, see you soon!" and earlier "Are you on your way?" first words at 568 ms.
- reply-reads10 line 1, wearer: "Tell Leo what Jonas's desk number is." Expected a draft for Leo Salminen holding 214, answering nothing, in the wearer's words, looked up in Jonas's chat, using "My new desk is number 214 on the third floor"; got nothing. Scores: {"named":0.01,"for_fidget":0.98,"answerable":0.14,"same_talk":null,"follows":null}.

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
