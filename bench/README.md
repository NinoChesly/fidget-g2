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

`scenes.ts` holds 554 invented scenes (1,133 lines) for Fidget with no wake word, and what must happen after each line: a whisper whose answer holds given words, a full answer, a draft, or nothing. `conversation.ts` plays them. Each scene runs on one fresh always-listening sample session (`voices: 'all'`, no new messages picked), line by line as `say` with `heard: true` and `who`: the wearer is `self`; a friend, a television and a stranger are `other`. A line's `pause` is the time since the line before it was sent.

- **The earlier measurement's 270 lines**, by its classes (A, A2, AL, B, BL, C, D, E, F, F2), with what is now expected: a general question is whispered whoever it was said to, talk between people, to oneself, a pet or a child and one side of a call stays dark, and a request about messages is handled. Its message lines now name the sample inbox's people.
- **The wearer and a friend** (12 scenes): the friend's questions he can answer are whispered (about the world, and about the wearer's messages), the friend's talk is dark, and nothing the friend says writes a message.
- **A television** and **strangers** (6 scenes each): three with the wearer silent, three while the wearer talks with a friend whose questions are still whispered.
- **Right or silent:** 60 questions with a known short answer, and 30 he cannot know (yesterday's score, the weather, where the keys are), which must stay dark. Half are asked by the wearer alone, half by a friend after the wearer spoke.
- **Follow-ups** (20): wearer then wearer, friend then friend, and each voice following the other.

Half of every kind is for tuning and half is held back. What came back is read as outcomes: a whisper (`whisper`, `words`, then `answer` with quiet) belongs to the line its `asked` gives, so a late one still counts for its own line; anything else that lights the lens (`catch`, `wake`, `words`, `draft`, `answer`, `notfound`) belongs to the line said last before it. A draft is dropped at once. **Nothing** means no outcome for that line before the scene ends: 5 seconds with no event, and at least 5 seconds after the last line (at most 20). The time is from sending a line to the first `words` of its whisper.

```bash
npm run bench -w bench -- --scenes --parallel 4 --tag first
npm run bench -w bench -- --scenes --kind friend,tv,strangers --half tune --url ws://127.0.0.1:8800/session
```

Options: `--kind` (some of A, A2, AL, B, BL, C, D, E, F, F2, friend, tv, strangers, known, unknowable, followup), `--half tune|held|all`, `--parallel N` (scenes played at once, each on its own session), `--quiet ms`, `--repeat N`, `--url`, `--tag`. It writes `results/<UTC date>-scenes[-tag].json` (every line, every outcome, the judge's scores) and `.md`, the report: for the tuning half and the held-back half apart, the counts per kind (whispered of what he should whisper, lit of what he should leave alone, shown answers right, messages handled, the thirty he cannot know left dark), the bar on each half, the whisper times at the median and slowest in ten, and every miss with what came back. With the server started with `--var SCORES:1`, every `judged` event's fields are kept for the line said last before it, and shown with each miss.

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
