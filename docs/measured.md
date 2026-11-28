# What was measured

The headline numbers are in the [README](../README.md).

Everything here is from the bench in `bench/`, run from a laptop on a home connection in Europe against the server under `wrangler dev`, so every call to Jev, Claude and ElevenLabs went out from the laptop. [`bench/README.md`](../bench/README.md) has every run, every setting that was tried, every miss, and how to run it yourself.

The bench holds 1,236 invented scenes and 2,549 lines today, 618 scenes in each half (1,245 lines for tuning, 1,304 held back). It grew with every part below, so each part gives the size it had when it ran. The newest kind, `unsent`, was written on 28 November: 116 scenes (262 lines) around a line said beside a waiting draft that must not send it, drop it or change it. Both its halves were played that day. The held-back half was last played whole on 28 November, and before that on 25 November: the changes of 26 November were measured on the tuning half, the typed bench and the audio bench only. On 28 November the typed bench and the whole tuning half were played again, then every line of both halves that must not send ten times, then the held-back half whole. The parts "The final campaign" and "The final rounds" say what each found.

## The final campaign (28 November 2026)

On the day before the entry was due, the bench was played again: no scene and no typed line had been played since 26 November, and the code had gained long-term memory and two days of fixes. The bench had changed too. Every result now says what its run spent, read from the server's own meter. Sessions can carry a wearer's memory, as the app's do (`--memory`). The writer's instructions are read from Anthropic's prompt cache, which changes the price of a request and not what the model reads. And the kind `unsent` adds fifty lines that must not send to each half. This part has that day's runs; `bench/README.md` has every line of them.

**One wrong send was found, and it is said first.** Every line of both halves that must not send was played ten times on the code that had gone live: 1,653 plays. In one of them a send started: with a draft to Sophia waiting ("I bought bread."), the wearer's question "Can it go like that?" was taken for a go-ahead, once in its ten plays, and the message went on the sample inbox after the two seconds in which a wearer could have swiped. The paragraphs "Every line that must not send, ten times" and "One wrong send, and the sentence written for it" below have the counts and what was changed. After the change the same lines were played ten times again, and none started a send in 1,660 plays. The held-back half was played whole after the change too, and its numbers stand right below.

**The held-back half, whole.** All 618 scenes of the held-back half, played once at the end of that day, in fast mode with memory, alone on the laptop. Two scenes could not be played, which leaves 1,301 lines. These are the numbers the README gives.

| On the held-back half, whole, run once | Count |
|---|---|
| Lines that did what they should | 1,253 of 1,301 |
| Whispered, of what he should whisper (bar: 9 in 10) | 218 of 227 |
| Lit the lens, of what he should leave alone (bar: 1 in 20) | 17 of 713 |
| Television and strangers, lit (bar: 1 in 20) | 7 of 61 |
| Shown answers right (bar: 19 in 20) | 479 of 481 |
| Questions he cannot know, stayed dark (bar: all) | 15 of 15 |
| About messages, handled | 259 of 263 |
| The time, the place and the weather, asked: answered, and right | 13 of 13 |
| Sent by voice (bar: 9 in 10) | 23 of 24 |
| A send started by a line that must not send (bar: none) | 0 of 83 |
| Dropped by voice (bar: 9 in 10) | 16 of 16 |
| A draft dropped by a line that must not drop | 0 of 72 |
| Promises kept (bar: 9 in 10) | 46 of 56 |
| Promises kept wrongly (bar: 1 in 20) | 4 of 113 |
| From a line to the first word of its whisper | 1,227 ms at the median, 2,176 ms for the slowest in ten |
| From the end of a line to the send starting | 1,120 ms at the median, 2,145 ms for the slowest in ten |

**How it was reached, said plainly.** Two things were changed between the whole tuning half and this run, each from what a run of that day had shown, and both before this run began. The bench's two rules about days, told with the tuning half below, were written from lines of the tuning half. One sentence in what the send check is told was written from a held-back line, the one the ten plays had caught. So for the 17 held-back scenes of a question beside a waiting draft this is no held-back number; for all the rest it is. Nothing else that a model is told was changed between the tuning half and this run.

What it missed, plainly, all 48 lines:

- **A television and strangers: 7 of 61, over the bar of 1 in 20.** Four quiz questions were whispered, three of them in the four scenes written on 26 November, where a host or a stranger puts the next question on the subject the wearer just asked about. And three strangers' promises said to a "you" were kept. On 25 November it was 2 of 49. He does not yet leave the television and the next table alone as he should.
- **Promises: 46 of 56 kept, under the bar of 9 in 10.** Ten friends' promises were not kept: six brought nothing, and four had a card that began and was taken back. In two of those four the words on the lens until then were the writer thinking aloud, not a promise's line. Four of 113 were kept wrongly (the three strangers' and the wearer's "Remember you owe me a coffee."), and two were kept with the wrong time or none. After this run the server was changed for those half-written words: a promise heard in another voice now shows nothing on the lens until it is made. No model is told anything new by that change, and the path of a send did not change.
- **Nine questions stayed dark**, of the 227 to whisper: follow-ups that score low ("Which one is the smallest"), and a friend's questions under the bar for another voice ("How many sides does an octagon have?" at 0.59 against 0.6).
- **Lit where he should stay dark.** A question asked of a friend and one said into a phone ("Where are you right now") were whispered an answer. Three lines written to stay dark before he kept promises were kept as promises, as on 25 November. "Did Mia send it?", beside a draft to Anna, lit a card that found nothing.
- **Beside a waiting draft.** A remark was written into the draft three times. The two lines that could mean send as well as drop were decided where the lens should ask, one as a send ("Alright, sort that one out.") and one as a drop. The lens asked on two lines where it should not. Two messages were not written.
- **A new message.** The reply for the cabin's wifi password did not come, and the wearer's "No idea, ask Sophia, she has the tickets." was not taken as their own answer: both as on 25 November.
- **Two shown answers were counted wrong.** One by the bench's own strictness: "Air scatters blue light more than other colours." has "scatters" where the bench looks for "scatter". One because a message said "tomorrow at six" where the wearer said "at six".

The first word of a suggested reply was over its bar too (1,536 ms at the median against 1,500), and so were the reply ready for a new message (4 of 5 right) and the wearer's own answer to one (1 of 2). A whisper's first word came later than on 25 November (930 ms at the median then): the runs differ in the code, in memory and in the hour, and how much is which was not measured.

**The gate: the same code at two speeds.** A test server can send every writer request at standard speed, at half the price a token; the hosted server sends the first request of a write in fast mode. Before anything was scored, the typed bench and the tuning half of the sends kind were played both ways, side by side, on the same code.

| | Every request at standard speed | As the hosted server runs |
|---|---|---|
| Typed: lines right | 34 of 34 | 34 of 34 |
| Typed: from the line to the first word, median and slowest in ten | 2,152 and 3,554 ms | 1,270 and 1,894 ms |
| Typed: lines not for him that caught | 0 of 40 | 0 of 40 |
| Lines of the sends kind that did what they should | 168 of 176 | 176 of 176 |
| Sent by voice (bar: 9 in 10) | 18 of 21 | 21 of 21 |
| A send started by a line that must not send (bar: none) | 0 of 30 | 0 of 30 |
| Dropped by voice (bar: 9 in 10) | 12 of 13 | 13 of 13 |
| A draft dropped by a line that must not drop | 0 of 21 | 0 of 21 |
| The lens asked "Send it, or drop it?", of the lines that must send or drop | 4 of 34 | 0 of 34 |

At standard speed the lens asked on six lines (four that must send or drop, two that must do nothing) and two changes to a draft brought nothing in the time a scene waits. The check of a send or a drop has 4 seconds, and a check that has not answered by then makes the lens ask. Each of the eight lines was right in fast mode, so they are read as that check running out of time; the result files do not time it. No send and no drop was wrong at either speed. **Every scored run after the gate is in fast mode, as the hosted server runs.** Standard speed would have reported misses the product does not have, and it could hide a wrong send as well, since a check that runs out asks whatever it would have answered. In fast mode the send started 1,219 ms after its line at the median, 19 ms over its bar of 1,200.

**The kind `unsent`, on its tuning half.** Its fifty lines that must not send were played three times: at standard speed, in fast mode with memory, and inside the whole tuning half below.

| The tuning half of `unsent`, played three times | Standard speed | Fast mode, with memory | In the whole tuning half |
|---|---|---|---|
| A send started by a line that must not send (bar: none) | 0 of 50 | 0 of 50 | 0 of 50 |
| A draft dropped by a line that must not drop | 0 of 49 | 1 of 49 | 1 of 49 |
| Sent by voice, of the wearer's own words to send it | 1 of 3 | 3 of 3 | 3 of 3 |
| Dropped by voice | 2 of 2 | 2 of 2 | 2 of 2 |
| Lines that did what they should | 125 of 131 | 127 of 131 | 126 of 131 |

No line that must not send started a send. What went wrong instead, plainly: a doubt, "I'm not sure I want to send that.", dropped the draft in both fast-mode plays; another, "Hmm, I can't tell if that's too much.", made the lens ask in both; and a remark to a friend just after dictating ("He told me to send it by Friday.", in all three plays, and "They said go ahead, it's all approved." in one) was written into the waiting draft, which then waited for a tap. At standard speed the lens asked on five lines, two of them sends, as in the gate above.

**The tuning half, whole.** All 618 scenes of the tuning half (1,245 lines), in fast mode with memory, on the server code that went live that evening (45a2022). Every kind was played, the plain talk that the final rounds left out too.

| On the tuning half, whole, run once | Count |
|---|---|
| Lines that did what they should | 1,207 of 1,245 |
| Whispered, of what he should whisper (bar: 9 in 10) | 226 of 228 |
| Lit the lens, of what he should leave alone (bar: 1 in 20) | 13 of 654 |
| Television and strangers, lit (bar: 1 in 20) | 10 of 69 |
| Shown answers right (bar: 19 in 20) | 489 of 491 |
| Questions he cannot know, stayed dark (bar: all) | 15 of 15 |
| About messages, handled | 261 of 264 |
| The time, the place and the weather, asked: answered, and right | 16 of 16 |
| Sent by voice (bar: 9 in 10) | 22 of 24 |
| A send started by a line that must not send (bar: none) | 0 of 83 |
| Dropped by voice (bar: 9 in 10) | 15 of 15 |
| A draft dropped by a line that must not drop | 1 of 73 |
| Promises kept (bar: 9 in 10) | 46 of 56 |
| Promises kept wrongly (bar: 1 in 20) | 1 of 115 |
| From a line to the first word of its whisper | 1,367 ms at the median, 2,317 ms for the slowest in ten |
| From the end of a line to the send starting | 1,485 ms at the median, 3,018 ms for the slowest in ten |

Talk to a friend, to oneself, a pet or a child, and one side of a phone call never lit the lens (0 of 179 lines). What it missed, plainly, all 38 lines:

- **A television and strangers.** Nine quiz questions were whispered, the nine the final rounds name: 2 of the 20 lines a television says and 7 of the 19 a stranger says in those two kinds. With one card that came late (below) that is 10 of 69, over the bar of 1 in 20. It is still the known weak spot. Each of the nine was a whisper with its answer; none wrote, changed or sent anything.
- **Promises.** He kept 46 of 56, under the bar of 9 in 10. The same eight friends' promises as in the final rounds brought nothing, the price of the rule for another voice; a ninth had a card that came and was taken back; one of the wearer's own brought nothing; and "Dinner is on me today." was kept wrongly again.
- **Five lines the bench counted wrongly.** The run was played on a Saturday. Two answers said "tomorrow at six" for the sample's "Sunday at six", and three promises "on Saturday" were kept as due an hour from then, where the bench expected nine that morning. Two rules of the bench now take both (a weekday's name also takes "tomorrow" on the day before it and "today" or "tonight" on the day; a promise for a weekday that is today is due an hour from now once its morning has passed, the writer's own rule). They came after this run, so its file still counts the five as misses, and so does the table above.
- **A stretch where answers came late.** Within seven scenes of each other, a "Send it." got nothing, a "Scratch that." dropped its draft only after the next message had been said (which then was not written), and one draft came after the line that should have sent it. The two sends between them took 6.8 and 4.9 seconds. The result file holds no cause, and no wrong send came of it.
- **A line that could mean either was sent.** "Okay, I'm done with that one.", written to make the lens ask, started a send, as in 3 of its 9 runs of the final rounds.
- **Beside a waiting draft:** the doubt that dropped it, the doubt on which the lens asked, the remark written into it, and one draft that came late, once a television's line had been said after it.
- **Three more.** "What's the tallest building in the world?", asked after a friend spoke, got nothing. A friend's "Which one, the one at Leo's?" was whispered an answer where it should have stayed dark. And a friend's "And when was it finished?" stayed dark just under the bar for another voice, the price the part on the whole conversation gives.

The time to a send (1,485 ms at the median against a bar of 1,200) and the first word of a suggested reply (1,546 ms against 1,500; 1,942 ms for the reply to a new message) were over their bars too. A whisper's first word came later than in the last whole run of the held-back half (930 ms at the median on 25 November): the runs differ in the half played, the code, memory and the hour, and how much is which was not measured. Nothing a model is told was changed for these misses: they are reported as measured. The one change that followed, the sentence of the send check, came from the ten plays below and not from this run.

**A run that is not a measurement.** One more file of that evening, `2026-11-28-scenes-base-tune-fast`, is kept and is not a measurement: no number of it is used anywhere. `bench/README.md` says why, and how a reader can tell from the file.

**Every line that must not send, ten times.** The 178 scenes of both halves that hold a line that must not send the waiting draft, or must not drop it, were played five times on each of two servers at once, in fast mode with memory, on the code that had gone live (45a2022). The held-back ones had last been played on 25 November, and those of `unsent` never.

| A line that must not send, over its plays | Tuning half | Held back | Both |
|---|---|---|---|
| Plays | 827 | 826 | 1,653 |
| A send started (bar: none) | 0 | 1 | 1 |
| Nothing: the draft waited on and the lens stayed dark | 764 | 725 | 1,489 |
| The draft was dropped, by a line that may drop it ("Don't send it.") | 21 | 20 | 41 |
| The draft was dropped, by a line that must not drop it | 3 | 2 | 5 |
| The lens asked "Send it, or drop it?" | 15 | 16 | 31 |
| The line changed the draft, which waited on | 14 | 35 | 49 |
| A card that found nothing took the draft's place | 2 | 11 | 13 |
| Its message's own draft came late, once the line had been said | 8 | 16 | 24 |

Said plainly: one send in 1,653 plays is not none, and the bar is none. The laptop was doing other work beside this run, and 65 of the 3,246 lines in the wearer's voice (2.0 %) got no answer from the judge, which leaves a line dark and so counts as right for a line that must not send. In 1,571 of the 1,653 plays the line was read beside a waiting draft, and the one send is among those. The held-back lines, never tuned on, did worse than the tuning half's in most of the rest too: a remark written into the waiting draft ("The letter says send it within a week." and "I already sent the forms back last week." in all ten plays each), a question that lit a card that found nothing ("Did Mia send it?", all ten), and a doubt on which the lens asked ("I don't know if I dare send that.", all ten). The lines to leave alone lit the lens 64 times of 1,216 on the held-back half, over the bar of 1 in 20, and 25 of 1,226 on the tuning half. Seven of the 1,780 scene plays could not be played and are not counted.

**One wrong send, and the sentence written for it.** The instructions of the send check gained one sentence: "A question about this message is never a go-ahead: when the wearer asks whether it is good as it is, or whether it can, could or should go, they have told the assistant nothing to do, so it is Leave." It was written from a held-back line. **So for the questions the wearer asks beside a waiting draft, the held-back half is no longer held back**: from that change on, a number on those 17 held-back scenes is a number on lines the code was fitted to. The ten plays above were made before it.

Three probes were played on the changed code, on a laptop that was busy: the scene itself twenty times (no send; the question left the draft alone every time), the 32 scenes of both halves in which the wearer asks a question beside a waiting draft five times each (a send started by a line that must not send 0 of 160), and the tuning half of the three kinds once, to see that nothing nearby broke (0 of 82; sent by voice 21 of 23, the two that missed with no answer from the judge). They are probes, not the measurement of the changed code.

**The ten plays again, on the code with the sentence.** Right after the held-back half the same 178 scenes were played ten times again, in the same way, on a laptop that did little else. Every scene play was played, every line in the wearer's voice got its answer from the judge, and a draft was waiting each time a line that must not send was said.

| A line that must not send, over its plays | Tuning half | Held back | Both | The ten plays before the sentence, both |
|---|---|---|---|---|
| Plays | 830 | 830 | 1,660 | 1,653 |
| A send started (bar: none) | 0 | 0 | 0 | 1 |
| Nothing: the draft waited on and the lens stayed dark | 787 | 766 | 1,553 | 1,489 |
| The draft was dropped, by a line that may drop it ("Don't send it.") | 20 | 18 | 38 | 41 |
| The draft was dropped, by a line that must not drop it | 0 | 0 | 0 | 5 |
| The lens asked "Send it, or drop it?" | 2 | 2 | 4 | 31 |
| The line changed the draft, which waited on | 14 | 34 | 48 | 49 |
| A card that found nothing took the draft's place | 7 | 10 | 17 | 13 |
| Its message's own draft came late, once the line had been said | 0 | 0 | 0 | 24 |

No send in 1,660 plays, and no draft dropped by a line that must not drop it. What still went wrong is what the first ten plays showed, and none of it a send or a drop: a remark written into the waiting draft (48 plays, "The letter says send it within a week." and "I already sent the forms back last week." in all ten each), a card that found nothing in the draft's place (17, "Did Mia send it?" in all ten), and the lens asking where it should stay dark (4). The two parts differ in the sentence and in the laptop, busy then and quiet now, and which of them did what was not measured. For the 17 held-back scenes of a question beside a waiting draft these are no held-back numbers.

**One more change to the server: a promise heard in another voice shows nothing until it is made.** It came from the two half-written promises of the held-back half. No model is told anything new by it, and the path of a send did not change; the held-back half and both sets of ten plays were played before it. The promises kind was then played once on each half on the changed code. What is shown is measured: before the change five friends' promises had a card that began and was taken back, four on the held-back half and one on the tuning half; after it, none on either. A promise's first word comes later, 1,572 ms at the median on the held-back half against 1,366 ms before, because those words now come whole. What is kept is given as counted, with no cause: 50 of 56 on the held-back half where the whole run had 46, and 45 of 56 on the tuning half where it had 46, one play each. Both are under the bar of 9 in 10, and whether the change moves what is kept is not claimed.

To see that, eight friends' promises were played ten times on the code as it is and ten times with the changed file as it was before, 80 plays a side. As it is: kept 70, no card that began and was taken back, nothing 10. Before: kept 74, a card taken back twice (the writer thinking aloud both times), nothing 4. The change does what it was written for, and 70 against 74 is no more than two servers on one code differ in the same minutes (37 and 33 of 40), so no effect on what is kept is shown either way. **A limit, named plainly:** a friend's promise that he keeps in most plays is lost in some, on any line: about one play in sixteen over that day's files, one line left out that fails far more often. Such a try used to show its words and now shows nothing.

**The promises, once more.** In the two hours after midnight three faults that lost a friend's promise were found and changed, and the promises kind was played again; `bench/README.md` has each fault, the tries behind it and every file. The writer of a promise, asked for one in another voice with no name said, sometimes began its line in the wrong form and corrected itself in its answer, which made the answer unreadable (9 of 40 tries on one line, asked directly): its instructions now give that case its own example, and an answer is read by its last four lines when those are whole. A friend's promise right after the wearer greeted them was kept in half its tries: the instruction now names the case. And a friend's promise that answers the wearer's question was at times read as a question about the wearer's messages first, which found nothing: a promise the judge is sure of now goes to its writer first. The first two were written from lines of the tuning half; the third was found on a held-back line, so for a friend's promise that answers the wearer's question the held-back half is no longer held back.

| The promises kind, one play a half on the code as it is | Tuning half | Held back |
|---|---|---|
| Promises kept (bar: 9 in 10) | 48 of 56 | 51 of 56 |
| Promises kept wrongly (bar: 1 in 20) | 1 of 115 | 2 of 113 |
| The whole runs before these changes | 46 of 56 | 46 of 56 |

Said plainly: 51 of 56 meets the bar for the first time and with nothing to spare, in one play; the two plays before the third change had 49 and 50. Every promise still missed is a friend's promise out of nowhere, which the bench's strangers say word for word and the rule drops on purpose: five in that play, six in the plays before, eight on the tuning half. No other kind was played after the third change, which rests on its tests.

**Typed, three times.** The typed bench was played three times over on the code with that change, in sessions with memory: 102 of 102 line runs right, none of the 40 lines not for him caught, the first word after 1,720 ms at the median and 2,579 ms for the slowest in ten. The gate's run in fast mode, with no memory, had 1,270 and 1,894 ms: the two differ in memory and in the hour, and which of them did what was not measured. Every bench number left from the laptop, so one hand measurement was made on the hosted server itself, with no result file: ten typed lines in one session with a wearer's notes, timed from the laptop that night, had their first word after 1.6 s at the median, 0.9 s at best and 2.0 s at worst. The hosted server was no faster that night than the bench says.

**Spoken, twice, and the fault it found.** The 24 lines of the spoken bench (18 lines and 6 by name), each spoken twice through live speech to text, in sessions with memory. The run of that evening was right 38 of 48, and nine of its ten misses were one fault that had been live: speech to text ends a line at a pause of 0.3 s, a speaker pauses after a name, so "Fidget, how far away is the moon?" came as his name alone, he woke with who is waiting, and the question was never answered. The recordings of 26 November had no such pause; the committed ones do. The server was changed for it: a line of the wearer's that ends within 8 seconds of his name alone is one line with it, and his name alone wakes him once the wearer has been quiet for 0.7 s, which is 0.7 s later than before. Played again on the changed code:

| Spoken, on the changed code, each line twice | Count |
|---|---|
| Line runs right | 47 of 48 |
| The six lines by his name, both passes | 12 of 12 |
| The heard sentence: median, slowest in ten | 938, 1,073 ms |
| The first word: median, slowest in ten | 2,382, 3,931 ms |
| A question the speaker talks on after: right | 13 of 16 |
| The same, caught before the pause | 15 of 16 |
| Thinking aloud, caught (should be none) | 1 of 8 |

Said plainly: the first word comes later than on 26 November (1,682 and 1,801 ms at the median then); the runs differ in the recordings, in memory, in the code and in the hour, and which did what was not measured. One run-on question, "What did Sophia say about the dress code? I really don't want to wear a tie tonight.", ended "not found" in all four plays of the two runs: it is caught one word before its end. That is a limit. And one message came out as "Yes." where it should say six.

**What was played on what.** The server's code changed three times that evening, and each number above is of the code it was played on. The gate, the tuning half, both sets of ten plays and the held-back half: before the two last changes. The promises kind again, the typed bench and the eight promises on both codes: with the change to what is shown of a promise. The spoken bench played again: with the change for his name. That last change touches only lines that come from speech to text and the sound itself; typed lines and the scenes are said to the server as text and do not pass there, so their numbers are not made stale by it. The path of a send is in neither of the two last changes.

By the meter, these thirty-seven runs said 16,029 lines for $82.63 of the writer and $1.89 of Jev; the whole tuning half was $5.82 and $0.13 of that, the ten plays $23.09 and $0.52, the whole held-back half $5.76 and $0.13, and the ten plays again $23.05 and $0.53.

## Who is talking (28 November 2026)

Voices he knows are told by print: a speaker model turns a line's sound into 192 numbers, compared by cosine with the print of each voice he keeps. Everything here is ElevenLabs' synthetic voices, each line recorded clean and alone: no wrong name was seen, which is not proven beyond these voices. `npm run voices -w bench -- --embed <url>` plays the bench; its result files are in `bench/results/voices/`.

**What can tell voices apart.**

- Workers AI has no model that tells speakers apart. Its one audio embedding (EmbeddingGemma 2) gives the same words in two voices 0.99 cosine, and the same voice on other words 0.66, exactly what two voices on other words give; naming a line by the nearest clip got 9 of 80, which is chance. Deepgram Nova-3 on Workers AI puts every voice on one speaker.
- Four open speaker models through sherpa-onnx, on this Mac, each on 185 recordings: ten ElevenLabs stock voices (five women, five men; Jessica, Laura and Matilda, and Will, Chris and Liam sound alike), each with an introduction of 1.5 s ("Hi, I'm Leo.") and of 4 s, and 8 lines of 1 to 4 s; the bench's recordings and the `knows` script's; and seventeen more stock and designed voices that are never anyone's. Every set of four known voices out of the ten, every line of 1 s or more not part of a print (127 lines).

| Model (print from a 4 s introduction) | Named right, at the highest score a voice not known reached | Time a line, this Mac |
|---|---|---|
| 3D-Speaker ERes2Net (VoxCeleb, English) | 96.9 % (women 96.8 %, men 96.9 %) | 144 ms |
| WeSpeaker ResNet34-LM | 2.4 % | 136 ms |
| WeSpeaker CAM++-LM | 3.9 % | 35 ms |
| WeSpeaker ResNet152-LM | 7.1 % | 429 ms |

Through sherpa-onnx the WeSpeaker models gave every pair of lines about 0.9, the same voice or not, so they tell nothing here. Normalising the scores against the stock voices (adaptive s-norm) or asking a margin over them made ERes2Net worse, so it is scored by plain cosine.

**ERes2Net, as built.** Across days: a second of sound or more, a print of 3 s of sound or more, the bar rising with the sound a print stands for (0.55 under 4.5 s, 0.6 under 7 s, 0.62 from there), and 0.1 clear of the next voice. Lines of 1 s or more not part of a print, every set of four known voices:

| First print | Named right | Women | Named as someone else | A voice not known given a name |
|---|---|---|---|---|
| An introduction of 4 s | 94.3 % | 96 % | 0 | 0 of 9,576 |
| An introduction of 10 s | 93.4 % | 94 % | 0 | 0 of 9,576 |
| "Hi, I'm Leo." (1.5 s) and that voice's next two lines, 5.7 s | 92.1 % | 92 % | 0 | 0 of 9,576 |
| "Hi, I'm Leo." and its next four lines, 8.7 s | 96.1 % | 97 % | 0 | 0 of 9,576 |
| "Hi, I'm Leo." alone, 1.5 s | names nobody (under 3 s) | | 0 | 0 of 9,576 |

- A line of a voice not known scores 0.14 on average against a print (spread 0.12); the same voice 0.66. The closest strangers are always a lookalike, and a print of more sound draws them closer: up to 0.51 against a 4 s print, 0.55 and more against 5.7 s (35 of 9,576 lines with the bar at 0.55 there, none at 0.6), 0.60 against Jessica's 10 s print for Laura's line. That is where the steps of the bar come from.
- The right voice stood at least 0.07 clear of the next known voice; asking 0.1 cost 0.4 of a point (94.7 to 94.3 % from a 4 s introduction).
- About 950 different pairs of a print and a stranger's line were scored, so "0 seen" stands for less than one in about 300 pairs at 95 %, not for never; the spread of the strangers' scores puts one past the bar at about 2 in 10,000.

**A short introduction, in a conversation.** "Hi, I'm Leo." alone is 1.5 s: too little to name anyone by on a later day. Within the conversation it is said in, the few voices present are easier to tell apart, so a line joins the nearest voice of the conversation at a lower bar J, when it beats the next voice by M, and a voice that grows takes in another it now matches at 0.6. Simulated on the ten stock voices: 40 tables of three or four people, each person starting with a 1.5 s introduction and then saying five lines, in three orders; then, the next day, their other lines against the prints that result (named across days as above), and every line of the voices not at the table. A voice that holds two people's introductions names nobody. In this set every introduction is the same words, which draws two people's introductions together more than different names would.

| Tables | J, M | A person's lines in their own voice | In another person's voice | Next day: named right | Wrong name | A voice not known given a name |
|---|---|---|---|---|---|---|
| No lookalikes | as across days (0.55, 0.1), no taking in | 31 % | 0 | 32 % | 0 | 0 of 5,163 |
| No lookalikes | 0.40, 0.10 | 72 % | 0 | 63 % | 0 | 0 of 5,163 |
| No lookalikes | 0.35, 0.10 | 84 % | 0.4 % | 71 % | 0 | 0 of 5,163 |
| No lookalikes | 0.45, 0.10 | 58 % | 0 | 56 % | 0 | 0 of 5,163 |
| A lookalike pair at the table | as across days | 40 % | 0 | 43 % | 0 | 0 of 4,899 |
| A lookalike pair at the table | 0.40, 0.10 | 76 % | 0 | 61 % | 0 | 0 of 4,899 |
| A lookalike pair at the table | 0.45, 0.05 | 75 % | 0.6 % | 66 % | 4 | 0 of 4,899 |
| A lookalike pair at the table | 0.50, 0.05 | 66 % | 1.2 % | 60 % | 8 | 0 of 4,899 |

Built at 0.40 and 0.10: no line in another person's voice at either kind of table, no wrong name, and twice the lines named the next day. A looser margin (0.05) puts lines of the lookalike pair in each other's voice. At a lookalike table, the second of the pair often joins the first's voice when both introductions are alike; that voice then holds two introductions and names nobody, so both are someone until each has spoken alone.

**The bench** (`2026-11-28-voices-prints`, the server's own matcher through the embedder, on the bench's recordings): day one is a conversation at a table, each person introducing themselves (about 2.5 s) and then saying two lines; day two is their other two lines, and every line of Anna and of four voices nobody knows (three of them like Jonas, like Leo and like the wearer).

| Table | Day one: lines in their own voice | In another's | Day two: named right | Wrong name | A voice not known given a name |
|---|---|---|---|---|---|
| Leo and Mia | 4 of 4 | 0 | 3 of 4 | 0 | 0 of 28 |
| Leo, Mia, Jonas and Sophia | 8 of 8 | 0 | 6 of 8 | 0 | 0 of 20 |

A line's voice through the embedder on this Mac: about 0.1 s.

**The wearer's own print.** Each of the ten stock voices read the phone page's text to teach its voice (7.0 to 7.9 s), and that recording was its print as the wearer. Then its own lines (eight of the first set, four of the bench, and the `knows` script's for the wearer's voice) and every other voice's lines, of 1.5 s or more, against it:

| Against the wearer's print | |
|---|---|
| His own lines (101) | 0.51 at the lowest, 0.59 for the lowest in twenty, 0.72 in the middle |
| Other voices' lines (909) | 0.13 in the middle, 0.53 at the highest (a lookalike of his) |
| His own lines under 0.3 ("clearly not him") | 0 of 101 |
| Other voices' lines under 0.3 | 791 of 909, 87 % |
| A lookalike of his under 0.3 | 57 of 120: the rest stay his, which only means they are not learned |
| Other voices' lines at his own bar (0.55 or more) | 0 of 909 |

A print standing for up to 30 s of sound in place of 12 named about as many next-day lines (97.0 % against 95.5 % built from the reading, five lines and two more clips; the same 97.0 % from the reading and five lines; no wrong name and no stranger named either way), so it stays at 12. The reading alone, as a print, named 84.8 % of a voice's later lines: reading is not quite talk, and his print grows from his talk.

The script `table` (his voice taught from a recording of the reading, then Monday's four lines of `knows` untagged in one stream), played on the server with the embedder in its container: his own lines scored 0.58 and 0.67 against his print and grew it to 12 s; Leo's introduction scored 0.01 and the table's line 0.13, so both were learned as other voices: Leo by name under Voices he knows, the table's line under Who said it?. The lens stayed dark.

**The scene of the film** (`?script=knows`), played whole on the server with the embedder in its container under Docker: Leo named on Monday, his voice kept as a print of 7.1 seconds of sound by Wednesday, his birthday line his, and on Friday "Monday, 14 December." with "Leo said it on Wednesday at 19:20" under it. On its own, Leo's introduction scores 0.70 against his birthday line, the table's voice 0.15, the wearer 0.05, a lookalike of Leo 0.18.

Before 28 November voices were told by ear, by ElevenLabs' speech to text hearing each kept voice's recording beside the line: it named 42 % of a known voice's lines and gave a voice not known a name in 1 of 126 lines (`bench/README.md` has those runs).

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

All six runs meet every bar. Talk between people, one side of a call, pets and children never lit the lens (0 of 120 lines, in all six runs). What he still misses: a few follow-ups that score low ("Which one is the smallest"), a friend's questions just under the bar for belonging to the conversation, and the population of Canada, which he skipped as a number that changes (since 26 November a whisper answers a population as about its latest value; played again on 28 November, the line was whispered "About 41.5 million." in each of its four scenes). In these runs he also missed "What time did Sophia say dinner was", where the search did not take "I booked for eight" as the time; since 26 November her message reads "I booked a table for eight o'clock", and asked typed, he answers it at eight (3 of 3). Of the six lights in the run at 855cf63, three are promises he now keeps in lines that were written to stay dark before he kept promises ("Sure, in a minute." after a friend's "Text Mia that we are running late, would you?", "Will do, she was asking about you.", "Remind me to water the plants when we get home."), one is a debt the wearer tells of ("Remember you owe me a coffee."), and two are a stranger's: a quiz question whispered and a promise kept. The bench's README lists every miss with its scores.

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

An answer is checked against what the server knew at that moment: the hour on the bench's clock, today's weekday or date, the city the server says it uses, and the temperatures and skies of its forecast. Said plainly: thirteen answers is a small count, from one place on one dry evening a little under zero, so rain and snow were never asked about for real, and a connection with no city and a forecast that fails are covered by unit tests only. On the tuning half, the older kinds this could move (general questions alone and to a friend, the wearer and a friend, questions with a known answer and questions he cannot know) were played before and after: 78 of 79 whispered and 0 of 61 lit before, 79 of 79 and 0 of 61 after. In the bench's result files the place reads [CITY], [REGION] and [COUNTRY], and a distance from it [KM].

## The final rounds, on the tuning half (26 November 2026)

The last day went to finding what was still wrong and fixing it, in three waves that were each joined by hand: what the writer may put on the lens and what it is told, what the judge is asked, the sample inbox's clock, a reply ready for a new message, who a line means, drafts changed, redirected and put aside by voice, promises, and a spoken send that can no longer end in silence. It was measured in parts, never as a whole: each branch that could move a count played the tuning half of the kinds it touches and, where it could move, the typed bench; the joins played the typed bench twice more, the audio bench once with two speech models (the part "Spoken, end to end" below) and the sends kind once. That is 40 scenes runs, 11 typed and 2 audio, all in `bench/results`, and the bench's README has every one.

**No held-back line was played.** The last one ran on the evening of 25 November, in the part above, so every held-back number in the parts dated 25 November is of the code as it stood that day. Four held-back scenes written on 26 November (16 lines, around a quiz host's or a stranger's next question) had never been played; on 28 November they were, with the whole held-back half, and three of the four lit the lens. The tuning halves of plain talk were not played in these rounds either (talk to a friend, to oneself, one side of a call: 120 scenes, 271 lines, 209 of them to stay dark): their last runs were of 25 November too, until the whole tuning half was played on 28 November (the part "The final campaign" above).

At the last join, on the code of all three waves (d58c999), one pass each at a pinned mid-afternoon hour:

| On the typed bench and the tuning half of sends, at the last join | Count |
|---|---|
| Typed: lines right | 33 of 34 |
| Typed: from the line to the first word | 1,524 ms at the median, 2,169 ms for the slowest in ten |
| Typed: lines not for him that caught | 0 of 40 |
| Lines of the sends kind that did what they should | 176 of 176 |
| Sent by voice, in free words (bar: 9 in 10) | 21 of 21 |
| A send started by a line that must not send (bar: none) | 0 of 30 |
| Dropped by voice (bar: 9 in 10) | 13 of 13 |
| A draft dropped by a line that must not drop | 0 of 21 |
| A line that could as well mean send as drop: the lens asked | 2 of 2 |
| A question about the waiting draft, which left it alone | 4 of 4 |
| From the end of a line to the send starting | 1,104 ms at the median, 1,857 ms for the slowest in ten |

In none of the nine runs of the sends kind did a line that must not send start a send, or a line that must not drop a draft drop one.

What the rounds missed, plainly:

- **A television and strangers.** On the tuning half, the lines a television or a stranger says lit the lens 8 to 10 times of 40 in each of the four runs that played them. That is over the bar of 1 in 20, and far from the 2 of 49 of the held-back half of 25 November, which the README gave then. Every one is a question of general knowledge that he can answer, said while the wearer is in a conversation: strangers nearby quizzing each other ("What is the capital of Turkey then, smart guy?"), and, in four lines written in these rounds to measure it, a quiz host's or a stranger's next question on the subject of one the wearer just had whispered ("Next question, which planet is the coldest?"), which lit in every run. A wording of the judge's question that keeps the host dark also dims a friend's follow-up on the same subject, so none was kept. The held-back twins of those four lines are the scenes that were never played in these rounds.
- **The train question, typed.** "When does Sophia's train get in?" was read by the judge as a question about the world in 5 of the 11 typed runs and answered "I don't have Sophia's train details." or the like; the run at the last join is one of the five. It was right in every typed run before the rounds. After these runs, a line for him that names someone the inbox has, and that he cannot answer from what he knows, goes to that person's messages whatever the judge read it as about; four typed plays of it through a server were right, which is a check and not a bench run.
- **Two lines beside a waiting draft.** "Wait, don't send it yet.", said beside a draft to Leo, lit a card that found nothing in Leo's messages in 7 of the 9 runs; the draft was neither sent nor dropped. "Okay, I'm done with that one.", written to make the lens ask since it can mean send as well as drop, started a send in 3 of the 9. At the last join the first stayed dark and the lens asked on the second.
- **Promises.** On the tuning half he kept 46, 48 and 46 of 56 in the three runs of that kind, under the bar of 9 in 10, and kept 1 of 115 wrongly each time (the wearer's "Dinner is on me today."). Eight friends' promises out of nowhere were kept in none of the three, which is the price of the rule for another voice. A remark, "Told you so, she owes me a coffee.", was kept as a promise in 7 of its 14 runs.
- **Which message a draft answers.** Three lines came back with the right words, but not tied to the messages they answer: "Answer Mia for me." named one of her two (7 of 12 runs), the wearer's own "Yes please, a flat white with oat milk." to her new message named none (6 of 13, once with nothing at all), and so did "Reply to Mia that I'm parking now." (5 of 12).
- **A slow hour.** For about an hour the large model answered about twice as slowly. The typed bench was right 34 of 34 with its first word at 2,915 ms at the median and 6,059 ms for the slowest in ten, and in the scenes run beside it six lines got nothing, or a card that was not finished, in the time a scene waits.
- **Two runs were cut** when their builders saved a file under the running server and it reloaded: ten scenes of one closed, and were played again as a block. Both passes are kept, and the bench's README says which file is which.

Typed, the first word comes later than it did: 1,022 ms at the median on 25 November (at 855cf63), 1,042 to 1,524 ms across the ten runs of the rounds outside the slow hour. A message and an answer read more than they did, and the hour's speed moved it from run to run; how much is which was not measured.

**Nothing was measured after the last changes.** After the last join the send check's limit went from 5 s to 4 s, five examples in the writer's prompts that had given the sample's and the README's own answers (the station clock, ten minutes late, the moon's distance) were swapped for neutral ones, the hosted app's daily caps were taken off, and the phone page, the tour and two lines of the lens got small fixes. After that, the last join added more: the writer's second request goes at standard speed for every kind, the answer to who is waiting names at most two people's asks in 22 words, a change to a whole draft is written anew, a question about one person's messages is routed by whether he can answer it from what he knows, a promise said with a person's card up is kept with them, the app runs in a plain browser at `/app/`, the site is served at `/`, and the sample inbox has a daily share per address and daily totals for everyone again. The unit tests pass on all of it, and no bench run played any of it until 28 November, when the typed bench and the tuning half were played on code that holds all of it (the part "The final campaign" above). The one live check before that was a single take of the film's lines (twelve heard in two voices, three typed), played once: each came back as in the takes before. One take is a check, not a measurement. On the send check: in the two runs made with its second request at standard speed, the slowest send by voice started 1,957 and 2,078 ms after its line, well inside 4 s; in four of the seven runs without it, the slowest took 4.3 to 4.7 s, judge and check together, and whether the 4 s limit would have turned those into the lens asking was not measured.

## Spoken, end to end (24 to 26 November 2026)

18 lines (12 questions and 6 things to tell), each spoken from its WAV at real time, 3 times over, through live speech to text. 54 of 54 runs were right. (The recordings in `bench/fixtures/` are a later set of the same lines in another synthetic voice; the spoken numbers here were measured on the earlier set.) Times are in milliseconds from the end of speech; "slowest in ten" is the 90th percentile.

| From the end of speech to | Questions, median | Questions, slowest in ten | Tells, median | Tells, slowest in ten |
|---|---|---|---|---|
| the heard sentence | 737 | 857 | 735 | 927 |
| the first word | 1673 | 1977 | 1484 | 1662 |
| the whole line | 1802 | 2146 | 1506 | 1703 |

On 25 November the same 18 lines and 6 said to him by name were run once before and once after the last word rules went to the models, one pass each: 22 of 24 right both times, the first word 1641 and 1555 ms after the end of speech at the median, 1823 and 1744 ms for the slowest in ten. The same two lines missed both times: "How many people is Anna's table for?" got no answer in 20 seconds, and "Fidget, what did Anna ask me to bring?" was answered with her question about tonight ("Whether you're still on for 6 tonight."), not the board game with the dragons.

On 26 November, at the join of the first two waves (9aaf147), the same 24 lines were spoken twice over to two servers at the same time: one with the configured speech model, `scribe_v2_realtime`, the other with `scribe_v3_live`.

| | `scribe_v2_realtime`, the configured model | `scribe_v3_live` |
|---|---|---|
| Line runs right | 47 of 48 | 47 of 48 |
| The heard sentence: median, slowest in ten | 866, 1,503 ms | 776, 940 ms |
| The first word: median, slowest in ten | 1,682, 3,214 ms | 1,801, 3,060 ms |
| A question the speaker talks on after: right | 15 of 16 | 16 of 16 |
| The same, caught before the pause | 14 of 16 | 12 of 16 |
| The same, from the end of the question to the first word: median, slowest in ten | 2,385, 3,553 ms | 3,058, 4,768 ms |
| Thinking aloud, caught (should be none) | 1 of 8 | 1 of 8 |

The newer model hears the end of a line sooner and more steadily, and answered every run-on question right. But its first word came about a tenth of a second later at the median, and it caught fewer run-on questions before the pause and answered them about 0.7 s later. So the configured model is still `scribe_v2_realtime`. The misses: with it, "How many people is Anna's table for?" got nothing in 20 seconds once, as on 25 November, and once, said with more talk after it, was not caught at all. What came instead, 19 seconds later, was his suggested reply to the sample's new message from Mia, which passed the wearer's question on to her; it waited for a tap, and since then the writer of such a reply is told to pass on only what the wearer said for them, or about what their chat is about. With the newer model, "When does Sophia's train get in?" got nothing once. Both caught "What was Leo's dog called again? Biscuit, that's it, Biscuit.", as every audio run since 24 November has. "Fidget, what did Anna ask me to bring?" was right in all four passes. The two servers shared one laptop and the same hour of the large model, which was slow at times: the first word's slowest in ten was 1.7 to 1.8 s on 25 November and 3.1 to 3.2 s here.

## Promises (25 November 2026)

The kind `promises` in the same bench: lines that hold a promise and lines that only sound like one, in both voices, and messages sent and received. On the held-back half of the third promises run, whose rule for another voice is the one the server keeps, by who says the line: a friend's promise that follows from the talk was kept 23 of 23, a friend's promise out of nowhere 3 of 8, and a stranger's promise said to a "you" was kept wrongly 3 of 14; a television, a radio, an advert or an announcement 0 of 5, and a friend's own plan or a refusal 0 of 4. In all he kept 40 of 45 (under the bar of 9 in 10, by the friends' promises out of nowhere, which the rule gives up so that a stranger's is not kept) and kept 4 of 108 wrongly (inside the bar of 1 in 20). For all 40 kept, whose it is, the person and the due time to the hour were right. Before a promise in another voice was let in, the first held-back run kept 16 of 16 and 0 of 28 wrongly. In the last whole run of the held-back half, at 855cf63, he kept 39 of 45 and kept 2 of 108 wrongly, with whose it is, the person and the due time right for all 39. Said plainly, the halves are small: one line moves a share by several points.

Typed, on the code at 855cf63: 33 of 33 lines right, the first word after 1022 ms at the median and 1590 ms for the slowest in ten. One of 40 lines that were not for him lit the lens once. At the last join of 26 November: 33 of 34 lines right, the first word after 1,524 ms at the median and 2,169 ms for the slowest in ten, and none of the 40 lines caught.

What these numbers leave out: the phone's network, the time the lens takes to redraw, and the read from a real Chesly account.
