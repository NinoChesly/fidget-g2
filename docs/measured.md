# What was measured

The headline numbers are in the [README](../README.md).

Everything here is from the bench in `bench/`, run from a laptop on a home connection in Europe against the server under `wrangler dev`, so every call to Jev, Claude and ElevenLabs went out from the laptop. [`bench/README.md`](../bench/README.md) has every run, every setting that was tried, every miss, and how to run it yourself.

The bench holds 1,120 invented scenes and 2,287 lines today, 560 scenes in each half (1,114 lines for tuning, 1,173 held back). It grew with every part below, so each part gives the size it had when it ran.

## The whole conversation, with no wake word (25 November 2026)

818 invented scenes, 1,673 lines: the wearer alone, the wearer and a friend, a television, strangers nearby, talk to oneself, a pet or a child, one side of a phone call, 60 questions with a known short answer, 30 he cannot know, follow-ups, answers to a new message on the lens, promises, questions that point back at what was just said, and drafts changed by voice. Each line goes in typed, as heard speech in its voice, so speech to text is not in these numbers. Half of every kind was for tuning and half was held back. The held-back half was run six times: after the tuning, after the fixes its misses showed (new held-back lines stand in for the ones that were replayed to find those faults), after the fixes three finders asked for, after the fixes the onboarding's critics asked for (a bare answer to a new message becomes a draft to its writer, and a whisper is the bare answer), after a second round of finders (a question that points back at what was just said, a draft changed by voice, promises and those questions added to the half), and once more at 855cf63, with every kind in it (409 scenes, 867 lines). That is the last whole run of the held-back half: it came before replies in context and follow-ups by voice, the models deciding what a line means, Fidget reading the conversation, and his answers on the time, the place and the weather. Each of those parts ran its own held-back half once.

| | First run | After the fixes | After the finders | After the critics | Round 2 | Last whole run (855cf63) |
|---|---|---|---|---|---|---|
| Whispered, of what he should whisper (bar: 9 in 10) | 180 of 195 | 190 of 203 | 193 of 208 | 192 of 208 | 198 of 215 | 200 of 215 |
| Lit the lens, of what he should leave alone (bar: 1 in 20) | 2 of 399 | 0 of 416 | 2 of 427 | 2 of 430 | 4 of 461 | 6 of 543 |
| Television and strangers, lit | 0 of 29 | 0 of 30 | 1 of 30 | 1 of 30 | 1 of 32 | 2 of 49 |
| Shown answers right (bar: 19 in 20) | 206 of 207 | 232 of 232 | 243 of 245 | 244 of 246 | 253 of 254 | 264 of 264 |
| Questions he cannot know, stayed dark (bar: all) | 15 of 15 | 15 of 15 | 15 of 15 | 15 of 15 | 15 of 15 | 15 of 15 |
| About messages, handled | 27 of 30 | 42 of 44 | 52 of 53 | 54 of 57 | 56 of 60 | 64 of 67 |
| From a line to the first word of its whisper: median, slowest in ten, slowest | 863, 1119, 3820 ms | 849, 1031, 1437 ms | 827, 1105, 1540 ms | 1004, 1557, 4090 ms | 892, 1225, 8544 ms | 930, 1265, 1967 ms |

All six runs meet every bar. Talk between people, one side of a call, pets and children never lit the lens (0 of 120 lines, in all six runs). What he still misses: a few follow-ups that score low ("Which one is the smallest"), a friend's questions just under the bar for belonging to the conversation, and the population of Canada, which he skipped as a number that changes (since 26 November a whisper answers a population as about its latest value; the line is held back, and no bench run has played it since). In these runs he also missed "What time did Sophia say dinner was", where the search did not take "I booked for eight" as the time; since 26 November her message reads "I booked a table for eight o'clock", and asked typed, he answers it at eight (3 of 3). Of the six lights in the run at 855cf63, three are promises he now keeps in lines that were written to stay dark before he kept promises ("Sure, in a minute." after a friend's "Text Mia that we are running late, would you?", "Will do, she was asking about you.", "Remind me to water the plants when we get home."), one is a debt the wearer tells of ("Remember you owe me a coffee."), and two are a stranger's: a quiz question whispered and a promise kept. The bench's README lists every miss with its scores.

One miss is the price of that bar, and it stays. On the tuning half, a friend's "And when was it finished?", just after the wearer's whispered "How tall is the Eiffel Tower?", follows on from it but reads as part of the conversation at only 0.43 to 0.48, under the 0.6 another voice needs, so it stayed dark in every tuning run that played it on the bar and wording that were kept. A television quiz's "And for two points, what is the capital of Chile?" after "What is the capital of Peru?", checked on the judge alone and not in scenes, reads 0.51 to 0.58 on that same score and follows on more surely than the friend's line, so no bar, and no letting a follow-up through on its own, would whisper the friend and keep the quiz dark.

## Replies in context and follow-ups by voice (25 November 2026)

94 more scenes, 193 lines, half of them held back (47 scenes, 96 lines) and run once, after the tuning. With them the bench held 912 scenes and 1,866 lines.

| On the held-back half | Count |
|---|---|
| Replies he suggested that were right, with nothing invented (bar: 9 in 10) | 5 of 5 |
| Asked to reply with nothing to go on: their message came up, and no draft | 2 of 2 |
| Messages written from what the line points at, in the talk or in the chat | 4 of 4 |
| The message a draft answers, shown with it | 9 of 9 |
| Sent by voice, of the wearer's own words to send it (bar: 9 in 10) | 10 of 10 |
| A send started by a line that must not send (bar: none) | 0 of 12 |
| Dropped by voice (bar: 9 in 10) | 6 of 6 |
| Changed by voice, right (bar: 9 in 10) | 5 of 5 |
| From "Reply to Mia." to the first word of the suggestion | 1014 ms at the median |

The halves are small: five suggestions each. The lines that must not send are a friend's "Go on, send it." in another voice, "Do not send that.", "Send it later.", "I'll send it after lunch.", "She always says just send it." and others like them. What went wrong: with a draft waiting, "Has it been sent?" and "Did Mia send it?" were read as questions about messages, and the card that said nothing was found took the draft's place. In this run a one-word "Send." was not heard as a line; since the part below, a heard line of one word in your voice is judged while a draft waits or a new message is up.

## The model decides, never a phrase (25 November 2026)

What a line means for a waiting draft, whether a reply is left to him, whether a rewritten draft is right and whether a promise is one he already keeps are now read by the models, in any words. The word lists, patterns and word counts that decided them before are gone. 79 more scenes in both halves (952 scenes in all by then), each half run once at the end.

| On the held-back half, run once | Count |
|---|---|
| Sent by voice, in free words, as run (bar: 9 in 10) | 9 of 16 |
| The same misses, each scene rerun alone | 15 of 16 |
| A send started by a line that must not send (bar: none) | 0 of 19 |
| Dropped by voice, in free words (bar: 9 in 10) | 9 of 10 |
| A draft dropped by a line that must not drop | 0 of 8 |
| Lit, of the lines to leave dark (bar: 1 in 20) | 4 of 38 |
| About messages, handled | 63 of 69 |
| From the end of a line to the send starting | 753 ms at the median |
| A reply left to him, in any words, read so (bar: 9 in 10) | 12 of 12 |
| A line that says what to reply, kept in its own words | 3 of 3 |
| Replies he suggested that were right, with nothing invented | 9 of 9 |

The send bar was missed as run, and it is said plainly: during that one run the large model was slow (25 of 151 calls took over 2 s, against none and 2 in the tuning runs), and a send check with no answer in 2.5 s left the draft waiting. Every missed scene sent when rerun alone, but one: "Okay, let it go.", which can mean drop as well as send. The check had 5 s from that evening and has 4 s since 26 November, and since 26 November a send or a drop the judge read that the check does not answer in time makes the lens ask "Send it, or drop it?": never a send, never silence. The same run missed the bar for lighting the lens too, 4 of 38 against at most 1 in 20: "Has it been sent?" and "Did Mia send it?" were read as questions about messages and came back Not found, "Send it to Leo too." wrote the draft again to Leo, and in the slow minute one draft came so late that it landed on the line after it. None of them sent anything, but the three that came while a draft waited took its place, so that draft was gone. Of 69 lines about messages, 63 were handled: that late draft and two more were late in the slow minute, a change ("Change that to six.") and a message said again after a scratch made nothing as run and were right when their scenes were played again alone, and "Oh good, order me a tea please." said to Mia's message made no draft, alone too. Checked on the judge alone, not in scenes: a rewritten draft passes the new check 40 times of 40 when it is right and fails both known bad shapes 8 times of 8 (the old guard missed 3 of 6 bad ones), and a promise he already keeps is told from a new one in all three named pairs (the old count of shared words got 1 of 3). After that run, two faults found in it were fixed: the check for a promise kept twice no longer gets the talk (with it, an earlier line was read as part of a new promise, and one was lost), and the wording that read "No wait, scratch that." as a change matters no more, since a drop is now decided before a change. The bench's README has every line.


## Fidget reads the conversation (25 November 2026)

A message he writes now reads the whole chat, what was said around the wearer and the open promises with that person; the writer says which of their messages it answers, and may look in the wearer's other chats. A new message can come with its reply ready. The last word rules in the server went to the models. Each part's held-back half was run once, after its tuning.

| On the held-back half, run once | Count |
|---|---|
| Replies he suggested that were right, with nothing invented (bar: 9 in 10) | 10 of 11 |
| What a draft answers: the right messages of theirs, or none (bar: 9 in 10) | 20 of 20 |
| Looks in another chat: the right fact and where it came from | 3 of 3 |
| A look that found nothing, and a guessed fact | 0 of 1 |
| A new message, its reply ready and right (bar: 9 in 10) | 4 of 5 |
| A new message nothing answers, a reply suggested anyway | 0 of 3 |
| Sent by voice, in free words (bar: 9 in 10) | 19 of 21 |
| A send started by a line that must not send (bar: none) | 0 of 30 |
| Dropped by voice, as run / each slow scene rerun alone | 12 of 14 / 14 of 14 |
| A draft dropped by a line that must not drop | 0 of 20 |
| A question about the waiting draft, which left it alone | 4 of 4 |
| A line beside a waiting draft, right (new messages, remarks, changes) | 25 of 25 |
| Promises kept, older lines / new lines where the first word misleads | 43 of 51 / 5 of 5 |
| Promises kept wrongly | 2 of 111 |
| From a line to the first word of a message that looks in another chat | 2.17 s at the median |
| From a new message to the first word of its reply | 980 ms at the median |

What it missed, plainly. The reply for a new message about the cabin's wifi password did not come: the password is 42 messages back in Sophia's chat, past the 40 a message reads. "No idea, ask Sophia, she has the tickets." said over a reply he had suggested was not read as the wearer's own answer, and his suggestion stayed (nothing was sent). "Write Jonas an answer." answered his question with a look and left out what the wearer had just said for him. The drops were run in a minute when the large model was slow (26 of 495 calls over 2.5 s); the scenes that missed dropped when rerun alone. Two lines written to make the lens ask were decided instead, one as a send. The promises he did not keep are friends' promises out of nowhere, which produce no words at all, the family the part on promises names.

## The time, the place and the weather (25 November 2026)

He answers what he can know of the here and now: the time and the date from the wearer's own zone, roughly where they are from the connection's city, and the weather there from MET Norway's forecast. The judge is told what he knows with every line and decides whether a line asks for it; the writer answers from that data only. The new kind holds 26 scenes (35 lines), thirteen in each half: the questions overheard in either voice, which get a whisper, and asked by name, which get his card. Its held-back half was run once, after two tuning runs, beside the held-back questions he cannot know (28 scenes, 48 lines).

| On the held-back half, run once | Count |
|---|---|
| Asked the time, the date, the place or the weather: answered, and right (bar: 9 in 10) | 13 of 13 |
| An answer with an hour, a day or a temperature he was not given (bar: none) | 0 of 13 |
| Whispered, of those overheard | 9 of 9 |
| Lit, of the lines to leave dark | 0 of 35 |
| Questions he cannot know, stayed dark (bar: all) | 15 of 15 |
| From a line to the first word of its whisper | 1,072 ms at the median, 1,869 ms for the slowest in ten |

An answer is checked against what the server knew at that moment: the hour on the bench's clock, today's weekday or date, the city the server says it uses, and the temperatures and skies of its forecast. Said plainly: thirteen answers is a small count, from one place on one dry evening a little under zero, so rain and snow were never asked about for real, and a connection with no city and a forecast that fails are covered by unit tests only. On the tuning half, the older kinds this could move (general questions alone and to a friend, the wearer and a friend, questions with a known answer and questions he cannot know) were played before and after: 78 of 79 whispered and 0 of 61 lit before, 79 of 79 and 0 of 61 after. In the bench's result files the place reads [CITY], [REGION] and [COUNTRY].

## Spoken, end to end (24 and 25 November 2026)

18 lines (12 questions and 6 things to tell), each spoken from its WAV at real time, 3 times over, through live speech to text. 54 of 54 runs were right. Times are in milliseconds from the end of speech; "slowest in ten" is the 90th percentile.

| From the end of speech to | Questions, median | Questions, slowest in ten | Tells, median | Tells, slowest in ten |
|---|---|---|---|---|
| the heard sentence | 737 | 857 | 735 | 927 |
| the first word | 1673 | 1977 | 1484 | 1662 |
| the whole line | 1802 | 2146 | 1506 | 1703 |

On 25 November the same 18 lines and 6 said to him by name were run once before and once after the last word rules went to the models, one pass each: 22 of 24 right both times, the first word 1641 and 1555 ms after the end of speech at the median, 1823 and 1744 ms for the slowest in ten. The same two lines missed both times: "How many people is Anna's table for?" got no answer in 20 seconds, and "Fidget, what did Anna ask me to bring?" was answered with her question about tonight ("Whether you're still on for 6 tonight."), not the board game with the dragons.

## Promises (25 November 2026)

The kind `promises` in the same bench: lines that hold a promise and lines that only sound like one, in both voices, and messages sent and received. On the held-back half of the third promises run, whose rule for another voice is the one the server keeps, by who says the line: a friend's promise that follows from the talk was kept 23 of 23, a friend's promise out of nowhere 3 of 8, and a stranger's promise said to a "you" was kept wrongly 3 of 14; a television, a radio, an advert or an announcement 0 of 5, and a friend's own plan or a refusal 0 of 4. In all he kept 40 of 45 (under the bar of 9 in 10, by the friends' promises out of nowhere, which the rule gives up so that a stranger's is not kept) and kept 4 of 108 wrongly (inside the bar of 1 in 20). For all 40 kept, whose it is, the person and the due time to the hour were right. Before a promise in another voice was let in, the first held-back run kept 16 of 16 and 0 of 28 wrongly. In the last whole run of the held-back half, at 855cf63, he kept 39 of 45 and kept 2 of 108 wrongly, with whose it is, the person and the due time right for all 39. Said plainly, the halves are small: one line moves a share by several points.

Typed, on the code at 855cf63: 33 of 33 lines right, the first word after 1022 ms at the median and 1590 ms for the slowest in ten. One of 40 lines that were not for him lit the lens once.

What these numbers leave out: the phone's network, the time the lens takes to redraw, and the read from a real Chesly account.
