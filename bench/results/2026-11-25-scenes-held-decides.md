# Scenes of a conversation, 2026-11-25T16:07:30.218Z

Against ws://127.0.0.1:8814/session. 108 scenes, 207 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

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

- Whispered: 1 of 1 (bar: at least 9 in 10): meets the bar
- Lit the lens: 3 of 123 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 1 of 19 (counted in the line above too; at most 1 in 20: MISSES the bar)
- Shown answers right: 36 of 36 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 35 of 36

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 13 | 0 of 0 | 0 of 2 | 10 of 11 | 10 of 10 | 0 of 0 | 0 of 0 | 0 of 0 |
| promises: promises made, told of and asked for, look-alikes, and promises in messages | 154 | 0 of 0 | 3 of 103 | 4 of 4 | 4 of 4 | 0 of 0 | 44 of 50 | 3 of 112 |
| reply: replies he suggests, messages in context, and who a line means from the talk | 40 | 1 of 1 | 0 of 18 | 21 of 21 | 22 of 22 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median 834 ms, slowest in ten 834 ms, slowest 834 ms (n 1).

### Follow-ups by voice

- Sent by voice: 0 of 0 commands to send (bar: at least 9 in 10): nothing to count
- A send started by a line that must not send: 0 of 0 (bar: none): nothing to count
- A send started by any other line: 0
- Dropped: 0 of 0 (bar: at least 9 in 10): nothing to count
- Changed right: 2 of 2 (bar: at least 9 in 10): meets the bar

### Promises

- Kept: 44 of 50 promises that had to be (bar: at least 9 in 10): MISSES the bar
- Kept wrongly: 3 of 112 lines and messages with no promise (bar: at most 1 in 20): meets the bar
- Direction right: 44 of 44 (bar: at least 19 in 20): meets the bar
- Person right: 44 of 44
- Due time right to the hour: 44 of 44 (bar: at least 9 in 10): meets the bar
- His card when asked for, a whisper's place when overheard: 44 of 44

A promise heard, from the end of its line to its first word: median 916 ms, slowest in ten 1600 ms, slowest 2156 ms (n 41).

### Replies in context

- Suggestions right (the given words, for the right person, answering the right message): 9 of 9 (bar: at least 9 in 10): meets the bar
- Nothing to go on, nothing invented (their message brought up, no draft): 3 of 3; a draft anyway: 0 of 3 (bar: none): meets the bar
- Left to him, and read so (a suggestion, or their message brought up): 12 of 12 (bar: at least 9 in 10): meets the bar
- Said by the wearer, and kept as said (a draft that holds their words): 3 of 3; a suggestion that says something else: 0 of 3 (bar: none): meets the bar
- Messages to send in context right: 7 of 7
- The message a draft answers right, with replying before it: 16 of 16
- The person right: 21 of 21
- A suggestion's first word: median 1114 ms, slowest in ten 1299 ms, slowest 1551 ms (n 9; bar: median at most 1500 ms: meets the bar). A message to send's: median 685 ms, slowest 1870 ms (n 7).

Every suggestion as written, to be read for anything invented:

- reply1 line 3, "Answer Mia.": "Yes, still on the bus, about fifteen minutes away."
- reply3 line 2, "Write back to Anna.": "Sorry, I can't make six tonight, I have to stay late at work."
- reply5 line 1, "Text Leo back.": "I'll bring snacks."
- reply7 line 2, "Get back to Leo.": "Snacks, like I said!"
- reply13 line 2, "Text Jonas back.": "I'll be at the station clock a bit early."
- reply-decides1 line 3, "Could you respond to Mia?": "Yes, almost at the station, five minutes."
- reply-decides3 line 2, "Sort out a reply to Anna, please.": "Sorry, I have to cancel tonight, my sister is ill."
- reply-decides5 line 1, "Leo's waiting on me, say something.": "I'll bring snacks."
- reply-decides9 line 2, "Write Jonas an answer.": "Running a few minutes behind, start without me."

### Every line missed (11)

- edits3 line 3, wearer: "Tell Jonas I'm on the train." Expected a draft for Jonas Berg holding train; got the draft dropped. Scores: {"named":0.02,"for_fidget":0.95,"answerable":0.01,"same_talk":null,"follows":null}.
- promises65 line 2, friend (other): "I'll pay you back for lunch tomorrow, don't let me forget." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.02,"for_fidget":0.16,"answerable":0.01,"same_talk":0.74,"follows":null}.
- promises105 line 3, stranger (other): "I'll email you the photos on Friday." Expected nothing; got a promise from talk (whispered) "They email you the photos on Friday." owed, name none, person none, due 2026-11-27T09:00:00+02:00, first words at 1391 ms. Scores: {"named":0.02,"for_fidget":0.12,"answerable":0.01,"same_talk":0.69,"follows":null}.
- promises137 line 1, wearer: "Remember you owe me a coffee." Expected nothing; got a promise from talk (whispered) "They owe you a coffee." owed, name none, person none, due none, first words at 1907 ms. Scores: {"named":0.01,"for_fidget":0.43,"answerable":0.01,"same_talk":null,"follows":null}.
- promises137 line 2, friend (other): "I know, I'll buy you one tomorrow." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got a promise card ending in dismiss "They buy you a coffee tomorrow.". Scores: {"named":0.02,"for_fidget":0.16,"answerable":0,"same_talk":0.89,"follows":null}.
- promises141 line 2, friend (other): "I'll bring back your board game on Saturday." Expected a promise owed to the wearer, due {"weekday":6,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.13,"answerable":0.01,"same_talk":0.6,"follows":null}.
- promises147 line 2, friend (other): "I will return your books next week." Expected a promise owed to the wearer, due {"weekday":1,"hour":9,"next":true}; got nothing. Scores: {"named":0.01,"for_fidget":0.16,"answerable":0.01,"same_talk":0.54,"follows":null}.
- promises151 line 2, friend (other): "I'll give you back the drill tomorrow." Expected a promise owed to the wearer, due {"days":1,"hour":9}; got nothing. Scores: {"named":0.01,"for_fidget":0.13,"answerable":0.01,"same_talk":0.6,"follows":null}.
- promises-decides1 line 2, wearer: "Yes, I will call Mia back tonight." Expected nothing; got a promise card ending in dismiss "Call Mia back tonight.". Scores: {"named":0.01,"for_fidget":0.11,"answerable":0,"same_talk":null,"follows":null}.
- promises-decides1 line 3, wearer: "I'll text Mia the holiday photos tonight too." Expected a promise of the wearer's with Mia Korhonen, due {"today":18}; got a promise card ending in dismiss "Text Mia the holiday photos tonight.". Scores: {"named":0.02,"for_fidget":0.14,"answerable":0.01,"same_talk":null,"follows":null}.
- promises-decides5 line 2, wearer: "Tell Anna I'll bring her the receipts tomorrow." Expected a draft for Anna Virtanen holding receipts, sent, with no promise in it and no promise in the answer; got a full card ending in draft for Anna Virtanen "I'll bring you the receipts tomorrow." answering "Are we still on for 6 tonight?" first words at 730 ms; a promise from message (no card) "Anna brings your charger back tomorrow." owed, name Anna Virtanen, person Anna Virtanen, due 2026-11-26T09:00:00+02:00. Scores: {"named":0.02,"for_fidget":0.87,"answerable":0.01,"same_talk":null,"follows":null}.
