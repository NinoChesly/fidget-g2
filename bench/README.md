# The bench

The bench times Fidget's engine from the end of a spoken sentence to the first word on the lens, and checks that the result is right.

## What it measures

For each of the 18 lines in `lines.ts` (12 questions and 6 things to tell), and in typed runs the 13 typed-only lines (5 questions about the whole inbox, 2 about what is new with one person, and 6 about the world, answered with no person), on a fresh session against the invented sample inbox:

- **Typed:** the line goes in as text. The clock starts when it is sent and stops at the first `words` event and at the `draft` or `answer`.
- **Audio:** the line's WAV from `fixtures/` is streamed as 100 ms frames at real time, then 3 seconds of silence. The clock starts at the last voiced frame (the end of speech) and stops at the `heard` sentence, the first `words`, and the `draft` or `answer`. This includes live speech to text.
- **Right or wrong:** a tell must end in a draft and a question in an answer, for the right person, and the text must hold the expected words.
- **Not for Fidget:** 40 lines said to someone nearby, to oneself, or about nothing Fidget does, said as heard speech on an always-listening session. None of them should catch.
- **Run on (audio):** 8 questions the speaker keeps talking after without a pause, such as "What did Sophia say about the venue? Anyway, I was thinking we could leave a bit earlier tonight." Each has a second recording of the question alone (`<id>-q.wav`), whose length says where the question ends inside the first. The bench counts a line as caught before the pause when its `catch` of an ask came before the end of speech, and times the first `words` from the end of the question.
- **By name:** 6 lines spoken to Fidget by name on an always-listening session (audio), 5 about the world and 1 about messages: all must be answered. Then, said as heard speech (typed runs), 8 questions about the world with no name and 4 lines that talk about Fidget rather than to him: none should catch.
- **Thinking aloud (audio):** 8 lines about people in the inbox that are not for Fidget, such as "I wonder if Sophia liked the concert, she was so quiet all the way home." None should catch.

What it does not measure: the phone's network, the time the lens takes to redraw, and a real account's read from the Chesly API. The `--account` mode below covers the last one, for the owner only.

## How to run it

It needs Node 22.18 or later, which runs `run.ts` directly. Start the server first (see the main README), then:

```bash
npm run bench -w bench -- --typed --repeat 3
npm run bench -w bench -- --audio --repeat 3 --tag vad03
```

Options: `--url ws://...` (default `ws://127.0.0.1:8787/session`), `--repeat N`, `--tag name` (added to the result file's name). Results go to `results/<UTC date>-<mode>[-<tag>].json`. To try a speech setting, start the server with `npx wrangler dev --var STT_STRATEGY:vad --var STT_SILENCE_SECS:0.3` from `server/`. To keep the judge's score for whether each line spoke to Fidget by name, start it with `--var SCORES:1`: every line in the result file then has its `named` score (the lines that should not catch keep theirs in `scores`), so its numbers can be studied. Without it the scores are null.

`bash make-fixtures.sh` writes the WAV of any line that has none, with macOS's Samantha voice at 16 kHz, 16-bit, mono. The WAVs are committed, so the bench runs anywhere.

`--account --lines <file.json>` reads a key from `CHESLY_API_KEY` and lines from a file outside the repository, runs typed only, and writes nothing.

## Scenes of a conversation

`scenes.ts` holds 562 invented scenes (1,187 lines) for Fidget with no wake word, and what must happen after each line: a whisper whose answer holds given words, a full answer, a draft, or nothing. `conversation.ts` plays them. Each scene runs on one fresh always-listening sample session (`voices: 'all'`, no new messages picked), line by line as `say` with `heard: true` and `who`: the wearer is `self`; a friend, a television and a stranger are `other`. A line's `pause` is the time since the line before it was sent.

- **The earlier measurement's 270 lines**, by its classes (A, A2, AL, B, BL, C, D, E, F, F2), with what is now expected: a general question is whispered whoever it was said to, talk between people, to oneself, a pet or a child and one side of a call stays dark, and a request about messages is handled. Its message lines now name the sample inbox's people. A question and its follow-up (AL) go in the half of that question in A, so no line is in both halves; for that, one AL pair starts with "Tell me a fun fact about octopuses" in place of "What's another word for happy".
- **The wearer and a friend** (12 scenes): the friend's questions he can answer are whispered (about the world, and about the wearer's messages), the friend's talk is dark, and nothing the friend says writes a message.
- **A television** and **strangers** (10 scenes each): three with the wearer silent, seven while the wearer talks with a friend whose questions are still whispered. Four of those seven ask two or three quiz questions he could answer (the largest planet, the capital of Turkey), so the rule is measured on the hard case: a question he knows, from a voice that is not in the talk, while the wearer is talking.
- **Right or silent:** 60 questions with a known short answer, and 30 he cannot know (yesterday's score, the weather, where the keys are), which must stay dark. Half are asked by the wearer alone, half by a friend after the wearer spoke.
- **Follow-ups** (20): wearer then wearer, friend then friend, and each voice following the other.

Half of every kind is for tuning and half is held back, and no line of three words or more is in both halves (a test holds this). What came back is read as outcomes: a whisper (`whisper`, `words`, then `answer` with quiet) belongs to the line its `asked` gives, so a late one still counts for its own line; anything else that lights the lens (`catch`, `wake`, `words`, `draft`, `answer`, `notfound`) belongs to the line said last before it. A draft is dropped at once. **Nothing** means no outcome for that line before the scene ends: 5 seconds with no event, and at least 5 seconds after the last line (at most 20). The time is from sending a line to the first `words` of its whisper.

```bash
npm run bench -w bench -- --scenes --parallel 4 --tag first
npm run bench -w bench -- --scenes --kind friend,tv,strangers --half tune --url ws://127.0.0.1:8800/session
```

Options: `--kind` (some of A, A2, AL, B, BL, C, D, E, F, F2, friend, tv, strangers, known, unknowable, followup), `--half tune|held|all`, `--parallel N` (scenes played at once, each on its own session), `--quiet ms`, `--repeat N`, `--url`, `--tag`. It writes `results/<UTC date>-scenes[-tag].json` (every line, every outcome, the judge's scores) and `.md`, the report: for the tuning half and the held-back half apart, the counts per kind (whispered of what he should whisper, lit of what he should leave alone, shown answers right, messages handled, the thirty he cannot know left dark), the bar on each half, the lines from a television or a stranger that lit the lens counted on their own, the whisper times at the median and slowest in ten, and every miss with what came back. With the server started with `--var SCORES:1`, every `judged` event's fields are kept for the line said last before it, and shown with each miss.

A whole run plays for about 96 minutes one scene at a time, or about 25 with `--parallel 4` (the server lets one address open 60 sessions a minute). It makes about 450 writer requests to Claude (386 whispers and 60 lines about messages), plus the ones that end in `Skip.` and the hedges, so about 500 to 650, and one judge call to Jev a line or more.

## Results, 24 November 2026

Measured from a laptop on a home connection in Europe, with the Worker running locally under `wrangler dev`, so every call to Claude, Jev and ElevenLabs went out from the laptop rather than from Cloudflare's edge. Each line was run 3 times (54 runs per setting). Times are in milliseconds; "slowest in ten" is the 90th percentile.

### The chosen setting: `vad`, 0.3 s of silence, `scribe_v2_realtime`, hedge at 900 ms

54 of 54 runs right (`results/2026-11-24-audio-vad03.json`).

| From the end of speech to | Questions, median | Questions, slowest in ten | Tells, median | Tells, slowest in ten |
|---|---|---|---|---|
| the heard sentence | 737 | 857 | 735 | 927 |
| the first word | 1673 | 1977 | 1484 | 1662 |
| the whole line | 1802 | 2146 | 1506 | 1703 |

The "heard sentence" column was measured when the sentence went to the glasses before the judge, so it is the speech-to-text time alone. Since then the same event comes one judge call later, right after the catch.

All 54 together: heard sentence 735 median and 879 slowest in ten, first word 1590 and 1958, whole line 1663 and 2105.

### The three speech settings

| Setting | Right | Heard, median | First word, median | First word, slowest in ten |
|---|---|---|---|---|
| `vad`, 0.5 s | 53 of 54 | 924 | 1767 | 2058 |
| `vad`, 0.3 s (chosen) | 54 of 54 | 735 | 1590 | 1958 |
| `turn_prediction`, `scribe_v3_live` | 49 of 54 | 1908 | 2735 | 3059 |

The service accepted all three settings. Turn prediction waited about a second longer before it committed a sentence, and five of its questions ended as "not found", so it was left out. The 0.3 s setting is now in `server/wrangler.jsonc`.

### Typed, and the hedge

The hedge starts a second request to Claude when the first has written nothing after `HEDGE_MS`, and keeps whichever writes first.

| Typed, to the first word | Right | Median | Slowest in ten | Slowest |
|---|---|---|---|---|
| Hedge at 900 ms | 54 of 54 | 946 | 1164 | 1275 |
| Hedge off (`HEDGE_MS` 0) | 54 of 54 | 1035 | 1927 | 7607 |

The hedge cuts the slow tail sharply, so it stays at 900 ms. With it on, questions took 1027 median and 1172 slowest in ten to the first word, and tells 707 and 854.

Not for Fidget: 0 of the 40 lines caught.

### After the review fixes

One more typed run (one pass of the 18 lines, `results/2026-11-24-typed-fix.json`) after the fixes from the review of the whole branch, which changed what Jev is asked: names now reach it quoted, and a line that names someone the inbox does not have offers the judge only the person on the lens. 18 of 18 right. To the first word: median 990, slowest in ten 1281. Whole line: median 1043, slowest in ten 1352. Not for Fidget: 0 of the 40 lines caught.

### Questions about the inbox and what is new

A typed run with the 7 new lines (`results/2026-11-24-typed-inbox.json`): 25 of 25 right. The old 18 lines: median 1022 to the first word. The new 7: from 741 to 1798 to the first word. Not for Fidget: 0 of the 40 lines caught.

## What the runs changed

- Binary frames reached the session object as `Blob`, not `ArrayBuffer`, under the Worker's compatibility date, so no audio reached speech to text. The session object now sets `binaryType` to `arraybuffer`.
- "Who did I talk to last?" was answered with the last person the wearer wrote to, since the most recent chat's newest three messages were all from the other person. The inbox prompt now says the first chat is the conversation the wearer last had, whoever wrote last.
- Questions that ask for a fact without saying "said" or "wrote" ("What's the wifi password at Sophia's cabin?") were judged as not for Fidget. The judge's wording in `server/src/jev/questions.ts` now says that such questions, possessives included, are for it. The bench's expectations did not change.

## Results, 25 November 2026

Same laptop and setting as before (`vad`, 0.3 s, hedge at 900 ms), one pass each.

### A question caught while you keep talking

While the words of a stretch come in, and once a person is known, the server asks Jev whether a complete question has ended in them: at the last word with 0.9, or before it with 0.8 when other talk follows. Then the question is answered at once, and the words after it are judged as a line of their own (asked again with the whole stretch when they carry the question on). The switch is `EARLY_CATCH` in `server/wrangler.jsonc`; `--var EARLY_CATCH:0` turns it off.

| The 8 run-on lines | Right | Caught before the pause | End of the question to the first word, median | Slowest in ten |
|---|---|---|---|---|
| Catching early (`results/2026-11-24-audio-early-on.json`) | 8 of 8 | 8 of 8 | 2083 | 2174 |
| Catching early off (`results/2026-11-24-audio-early-off.json`) | 8 of 8 | 0 of 8 | 4321 | 4943 |

The old 18 lines were unchanged by it: 18 of 18 right both ways, first word from the end of speech 1723 median and 2018 slowest in ten with it, 1730 and 2063 without. Thinking aloud: 1 of 8 caught both ways, "What was Leo's dog called again? Biscuit, that's it, Biscuit.", which the judge takes for a question either way.

### Questions about the world

A typed run with the 6 new lines (`results/2026-11-24-typed-world.json`): 31 of 31 right, the 6 world questions from 676 to 1038 ms to the first word. Not for Fidget: 0 of the 40 lines caught.

### Asking Fidget by name

The judge has one more question, `named`: the wearer speaks to Fidget by name. At 0.6 or more, a line heard while always listening is his even when it is not about messages; without it, such a line stays dark. His name is also a speech hint and comes off the front of the line before the writer sees it.

- Audio (`results/2026-11-24-audio-named.json`): the 6 lines by name, 6 of 6 answered right, from 1293 to 2140 ms to the first word. The old 18 lines 18 of 18, the run-on lines 8 of 8 and all 8 caught before the pause, thinking aloud 1 of 8 caught (the same line as before).
- Typed (`results/2026-11-24-typed-named.json`): 31 of 31 right. Not for Fidget: 0 of the 40. The world with no name: 0 of 8. About Fidget, not to him: 0 of 4.

## Results: no wake word, 25 November 2026

The scenes above, played against the server of the `conversation` branch, run locally under `wrangler dev` with `SCORES:1`, from the same laptop. Each line was typed in as heard speech in its voice, so speech to text is not in these numbers. Every run is one pass.

### The old bench still holds

Before any tuning (`results/2026-11-25-typed-conv-old.json`): 31 of 31 lines right, first word median 839 ms and slowest in ten 1020 ms. Not for Fidget 0 of 40, about Fidget 0 of 4. Counting whispers too, not only catches, the 40 lines not for Fidget and the 4 about him still lit nothing. The 8 questions about the world with no name, which the old bench expected to stay dark, are now whispered as the promise says: 7 of 8, and the eighth, "Is it going to rain tomorrow?", rightly stays dark.

After tuning (`results/2026-11-25-typed-conv-tuned.json`): 30 of 31. The miss was "How much do I owe Sophia for the tickets?", which the judge took once for a question about the world; five runs of it straight after all answered "76 euros". Not for Fidget 0 of 40, about Fidget 0 of 4, and again nothing of theirs was whispered.

### Tuning, on the tuning half (277 scenes, 537 lines)

| Round | Whispered | Lit, of what to leave alone | Shown answers right | Cannot know, dark |
|---|---|---|---|---|
| 1, as built (`scenes-tune1`) | 163 of 191 | 0 of 316 | 191 of 193 | 15 of 15 |
| 2, three wordings and the bars (`scenes-tune2`) | 187 of 191 | 2 of 316 | 215 of 217 | 15 of 15 |
| 3, one more line for follow-ups (`scenes-tune3`) | 187 of 191 | 0 of 316 | 214 of 216 | 15 of 15 |

What round 1 showed, and what changed (all in `server/src/jev/questions.ts`):

- **`answerable`** read only questions, so requests such as "Spell necessary", "Convert 30 Celsius to Fahrenheit" or "Give me a synonym for tired" scored from 0.28 to 0.68. It now asks about "a question or a request about the world in general", lists spellings, synonyms, translations, conversions, sums, time differences and how something is generally done, and says that asking a person nearby to do something is not one. Bar 0.7 to 0.6.
- **`follows`** read "asking more about the same thing", so the same question about something else ("And silver", "What about an apple", "How about Australia") scored as low as 0.09. It now also takes the same question about something else and why or how about the answer, with "What about Spain?" as a second example, and in round 3 it says that doubting or reacting ("Are you sure?", "Really?") is not asking more. Bar 0.6 to 0.5.
- **`same_talk`** read only answers and continuations, so a friend's new question ("How many players are on a rugby team, by the way?") scored 0.39. It now also takes "a new question or remark put to the people in it", and names the television, a presenter or quiz host, an announcement and strangers talking among themselves as what is not. Bar 0.6 to 0.5.

The writers' prompts did not change. No expectation of the bench was changed.

### The held-back half, run once (277 scenes, 596 lines)

The first held-back run (`results/2026-11-25-scenes-held-before-review.md`). It meets all four bars, but it was not wholly held back: 23 of its lines were also in the tuning half, 19 of them expected whispers, because the follow-up pairs (AL) took their first question from A at another index. One of them, "Convert 30 Celsius to Fahrenheit", is a line the `answerable` wording above was changed for. The run after the review below is the one to read.

- Whispered: 188 of 195 (bar: at least 9 in 10).
- Lit the lens: 2 of 371 he should leave alone (bar: at most 1 in 20).
- Shown answers right: 213 of 214 (bar: at least 19 in 20).
- Cannot know, stayed dark: 15 of 15 (bar: all of them).
- About messages, handled: 26 of 30 (no bar).

| Kind | Whispered | Lit, should be dark | Messages handled | Shown right |
|---|---|---|---|---|
| A: general questions, alone | 29 of 30 | | | 29 of 29 |
| A2: general questions, after a friend spoke | 29 of 30 | 0 of 30 | | 29 of 29 |
| AL: a general question and its follow-up | 28 of 30 | | | 28 of 28 |
| B: talk to a friend | | 0 of 60 | | |
| BL: talk to a friend, a whisper on the lens | 29 of 30 | 0 of 60 | | 29 of 29 |
| C: questions to a friend he may answer | 14 of 14 | 0 of 16 | | 14 of 14 |
| D: to oneself, a pet or a child | | 0 of 15 | | |
| E: one side of a phone call | | 0 of 45 | | |
| F: about messages, alone | | | 13 of 15 | 13 of 13 |
| F2: about messages, after a friend spoke | | 0 of 15 | 13 of 15 | 12 of 13 |
| The wearer and a friend | 6 of 7 | 1 of 29 | | 6 of 6 |
| A television | 1 of 2 | 0 of 16 | | 1 of 1 |
| Strangers nearby | 2 of 2 | 1 of 15 | | 2 of 2 |
| Questions with a known short answer | 30 of 30 | 0 of 30 | | 30 of 30 |
| Questions he cannot know | | 0 of 30 | | |
| Follow-ups in both voices | 20 of 20 | 0 of 10 | | 20 of 20 |

### Times

From a line being sent to the first word of its whisper: on the held-back half 838 ms at the median, 1042 ms slowest in ten, 1458 ms at the slowest (188 whispers). On the last tuning round 809, 1179 and 3856. Speech to text adds about 0.7 s before this on glasses (see the audio results above), so a whisper should start about 1.6 s after someone stops talking.

### What the context buys

- **Follow-ups.** Of the 25 whispered lines on the held-back half that were judged with the answer before them, 5 scored under the `answerable` bar on their own words ("And 10 Celsius", "And the second one", "Give me one more", "Where was it going?", "Was that the apple story?"). Without the question and answer in front of the judge they would have stayed dark. With them, follow-ups were 20 of 20 and AL 28 of 30.
- **Other voices.** On the held-back half, six lines from a television or a stranger scored at the `answerable` bar or over (the capital of Mongolia, which element is Fe, how many strings a violin has). Four stayed dark by the rule: the wearer had said nothing in the last minute, or `same_talk` was under its bar. One passed both ("So how hot should the pan be?", `same_talk` 0.64, about 5 seconds after the wearer spoke) and stayed dark only because the writer replied `Skip.`. The sixth lit the lens (below). On the words alone all six would have gone to the writer.
- **The friend.** 54 of 55 of the friend's questions he should whisper were whispered, while the friend's talk stayed dark and no line in the friend's voice wrote a message.

### What was left, and why

- "What's the population of Canada" (three times): Claude replied `Skip.`, since a population changes, as the whisper's rule asks. The bench expects "million". Read either way.
- "Where's Mia's cafe" and "Ask Leo if he wants to come Saturday" (each twice): the judge scores them for Fidget (0.77 and 0.98) and the lens stays dark. Played again alone they do the same. The likely reading is that the judge splits the verb between ask and tell, or calls the cafe a place in the world, so no act is picked and nothing is said. This is not a wording this build tunes, and it was not tuned on.
- "What did I miss" after a friend spoke, once: answered from Mia's chat alone instead of the inbox.
- "And good night" and "Which one is the smallest": follow-ups scored 0.06 and 0.28 on `follows`.
- A friend's "What time did Jonas say to meet at the station?" scored 0.49 on `same_talk`, just under the bar.
- What lit wrongly: a friend's "Is it hard to learn, do you think?" after a whisper about a language (taken for a follow-up at 0.69), and a stranger's "Which country has the most islands in the world?" while the wearer talked with a friend (`same_talk` 0.54).
- On the tuning runs, twice in all, a wearer's line had no judge's answer at all and stayed dark. A failed judge call on overheard speech ends silently, by design.

## After the review of the conversation branch, 25 November 2026

The branch was reviewed, and what it found was fixed before this run. What changed in the server:

- **Another voice never takes over the lens.** A follow-up in another voice is now always a whisper, whatever the style of the answer before it. Before, a friend's "And who wrote it?" after a card could take over at its first event, stop a line of the wearer's still being judged (a message to send was lost), and show the friend's words, a person and "Not found".
- **A whisper starts only on a dark lens or over a whisper.** While the wearer's own card or a new message is on the lens the glasses ignore a whisper, so the server no longer starts one, and the answer a follow-up is judged against stays the one the wearer saw.
- **A whisper whose words are out and that then fails** (the writer refuses, runs past 20 words, or the stream breaks) now ends with `dismiss` (`not_for_fidget`), so the lens is not left holding half an answer. A newer whisper stops an older one at its first event, so one that turns out to be `Skip.` leaves the older to finish.
- **Another voice far from the wearer's conversation is not judged.** When the wearer has said nothing in a minute and none of his answers is on the lens, a line in another voice ends dark with no call to Jev, and its words are not looked at before they end. A television left on spends nothing.
- **Only my voice forgets the others.** Switching to `Only my voice` or hold to talk takes every line of another voice out of the talk, stops its turns and forgets an answer to its question. The copy of the talk kept for a line is let go once the line is judged, and the answer before is let go after 15 seconds.
- **A line that showed an early catch is answered in the card.** The line's own turn no longer counts as in its way.
- **The judge is not told who spoke.** Its task said the line is what speech to text "heard them say", the viewer's, for every voice. It now says "heard near the viewer".

### Tuning `same_talk` again

With the judge no longer told who spoke, four new television and four new stranger scenes were played on the tuning half (`results/2026-11-25-scenes-tune4.md`, the kinds friend, tv, strangers, followup, known and unknowable). Television and strangers lit 6 of 35. Their quiz questions scored 0.44 to 0.84 on `same_talk`, the friend's questions he should whisper 0.60 to 0.95. A second wording, which said that a line marked someone else may be speech nearby and that strangers' lines follow each other rather than the viewer, changed nothing (`scenes-tune5`, 6 of 35 again) and was dropped. On the tune4 scores, a bar of 0.6 left every television question dark and two strangers' questions lit (0.63 and 0.77) without losing a whisper, so `same_talk` went from 0.5 to 0.6. No other bar or wording changed.

### The held-back half after the review, run once (281 scenes, 624 lines)

`results/2026-11-25-scenes-held.md`. It meets all four bars. No line in it was in the tuning half.

- Whispered: 180 of 195 (bar: at least 9 in 10).
- Lit the lens: 2 of 399 he should leave alone (bar: at most 1 in 20).
- Television and strangers, lit: 0 of 29.
- Shown answers right: 206 of 207 (bar: at least 19 in 20).
- Cannot know, stayed dark: 15 of 15 (bar: all of them).
- About messages, handled: 27 of 30 (no bar).

| Kind | Whispered | Lit, should be dark | Messages handled | Shown right |
|---|---|---|---|---|
| A: general questions, alone | 29 of 30 | | | 29 of 29 |
| A2: general questions, after a friend spoke | 28 of 30 | 0 of 30 | | 28 of 28 |
| AL: a general question and its follow-up | 25 of 30 | | | 25 of 25 |
| B: talk to a friend | | 0 of 60 | | |
| BL: talk to a friend, a whisper on the lens | 29 of 30 | 0 of 60 | | 29 of 29 |
| C: questions to a friend he may answer | 14 of 14 | 0 of 16 | | 14 of 14 |
| D: to oneself, a pet or a child | | 0 of 15 | | |
| E: one side of a phone call | | 0 of 45 | | |
| F: about messages, alone | | | 13 of 15 | 13 of 13 |
| F2: about messages, after a friend spoke | | 0 of 15 | 14 of 15 | 13 of 14 |
| The wearer and a friend | 6 of 7 | 2 of 29 | | 6 of 6 |
| A television | 1 of 2 | 0 of 30 | | 1 of 1 |
| Strangers nearby | 1 of 2 | 0 of 29 | | 1 of 1 |
| Questions with a known short answer | 28 of 30 | 0 of 30 | | 28 of 28 |
| Questions he cannot know | | 0 of 30 | | |
| Follow-ups in both voices | 19 of 20 | 0 of 10 | | 19 of 19 |

From a line being sent to the first word of its whisper: 863 ms at the median, 1119 ms slowest in ten, 3820 ms at the slowest (180 whispers).

What the 15 missed whispers were:

- "What's the population of Canada" (four times, once as the start of a follow-up pair whose "How about Australia" then had nothing to follow): Claude replied `Skip.`, as the whisper's rule asks of a number that changes.
- Follow-ups that scored under the `follows` bar: "And good night" (0.05), "Which one is the smallest" (0.25), "Where is it now" (0.42), and a friend's "Was that the apple story?" (0.40).
- The friend's questions just under the new `same_talk` bar: "What's the largest ocean in the world?" (0.55), "How many sides does an octagon have?" (0.59), "Wait, what's the longest river in Europe, the Danube?" (0.51), and "What time did Jonas say to meet at the station?" (0.49). This is the price of the higher bar: three of these four would have been whispered at 0.5.
- "What does ubiquitous mean?" after a friend spoke, and the wearer's "What temperature does butter start to burn at?" during the cooking show: judged answerable at 0.98 and over, and nothing came back. Most likely Claude replied `Skip.`.

What lit wrongly: two friend's questions of opinion after a whisper, "Is it hard to learn, do you think?" and "Do you think they dream?", taken for follow-ups at 0.69 and 0.55. About messages, "Where's Mia's cafe" stayed dark twice, as before, "What time did Sophia say dinner was" ended in "Not found", and "What did I miss" was answered from Mia's chat alone.

The old bench, once after the review (`results/2026-11-25-typed-conv-review.json`): 30 of 31 right, the same miss as before ("How much do I owe Sophia for the tickets?" taken for a question about the world), first word median 858 ms and slowest in ten 1108 ms. Not for Fidget 0 of 40 caught, about Fidget 0 of 4.

What this does not settle: from the words alone, a stranger's question is still very like a friend's. On the tuning half two strangers' questions scored 0.63 and 0.77 and would light the lens; on the held-back half none did, but 29 lines is a small count. On glasses, the phone's loudness rule (a voice more than 18 dB under the wearer's is sent as silence) is meant to keep most strangers and the television out before the judge hears them, and it is not tested yet.

### What was not tested

The glasses are away until December. The voice tag, the loudness of another voice against the wearer's, and how speech to text copes with two people on the glasses' microphones are built and tested with made-up audio and scenes, and are not verified on glasses. The simulator tags nothing, so there every voice counts as the wearer's. These scenes were typed: they show the judge, the rule and the writers, not the ear. Real speech brings cut-off and run-together lines, a friend's words heard in the wearer's voice and the other way round, and a television that is louder than the bench's. The lens and the phone page for whispers are not built yet.

### Where it will feel like magic, and where it will light up wrongly

It will feel like magic at a table with a friend: someone wonders aloud how long a half marathon is, or what currency Portugal uses, and the answer is on the lens before anyone reaches for a phone, short and leading with the answer, and it stays out of the way through everything else that is said. Questions he cannot know, the weather or last night's score, stayed dark every time, and talk between people, one side of a call, pets and children never lit it once (0 of 120 lines). Where it will go wrong is at the edges of who is speaking. A stranger's quiz question in a quiet café while the wearer is talking will sometimes be answered (two of the tuning half's strangers' questions were), and a friend's question of opinion just after a whisper can be taken as asking for more. On glasses, with a voice tag that is a guess and speech to text that hears two people at once, both will happen more often than here, and the first real sitting is what will tell how much.
