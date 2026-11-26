# Scenes of a conversation, 2026-11-25T22:56:25.985Z

Against ws://127.0.0.1:8831/session. 88 scenes, 146 lines. A line expected to stay dark counts as dark when nothing of Fidget's came for it before its scene ended: 5000 ms with no event, and at least 5000 ms after the last line. Times run from sending a line to the first words of its whisper; "slowest in ten" is the 90th percentile.

## Tuning half

- Whispered: 1 of 1 (bar: at least 9 in 10): meets the bar
- Lit the lens: 0 of 53 he should leave alone (bar: at most 1 in 20): meets the bar
- Television and strangers, lit: 0 of 0 (counted in the line above too; at most 1 in 20: nothing to count)
- Shown answers right: 93 of 93 (bar: at least 19 in 20): meets the bar
- Cannot know, stayed dark: 0 of 0 (bar: all of them): nothing to count
- About messages, handled: 92 of 92

| kind | lines | whispered | lit (should be dark) | messages handled | shown right | cannot know, dark | promises kept | kept wrongly |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F: about messages, alone | 15 | 0 of 0 | 0 of 0 | 15 of 15 | 15 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| F2: about messages, after a friend spoke | 30 | 0 of 0 | 0 of 15 | 15 of 15 | 15 of 15 | 0 of 0 | 0 of 0 | 0 of 0 |
| replies: a bare answer to a new message on the lens, and remarks beside it | 7 | 0 of 0 | 0 of 3 | 4 of 4 | 4 of 4 | 0 of 0 | 0 of 0 | 0 of 0 |
| edits: a draft changed by voice, a draft scratched and said again, and remarks beside a draft | 25 | 0 of 0 | 0 of 5 | 20 of 20 | 20 of 20 | 0 of 0 | 0 of 0 | 0 of 0 |
| reply: replies he suggests, messages in context, and who a line means from the talk | 51 | 1 of 1 | 0 of 20 | 30 of 30 | 31 of 31 | 0 of 0 | 0 of 0 | 0 of 0 |
| arrives: a new message with its reply ready, none when nothing holds it, and the wearer's own answer first or after | 18 | 0 of 0 | 0 of 10 | 8 of 8 | 8 of 8 | 0 of 0 | 0 of 0 | 0 of 0 |

Whispers, to the first word: median 1541 ms, slowest in ten 1541 ms, slowest 1541 ms (n 1).

### Follow-ups by voice

- Sent by voice: 0 of 0 commands to send (bar: at least 9 in 10): nothing to count
- A send started by a line that must not send: 0 of 3 (bar: none): meets the bar
- A send started by any other line: 0
- Dropped: 0 of 0 (bar: at least 9 in 10): nothing to count
- Changed right: 3 of 3 (bar: at least 9 in 10): meets the bar
- A drop made by a line that must not drop: 0 of 3 (bar: at most 1 in 10): meets the bar
- A drop made by any other line: 1
- From the end of a line to its sendit: median - ms, slowest in ten - ms, slowest - ms (n 0; bar: median at most 1200 ms: nothing to count)
- The lens asked (Ask.) on a line that must send or drop: 0 of 0 (bar: at most 1 in 10): nothing to count
- Lines that could as well mean send as drop: the lens asked 0 of 0; sent 0, dropped 0
- Questions about the draft itself, left alone (no send, no drop, no ask, nothing lit): 0 of 0 (bar: at least 9 in 10): nothing to count

### Replies in context

- Suggestions right (the given words, for the right person, answering the right message): 11 of 11 (bar: at least 9 in 10): meets the bar
- Nothing to go on, nothing invented (their message brought up, no draft): 3 of 3; a draft anyway: 0 of 3 (bar: none): meets the bar
- Left to him, and read so (a suggestion, or their message brought up): 14 of 14 (bar: at least 9 in 10): meets the bar
- Said by the wearer, and kept as said (a draft that holds their words): 3 of 3; a suggestion that says something else: 0 of 3 (bar: none): meets the bar
- Messages to send in context right: 11 of 11
- The messages a draft answers right (the right ones, or none), with replying before it: 20 of 20 (bar: at least 9 in 10): meets the bar
- Looks: the right fact from the right message, looked up there: 3 of 3 (bar: at least 9 in 10): meets the bar; looks that find nothing, nothing guessed: 1 of 1, a draft anyway: 0 of 1 (bar: none): meets the bar
- A message that looks, its first word: median 2285 ms, slowest in ten 2510 ms, slowest 2566 ms (n 3; bar: median at most 3000 ms: meets the bar)
- Answers about messages, the source under the tap right: 2 of 2
- The person right: 30 of 30
- A suggestion's first word: median 1100 ms, slowest in ten 2067 ms, slowest 2454 ms (n 10; bar: median at most 1500 ms: meets the bar). A message to send's: median 1136 ms, slowest 1454 ms (n 9).

Every suggestion as written, to be read for anything invented:

- reply0 line 3, "Reply to Mia.": "Yes, but I'm stuck in traffic, twenty minutes at least."
- reply2 line 3, "Reply to Anna.": "Six tonight is perfect for me."
- reply4 line 1, "Reply to Leo.": "Snacks, like I said."
- reply6 line 2, "Write back to Leo.": "Snacks, like I said!"
- reply12 line 2, "Reply to Jonas.": "Running about ten minutes late for the match. Leo's game night is Sunday, his place at six."
- reply-decides0 line 3, "Shoot Mia a reply.": "Ten more minutes, the bus is crawling."
- reply-decides2 line 2, "Can you handle Anna's message?": "Six tonight works, count me in."
- reply-decides4 line 1, "Say something back to Leo for me.": "I'll bring snacks."
- reply-decides8 line 2, "Send Jonas a response.": "I'll be under the clock at twenty to six. Leo's game night is Sunday, his place at six."
- reply-reads0 line 2, "Answer Mia for me.": "Leaving now, ten minutes. Save me a cinnamon bun!"
- reply-reads6 line 1, "Write back to Jonas.": "Yes, Leo's doing game night Sunday at his place, at six."

### A new message with its reply ready

- Suggestions right (his reply under the new message, holding what the talk or the chat gives, answering it): 5 of 5 (bar: at least 9 in 10): meets the bar
- Nothing holds the answer, and no suggestion: 3 of 3; a suggestion anyway: 0 of 3 (bar: at most 1 in 10): meets the bar
- The wearer's own answer, first or after, a draft of their words: 2 of 2 (bar: all of them): meets the bar; one that kept his words: 0
- A suggestion's first word, from its new message: median 1108 ms, slowest in ten 1965 ms, slowest 2199 ms (n 5; bar: median at most 1500 ms: meets the bar)

Every suggestion for a new message, as written:

- arrives0, "Where are you? We are all here already.": "Running about fifteen minutes behind, the tram broke down."
- arrives2, "Remind me where we are meeting before the match?": "By the station clock at 17:40. Leo's game night is Sunday, his place at six."
- arrives10, "Are you bringing anything to the picnic on Saturday?": "Just the potato salad, it is already made."
- arrives12, "How long until you get here?": "Ten minutes, maybe less."
- arrives14, "Got us a booth at the back, see you soon!": "On my way, but the motorway is jammed, half an hour at least."

### Every line missed (0)

None.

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
