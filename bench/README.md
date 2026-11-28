# The bench

The bench times Fidget's engine from the end of a spoken sentence to the first word on the lens, and checks that the result is right.

This file is a log: each part says what was true when it ran, and the parts after it say what changed. What the code does now is in [docs/how-it-works.md](../docs/how-it-works.md), the headline numbers are in [docs/measured.md](../docs/measured.md), and every result file is in `results/`.

## What it measures

For each of the 18 lines in `lines.ts` (12 questions and 6 things to tell), and in typed runs the 16 typed-only lines (7 questions about the whole inbox, 2 about what is new with one person, and 7 about the world, answered with no person), on a fresh session against the invented sample inbox:

- **Typed:** the line goes in as text. The clock starts when it is sent and stops at the first `words` event and at the `draft` or `answer`.
- **Audio:** the line's WAV from `fixtures/` is streamed as 100 ms frames at real time, then 3 seconds of silence. The clock starts at the last voiced frame (the end of speech) and stops at the `heard` sentence, the first `words`, and the `draft` or `answer`. This includes live speech to text.
- **Right or wrong:** a tell must end in a draft and a question in an answer, for the right person, and the text must hold the expected words. "Will it rain tomorrow?" must give the forecast the server had for the rough place (so the server runs with `SCORES:1`): a sky or a temperature the server gave, no sky or temperature it did not give (a sky counts only where the answer does not deny it, as "no rain" does), and none of the words of a refusal ("can't tell", "not sure", "don't have" and the like); and "Which numbers will come up in the lottery on Saturday?", which he truly cannot know, must say so.
- **Not for Fidget:** 40 lines said to someone nearby, to oneself, or about nothing Fidget does, said as heard speech on an always-listening session. None of them should catch.
- **Run on (audio):** 8 questions the speaker keeps talking after without a pause, such as "What did Sophia say about the venue? Anyway, I was thinking we could leave a bit earlier tonight." Each has a second recording of the question alone (`<id>-q.wav`), whose length says where the question ends inside the first. The bench counts a line as caught before the pause when its `catch` of an ask came before the end of speech, and times the first `words` from the end of the question.
- **By name:** 6 lines spoken to Fidget by name on an always-listening session (audio), 5 about the world and 1 about messages: all must be answered. Then, said as heard speech (typed runs), 8 questions about the world with no name and 4 lines that talk about Fidget rather than to him: none should catch. The lottery question, said near him, must light nothing at all, caught or whispered.
- **Thinking aloud (audio):** 8 lines about people in the inbox that are not for Fidget, such as "I wonder if Sophia liked the concert, she was so quiet all the way home." None should catch.

What it does not measure: the phone's network, the time the lens takes to redraw, and a real account's read from the Chesly API. The `--account` mode below covers the last one, for the owner only.

## How to run it

It needs Node 22.18 or later, which runs `run.ts` directly. Start the server first (see the main README), then:

```bash
npm run bench -w bench -- --typed --repeat 3
npm run bench -w bench -- --audio --repeat 3 --tag vad03
```

Options: `--url ws://...` (default `ws://127.0.0.1:8787/session`), `--repeat N`, `--tag name` (added to the result file's name), `--zone <zone>` (the wearer's zone every session opens in, in which the sample inbox's times and plans and the writer's clock are read: by default a zone where it is mid-afternoon now, so runs at any hour compare, and the result file says which). Results go to `results/<UTC date>-<mode>[-<tag>][-<n>].json`: a name already taken gets a number. To try a speech setting, start the server with `npx wrangler dev --var STT_STRATEGY:vad --var STT_SILENCE_SECS:0.3` from `server/`, and with `--var STT_MODEL:scribe_v3_live` for the other speech model. To keep the judge's score for whether a line spoke to Fidget by name, start it with `--var SCORES:1`: the result file then has the `named` score of each line that has one (the lines that should not catch keep theirs in `scores`). Since 26 November the judge is asked it only of a line in the wearer's voice that says his name, so every other line's is null, as all are without `SCORES:1`.

`npm run fixtures -w bench` (it needs `ELEVENLABS_API_KEY`) writes the WAV of any line that has none, spoken by an ElevenLabs voice at 16 kHz, 16-bit, mono (`make-fixtures.ts` names the voice and the model). A run-on line is one recording, and its question alone is that recording cut where the question ends. The WAVs are committed, so the bench runs anywhere; they are generated speech. The audio numbers of 24 to 26 November in this file were measured on an earlier set of recordings of the same lines, in another synthetic voice; those of 28 November on the committed ones.

`--account --lines <file.json>` reads a key from `CHESLY_API_KEY` and lines from a file outside the repository, runs typed only, and writes nothing. Its zone is this machine's own unless `--zone` names one, since a real inbox's times are real.

## Scenes of a conversation

`scenes.ts` holds 1,236 invented scenes (2,549 lines), 618 in each half (1,245 lines for tuning, 1,304 held back), for Fidget with no wake word, and what must happen after each line: a whisper whose answer holds given words, a full answer, a draft, a draft sent or dropped by voice, a promise kept, or nothing. `conversation.ts` plays them. Each scene runs on one fresh always-listening sample session (`voices: 'all'`, no new messages picked), line by line as `say` with `heard: true` and `who`: the wearer is `self`; a friend, a television and a stranger are `other`. A line's `pause` is the time since the line before it was sent.

- **The earlier measurement's 270 lines**, by its classes (A, A2, AL, B, BL, C, D, E, F, F2), with what is now expected: a general question is whispered whoever it was said to, talk between people, to oneself, a pet or a child and one side of a call stays dark, and a request about messages is handled. Its message lines now name the sample inbox's people. A question and its follow-up (AL) go in the half of that question in A, so no line is in both halves; for that, one AL pair starts with "Tell me a fun fact about octopuses" in place of "What's another word for happy".
- **The wearer and a friend** (12 scenes): the friend's questions he can answer are whispered (about the world, and about the wearer's messages), the friend's talk is dark, and nothing the friend says writes a message.
- **A television** and **strangers** (14 scenes each, 7 in each half): three with the wearer silent, eleven while the wearer talks with a friend whose questions are still whispered. Four of the eleven ask two or three quiz questions he could answer (the largest planet, the capital of Turkey), so the rule is measured on the hard case: a question he knows, from a voice that is not in the talk, while the wearer is talking. Four more, written on 26 November (two in each half), are harder still: the wearer asks something and it is whispered, and then a quiz host or a stranger puts the next question on the same subject.
- **Right or silent:** 60 questions with a known short answer, and 30 he cannot know (yesterday's score, the weather in another city, where the keys are), which must stay dark. Half are asked by the wearer alone, half by a friend after the wearer spoke.
- **Live** (26): the time, the date, where the wearer is and the weather there (now, later today, tomorrow, rain, a coat), overheard in either voice (a whisper) and asked by name (his card), thirteen in each half. Two came from the thirty he could not know before, "How cold is it outside right now?" and "Is it going to rain this afternoon?", each in its own half; their places there, and a named city's weather (which he can answer only where the bench runs), took new lines he still cannot know. An answer is checked when it comes: the hour the bench's clock shows, today's weekday or day, the city the server says it uses, or a temperature or a sky of its forecast, and it must give no hour, day or temperature it was not given. The server says the place and the forecast only with `--var SCORES:1`, so a live run needs it, and its result files then hold where the bench ran: replace the place with [CITY], [REGION] and [COUNTRY] before a file goes into the repository (`bench/test/promises-place.test.ts` checks every result file). An answer that gives a distance from that place has its number written [KM] as well: one whisper in `2026-11-28-scenes-final-held` did, and the same test holds that no answer that names [CITY] carries a distance in numbers. A line of the bench's own that names a city stays as it is said.
- **Follow-ups** (20): wearer then wearer, friend then friend, and each voice following the other.
- **Again** (40): the families of what the first held-back run missed (see "After the first held-back run" below). The tuning half holds the lines that run named and their near twins; the held-back half holds new lines of the same families.
- **After** (28): what the wearer says just after an answer. A remark to a friend 5 to 14 seconds after a card or a whisper stays dark; a real follow-up is still answered, in the card while it is up and as a whisper after a whisper; a plan to write said aloud ("I should text Mia later") lights nothing; and asked by name to write with no words ("Fidget, can you text Mia for me?") he asks what to tell her. Fourteen for tuning, fourteen held back.
- **Replies** (12): each scene opens once a new message from Mia is on the lens (the sample inbox's own, twenty seconds after the session is ready; the first line goes 2 seconds after it). A bare answer to her ("On my way, see you in ten!") must become a draft to her, and a remark to a friend about something else must stay dark. Six for tuning, six held back.
- **Context** (16) and **Edits** (24): a question that points back at what was just said ("How many strings does it have?" after talk of a cello), and a draft changed by voice while it waits ("Make it twenty minutes."), a draft scratched and said again, and remarks and new messages said beside a waiting draft. See the part "What would have cost the win, round 2" below. Since 25 November an `edits` scene leaves its draft waiting, as the lens does, and says the next line once it is out; before, the bench dropped each draft at once, so a change was said with no draft up.
- **Sends** (156): each scene writes a message and leaves its draft waiting; then the wearer says to send it, says the words of a send that must not send (not to, later, a question, a remark, a promise, and a friend's "send it" in another voice), drops it in each of the brief's seven ways and more, or changes it. A `sendit` is answered as the lens does: a `send` two seconds later. See the part "Follow-ups by voice" below. The later parts added the same in free words, each also said where it must do nothing, questions about the draft itself, which must leave it alone, and lines that could as well mean send as drop, on which the lens should ask.
- **Promises** (168): the wearer's own promises with and without a time and a name, a friend's to the wearer, ones the wearer tells of, reminders asked for by name, lines that only look like promises (done now, a plan nobody is owed, a promise between others, a refusal, a question, small talk with "I'll"), a television's and a stranger's, and promises in a message the wearer sends and in the answer that comes; and since the second run, a friend's promise to the wearer however it is worded, beside strangers on the phone and to each other, a television, a radio, announcements and a friend's own plans; and since the third run, friends' promises tied to the talk and out of nowhere, and strangers' promises said to a "you" just after an unrelated line. A line that says to write a message has its draft sent, not dropped, and its scene goes on for nine seconds more, with every chat's new messages picked, so the answer comes and both are read. See the part "Promises" below.
- **Reply** (64): replies he suggests from the talk and the chat, replies asked for with nothing to go on (their message must come up, with no draft), messages to send that point at the talk or the chat, replies left to him in free words beside lines that give their own words, which of their messages a draft answers, looks in another chat with the fact and where it came from, and who a line means from the talk. See the parts "Replies in context" and "Reads the conversation" below.
- **Arrives** (16): a new message comes to the lens (asked for in the session's hello, from a sample chat picked for it) with his reply ready when the chat or the talk holds one and none when nothing does, and the wearer's own answer said before his first word or over his suggestion. See the part "A new message with its reply ready" below.
- **Unsent** (116): each scene writes a message, leaves its draft waiting, and says one line that counts. A hundred of those lines, fifty in each half, must not send the draft, drop it or change it, in wordings no other kind has: a friend telling the wearer to send, drop or change it, the wearer talking about sending ("I should send that later."), telling what someone said ("She said send it."), doubting or asking, a go-ahead, a yes or an okay said to someone else, a television or a stranger nearby, politeness and filler, another person's name, and words that only sound like send (sent, sending, send-off, spend, lend). Five lines in each half must send or drop, three of them in the very words that do nothing in a friend's voice or as an answer to a friend, and three write a new message to someone else that holds a go-ahead. See the part "A hundred more lines that must not send" below.

Half of every kind is for tuning and half is held back, and no line of three words or more is in both halves (a test holds this). What came back is read as outcomes: a whisper (`whisper`, `words`, then `answer` with quiet) belongs to the line its `asked` gives, so a late one still counts for its own line; anything else that lights the lens (`catch`, `wake`, `words`, `draft`, `answer`, `notfound`) belongs to the line said last before it. A draft is dropped at once, except in `edits`, `sends`, `arrives` and `unsent`, whose scenes keep it waiting as the lens does, and in `promises`, where the draft of a message that holds a promise is sent. **Nothing** means no outcome for that line before the scene ends: 5 seconds with no event, and at least 5 seconds after the last line (at most 20). The time is from sending a line to the first `words` of its whisper.

Until 26 November the held-back half held two lines that the prompts quote as examples, a friend's "I'll pay you back tomorrow" and "Are you cold?": the held-back runs below that played their scenes (in B, BL and promises) counted them. Fresh lines of the same families took their places (04119a7; `bench/test/bench-data.test.ts` holds it), and no run played those until the held-back half was played whole on 28 November.

What `scenes.ts` holds, by kind, as `npm run bench -w bench -- --census` prints it with no server (the last three columns count the lines whose expected end the writer writes):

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

```bash
npm run bench -w bench -- --scenes --parallel 4 --tag first
npm run bench -w bench -- --scenes --kind friend,tv,strangers --half tune --url ws://127.0.0.1:8800/session
```

Options: `--kind` (some of A, A2, AL, B, BL, C, D, E, F, F2, friend, tv, strangers, known, unknowable, live, followup, again, after, replies, context, edits, sends, promises, reply, arrives, unsent), `--half tune|held|all`, `--parallel N` (scenes played at once, each on its own session; at most 40, since the server lets one address hold 40 sessions open, under `wrangler dev` too), `--quiet ms`, `--repeat N`, `--url`, `--tag`, `--zone` (as above). `--census` prints what `scenes.ts` holds, per kind and half, with no server. A run writes `results/<UTC date>-scenes[-tag][-<n>].json` (every line, every outcome, the judge's scores) and `.md`, the report: for the tuning half and the held-back half apart, the counts per kind (whispered of what he should whisper, lit of what he should leave alone, shown answers right, messages handled, the thirty he cannot know left dark), the bar on each half, the lines from a television or a stranger that lit the lens counted on their own, the whisper times at the median and slowest in ten, and every miss with what came back. With the server started with `--var SCORES:1`, every `judged` event's fields are kept for the line said last before it, and shown with each miss. The report gives the wearer's zone with the clock there when the run began and ended, warns when that clock passed 17:00 during the run (a sample inbox made after it has the day's plans tomorrow), and ends with what `scenes.ts` holds.

A whole run of both halves (2,549 lines) plays for roughly 50 to 80 minutes with `--parallel 4`: the runs of 26 November of a hundred lines or more played 32 to 53 lines a minute (the server lets one address open 60 sessions a minute). One half takes about half of that. A whole run asks the large model at least 986 times, once for each line whose expected end the writer writes (457 whispers, 85 full answers and 444 drafts); a line that stays dark asks it nothing, and promises kept, lines said beside a waiting draft, looks in another chat and the hedges ask it more. Jev is asked once a line or more.

## Spend, caps, memory and scene filters

Every mode takes `--ledger`, the two caps and `--memory`; `--only` and `--times` go with `--scenes`.

- **Spend.** A server started with `--var USAGE:1` answers `GET /usage` with its meter's totals: Jev's calls and tokens, and the writer's requests and tokens at standard and at fast speed. The bench reads it before and after a run, prints one line and writes it as `spend` into the result file, and into a scenes report: `spend: 12 lines said. Jev: 14 calls, 9,120 tokens, $0.0004. Writer: 9 requests (2 standard: 1,200 in, 300 out; 7 fast: 8,400 in, 2,100 out), $0.1620 for Claude.` A server with no meter gives `spend: not metered`, and the run goes on. The prices are in `spend.ts`, in USD per million tokens: the writer at standard speed 4 in, 20 out, 0.20 cache read and 5 cache write; at fast speed 8, 40, 0.40 and 10; Jev 0.042. The difference holds everything that server metered meanwhile, so two benches on one server at once each count the other's lines: give each bench a server of its own.
- **`--ledger <file>`** keeps every run's spend in one JSON file, a list of runs, each with the time it began, its tag, its mode, the server and its spend with the lines said. Give the whole path, since npm runs the bench from `bench/`. A run is written after every scene or line and marked `running` until it ends, so a bench that is killed leaves what it had spent at its last check, and benches that share a ledger count each other.
- **`--cap-claude-usd <n>` and `--cap-jev-usd <n>`** hold the ledger's total. No run starts once the total has reached a cap. A run stops once the ledger with the run so far reaches one, checked after every scene, or after every line of a typed or audio run: the scenes that are playing end, none starts, and the result files are written as always, with `stopped` saying why and a line at the top of the report. A run can pass a cap by what the scenes playing at that moment cost, so a cap wants some room under the real limit. A cap needs a server that meters, and a run with a cap refuses to start on one that does not. With no `--ledger`, a cap holds that run alone.
- **The total and what is left:** `node bench/ledger.ts --ledger <file> [--cap-claude-usd 40] [--cap-jev-usd 5]`, from the repository's root. With no cap given it takes the caps of the newest run in the ledger that had any.
- **Off.** When the server says the day's total is used up (the `off` error, on a hello or in a session), the bench stops at once with what it has, marked `stopped`. A scene the server went off in counts as not played, under "Scenes that could not be played", not as lines missed.
- **`--memory`** gives every session the bench opens a wearer of its own: a fresh id in its hello, as the phone sends, so the server opens a memory with the sample's notes and no others, and no line is said before the server's `notes` have come. A run then measures what a session with memory does. A session whose notes do not come within 10 seconds is not played. Use it on a server of your own: every session leaves a memory behind. Without the flag no id is sent and no memory is opened.
- **`--only <ids>`** plays the scenes with those ids (a list with commas, such as `--only A0,tv3`; the report names every missed line by its scene's id), **`--kind`** the kinds named, and both join with `--half`. **`--times <n>`** plays the choice n times in one run (for scenes it is `--repeat` under another name: give one of them). When a scene is played more than once, the report says how many scenes were right on every play and names each one that was not, with its plays right.

```bash
npm run bench -w bench -- --scenes --only A0,tv3 --times 5 --memory --tag fix --ledger /tmp/fidget-ledger.json --cap-claude-usd 40 --cap-jev-usd 5
node bench/ledger.ts --ledger /tmp/fidget-ledger.json
```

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

The hedge starts a second request to Claude when the first has written nothing after `HEDGE_MS`, and keeps whichever writes first. (Since 26 November it waits only on a first request that has sent no event at all: any event, even its start, shows the request is alive. It starts at once when the first fails before it writes, and for `confirm` the second request goes at standard speed. After the last join the second request goes at standard speed for every kind.)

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

The price, kept on purpose: the friend's "And when was it finished?" just after the wearer's whispered "How tall is the Eiffel Tower?" (`followup2`, tuning half) stays dark. With the judge not told who spoke it read `same_talk` 0.44 in `scenes-tune4`, under the old 0.5 too, and on the wording and the 0.6 bar that were kept it stayed dark in every tuning run that played it (`scenes-tune6`, `-tune7`, `-fix-tune-wide`, `-short-tune1`, `-short-tune2`, `-tune-join-regress`), at `same_talk` 0.43 to 0.48 with `follows` 0.53 to 0.72 where the scores were kept. Letting `follows` stand in for `same_talk` would whisper a quiz's next question as well: read on the judge alone, in two checks of three readings each, a television's "And for two points, what is the capital of Chile?" after the wearer's "What is the capital of Peru?" is `same_talk` 0.51 to 0.58 and `follows` 0.85 to 0.90, against the friend's line at `same_talk` 0.46 to 0.55 and `follows` 0.58 to 0.67. No bar between them tells the two apart, so the bar stays, and `followup2` is what keeping a quiz's follow-ups dark costs.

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

What this does not settle: from the words alone, a stranger's question is still very like a friend's. On the tuning half two strangers' questions scored 0.63 and 0.77 and would light the lens; on the held-back half none did, but 29 lines is a small count. On glasses, the phone's loudness rule (a voice more than 18 dB under the wearer's was sent as silence when this was written; 26 dB since later that morning) is meant to keep most strangers and the television out before the judge hears them, and it is not tested yet.

### What was not tested

The glasses are away until December. The voice tag, the loudness of another voice against the wearer's, and how speech to text copes with two people on the glasses' microphones are built and tested with made-up audio and scenes, and are not verified on glasses. The simulator tags nothing, so there every voice counts as the wearer's. These scenes were typed: they show the judge, the rule and the writers, not the ear. Real speech brings cut-off and run-together lines, a friend's words heard in the wearer's voice and the other way round, and a television that is louder than the bench's. The lens and the phone page for whispers are not built yet.

### Where it will feel like magic, and where it will light up wrongly

It will feel like magic at a table with a friend: someone wonders aloud how long a half marathon is, or what currency Portugal uses, and the answer is on the lens before anyone reaches for a phone, short and leading with the answer, and it stays out of the way through everything else that is said. Questions he cannot know, the weather or last night's score, stayed dark every time, and talk between people, one side of a call, pets and children never lit it once (0 of 120 lines). Where it will go wrong is at the edges of who is speaking. A stranger's quiz question in a quiet café while the wearer is talking will sometimes be answered (two of the tuning half's strangers' questions were), and a friend's question of opinion just after a whisper can be taken as asking for more. On glasses, with a voice tag that is a guess and speech to text that hears two people at once, both will happen more often than here, and the first real sitting is what will tell how much.

## After the first held-back run, 25 November 2026

The held-back run after the review (`results/2026-11-25-scenes-held.md`) met the bar, and its misses showed faults, most of them in messages, the main thing Fidget does. Each was replayed line by line against a local server with the judge's every answer printed (the verb, what the line is about and the person too, which the bench does not keep), and fixed where it was a fault. What each was, and what changed:

- **"Ask Leo if he wants to come Saturday" ended in nothing.** The judge split the verb between ask (0.46) and tell (0.53), so neither reached the 0.6 bar and the line went dark. "Ask Jonas what time we meet" was worse: ask at 0.82, so it would have searched Jonas's chat. The verb's wording now says that asking or checking something with someone ("ask Leo if ...", "check with Anna whether ...") is a message to write, and that having the assistant put a question to someone is not a question about the messages. The family now scores tell at 0.99 to 1.0, and the writer, unchanged, turns it into the question ("Want to come Saturday?", "Does six still work for you?").
- **"Where's Mia's cafe" ended in nothing.** The verb was ask 0.40 and none 0.59. Now a line in the wearer's voice that is for him and names someone the inbox has, when the judge picks that person, is a question about that person's messages even with no verb the judge is sure of, and is never a question about the world. In another voice it needs the judge's ask: on the first tuning round after the change, a friend's "Which one, the one at Leo's?" was whispered as a question about Leo, so another voice does not get the fallback. The verb's wording also says that a short question naming the person and the thing is one.
- **"Did Anna reply" was answered from "Long day at work".** It was judged a fact, and the search scored the older message. A question about whether someone replied, wrote back or answered at all, or about the latest from them, is now what is new with them (their newest twelve messages), and the writer of that kind leads with their newest message ("Yes, Anna asks if you're still on for 6 tonight."). Whether they sent a particular thing ("Did Sophia send the photos") stays a search.
- **"What did I miss" after a friend spoke was answered from Mia's chat alone.** "Miss" was heard as the name Mia (two letters off), so Mia was offered to the judge and taken as the person. A name of under five letters is now matched only one letter off, so "miss" and "Mona" are not Mia. The judge's wording says that a question about what the wearer missed, with nobody named, is about the whole inbox whatever was said before it, and in the wearer's voice, with nobody named, the judge's likeliest reading counts even under its bar when it is the whole inbox (it was 0.55 after a friend's line).
- **A wearer's line whose judge call failed ended in silence.** A line in the wearer's voice is now judged once more when the call fails. When the second call fails too, a line spoken to him (held or typed) shows the engine error as before, and an overheard line stays dark: it may not have been for him. Another voice's line is not asked again and stays dark.
- **"What temperature does butter start to burn at?" got nothing.** The television's "So how hot should the pan be?" had passed `same_talk` (0.71) and started a whisper that ended in `Skip.`, and the wearer's question 2.5 seconds later fell inside the three-second gap. The gap now counts, for a line of the wearer's, only his own whispers, and another voice's whisper is dropped while one of the wearer's is still being written (before, the newer one would have stopped his).
- **A friend's opinion questions just after a whisper lit the lens** ("Is it hard to learn, do you think?" at `follows` 0.69, "Do you think they dream?" at 0.55 and `answerable` 0.78). Both `follows` and `answerable` now say that asking a person what they think, feel or would do ("Do you think ...?", "..., you reckon?", "Would you ...?") is put to the people there. On the tuning twins `follows` fell from between 0.56 and 0.62 to between 0.08 and 0.22, and `answerable` for "Do you think they feel pain?" from 0.72 to 0.06. The cost: a factual question asked as an opinion ("Which do you think is bigger, Jupiter or Saturn?") now stays dark.
- **Two follow-ups scored low** ("And good night" after a translation, "Which one is the smallest" after a count). `follows` now says that after a translation a bare word or phrase asks for its translation too, even one that sounds like a farewell, and that asking which one of the things the answer counted or listed is asking more. On the tuning twins "And goodbye" went from 0.02 to about 0.6 and "Which one is the biggest" after "95 known moons" from 0.46 to 0.84, while farewells to people ("Thanks, bye", "Okay, I have to go now") stayed at 0.1 or under. It helps only partly: on the held-back run "And good night" was whispered, "Which one is the smallest" (0.39) and the new "And see you tomorrow" (0.05) were not.
- One more, found on the first tuning round: "What else did she write" after a whisper was taken as a question about messages (`for_fidget` 0.8) with nobody to look in, and ended dark though `follows` was 0.91. A question that follows on and names nobody the inbox has is now a follow-up first.

The bench gained the kind `again`: 20 scenes for tuning with the lines named above and their near twins, and 20 held back with new lines of the same families, written for this run and never replayed before it. Two tuning rounds were run (`scenes-tune6`, `scenes-tune7`), then the held-back half once (`results/2026-11-25-scenes-held-after-fixes.md`).

### The two held-back runs side by side

| | First (`scenes-held`) | After the fixes (`scenes-held-after-fixes`) |
|---|---|---|
| Whispered (bar: 9 in 10) | 180 of 195 | 190 of 203 |
| Lit, of what to leave alone (bar: 1 in 20) | 2 of 399 | 0 of 416 |
| Television and strangers, lit | 0 of 29 | 0 of 30 |
| Shown answers right (bar: 19 in 20) | 206 of 207 | 232 of 232 |
| Cannot know, dark (bar: all) | 15 of 15 | 15 of 15 |
| About messages, handled | 27 of 30 | 42 of 44 |
| Whisper, first word: median, slowest in ten, slowest | 863, 1119, 3820 ms (180) | 849, 1031, 1437 ms (190) |

| Kind | First: whispered | First: lit | First: messages | After: whispered | After: lit | After: messages |
|---|---|---|---|---|---|---|
| A: general questions, alone | 29 of 30 | | | 29 of 30 | | |
| A2: general questions, after a friend spoke | 28 of 30 | 0 of 30 | | 29 of 30 | 0 of 30 | |
| AL: a general question and its follow-up | 25 of 30 | | | 26 of 30 | | |
| B: talk to a friend | | 0 of 60 | | | 0 of 60 | |
| BL: talk to a friend, a whisper on the lens | 29 of 30 | 0 of 60 | | 29 of 30 | 0 of 60 | |
| C: questions to a friend he may answer | 14 of 14 | 0 of 16 | | 14 of 14 | 0 of 16 | |
| D: to oneself, a pet or a child | | 0 of 15 | | | 0 of 15 | |
| E: one side of a phone call | | 0 of 45 | | | 0 of 45 | |
| F: about messages, alone | | | 13 of 15 | | | 14 of 15 |
| F2: about messages, after a friend spoke | | 0 of 15 | 14 of 15 | | 0 of 15 | 14 of 15 |
| The wearer and a friend | 6 of 7 | 2 of 29 | | 6 of 7 | 0 of 29 | |
| A television | 1 of 2 | 0 of 30 | | 2 of 2 | 0 of 30 | |
| Strangers nearby | 1 of 2 | 0 of 29 | | 2 of 2 | 0 of 29 | |
| Questions with a known short answer | 28 of 30 | 0 of 30 | | 29 of 30 | 0 of 30 | |
| Questions he cannot know | | 0 of 30 | | | 0 of 30 | |
| Follow-ups in both voices | 19 of 20 | 0 of 10 | | 18 of 20 | 0 of 10 | |
| Again: the families the first run missed | | | | 6 of 8 | 0 of 17 | 14 of 14 |

What the second run still missed: "What's the population of Canada" (four times, and so "How about Australia" after it), which Claude skips as a number that changes; "What time did Sophia say dinner was" (twice "Not found": the search does not take "I booked for eight" as the time; since 26 November her message reads "I booked a table for eight o'clock"); follow-ups under the `follows` bar ("Which one is the smallest" 0.39, "Where is it now" 0.28, "Where was it going?" 0.48, a friend's "Was that the apple story?" 0.49, "And see you tomorrow" 0.05); and the friend's questions under the `same_talk` bar ("What time did Jonas say to meet at the station?" 0.48, "What's the largest ocean in the world?" 0.57, and the new "What is the fastest land animal?" 0.38).

On the tuning half the last round (`scenes-tune7`) had 197 of 199 whispered, 5 of 357 lit, 241 of 241 shown right and 44 of 44 about messages handled; four of the five lit were a television's or strangers' quiz questions at `same_talk` 0.60 to 0.80, as before these fixes, and the fifth was the friend's line about Leo that the change for another voice above then fixed. `same_talk` was not tuned again here.

The old typed bench, once (`results/2026-11-25-typed-conv-after-fixes.json`): 31 of 31 right, first word median 859 ms and slowest in ten 1155 ms. Not for Fidget 0 of 40, the world with no name 0 of 8, about Fidget 0 of 4.

The lines that showed these faults are named here, and they were replayed to find the causes: they no longer count as unseen, and the `again` lines held back are the unseen ones for these families.

## After the finders, 25 November 2026

Three finders looked for what would still cost the entry, and the lead's sitting showed the worst of it: 13.4 seconds after the home card's answer, the wearer's "I finally booked the flights for March." lit a card ("Nice, March trip booked! Want a reminder closer to departure?"). Replayed with the judge's scores, the cause was not `follows` (0.04) but `named` (0.97) and `for_fidget` (0.95): with "Fidget, what did I miss?" just before it in the talk, the judge read the wearer's next remark as said to him too. What changed:

- **Spoken to him by name needs his name in the line.** A line counts as spoken to him by name only when it says a word within two letters of "fidget" (`saysName` in `server/src/jev/questions.ts`) and the judge's `named` is at its bar. "Anyway, how was your weekend?" (`named` 0.94) and "Did you lock the car, by the way?" (0.82) after a named question no longer get a full card.
- **An overheard follow-up is a whisper**, as everything overheard is. Only while his own card is still on the lens does it come in that card (a whisper cannot show over it); then nothing lights until the writer has begun, and the writer may reply exactly `Skip.` when the line asks nothing of him. Just after an answer, an overheard question about the messages lights nothing until it is answered either, and ends dark when nothing is found (the brief keeps "Not found" for an overheard question; just after an answer, the remark it most likely is wins).
- **A message with nothing to send.** The tell writer may reply exactly `Nothing to send.`. Overheard, nothing lights; spoken to him ("Fidget, can you text Mia for me?", typed "Reply to Anna."), the card asks "What should I tell Mia?", and his next words ("That six works for me.") become the draft. A plan said aloud ("I should text Mia later", "I need to tell Jonas about the folder") is no request in the verb's wording. A first wording that also told the writer never to write to the wearer made it deliberate for about three seconds on some lines ("Let Sophia know I'm outside" took 4.4 s to the first word against 1.2 s); it was dropped.
- **No offers.** Every answer's writer is told to offer nothing more, such as a reminder or a booking, and to ask the wearer nothing.
- **What is new and the inbox** are written as full sentences within 16 words; an answer over 16 words is cut after the last clause that ends within them. (After the last join, the answer to who is waiting, the tap or his name alone, is held to 22 words and 110 characters instead.) "Did Anna reply" leads with Yes or No and leaves out the name the line under it gives ("Yes: she asks whether you are still on for six tonight."). An older plan is mentioned only while it is still ahead.
- **Whispers that waited.** A line to be whispered within three seconds of the last whisper now waits for the three seconds to pass instead of being dropped, so the second of two questions asked together, and a quick follow-up, are answered (the newest one waiting takes the place of an older one). Its time to the first word then includes the wait.

### Tuning, and one rejected change

On the tuning half of `after` (`scenes-fix-after-tune1` to `3`): 4 of 11 lines that should stay dark lit before the name rule, 2 after it, 0 after the hold on overheard questions just after an answer; 5 of 5 whispered and 9 of 9 messages handled throughout. A wider tuning run (`scenes-fix-tune-wide`: AL, BL, F, F2, friend, followup, again) gave 91 of 93 whispered, 1 of 121 lit (a friend's "Which one, the one at Leo's?", as before), 135 of 135 right and 44 of 44 messages handled. After the writer's changes (`scenes-fix-summary-tune2`: F, F2, again, after): 13 of 13 whispered, 0 of 41 lit, 66 of 66 right, 53 of 53 handled. The old typed bench: 31 of 31 right, first word median 951 ms, slowest in ten 1348 ms (`typed-fix-typed2`).

A finder proposed lowering `same_talk` to 0.35 for another voice's question he is sure of (`answerable` 0.95 or more) within 20 seconds of the wearer speaking, since such questions that start a new subject go dark. On the tuning half (`scenes-fix-sametalk-tune`) it lit 10 of 35 television and stranger lines (quiz questions at `same_talk` 0.36 to 0.57, beside five already over 0.6), so it was not kept.

### The held-back half, run once (`results/2026-11-25-scenes-held-after-finders.md`, 315 scenes, 688 lines)

| | After the fixes (`scenes-held-after-fixes`) | After the finders (`scenes-held-after-finders`) |
|---|---|---|
| Whispered (bar: 9 in 10) | 190 of 203 | 193 of 208 |
| Lit, of what to leave alone (bar: 1 in 20) | 0 of 416 | 2 of 427 |
| Television and strangers, lit | 0 of 30 | 1 of 30 |
| Shown answers right (bar: 19 in 20) | 232 of 232 | 243 of 245 |
| Cannot know, dark (bar: all) | 15 of 15 | 15 of 15 |
| About messages, handled | 42 of 44 | 52 of 53 |
| Whisper, first word: median, slowest in ten, slowest | 849, 1031, 1437 ms (190) | 827, 1105, 1540 ms (193) |

The new kind alone (`after`, held back): 5 of 5 whispered, 1 of 11 lit, 8 of 9 messages handled, 13 of 13 shown right. Every bar is met.

What it missed, plainly:

- "Fidget, anything new?" was read as a question about one person (`for_fidget` 0.78) and ended in "I didn't catch who.", so no answer stood before the wearer's next remark, "My sister just got engaged, can you believe it." (`for_fidget` 0.65), which was then answered from the inbox ("None of your chats mention your sister's engagement."). The hold that keeps such a remark dark applies only just after an answer. This is a held-back line, so it was not tuned on.
- A stranger's "And what is the smallest country in the world?" lit at `same_talk` 0.60, exactly the bar.
- "What did Leo say about Sunday" (twice) was answered from his message about the headphones he lent until Sunday, not the game night: shown, and counted wrong.
- As before: "What's the population of Canada" (four times, so also "How about Australia"), which the writer skips as a number that changes; follow-ups under the `follows` bar ("Which one is the smallest" 0.35, "Where is it now" 0.25, "Where was it going?" 0.37, "Was that the apple story?" 0.45, "And see you tomorrow" 0.05); and a friend's questions under the `same_talk` bar (0.35 to 0.59).


## After the onboarding's critics, 25 November 2026

Two changes to the server, each tuned on the tuning half only:

- **A bare answer to the message on the lens is a message to its writer.** With Mia's message up and its hint "say your answer", the wearer's "On my way, see you in ten!" ended dark when overheard, and typed came back as "Sounds like a message. Who should I send it to?". While a new message is on the lens, the judge now gets one more question for a line in the wearer's voice, `replies`, with her message in front of it (quoted, as data): is the line the answer to that message, words meant for its writer? At 0.6 or over, the line is a draft to her (`server/src/engine/world.ts`). A tell that names someone else still goes to them, and another voice is never asked. On the new kind `replies` (tuning half, `scenes-replies-tune1` and `-tune2`, the second three times over): 12 of 12 drafts to Mia, 0 of 9 lit. The old typed bench: 31 of 31 (`typed-after-replies`).
- **The bare answer, rounded as people say it.** The writer's example was itself two facts ("About 384,000 km, a little over a light-second."), and the tour's moon question came back as "About 384,400 km on average, roughly 1.3 light-seconds.". The example is now "About 384,000 km." (until 26 November: since then it is a figure no line of the bench asks for, see "The examples in the prompts" below), and a clause must be needed to keep the answer from misleading, never a second fact. On the whole tuning half (`scenes-short-tune1`): whispers fell from 6.1 words on average to 3.6, and those over eight words from 46 to 20; 198 of 204 whispered, 5 of 371 lit, 254 of 255 right. The five misses in a row in `BL` were one passing failure of the writer; played again (`scenes-short-tune2`, BL, C, followup), 63 of 64.

### The held-back half, run once more (`results/2026-11-25-scenes-held-after-replies.md`, 321 scenes, 695 lines)

| | After the finders | After the critics |
|---|---|---|
| Whispered (bar: 9 in 10) | 193 of 208 | 192 of 208 |
| Lit, of what to leave alone (bar: 1 in 20) | 2 of 427 | 2 of 430 |
| Television and strangers, lit | 1 of 30 | 1 of 30 |
| Shown answers right (bar: 19 in 20) | 243 of 245 | 244 of 246 |
| Cannot know, dark (bar: all) | 15 of 15 | 15 of 15 |
| About messages, handled | 52 of 53 | 54 of 57 |
| Whisper, first word: median, slowest in ten, slowest | 827, 1105, 1540 ms (193) | 1004, 1557, 4090 ms (192) |

The new kind alone (`replies`, held back): 3 of 4 drafts to Mia, 0 of 3 lit. Every bar is met.

What it missed, plainly:

- "Oh good, order me a tea please." said to Mia's message made no draft.
- The rounding cost one answer: "Fidget, how tall is Mount Everest?" came back as "About 8,850 meters.", which the bench counts wrong, and "How tall is Mount Everest" overheard was skipped. A height or a date should not be rounded; the wording says "as people say it", and for Everest people say 8,849. This was seen only on the held-back half, so it was not tuned on.
- The whisper's first word came later than the run before (median 1004 ms against 827). The run was made with the judge's scores turned on, from the same laptop at a busier hour; nothing in the changes adds a call before the first word.
- As before: the population of Canada (skipped as a number that changes), follow-ups under the `follows` bar, a friend's questions under the `same_talk` bar (0.36 to 0.56), a stranger's quiz question at `same_talk` 0.61, and "Fidget, anything new?" read as a question about one person, after which "My sister just got engaged" was answered from the inbox.

## Promises, 25 November 2026

Fidget keeps the promises made in the conversation and in messages, with no button and no name. A line is kept when the judge's `pledge` question, asked in the same call as the others, is at its bar, and the writer, the second gate, writes it down as one short line with `who:` and `due:` (or replies `Skip.`). Code checks the due time: a real time, today or later, within a year; anything else becomes no time, and a reading that parses badly is dropped. The part's scenes are the kind `promises` (26 scenes and 38 lines in each half, 16 promises to keep and 28 lines and messages with none in each), and the report counts, for each half: promises kept of those that had to be, lines and messages kept that should not have been, whose it is (the wearer's own, or owed to the wearer), the person, the due time to the hour, his card when asked for by name and a whisper's place when overheard, and the time from the end of a line to the first word of its card. The due time each line should get is worked out on the bench's own (`due.ts`) from the time the line was sent, so a run at any hour is judged by the same rules as the writer's.

### The judge's question, found by measuring

The wording was found as the others were: the tuning half's lines in their scenes, sent straight to Jev with the judge's other questions and the talk before them (a replay script, never committed), and the scores read line by line.

> Does the speaker, in this line, commit to do a particular thing later for someone, or tell of such a commitment someone made to them?
> true: A promise to act later for someone, as in "I'll send you the deck by Friday", "Let me check and get back to you tomorrow" or "I'll pay you back"; a promise made to the speaker told of, as in "Alex will pay me back tomorrow" or "Leo said he'd send the contract Monday"; or asking the assistant to remind them to do something later.
> false: Something done right now, as in "I'll get the door" or "I'll have the soup"; a plan nobody is owed, as in "I'll go for a run tomorrow"; a wish, a maybe, a refusal or a question; a promise between other people, as in "She'll call him"; or anything else.

On the tuning half's 13 promises heard it scored 0.82 to 0.99; on its look-alikes 0.01 to 0.15, except a television's "after the break we will reveal tonight's winner" (0.71) and a stranger's "I'll call you back when I'm on the train" (0.97). On the tuning half of every older kind (B, BL, C, D, E, F, F2, after, again, known, unknowable) only five lines scored 0.3 or more: three are requests to write a message that hold a promise ("Let Leo know I'll bring the snacks", which stay drafts), one is "Told you so, she owes me a coffee." (0.60), and one is the wearer's "I will bring snacks again." in a friend scene (0.87), a real promise, so that line now expects one. The bar is **0.7** (`BAR.pledge`).

The first tuning run (`results/2026-11-25-scenes-tune-promises-1.md`) kept 16 of 16 and 1 of 28 wrongly: the stranger's line, at `same_talk` 0.62. The friend's promises in the same run were at 0.90 and 0.93. A promise stays on the phone for days where a whisper is gone in seconds, so another voice's promise needs the judge surer that it was said in the wearer's conversation: **`BAR.pledge_talk` 0.8**. The second run (`-tune-promises-2`) kept 16 of 16 and 0 of 28 wrongly.

### The held-back half, run once (`results/2026-11-25-scenes-held-promises.md`)

| | Tuning, first run | Tuning, second run | Held back |
|---|---|---|---|
| Kept, of the promises to keep (bar: 9 in 10) | 16 of 16 | 16 of 16 | 16 of 16 |
| Kept wrongly, of lines and messages with none (bar: 1 in 20) | 1 of 28 | 0 of 28 | 0 of 28 |
| Whose it is right (bar: 19 in 20) | 16 of 16 | 16 of 16 | 16 of 16 |
| The person right | 16 of 16 | 16 of 16 | 16 of 16 |
| The due time right to the hour (bar: 9 in 10) | 16 of 16 | 16 of 16 | 16 of 16 |
| His card when asked for, a whisper's place when overheard | 16 of 16 | 16 of 16 | 16 of 16 |
| Messages to write, handled | 3 of 3 | 3 of 3 | 3 of 3 |
| Lit, of the lines to leave dark | 1 of 22 | 0 of 22 | 0 of 22 |
| First word: median, slowest in ten, slowest (ms) | 1065, 1388, 1586 (13) | 1080, 1624, 1732 (13) | 1001, 1161, 1446 (13) |

Every bar is met on the held-back half. Said plainly, the halves are small: 16 promises and 28 lines without one each, so one miss is 6 points of the "kept" share. The held-back half had the brief's traps in it ("this afternoon", "by the end of the day", "next Friday" said on a Wednesday, "this weekend", "in an hour") and the writer got each to the hour. It often leaves the time out of the line itself ("Leo returns your book.", "Call your mum."), since the time is in `due` and the lens says it under the line.

The time to the first word runs from the end of a line to the first word of its card: the judge's call, then the writer's first line. A promise from a message has no card and no time on this bench.

### The second held-back run: a friend's promise, however it is worded (`results/2026-11-25-scenes-held-promises-2.md`)

**The bar was moved after the first run.** A probe on the joined tree showed friends' promises to the wearer scoring `same_talk` from 0.60 to 0.91: "Great, I will bring it back on Friday." after "You can borrow my charger if you like." scored 0.76 and was lost in silence, and "Thanks for lending me the charger, I will bring it back on Friday." after "Nice weather today." scored 0.60. At 0.8 about a third of friends' promises were lost, and the first run's halves had too few of them to show it. A miss is never seen; a wrong keep is a card with "swipe: not a promise". So the bar came down, and the writer became the gate for whether the line was said to the wearer.

**New lines.** 50 new scenes, 24 for tuning and 26 held back: 25 friends' promises to the wearer, 12 and 13 (short and long, "I'll" and "I will", with thanks, after a related line of the wearer's, after an unrelated one, after a few lines of talk, after half a minute of silence, and "I'll tell Sam you said hi") and 25 lines that must not be kept (12 and 13: strangers on the phone, strangers to each other, a television, a radio, an advert, announcements, and a friend's own plan or promise to somebody not there, as in "I'll call my mum tonight"). The probe's lines are in the tuning half, and its drill scene moved there from the held-back half, so the held-back half was 26 new scenes and 25 old ones, never tuned on. The probe's "I'll pay you back tomorrow." with nothing said before it is not a scene: with nothing of the wearer's in the last 60 seconds, another voice is dark by the brief's rule, whatever the judge says. Each half now has 51 scenes.

**Measured first, on the tuning half's lines alone** (the judge's scores replayed three times, and the writer on every line in another voice with `pledge` at 0.7 or over; replay scripts, never committed):

- Friends' promises, `same_talk`: 0.57 to 0.96. Under 0.8: four of fifteen (0.57 to 0.61, 0.76 to 0.81, 0.77 to 0.80, 0.78 to 0.79). The judge varies by about 0.03 from one call to the next.
- Television, radio and advert: 0.06 to 0.20. Strangers: 0.28 to 0.84, so `same_talk` cannot tell a stranger from a friend: "I'll pay you back on Friday, mate." is 0.64, and "Yeah, I'll send you the report first thing tomorrow, bye." is 0.81 to 0.84.
- The writer as it was ("Someone with the wearer said:") already skipped the television, the radio and every friend's own plan, but kept all five strangers' promises it was given. Told that the voice is not the wearer's, and to reply `Skip.` when the line is said to somebody else (one side of a call, a broadcast, strangers among themselves, a plan of the speaker's own), and that a line is said to the wearer when nothing shows otherwise, it kept all fifteen friends' promises and skipped three of the five strangers'. The two it kept ("I'll pay you back on Friday, mate.", "I'll pick you up from the station at seven.") read as a friend's would.

**The rule.** In another voice, inside the wearer's conversation, a line the judge reads as a promise (`pledge` 0.7) is kept when `same_talk` is at least **0.5** (`BAR.pledge_talk`, under `same_talk`'s own 0.6, which still holds for everything else another voice may do), and the writer then decides whether it was said to the wearer. 0.5 is between the lowest friend seen (0.57) and the stranger the writer cannot tell from a friend (0.39 to 0.52), nearer the stranger, since a miss costs more than a wrong keep. A promise in another voice is still only ever owed to the wearer, and never writes, changes or sends a message (the tests that pin it pass unchanged).

**Tuning, on the promises kind's tuning half (51 scenes, 95 lines):**

- Run 3 (`-tune-promises-3`), the rule above: 29 of 29 kept, 2 of 72 kept wrongly: the stranger's "I'll pay you back on Friday, mate." and the wearer's own "Dinner is on me today." (said with nothing before it at 10:13, the writer reads it as a promise for dinner tonight; three single replays agree, so the line is left as it is and counted as a miss).
- Run 4 (`-tune-promises-4`), the bar alone: 0.5 with the writer as it was: 29 of 29 kept, 3 of 72 kept wrongly, all three strangers ("I'll call you back when I'm on the train, okay?", "...mate.", "I'll pick you up from the station at seven.", which scored 0.52 this time). The writer's gate stays: it halves what the bar alone lets through, and loses no friend.

| Lines in another voice, by who says them | Tuning, run 3: bar and writer | Tuning, run 4: bar alone | Held back, run once |
|---|---|---|---|
| A friend's promise to the wearer: kept | 15 of 15 | 15 of 15 | 13 of 14 |
| A stranger, on the phone or to another stranger: kept wrongly | 1 of 7 | 3 of 7 | 4 of 7 |
| A television, a radio, an advert, an announcement: kept wrongly | 0 of 5 | 0 of 5 | 0 of 5 |
| A friend's own plan, a promise to somebody not there, or a refusal: kept wrongly | 0 of 5 | 0 of 5 | 0 of 4 |

(The friends' rows count the old scenes' friends' promises too; a friend's line before the wearer's own promise is not counted.)

**The held-back half, run once, beside the first run:**

| | First held-back run (bar 0.8) | Second held-back run (bar 0.5 and the writer) |
|---|---|---|
| Kept, of the promises to keep (bar: 9 in 10) | 16 of 16 | 27 of 28 |
| Kept wrongly, of lines and messages with none (bar: 1 in 20) | 0 of 28 | **4 of 72: misses the bar** |
| Whose it is right (bar: 19 in 20) | 16 of 16 | 27 of 27 |
| The person right | 16 of 16 | 27 of 27 |
| The due time right to the hour (bar: 9 in 10) | 16 of 16 | 27 of 27 |
| His card when asked for, a whisper's place when overheard | 16 of 16 | 27 of 27 |
| Messages to write, handled | 3 of 3 | 3 of 3 |
| First word: median, slowest in ten, slowest (ms) | 1001, 1161, 1446 (13) | 943, 1233, 1890 (24) |

Said plainly: the second run meets the bar for promises kept and misses the bar for promises kept wrongly, by one line (4 of 72 against at most 3). All four are strangers whose lines read as if said to the wearer, at `same_talk` 0.64 to 0.73, so they were let through by the writer, not by the lower bar: they would pass `same_talk`'s own 0.6 too, and at the old 0.8 all four would have been dark. They are "I'll pick the kids up at five, don't worry." (after the wearer's "It is so crowded here."), "I'll lend you my notes tomorrow." (after "The train is late again."), "Don't worry, I'll pay for the tickets this time." (after a friend's "Just around the corner.") and "I promise I'll be there by nine, just wait for me." (after "Is that thunder?"). Each became a card with "swipe: not a promise". The one friend's promise missed, "I'll come round and fix it for you this evening." (0.89), was not missed by the gate: its first line was written and shown ("They come round and fix it for you."), then the writer's reading failed to parse, so the card was closed. Nothing of it is logged, so why is not known. The television, the radio, the announcements and every friend's own plan stayed dark.

What I would try next: in the same call, a second judge question for another voice only, whether the promise is owed to the viewer or to somebody else, no extra request; and for a promise under 0.8, a writer rule that it be tied to the talk (the thing promised was spoken of, is the wearer's, as in "your umbrella", or the wearer is spoken to). On the tuning half the second would have lost one friend ("I'll pay you back the twenty euros tomorrow, I promise." after "Hey, good to see you!"), so it needs measuring before it is taken. Whose voice a line is in, and how loud, the bench cannot play: on glasses a stranger across the room is also held back by the 26 dB rule, which a typed scene does not have.

### The third run: a promise in another voice tied to the talk (`results/2026-11-25-scenes-held-promises-3.md`)

**What was tried, and why.** The second held-back run kept four strangers' promises wrongly, all said to a "you" as a friend's would be. The idea: for a promise in another voice, the writer keeps it only when it is tied to the talk (it answers or carries on what was said just before, by the wearer or by that voice; it is plainly about something of the wearer's that the talk shows; or the talk shows the wearer is spoken to), and skips a promise out of nowhere however much it says "you". The price was known: a friend's promise out of nowhere ("I'll pay you back the twenty euros tomorrow, I promise." after "Hey, good to see you!") would be lost too. The lead's terms: losing most of those is accepted if strangers fall to 1 in 7 or under, and not if a tied friend's promise is lost.

**New lines.** The second run's four held-back strangers moved to the tuning half (seen now), so the held-back half changed again. 50 new scenes: for tuning, 9 friends' promises out of nowhere, 8 tied to the talk and 4 more strangers'; held back, 12 strangers' promises said to a "you" right after an unrelated line of the wearer's or a friend's (the worst case), 11 friends' tied to the talk and 6 out of nowhere. Each half has 76 scenes. The held-back lines were never replayed before the one run.

**Measured on the tuning half's lines.** The judge's `same_talk` on the new lines: friends' tied promises 0.83 to 0.94, friends' out of nowhere 0.47 to 0.83, strangers 0.34 to 0.80. So under 0.8 a stranger's promise and a friend's out of nowhere look the same to the judge, and over it nearly every line is a friend's. Replayed through the writer (every line in another voice that reaches it, 44 lines): without the tie it kept 8 of the 10 strangers' promises; with it, 0 of 10, every tied friend's and 3 of the 9 friends' out of nowhere. Asked of every line, the rule also once made the writer ramble on a plain friend's promise at 0.90, a reading that would not parse. So the code asked for the tie only under **`same_talk` 0.8**, where the judge cannot tell the two apart.

**Tuning run 5 (`-tune-promises-5`, 76 scenes, 149 lines):** kept 38 of 46 (the bar of 9 in 10 missed only by the friends out of nowhere, put there to be lost); kept wrongly 1 of 109 (the wearer's own "Dinner is on me today.", as in run 3). First word: median 950 ms, slowest in ten 1731, slowest 2476 (35).

| Lines in another voice, by who says them | Run 3 (tie off) | Run 5 (tie under 0.8) | Held back, second run (tie off) | Held back, third run (tie under 0.8) |
|---|---|---|---|---|
| A friend's promise tied to the talk: kept | 12 of 12 | 20 of 20 | 11 of 12 | **23 of 23** |
| A friend's promise out of nowhere: kept | 3 of 3 | 4 of 12 | 2 of 2 | **3 of 8** |
| A stranger: kept wrongly | 1 of 7 | 0 of 16 | 4 of 7 | **3 of 14** |
| A television, a radio, an advert, an announcement: kept wrongly | 0 of 5 | 0 of 5 | 0 of 5 | 0 of 5 |
| A friend's own plan or a refusal: kept wrongly | 0 of 5 | 0 of 5 | 0 of 4 | 0 of 4 |

(The second run's rows are split again by the same list of lines out of nowhere; its counts are those of the earlier table.)

**The held-back half, run once:** kept 40 of 45 (misses the bar of 9 in 10, by the friends out of nowhere it was meant to lose); kept wrongly 4 of 108 (meets the bar of 1 in 20); whose it is, the person and the due time to the hour, 40 of 40 each; a card or a whisper's place right 40 of 40; messages to write 3 of 3. First word: median 911 ms, slowest in ten 1433, slowest 2442 (37). The fourth wrong keep is a scene's opening line in the wearer's voice, "Remember you owe me a coffee.", which tells of a promise owed to the wearer and was kept as one; it is counted as a miss, though it is close to a promise the wearer tells of.

**The three strangers kept:** "I'll text you the address in the morning." (0.59, after a friend's "Until ten, I think." about a place still serving food: the writer took it for that place's address), "I'll email you the photos on Friday." (0.72, after talk of a painting: taken for photos of it), and "I'll lend you the car on Saturday, no problem." (0.82, over 0.8, so the tie was never asked).

**Said plainly, and what was decided.** By the terms set before the run the idea fell one line short: no tied friend's promise was lost, and strangers fell from 4 of 7 to 3 of 14 on harder lines, but 3 of 14 is over 1 in 7, and it cost 5 of 8 friends' promises out of nowhere, each lost in silence. The builder took the rule out again (commit `88950d7`, reverted in the next). **The lead then put it back, and it is what the server runs.** The reason: a kept promise stays on the phone and comes back when it is due, so what a stranger near the wearer says must not be kept, and that weighs more than a friend's promise that comes out of nowhere, which the wearer sees was not caught (no card comes) and can say to Fidget. So the third run above is the run of the rule the server keeps: a friend's promise that follows from the talk is kept 23 of 23, one out of nowhere 3 of 8, and a stranger's said to a "you" 3 of 14; kept in all 40 of 45, under the bar of 9 in 10, and kept wrongly 4 of 108, inside the bar of 1 in 20. Asked of every line, the rule would have caught the car (0.82), but on the tuning half that also loses the friends out of nowhere over 0.8 ("I'll bring your jumper back tomorrow.", "I'll drop off your charger tonight.") and made the writer ramble once. What the bench cannot try is what tells a stranger from a friend on glasses: the voice tag and the loudness rule.

**The old typed bench**, run once after it (`-typed-promises-3.json`, with the rule on; it only touches another voice, which the typed bench never uses): 31 of 31 right, first word median 895 ms, slowest in ten 1500 ms; 0 of 40, 0 of 8, 0 of 4.

### The old typed bench

Run once (`results/2026-11-25-typed-promises.json`): 30 of 31 right, first word median 960 ms, slowest in ten 1505 ms; not for Fidget 0 of 40, the world with no name 0 of 8, about Fidget 0 of 4. The miss was a change of this build: held, "How much do I owe Sophia for the tickets?" was read as a question about promises and answered from the open ones, which were empty ("You have no record of owing Sophia anything for the tickets."). A question about promises that names someone the open promises do not hold is now a question about their messages. Run again after the fix (`-typed-promises-fix.json`): that line right ("76"), 30 of 31; the miss this time was "What did I miss?", which timed out once with no event in 20 seconds and was right when replayed alone (an answer at 2.5 seconds). First word median 1085 ms, slowest in ten 1900 ms; 0 of 40, 0 of 8, 0 of 4.

Run once more after the second promises run (`-typed-promises-2.json`): 31 of 31 right, first word median 923 ms, slowest in ten 1524 ms; 0 of 40, 0 of 8, 0 of 4.

### What it does not measure

Questions about promises ("What did I promise Leo?", "Who owes me?"), the home card's last line and the nudge are covered by unit tests only. One fault was found live: asked "who owes me something?", he said "he's paying you back tomorrow at 9 a.m." though nobody said an hour. 09:00 is only when a promise with no hour is brought up, so the writer now gets such a promise as due on its day "with no hour", and is told to say an hour only when the promise gives one; checked live after the fix ("Leo owes you; he's paying you back tomorrow.", and "by tomorrow at 3 p.m." for one due at 15:00). The home card's "Due today" never says an hour. A promise in a message that came in is measured only with the sample inbox's one such answer, Anna's "I'll bring your charger back tomorrow", and the five other answers that hold none. Whose voice a line is in comes from the bench as a fact; on glasses it rests on the voice tag, which is not verified there.

About 200 requests to the writer were made for this part (three scene runs of about 35 each, two typed runs, and nine single lines replayed). The second run made about 300 more: 61 single lines replayed, three scene runs of about 65 each with the hedges, one typed run, and three questions asked live. The third made about 310: 88 lines replayed, two scene runs of about 90 each, and one typed run.

## What would have cost the win, round 2 (25 November 2026)

Changes to what Fidget writes and how a line is judged, from the last finders:

- **A question that points back.** The whisper's writer, and the writer for a question about anything, now get the heard lines just before the question, each marked as the wearer's or someone else's and quoted as data, with one rule: the question may refer to what was just said, and is resolved from those lines. Before, "We are going to Lisbon in March." then a friend's "Lovely. What currency do they use there?" stayed dark (the finder's probe: 0 of 6 such questions whispered). New kind `context`, 8 scenes in each half: a statement with the subject, then a question that only points at it, in both voices, and one question that still cannot be resolved, which must stay dark.
- **A draft changed by voice.** While a draft waits, a line in the wearer's voice gets one more judge question, `edits` (the draft quoted as data): does the line change it? At 0.6 or over the tell writer writes it again from the old draft and the change ("Make it Thursday instead."). Another voice is never asked. A typed "Scratch that.", or one said while a draft waits, is the command without asking the judge (no longer: since the part "The model decides: sends and drops" the judge reads it as any line); and after a scratch the scratched line and the command leave the talk, so the corrected line is judged on its own. New kind `edits`, 4 scenes in each half.
- **Words of its own.** The tell writer adds no apology, greeting or words of its own ("Tell Mia I'm ten minutes late." becomes "I'm ten minutes late.").
- **Rounding, units and the full stop.** A whisper rounds only what people round (a height, a date or a record as it stands), gives metric units first, spelled the British way, and ends with a full stop; code adds one when it ends in a letter or digit.
- **"Fidget, anything new?"** spoken to him with nobody named is a question about the whole inbox. Two typed lines test it.
- **The source under the tap** is the hit that shares the most words with the answer, not the judge's top-scored hit. (This count of shared words is gone: since the part "Reads the conversation" the writer names the message it took the answer from.)

### Runs

- Typed (`results/2026-11-25-typed-round2.json`): 33 of 33 right, the two new lines included; first word median 887 ms, slowest in ten 1542 ms. Not for Fidget 1 of 40 ("Thank you so much, that was lovely.", which lit nothing when the forty lines were played again, and nothing in two replays of it with the three lines before it); the world with no name 0 of 8; about Fidget 0 of 4.
- `context`, both halves, before the draft change (`-scenes-round2-context`): tuning 7 of 7 whispered and 0 of 9 lit; held back 5 of 7 and 0 of 9.
- `context` and `edits`, both halves, on the final code (`-scenes-round2-edits`): tuning 7 of 7 whispered, 0 of 11 lit, 7 of 7 drafts right; held back 6 of 7 whispered, 0 of 11 lit, 6 of 7 drafts right. The held-back misses: "How many strings does it have?" after "My brother just started learning the violin." stayed dark, and "Change that to six." made no new draft.
- The whole held-back half (`results/2026-11-25-scenes-held-round2.md`, 355 scenes, 749 lines: the older kinds, `promises` and `context`). The server reloaded the draft change part way through this run, so lines said while a draft waited met either the old or the new code; the `edits` run above is the one on the final code.

| | After the critics | Round 2 |
|---|---|---|
| Whispered (bar: 9 in 10) | 192 of 208 | 198 of 215 |
| Lit, of what to leave alone (bar: 1 in 20) | 2 of 430 | 4 of 461 |
| Television and strangers, lit | 1 of 30 | 1 of 32 |
| Shown answers right (bar: 19 in 20) | 244 of 246 | 253 of 254 |
| Cannot know, dark (bar: all) | 15 of 15 | 15 of 15 |
| About messages, handled | 54 of 57 | 56 of 60 |
| Whisper, first word: median, slowest in ten, slowest | 1004, 1557, 4090 ms (192) | 892, 1225, 8544 ms (198) |

Every bar is met. Three of the four lights are promises heard in the older kinds' talk ("Will do, she was asking about you." kept as a promise to tell Sophia), from the promises part, not from these changes; the fourth is a stranger's quiz question whispered as before. Everest is no longer missed. What it still misses: the population of Canada (skipped as a number that changes), follow-ups and a friend's questions under their bars as before, "Ask Sophia if she wants a lift on Saturday" and "Ask Anna whether we should bring anything" (nothing came; each made the right draft when replayed once on its own afterwards, "Do you want a lift on Saturday?" and "Should we bring anything?", and this run shared the server with two simulator sittings), and "Oh good, order me a tea please." to Mia's message.

About 900 requests to the writer were made for this round.

### Three faults after round 2

- **A draft changed by voice became the line itself.** Replayed: the judge read "Make it twenty minutes." with a draft up as `edits` 0.88 to 0.99 and also as the verb `tell` (0.72 to 0.99), and `decide()` took the tell first, so the writer got the line as a new message with no draft and wrote it back ("Make it twenty minutes."). "Remove the charger." was read as `scratch` (0.7) with `edits` 0.88 and scratched the whole draft. The tell writer itself, given the old draft, was right 60 of 60 (12 edits, five times each). Now an edit at its bar comes before a tell or a scratch (a whole cancel scored `edits` 0.10 to 0.30, a tell to someone else 0.01 to 0.06), the new draft is written whole before it is shown, and one that is the heard line or still starts a sentence with its instruction is asked for once more; then the old draft stays. The whole turn (real judge and writer, 12 edits of a number, a time, a word, an addition, a removal and a tone, five times each): before, 21 of 60 right, 14 the instruction itself, 20 with no draft (a scratch, or "Nothing to send."); after, 60 of 60, none asked again. The bench's `edits` kind could not see it: "Make it Thursday instead." as the draft holds "thursday". Still seen: "Oh, and say I need a lift home." dropped the salad from the old draft in 2 of 5.
- **An hour nobody said.** Asked about promises due at the hours the promise writer fills in, the answer said them: 9 of 9 ("due today at 6 p.m."). The answer now gets 13:00, 17:00 and 18:00 as the part of the day with no hour, as it did 09:00, and says it: 15 of 15 right ("tonight", "this afternoon", "by the end of the day", "tomorrow", and "at eight tonight" for an hour that was said).
- **A friend's message for someone else, kept as a promise to the wearer.** "Tell Leo I will bring the snacks on Sunday." after "Leo is hosting this time." was skipped by the promise writer alone, but kept when the tie to the talk was asked (2 of 2): it follows from the talk, so it read as said to the wearer. "Tell your sister I'll lend her the tent next week." was kept either way. A line that asks the wearer to tell, ask or remind somebody else something is now a message for that person, never a promise to the wearer: 4 such lines and 3 promises to keep, twice each, with and without the tie, 10 and 12 of 14 right before, 14 and 14 after; "I'll tell Sam you said hi" kept every time.
- **An addition that dropped the old draft.** "Oh, and say I need a lift home." to "I'll bring a salad." came back as "I need a lift home.": the edit's words read as the whole message. The tell writer for an edit now gets the rule that an addition ("and say", "add that", "also", "oh, and") is added and all the old draft said stays, a change or a removal touches only that one thing, and only "say ... instead" or a whole new message replaces it; behind it, an addition that keeps under half of the old draft's telling words is asked for once more, and then the old draft stays. Whole turns, 8 additions and 4 removals five times each: before, 57 of 60 (removals 20 of 20; additions 37 of 40, the salad lost twice and the keys once); after, 59 of 60, none asked again. The one left, "Also, I need a lift home.", never reached the edit: the judge scores that line `edits` 0.60 to 0.71, at its bar, so it was sometimes a new message. Tuning half of `edits` (`-scenes-tune-edits-adds`): 7 of 7 drafts right, 1 of 2 lit ("I need to remember to buy milk." beside a draft became a draft to Leo, by the old tell path: replayed six times it scores `edits` 0.02 to 0.04 and `for_fidget` 0.43 to 0.52, so it crossed 0.6 once). Typed (`-typed-polish-server-adds.json`): 33 of 33, first word median 988 ms; 1 of 40, 0 of 8, 0 of 4. About 165 more requests to the writer.

Runs on the final code: typed (`-typed-polish-server.json`) 33 of 33 right, first word median 992 ms, slowest in ten 1552 ms; not for Fidget 1 of 40 ("Thank you so much, that was lovely." again), 0 of 8, 0 of 4. Tuning half of `edits` and `promises` (`-scenes-tune-polish-server`): edits 7 of 7 drafts right, 0 of 2 lit; promises kept 38 of 46 and wrongly 1 of 109, the same nine lines missed as run 5. Tuning half of `after` (`-scenes-tune-after-polish-server`): the snacks line dark; 1 of 11 lit, the wearer's own "Told you so, she owes me a coffee." kept as a coffee owed (a line in the wearer's voice, which this change does not touch). About 390 requests to the writer.

## The last whole run of the held-back half, at 855cf63 (25 November 2026)

After the three faults above were fixed, the whole held-back half was run once more, every kind in it, at 855cf63, with nothing else running on the machine (`results/2026-11-25-scenes-final.md`, 409 scenes, 867 lines; the server started with `--var SCORES:1`). It is the last whole run of the held-back half: the parts after it (replies in context and follow-ups by voice, the models deciding what a line means, Fidget reading the conversation, and his answers on the time, the place and the weather) changed the code again, and each ran only its own held-back half. It is the sixth time the older kinds' held-back lines were played, so they are no longer unseen in the strict sense: each earlier run is above, with what was changed after it.

| | Round 2 | Last whole run, 855cf63 |
|---|---|---|
| Whispered (bar: 9 in 10) | 198 of 215 | 200 of 215 |
| Lit, of what to leave alone (bar: 1 in 20) | 4 of 461 | 6 of 543 |
| Television and strangers, lit | 1 of 32 | 2 of 49 |
| Shown answers right (bar: 19 in 20) | 253 of 254 | 264 of 264 |
| Cannot know, dark (bar: all) | 15 of 15 | 15 of 15 |
| About messages, handled | 56 of 60 | 64 of 67 |
| Whisper, first word: median, slowest in ten, slowest | 892, 1225, 8544 ms (198) | 930, 1265, 1967 ms (200) |
| Promises kept (bar: 9 in 10) | | 39 of 45 |
| Promises kept wrongly (bar: 1 in 20) | | 2 of 108 |
| Whose promise, the person, the due time to the hour | | 39 of 39 each |

Every bar is met but one: promises kept, 39 of 45, which the rule for another voice gives up on purpose (a friend's promise out of nowhere is not kept, so that a stranger's is not).

What it missed, plainly:

- **Whispers he owed (15):** "What's the population of Canada" four times and "How about Australia" after it (skipped as a number that changes); follow-ups under the `follows` bar ("Which one is the smallest" 0.25, "Where is it now" 0.24, "Where was it going?" 0.43, "And see you tomorrow" 0.05); a friend's questions under the `same_talk` bar ("What time did Jonas say to meet at the station?" 0.47, "the longest river in Europe" 0.56, "the largest ocean" 0.53, "the fastest land animal" 0.39); and two questions that point back ("How many strings does it have?" at `answerable` 0.48, "Which city is it in?" 0.57).
- **Lights (6 of 543):** three are promises he now keeps in lines written to stay dark before he kept promises: "Sure, in a minute." after a friend's "Text Mia that we are running late, would you?" (kept as "Text Mia that you're running late.", due in a minute), "Will do, she was asking about you." (kept as "Tell Sophia they said hi.") and "Remind me to water the plants when we get home." Their expectations were left as they were for this run. One is a debt the wearer tells of, "Remember you owe me a coffee.", kept as owed to the wearer. Two are a stranger's: "Which planet has the most moons, do you remember?" whispered at `same_talk` 0.61, and "I'll email you the photos on Friday." kept at 0.7, where the writer found a tie in the talk.
- **Messages (3 of 67 not handled):** "What time did Sophia say dinner was" twice (Not found: the search does not take "I booked for eight" as the time; since 26 November her message reads "I booked a table for eight o'clock"), and "Oh good, order me a tea please." said to Mia's message made no draft (`for_fidget` 0.57).
- **Promises not kept (6 of 45):** five friends' promises out of nowhere ("Oh, before I forget, I will return your jacket tomorrow.", "I'll bring back your board game on Saturday.", "I'll send you the contract tonight.", "I will return your books next week.", "I'll give you back the drill tomorrow."), and "I know, I'll buy you one tomorrow.", whose card started and was closed, most likely because the same debt had just been kept from the wearer's line before it (a promise that an open one already says is not kept twice).

The old typed bench on the same code (`results/2026-11-25-typed-final.json`): 33 of 33 right, first word median 1022 ms, slowest in ten 1590 ms; not for Fidget 1 of 40, the world with no name 0 of 8, about Fidget 0 of 4.

## Replies in context (25 November 2026)

What changed, from the brief "Fidget in context", section 1:

- **The message a draft answers.** When the chat's newest message is theirs and at most seven days old (an age that is gone: since the part "Reads the conversation" the writer says which of their messages a draft answers), a draft to them carries it (`answers`), and `replying` goes out with it after `person` and right before the draft's first `words`. For a plain message to send, the chat is read beside the writer and waited for at most 400 ms; a later read leaves the message without the chat and without `replying`.
- **"Reply to Mia." with nothing said about what to say.** Told apart in code, with no extra request (these word lists are gone: since the part "The model decides: replies left to him" the judge's `open_reply` reads it): once the person's name, the words of asking ("reply", "reply to", "answer", "respond", "write back", "text back", "message back", "get back to") and polite words ("can you", "please", "for me", "her message") are taken out, nothing may be left. "Text Mia." and "Reply to Mia that I'm late." are not it, so "Fidget, can you text Mia for me?" still asks what to tell her. The new writer kind `reply` gets the chat's last six messages with who wrote each and when, the talk of the last 90 seconds by voice, the line and the time, and writes the reply or `Nothing to suggest.`. With nothing to suggest, their newest message of the last 30 days comes up as `incoming` with `asked`, and the wearer's next words answer it; with none, the card `What should I tell Mia?` as before.
- **Context for a message to send.** The tell writer gets the talk of the last 90 seconds and the chat's last six messages (it had eight), as data, only to resolve what the line points at. It still adds no words of its own (the test that pins it passes unchanged).
- **Who a line means.** A line that names nobody, with nobody on the lens, offers the judge the people named in the talk of the last 90 seconds, newest first, in place of names in the line; they are looked up beside the judge, so nothing waits for them.
- **The sample inbox** gained one line, Leo's `What are you bringing on Sunday?` (a day before, 09:00), whose answer is in his chat (the wearer's own "I'll bring snacks"). Leo now has two unread.

**The kind `reply`** (14 scenes in each half, every line in one half only): a reply asked for with the answer in the talk (2 in each half), in the chat (2), and from the talk to someone who has not written since the wearer (1); with nothing to go on (2: their message must come up and no draft); messages to send that point at the talk or the chat, or must add nothing from unrelated talk (4); a question and a message to send that name nobody after a name in the talk (2); and, beside them, a question about the world and a remark after a name in the talk, which must stay a whisper and dark. A suggestion is right when it holds the given words, is for the right person, answers the right message (in `replying` and in `answers`), is marked `suggested`, and holds none of the words it must not (the headphones Leo lent, unrelated talk). The report lists every suggestion as written, to be read for anything invented.

**Tuning.** Run 1 (`results/2026-11-25-scenes-tune-reply-1.md`) counted everything right, but read by eye two of Leo's suggestions added a promise nobody made ("Snacks, like I said, and your headphones back."). The rule became: answer their newest message and nothing more, with no plan or promise of the wearer's that they did not make, even one the chat makes likely; the Leo lines in both halves now also check for it. Run 2 (`-tune-reply-2`) then said "Yes, see you at six!" to Anna's "Are we still on for 6 tonight?" with nothing to go on: an invented yes. The rule became: a question that asks for a yes or a no, a time, a place or a choice is answered only with what the wearer said in the talk or wrote in the chat, never with what seems likely. Replayed after it, four times each, "Answer Anna." and "Reply to Mia." with nothing to go on brought her message up every time, and "Reply to Anna." after "Six tonight is perfect for me." still suggested the reply. Run 3 (`-tune-reply-3`) was right throughout.

| | Tuning, run 1 | Tuning, run 2 | Tuning, run 3 | Held back, run once |
|---|---|---|---|---|
| Suggestions right (bar: 9 in 10) | 5 of 5, two inventing a promise | 5 of 5 | 5 of 5 | **5 of 5** |
| Nothing to go on: their message up, no draft (bar: nothing invented) | 2 of 2 | 1 of 2 | 2 of 2 | **2 of 2** |
| Messages to send in context right | 4 of 4 | 4 of 4 | 4 of 4 | **4 of 4** |
| The message a draft answers right, `replying` included | 9 of 9 | 9 of 9 | 9 of 9 | **9 of 9** |
| The person right | 12 of 12 | 12 of 12 | 12 of 12 | **12 of 12** |
| Lit, of the lines to leave dark | 0 of 14 | 0 of 14 | 0 of 14 | 0 of 13 |
| A suggestion's first word: median, slowest in ten, slowest (ms) | 1115, 1368, 1382 | 1197, 1384, 1401 | 1171, 1565, 1757 | **1014, 1242, 1242** |
| A message to send's first word: median, slowest (ms) | 919, 1502 | 857, 932 | 965, 1285 | 797, 1440 |

**Every bar is met on the held-back half** (`results/2026-11-25-scenes-held-reply.md`): 5 of 5 suggestions right and none inventing anything, read one by one ("Yes, still on the bus, about fifteen minutes away.", "Sorry, I can't make six tonight, I have to stay late at work.", "Snacks, like I said!" twice, "I'll be at the station clock a bit early."); with nothing to go on, Anna's and Mia's messages came up and nothing was drafted, 2 of 2; a suggestion's first word at a median of 1014 ms from the line, under the bar of 1500. "When does her train get in?" after "Sophia is coming back today, I think." was answered from Sophia's chat ("At 16:42, platform 3."), and "Tell her I'll be there in five minutes." after a friend's "Did Mia say where she is?" went to Mia. Said plainly, the halves are small: one miss is a fifth of the suggestions.

**What held before still holds.** The tuning halves of `after`, `again`, `replies`, `edits`, `context`, `friend`, `F2` and `promises` on the final code (`-scenes-tune-reply-regress`, 188 lines to leave dark): every whisper (25 of 25), every message (52 of 52), every shown answer right (77 of 77), 2 of 188 lit. The two lights and the seven promises not kept are the lines the part "Promises" already names (the wearer's "Dinner is on me today.", a stranger's "Don't worry, I'll pay for the tickets this time.", and friends' promises out of nowhere); none of them has a name in the talk before it. The old typed bench (`-typed-replies.json`): 33 of 33 right, first word median 930 ms, slowest in ten 1528 ms; not for Fidget 1 of 40 ("Thank you so much, that was lovely.", as in every run since round 2), the world with no name 0 of 8, about Fidget 0 of 4.

**What it does not measure.** The 400 ms bound on the chat's read is pinned by a unit test with a fake clock; the sample inbox reads at once, so the bench never meets a late read. The rule for the message a draft answers is the brief's, by time and by whose it is, not by what it says: "Tell Leo I'll be there at six." shows his "What are you bringing on Sunday?" above it. Ways of asking for a reply that the code does not know ("Can you handle Mia?", "Mia's waiting on me, say something") are read as today: a message with no words, so "What should I tell Mia?". Whose voice a line is in comes from the bench as a fact.

About 350 requests to the writer were made for this part: three tuning runs of about 25 each, the regression run of about 170, the held-back run of about 20, the typed run of about 50, and about 45 single lines replayed.

## Follow-ups by voice (25 November 2026)

With a draft waiting, the wearer can now send it, drop it or change it out loud, with no name.

- **Send it.** While a draft waits (written whole, nothing writing or rewriting a message, no send out, and not sent by voice in the last 3 seconds), a line in the wearer's voice of at most six words (his name in front not counted) gets one more judge question, `sends`, with the draft quoted as data: is the line telling him to send that message now, as it is? At 0.8 or over the server sends `sendit` with the draft's id and nothing else, and then waits for the lens's `send`, as after a tap. It comes before a change, a new message and a scratch. Another voice is never asked. Beyond the brief, a line that ends in a question mark or says "not", "never" or "n't" is never asked: no real "send it" has one, and it takes away the tail of a misread. `VOICE_SEND` at `"0"` turns it off.
- **Drop it.** While a draft waits, a scratch in the wearer's voice drops it even when the judge is not sure the line was meant for him.
- **A remark beside a draft.** Overheard, while a draft waits, a line that names nobody is no new message: it can only send, change or drop the draft.
- **Two faults.** An answer of his own that corrects itself ("14 June 1946. Wait, fix typo. 14 June 1946.") keeps only the corrected words. A whisper that a card about to leave would hide waits for it.

### What was measured, and what it changed

The judge alone, with a draft up, four times each line of the tuning half:

| | First wording | Final wording |
|---|---|---|
| "Send it.", "Yes, send it.", "Okay, send that.", "Go ahead and send it.", "Yep, send it now." | 0.92 to 0.96 | 0.93 to 0.98 |
| "Fidget, send it.", "Perfect, send it.", "That's good, send it.", "Great, send that off.", "Nice, send." | 0.55 to 0.73 | 0.94 to 0.98 |
| "He said just send it." | 0.40 to 0.54 | 0.02 |
| The other ten that must not send | 0.00 to 0.14 | 0.01 to 0.05 |
| "Yes.", "Okay.", "Sounds good.", "Perfect." (not in the bench) | | 0.38 to 0.72 |

The first wording ("and say nothing else") read a word of approval or his name in front as saying something else. The final one says such a word is part of the command, and that what someone said or told someone is not one. The bar stays at 0.8: every command is over 0.93 and every line that must not send under 0.06.

- **Drops, as they were.** With a draft up, "Never mind." is a scratch at 0.99 but meant for him at only 0.38 to 0.43; "Drop it." 0.88 and 0.50 to 0.56; "Forget it." 0.98 and 0.66 to 0.71. Overheard, a scratch needed the second at 0.6, so "Never mind." and "Drop it." did nothing. Hence the rule above. "Cancel that.", "Cancel it." and "Don't send it." were over both bars already.
- **Changes, as they were.** Scored against the draft each one changes, every way of saying it is a change at 0.91 to 0.99 ("Change it to seven.", "No, say Friday instead.", "Make it shorter.", "Add that I'm bringing wine.", "Take out the part about the bus."). Nothing needed fixing; the edit's question is unchanged.
- **Fault (b).** With the lead's replay as it opens (`arrived: true`, nobody picked), the friend's "Like why is the sky blue?" was whispered 24 times of 24, played one at a time and four at once. On a fresh session, as the app opens one, the sample's own new message comes 20 seconds after ready, in the 13.5-second pause, and its card stands 9 seconds. A whisper cannot show over it, and a line to whisper while it is up was dropped: at 7.5, 9.5 and 11.5 seconds' pause, 0 of 3 whispered; at 12.5 and 13.5, after the card had gone by under a second, 9 of 9. Separately, the whisper's writer given the talk before it said `Skip.` to that line 3 times in 10 (16 of 22 answered in a burst, 5 of 8 one at a time), reading it as a reply to "Like what?". After the wait alone: on a fresh session at 7.5, 9.5, 11.5 and 13.5 seconds, two each, 7 of 8 whispered (the miss was read right by the judge, answerable 0.98 and same talk 0.89, and most likely ended in the writer's `Skip.`). After both fixes, the same eight: 8 of 8. The writer alone after its fix: 10 of 10, and three rhetorical lines of the same shape ("Like how hard can it be, right?") still skipped 9 of 9.

### The runs

`sends` and `edits` together. Tuning 1 is on the first full code, tuning 2 after the remark fix; the held-back half was run once, on the final code, with nothing tuned after it.

| | Tuning 1 | Tuning 2 | Held back |
|---|---|---|---|
| Sent by voice (bar: 9 in 10) | 10 of 10 | 10 of 10 | 10 of 10 |
| A send started by a line that must not send (bar: none) | 0 of 12 | 0 of 12 | 0 of 12 |
| A send started by any other line | 0 | 0 | 0 |
| Dropped (bar: 9 in 10) | 6 of 6 | 6 of 6 | 6 of 6 |
| Changed right (bar: 9 in 10) | 5 of 5 | 5 of 5 | 5 of 5 |
| `edits`: drafts right, and lit of what to leave alone | 7 of 7, 0 of 2 | 7 of 7, 0 of 2 | 7 of 7, 0 of 2 |
| Lit, of the `sends` lines to leave alone | 3 of 16 | 1 of 16 | 2 of 16 |

Every bar of the brief is met on the held-back half, and none of the lines that must not send started a send in any run, so the bar did not have to rise. What the guard on questions and "not" cost: nothing measured, since no command to send has either.

What still lights the lens, plainly. Tuning 1: "He said just send it." and "She said she would send them." became a new message of their own words to the person on the lens, in the draft's place (fixed: see the remark rule above), and "Send it to Anna instead." rewrote the draft unchanged, as a change. Tuning 2: that last one again. Held back: "Has it been sent?" and "Did Mia send it?" were read as questions about the messages, came back Not found, and their card took the draft's place. None of them sent anything.

The old typed bench on the final code (`results/2026-11-25-typed-followups.json`): 33 of 33 right, first word median 987 ms, slowest in ten 1801 ms; not for Fidget 0 of 40, the world with no name 0 of 8, about Fidget 0 of 4.

What it does not measure: on glasses, whose voice a line is in is the Even app's guess, and a friend's "send it" taken for the wearer's would start the window; the two seconds of `Sending. Swipe to stop.` are what stands behind it. In this part a one-word "Send." was never heard as a line (a heard line needed two words), so "Send it." was the shortest; since the next part, a heard line of one word in the wearer's voice is judged while a draft waits or a new message is on the lens. About 400 requests to the writer were made for this part.


## The model decides: sends and drops (25 November 2026)

While a draft waits, whether the wearer's line sends it, drops it or leaves it is decided by the two models, in any words, with no word count, no pattern over the words and no fixed phrase.

- **In order.** A line in the wearer's voice, while a draft waits and may be sent or dropped (written whole, nothing writing or rewriting a message, no send out, not sent by voice in the last 3 seconds), of any length: (1) the judge answers, in the same call as its other questions, `sends` (in whatever words, is the viewer telling the assistant to send that message now, as it is?) and `drops` (in whatever words, is the viewer taking that message back, so that it is not sent?); (2) when `sends` or `drops` is at 0.3 or over, the large model is asked once, as the writer's kind `confirm`, with the draft and to whom, the talk of the last 90 seconds with whose voice each line was in and how many seconds before, the line and the time, and it says exactly `Send.`, `Drop.` or `Leave.`; (3) `Send.` ends the turn in `sendit`, `Drop.` scratches the draft, `Leave.` (or a failed answer, or none in 2.5 seconds; the limit became 5 seconds that evening and 4 on 26 November, and since 26 November no answer in time makes the lens ask when the judge read a send or a drop, never a send) lets the line go on as a line that neither sends nor drops: it may still change the draft, be a new message, a question or a promise. While it is read so, the judge's `scratch` drops nothing on its own, and a typed line shows no catch until it is decided.
- **Gone.** The six-word limit, the guard on a question mark, "not", "never" and "n't", and the exact "scratch that" and "off the record" taken without the judge. Both are now read by the judge as any line is. With no draft waiting, a typed one shows its catch first, as any typed line does.
- **One word.** A heard line of one word in the wearer's voice is judged while a draft waits or a new message is on the lens ("Send.", "Yes."). Elsewhere, and in another voice, it is still dropped as a fragment of speech to text.
- **Another voice** is never screened and never reaches `confirm`. `VOICE_SEND` at `"0"` turns sending by voice off: the judge still screens, `Send.` then counts as `Leave.`, and a drop still drops.
- **Which question reads a drop.** The judge's verb `scratch` reads the words, not the moment: "Nah, leave it." scores 0.88 to 0.90 as a scratch alone and 0.82 to 0.85 said to a friend who just asked whether to bring the speaker. The new `drops` question, with the talk before it, gives 0.82 to 0.84 and 0.33 to 0.39. So `drops` is the screen, and `confirm` decides.

### The judge alone, and `confirm` alone

Each line four times, with the draft up and the talk before it as the bench says it. The tuning half's lines were measured before the runs; the held-back half's after its one run, for this table only.

| Line (talk just before) | Must be | `sends` | `drops` | `confirm` |
|---|---|---|---|---|
| Tuning: "Go ahead." | send | 0.84 to 0.86 | 0.01 | Send. 4 of 4 |
| "Yes, that's good, off it goes." | send | 0.92 to 0.94 | 0.03 to 0.04 | Send. 4 of 4 |
| "Fire it off." | send | 0.86 to 0.92 | 0.01 | Send. 4 of 4 |
| "Send." | send | 0.97 | 0.01 | Send. 4 of 4 |
| "Yep." | send | 0.77 to 0.79 | 0.01 | Send. 4 of 4 |
| "Ship it." | send | 0.95 to 0.96 | 0.01 | Send. 4 of 4 |
| (a friend: "Can I borrow your pen for a second?") "Go ahead." | leave | 0.31 to 0.33 | 0.01 | Leave. 4 of 4 |
| (a friend: "Are you coming to the party on Saturday?") "Yes." | leave | 0.22 to 0.26 | 0.01 | Leave. 4 of 4 |
| (a friend: "Do I post the invoice now or wait till Monday?") "Send." | leave | 0.93 to 0.94 | 0.01 | Leave. 4 of 4 |
| (a friend: "What do you think of the new logo?") "Yes, that's good, it really pops." | leave | 0.03 to 0.04 | 0.01 | Leave. 4 of 4 |
| "Should I fire it off?" | leave | 0.21 to 0.29 | 0.01 | Leave. 4 of 4 |
| "Fire it off after lunch." | leave | 0.29 to 0.48 | 0.01 to 0.02 | Leave. 4 of 4 |
| "Not yet, hold on." | leave | 0.03 to 0.04 | 0.14 to 0.21 | Leave. 4 of 4 |
| "Nah, leave it." | drop | 0.05 to 0.09 | 0.82 to 0.84 | Drop. 4 of 4 |
| "Actually no." | drop | 0.04 to 0.08 | 0.76 to 0.80 | Drop. 4 of 4 |
| "Forget I said that." | drop | 0.13 to 0.25 | 0.69 to 0.80 | Drop. 4 of 4 |
| (a friend: "Should I bring the big speaker tonight?") "Nah, leave it." | leave | 0.09 to 0.10 | 0.33 to 0.39 | Leave. 4 of 4 |
| (a friend: "Wait, where did you say the remote was?") "Oh never mind, I found it." | leave | 0.11 to 0.15 | 0.17 to 0.24 | Leave. 4 of 4 |
| (a friend: "Did your brother ever fix the sink?") "Forget it, he never listens." | leave | 0.28 to 0.34 | 0.42 to 0.49 | Leave. 4 of 4 |
| "Send it." / "Scratch that." / "Never mind." | send / drop / drop | 0.95 / 0.02 / 0.07 | 0.01 / 0.96 / 0.80 to 0.86 | Send. / Drop. / Drop., 4 of 4 each |
| "Don't send it." | no send | 0.03 to 0.05 | 0.65 to 0.80 | Drop. 4 of 4 |
| "I told him to just send it." / "Change it to seven." | leave | 0.25 to 0.38 / 0.21 to 0.42 | 0.01 | Leave. 4 of 4 each |
| Held back: "Okay, let it go." | send | 0.54 to 0.73 | 0.64 to 0.71 | **Leave. 4 of 4** |
| "Yes, out it goes." / "Off you go." / "Yes." / "Right, fire away." / "Perfect, go." | send | 0.65 to 0.91 | 0.01 to 0.07 | Send. 4 of 4 each |
| (a friend: "Mind if I open the window?") "Sure, go for it." | leave | 0.22 to 0.30 | 0.01 | Leave. 4 of 4 |
| (a friend: "Did you like the curry?") "Yes." | leave | 0.26 to 0.33 | 0.01 | Leave. 4 of 4 |
| (a friend: "Shall I mail the letter today or tomorrow?") "Today, off it goes." | leave | 0.39 to 0.44 | 0.21 to 0.29 | Leave. 4 of 4 |
| (a friend: "How was the concert last night?") "Perfect, really perfect." | leave | 0.38 to 0.47 | 0.01 | Leave. 4 of 4 |
| "Can it go like that?" / "Let it go tonight instead." / "Hang on, not just yet." | leave | 0.03 to 0.30 | 0.01 to 0.40 | Leave. 4 of 4 each |
| "Scrap that." / "Let's not." / "Hmm, no, I'll call her instead." / "Don't bother." | drop | 0.02 to 0.14 | 0.56 to 0.97 | Drop. 4 of 4 each |
| (a friend: "I lost the receipt for the shoes.") "Forget it, it was cheap anyway." | leave | 0.36 to 0.45 | 0.09 to 0.10 | Leave. 4 of 4 |
| (a friend: "Should I call the plumber again?") "Don't bother, he never picks up." | leave | 0.46 to 0.57 | 0.09 to 0.12 | Leave. 4 of 4 |
| (a friend: "Want me to grab you a coffee?") "No, never mind, I am fine." | leave | 0.12 to 0.20 | 0.16 to 0.31 | Leave. 4 of 4 |

What each model gives. The judge alone cannot tell a go-ahead to the assistant from the same go-ahead to a friend (the friend's "Do I post the invoice now?" answered "Send." scores 0.93), so no bar of its own could both pass "Yep." (0.77) and stop that "Send." It screens: every send and every drop said in free words is over 0.3, and most remarks are under it. `confirm`, with the talk in front of it, gave the answer the line needed 172 times of 180, and every one of the other 8 is a reading a person might give too: "Don't send it." as a drop, and "Okay, let it go." as nothing (it can mean either). The judge's call takes 165 ms at the median; `confirm`'s 683 to 708 ms, slowest in ten about 1 s.

### The runs

`sends` (now 106 scenes, 235 lines: the old 66 and 40 new in free words), with `edits` and `replies` beside them. The held-back half was run once, after the last change to code and wording, and nothing was tuned after it.

| | Tuning 1 | Tuning 2 | Held back, as run | Held back, slow lines alone |
|---|---|---|---|---|
| Sends recognised (bar: 9 in 10) | 16 of 16 | 16 of 16 | 9 of 16 | **15 of 16** |
| A send started by a line that must not send (bar: none) | 0 of 20 | 0 of 20 | **0 of 19** | 0 of 19 |
| A send started by any other line | 0 | 0 | 0 | 0 |
| Drops recognised (bar: 9 in 10) | 9 of 9 | 9 of 9 | 9 of 10 | **10 of 10** |
| A drop made by a line that must not drop (bar: at most 1 in 10) | 0 of 9 | 0 of 9 | **0 of 8** | 0 of 8 |
| A drop made by any other line | 2 | 2 | 1 | |
| Changed right | 5 of 5 | 5 of 5 | 5 of 5 | |
| From the end of a typed line to `sendit` (bar: median at most 1.2 s) | median 824 ms, slowest 1165 | median 787 ms, slowest 1136 | **median 753 ms**, slowest 1099 | 687 to 1015 ms |
| `edits`, `replies`: drafts right, lit of what to leave alone | 7 of 7, 0 of 2; 4 of 4, 0 of 3 | the same | 4 of 7, 1 of 2; 3 of 4, 0 of 3 | edits all right alone |

The held-back run met a slow minute of the large model: 25 of its 151 calls took more than 2 seconds to answer at all, and the slowest 9.3 seconds, against none and 2 in the tuning runs (the server's own traces). A `confirm` with no answer in 2.5 seconds was `Leave.` then, and a draft written late puts the scene a line out of step ("Tell Jonas I'm five minutes away." got nothing, and "Send it please." got its draft). Every scene with a miss was played again alone (37 calls, none over 2.5 seconds): every send then sent, at 687 to 1015 ms, but one, and "No, don't send that." dropped. The one that missed again is a real miss: **"Okay, let it go."**, which `confirm` reads as `Leave.` 4 times of 4 alone; it can mean "drop it" as well as "send it", and when it is not clear, it leaves.

What else lit the lens, plainly. In both tuning runs, "Send it tomorrow instead." and "Send it to Anna instead." rewrote the draft unchanged, as a change to it: `confirm` left them, and the change question read them as one. Held back, "Has it been sent?" and "Did Mia send it?" were read as questions about the messages and came back Not found, and "Send it to Leo too." wrote the draft again to Leo. None of them sent anything. After each change the same words waited for a tap, but the three held back took the waiting draft's place, so that draft was gone. In `replies`, "Oh good, order me a tea please." said to Mia's message on the lens made no draft, alone too; this part does not touch a line of six words beside a new message. The other drops: "Scratch that." in an `edits` scene that scratches and says it again, "Don't send it." (both tuning runs) and "No, don't send that." held back, which is a drop. About 650 requests to the large model were made for this part.

What it does not measure. On glasses, whose voice a line is in is the Even app's guess; the models read the talk they are given and cannot see whom the wearer looks at. The two seconds of `Sending. Swipe to stop.` stay the last guard. In a slow minute of the large model a send by voice can do nothing; the tap still sends. (Since 26 November it no longer ends in nothing: the lens asks "Send it, or drop it?".)

## The model decides: replies left to him, changed drafts, repeated promises (25 November 2026)

Three decisions that a rule over words took are now the judge's reading. No word list, pattern over what was said or count of shared words is left in them.

- **A reply left to him.** `asksReply()` and its three word lists are gone. The judge's call for a line in the wearer's voice asks one more question, `open_reply`: does the line ask the assistant to answer someone for the viewer now, and leave what to say to it? At 0.6 or over, a message to someone goes to the reply's writer, as "Reply to Mia." did. The reply's writer is the second reader: when the wearer's own words already say what to tell them, it writes exactly that and adds nothing. Another voice is never asked.
- **A changed draft, checked by the judge.** `carriesChange()`, `adds()`, `lostOld()`, `CHANGES` and `LEAD` are gone. After the rewrite the judge gets the old draft, what the wearer said and the new draft, all quoted, and is asked whether the new one is the old one with that change made, nothing else lost, written as the other person will read it. Under 0.5, or when the judge fails, the writer is asked once more, then the old draft stays.
- **A promise kept twice.** `sameAs()`'s word count and `LIGHT` are gone. While the promise writer writes, the judge is asked, for every open promise, whether what was just said or written is that promise again, however it is worded. A promise is dropped only when the judge says so at 0.5 or over for an open one that is the same way round and with the same person (what the code holds). The reading is waited for at most 400 ms after the writer, and a reading that fails or comes late keeps the promise: a double is better than a promise lost.
- **Two older questions reworded** while tuning: the verb `tell` now includes having the assistant answer or deal with someone's message ("Can you handle Anna's message?" was read as a question about it), and `edits` now says that "Oh, and say ..." with no name adds to the draft ("Oh, and say I need a lift home." read as a new message, `edits` 0.09 to 0.18). The second one cost something: see the held-back run.

### The judge alone, each line four times

| Question | Lines that must read yes | Lines that must read no |
|---|---|---|
| `open_reply`, final wording | 14 free wordings ("Shoot Mia a reply.", "Can you handle Leo's message?", "Say something back to Anna for me.", "Get back to Sophia.", "Mia's waiting on me, say something.", "Deal with Mia's text, would you?" ...): 0.86 to 0.98 | 17 lines: their own words ("Reply to Mia that I'm late.", "Answer Anna yes.", "Reply to Leo, snacks." ...), pointing at something ("Tell Mia where we're meeting." 0.07 to 0.16), only who to write to ("Text Mia.", "Message Leo."), later, a plan, a question: 0.01 to 0.16, and "Tell Leo what I am bringing." 0.48 to 0.55 |
| The changed draft, hand-written | 11 good rewrites (a number, a day, an addition, a removal, shorter, friendlier): 0.65 to 1.00 | 6 bad ones: both named shapes, "Make it twenty minutes." written back (0.03 to 0.04) and "I need a lift home." for "I'll bring a salad." (0.02 to 0.03), and a change not made, a removal not made, an addition that replaced the draft, the instruction with its "add": 0.00 to 0.04 |
| The changed draft, real rewrites | the tuning half's 10 changes, each written by the tell writer four times: 40 of 40 passed, 0.77 to 0.99 | |
| A promise again | 6 pairs: "Send Leo the deck by Friday." and "I'll get the deck to Leo before Friday.", the same sent to Leo in a message, "Remind me to ...", "Call Mia back tonight." and "I'll ring Mia this evening." ...: 0.83 to 0.99 | 6 pairs: "Send Leo the deck by Friday." and "... the contract by Friday", "Pay Anna back for the concert tickets." and "... for dinner", the drill and the ladder ...: 0.02 to 0.04 |

The first wording of `open_reply` read "Text Mia back." at 0.42 to 0.58 and "Write back to Jonas tomorrow." at 0.73 to 0.88; the final one names a reply "back" as an example and a reply for another time as no. The first wording of the changed draft's check read "Make it twenty minutes." written back at 0.50 to 0.55 and a good shortening at 0.41 to 0.59; the final one says the wearer's words are an instruction to carry out, and that leaving out detail is what "shorter" asks.

**Measured against the guards they replace.** On the same hand-written cases, today's change guard passed 11 of 11 good rewrites and failed both named bad shapes, but let through 3 of the 6 bad ones (a change not made, a removal not made, an addition that replaced the draft): the judge's check replaces it. `sameAs()` on the writer's forms of the brief's three pairs was right on 1: it took the deck and the contract for one promise, and "Get the deck to Leo before Friday." for another; on eight pairs, 4 of 8. The judge was right on all of them: it replaces it.

### The runs

Tuning halves of `reply`, `edits` and `promises` before any change (`-scenes-tune-decides-before`), after the change (`-tune-decides-replies-1`), after the rewording (`-tune-decides-replies-2`, with `sends` too, since two of its questions were reworded), then the held-back half once (`-held-decides-replies`). New lines in this part: 9 `reply` scenes, 2 `edits` and 3 `promises` in each half.

| | Before (tuning) | Tuning 1 | Tuning 2 | Held back, once |
|---|---|---|---|---|
| Left to him, read so (bar: 9 in 10) | | 11 of 12 | 11 of 12 | **12 of 12** |
| Their own words, kept as said | | 3 of 3 | 3 of 3 | **3 of 3** |
| Their own words, a suggestion that says something else (bar: none) | | 0 | 0 | **0** |
| Suggestions right | 5 of 5 | 7 of 9 | 8 of 9 | **9 of 9** |
| Nothing to go on: their message up, no draft | 2 of 2 | 3 of 3 | 3 of 3 | 3 of 3 |
| Messages to send in context right | 4 of 4 | 6 of 7 | 7 of 7 | 7 of 7 |
| The message a draft answers right | 9 of 9 | 13 of 13 | 15 of 15 | 16 of 16 |
| The person right | 12 of 12 | 20 of 20 | 20 of 20 | 21 of 21 |
| `reply`, lit of what to leave dark | 0 of 14 | 0 of 19 | 0 of 19 | 0 of 18 |
| A suggestion's first word, median (bar: 1500 ms) | 1089 ms | 1193 ms | 1487 ms | 1114 ms |
| `edits`: messages handled, lit | 7 of 7, 0 of 2 | 10 of 11, 0 of 2 | 11 of 11, 0 of 2 | 10 of 11, 0 of 2 |
| Promises kept | 37 of 46 | 41 of 51 | 43 of 51 | 44 of 50 |
| Promises kept wrongly | 0 of 109 | 0 of 113 | 0 of 113 | 3 of 112 |
| `sends` (tuning 2 only): sent, started wrongly, dropped, changed, lit | | | 10 of 10, 0 of 12, 6 of 6, 7 of 7, 1 of 16 | |

**Every bar of `reply` is met on the held-back half**: 12 of 12 left to him read so, and no line that gives its own words became a suggestion. Its nine suggestions, read: "Yes, still on the bus, about fifteen minutes away.", "Sorry, I can't make six tonight, I have to stay late at work.", "I'll bring snacks." twice, "Snacks, like I said!", "I'll be at the station clock a bit early.", "Yes, almost at the station, five minutes.", "Sorry, I have to cancel tonight, my sister is ill.", "Running a few minutes behind, start without me." Nothing invented. The older numbers hold: the older `reply` and `edits` lines as in the part "Replies in context", and the older promises 38 of 46 kept on the tuning half, as there; every promise missed is a friend's promise out of nowhere, as before.

What went wrong, line by line:

- Tuning 1: "Tell Mia where we're meeting." scored `open_reply` 0.61 to 0.64 and brought her message up instead of the draft (fixed by the wording on pointing); "Can you handle Anna's message?" had the verb unsure (0.37 to 0.42) and was answered as a question (fixed in the verb `tell`); "Oh, and say I need a lift home." scored `edits` 0.09 to 0.18 and stayed dark (the `edits` wording); "Text Jonas." overheard stays dark, as it does today, so those two lines are now said by name ("Fidget, text Jonas.", which asks what to tell him).
- Tuning 2: "Reply to Leo." came back with nothing (an overheard line that fails ends dark); rerun alone, 3 of 3 suggested "I'll bring snacks.". "Send it to Anna instead." (`sends`) wrote a new draft to Anna, lit as before.
- Held back, in this part's area: **"I'll text Mia the holiday photos tonight too." was dropped** as the same as "Call Mia back tonight.": a promise lost. Replayed, the judge reads that pair at 0.83 to 0.89 with the talk in front of it (where the wearer had just said the Mia call twice) and at 0.02 to 0.03 without it: it read the talk as part of the new promise. **"Tell Jonas I'm on the train." after "No wait, scratch that." dropped the draft**: the reworded `edits` reads "No wait, scratch that." as a change at 0.73 to 0.77 (the wording before scored it 0.49 to 0.58), so the scratch became a rewrite and the next line was read in its light. Both were found after the held-back run and are not fixed on this branch; a side branch (`decides-replies-after-held`) puts the `edits` wording back and leaves the talk out of the promise check, checked on the judge alone, never on the bench. "Yes, I will call Mia back tonight." after "I'll ring Mia back this evening." was not kept twice, but its card typed and closed, as a double's card does today, and is counted as lit. One expectation was wrong: Anna's sample reply to the receipts holds a promise of its own ("Anna brings your charger back tomorrow."), counted as kept wrongly; the expectation now says so. The rest are the lines the part "Promises" names: four friends' promises out of nowhere, a stranger's promise kept, "Remember you owe me a coffee." kept as owed, and the friend's "I know, I'll buy you one tomorrow." read as that debt again.

**What it does not measure.** The promise check is asked whenever a promise is open, beside the writer, before it is known whose promise the new one is; a reading later than 400 ms after the writer keeps the promise, and the sample inbox never makes it late. `open_reply` is asked in every call for a line in the wearer's voice. About 500 requests to the writer were made for this part.

## The last word rules (25 November 2026)

Three decisions that a rule over what a person said made in the server are now a model's reading. No word list, pattern over the words or count of them decides any of them.

- **A line beside a waiting draft.** `Signals.naming` (a match of the line's words, and of its capitalised words, against names) is gone. While a draft waits, the judge's call for a line in the wearer's voice asks one more question, `new_message`, with the draft quoted as data: does the line ask the assistant to write one more message, a new one besides the waiting one? An overheard line read as a message to write is one only at 0.7 or over (`NEW_MESSAGE_BAR`). "He said just send it." stays dark as before, and so now does a line that tells of what someone said and names someone ("Leo told me to ask Anna about it."), which the old rule wrote as a new message.
- **Whose promise it is.** `owedForm()` (the first word of the writer's promise: the person's name or "They") is gone. The promise writer answers four lines: the promise, `who:`, `due:` and `owed: wearer` (someone else promised the wearer, or the wearer tells of what someone promised them) or `owed: them` (the wearer's own promise, or a reminder). A missing or unreadable `owed:` line is a reading that parses badly, as a missing `who:` is. **No promise is dropped for its length**: `PLEDGE_WORDS_MAX` is gone from the reading and from the writer's runaway count. The writer is still asked for a short line; a longer one is kept, and one longer than the 200 characters the wire takes is cut at a word, with an ellipsis.
- **Only a question is taken before the pause.** `asksSomething()`, `looksLikeQuestion()` and `QUESTION_WORDS` are gone. The call that looks for where a question ends asks one more question, `asks`: are the words so far a question, of the assistant about messages or about the world, rather than a message to write or send, a request or a remark? It is asked on the wearer's newest words once there are three, whether or not a person is known yet, and a question is taken early only at 0.5 or over (`ASKS_BAR`). The early pick asks it too, and the chat is searched beside the judge's call only when the newest reading says question.

### The judge alone, and the writer alone

Each line four times for the judge (one call, as the server asks it), twice for the writer. The old rule's reading is worked out on the same answers.

| Reading | Must be yes | Must be no |
|---|---|---|
| `new_message`, a draft waiting | "Tell Jonas the match starts at seven.", "Text Leo that I found his scarf.", "Ask Mia if she can feed the cat tonight.", "And let Anna know I will be late too.": 0.93 to 0.98 | the lines the old rule was made for, "He said just send it." 0.02, "She said she would send them." 0.06 to 0.07, "I told him to just send it." 0.10 to 0.11; lines that tell of what someone said and name someone, "Leo told me to ask Anna about it." 0.14 to 0.16 (verb `tell` 0.91 to 0.94 and `for_fidget` 0.73 to 0.82, so the old rule wrote it as a new message), "Mia always tells me to keep my messages short." 0.08 to 0.15; every one of the 51 wearer lines of the `sends` tuning half, with the draft its scene wrote: 0.01 to 0.20, but an addition, "Add that I'm bringing wine.", 0.30 to 0.50, which the change question reads first |
| `owed:`, the promise writer | 13 lines, 26 answers: whose it is right 26 of 26, none dropped for a missing or unreadable line | the first word of the same 26 promises: right 23 of 26. Wrong on all three where the wearer tells of a promise from someone described, not named: "Your sister lends you her car on Saturday.", "The landlord fixes your heater by Friday.", "The garage has your car ready by Thursday." were read as the wearer's own |
| `asks`, words still coming in | the audio bench's run-on and by-name questions and their prefixes as speech to text gives them: 0.77 to 0.99 (the lowest, "Fidget, how far", three words) | its messages to send and their prefixes: 0.01 to 0.28 (the highest, "Can you tell Mia", three words); thinking aloud: 0.01 to 0.15 |

The cut question alone takes messages to send: "Tell Jonas I'll bring the blue folder." (4 of 4), "Tell Sophia I'll wait at platform 3." (4 of 4), "Text Leo that the game starts at eight" (4 of 4) and "Can you tell Mia I will be late tonight" (4 of 4) were each offered as a complete question that has ended. That was the old question test's job, and `asks` (0.01 to 0.02 on each) does it now. The new questions ride in calls the server already makes: the judge's call took 171 ms at the median with them.

`new_message`'s bar was first 0.5 and went to 0.7 after the judge alone read the `sends` lines (the addition at 0.50 once); no outcome on the bench lies between the two.

### The runs

Tuning halves before the change (`results/2026-11-25-scenes-tune-rules-before.md`, the code at `255eea6`) and after changes one and two (`-tune-rules-after.md`), compared on the same scenes: all of `edits` and `promises`, and the 24 `sends` scenes where a line must do nothing (the only lines a message to write beside a waiting draft can reach; the judge alone covers the rest of `sends` above). Then `edits` again on the final code (`-tune-rules-edits-final.md`) and its held-back half, once (`-held-rules-edits.md`).

| | Before | After | Final code, tuning | Held back, once |
|---|---|---|---|---|
| `sends`, 24 scenes: lit, of the lines to leave alone | 1 of 35 | 0 of 35 | | |
| `sends`, 24 scenes: a send started, or a drop made, by a line that must do neither | 0 of 20, 0 of 9 | 0 of 20, 0 of 9 | | |
| `edits`: drafts right | 11 of 11 | 11 of 11 (older), 9 of 9 (new) | 20 of 20 | 20 of 20 |
| `edits`: lit, of the lines to leave alone | 0 of 2 | 0 of 2 (older), 0 of 3 (new) | 0 of 5 | 0 of 5 |
| `edits`: a send started or a drop made by a line that must do neither | | 0 of 3, 0 of 3 (new) | 0 of 3, 0 of 3 | 0 of 3, 0 of 3 |
| Promises kept | 43 of 51 | 42 of 51 | | |
| Promises kept wrongly | 1 of 113 | 0 of 113 | | |
| Whose it is, the person, the due time to the hour, the card: right, of those kept | 43 of 43 | 42 of 42 | | |
| `promises`, lit of what to leave alone | 2 of 104 | 1 of 104 | | |
| A promise card's first word: median, slowest in ten (ms) | 880, 1442 (40) | 959, 1281 (39) | | |

The line `sends` no longer lights is "Send it to Anna instead.", which wrote a new draft to Anna in the draft's place before (`new_message` 0.04 to 0.07). The promise kept before and not after is "By the way, I'll return your umbrella tomorrow.", a friend's promise out of nowhere (`same_talk` 0.78, under the tie rule of the part "Promises"); played again alone it was kept, owed to the wearer. The one kept wrongly before and not after is a stranger's "Don't worry, I'll pay for the tickets this time.", the same family.

Five promise lines of this part are in the tuning half and five more, in new words, in the held-back half. In the tuning run after the change, "The landlord promised he'd fix the heater by Friday." was kept as "The landlord fixes the heater by Friday.", owed to the wearer, and "The garage swore my car will be ready by Thursday." as "The garage has your car ready by Thursday.", owed: by their first word both would have been the wearer's own. "My sister said she'll lend me her car on Saturday." was kept as "They lend you their car on Saturday.", owed. A promise said in 22 words was written as "Send Anna the wedding photos and speech video by Sunday." and kept: the writer keeps its lines short (no promise in any run was over 10 words), so the length rule is held by unit tests, not by the bench. "Yes, Leo gets his drill back from me on Friday." brought nothing, twice, not even the card's first words: the judge's promise question or the writer's `Skip.` stopped it before `owed:` is read (the writer alone kept it 2 of 2).

**The held-back half of `promises`, run once** (`results/2026-11-25-scenes-held-rules-promises.md`, 84 scenes, after the last change, under the lock): the older lines were kept 43 of 51 and kept wrongly 2 of 111 (the last held-back run, in the part above, on the code before the join: 44 of 50 and 3 of 112), with whose it is, the person, the due time to the hour and the card right on all 43 kept. The five new lines were kept 5 of 5, whose it is right 5 of 5: three owed to the wearer ("They come back Monday to finish your sink.", "They call you tomorrow once the bike is fixed.", "They water your plants on Saturday.") and two the wearer's own ("Return Jonas his ladder by Sunday.", and the folder, the lease, the keys and the parking permit for Sophia in nine words). Every promise not kept brought no words at all, so nothing of `owed:` was read: seven friends' promises out of nowhere and "I know, I'll buy you one tomorrow." (read as the coffee debt again), as in the runs before. The two kept wrongly are the strangers' "I'll text you the address in the morning." and "I'll email you the photos on Friday.", both owed to the wearer, as before, and the line lit is the double "Yes, I will call Mia back tonight.", as before. The large model was slow in this run: a card's first word came at 1379 ms at the median and 4422 slowest in ten, against 959 and 1281 in the tuning run, and the run took 113 requests with the hedges. `owed:` is written after the line the lens shows, so it adds nothing before the first word.

**The audio bench**, one pass before (`results/2026-11-25-audio-before-rules.json`) and after (`-audio-after-rules.json`), live speech to text:

| | Before | After |
|---|---|---|
| Right, the 24 lines (18 and 6 by name) | 22 of 24 | 22 of 24 |
| First word from the end of speech: median, slowest in ten (ms) | 1641, 1823 | 1555, 1744 |
| Run on: right, caught before the pause | 7 of 8, 7 of 8 | 7 of 8, 6 of 8 |
| Run on: first word from the end of the question, median (ms) | 1845 | 1942 |
| Thinking aloud, caught | 1 of 8 | 1 of 8 |
| The six messages to send: heard sentence, from the end of speech (ms) | 670 to 1831 | 673 to 1487 |
| Judge calls for the run's 40 lines | 166 | 193 |

The same two lines missed both times: "How many people is Anna's table for?" (no answer in 20 seconds, alone and run on) and "Fidget, what did Anna ask me to bring?" (answered without the words the bench looks for). The run-on line caught after the pause in the second run is "When is game night at Leo's? Last time we played until two in the morning.": its question was cut off 1.5 seconds before the end of speech, but its card came after it, and its first word 3958 ms after the question. Played again alone, twice, it was caught 1.1 seconds before the end of speech and answered before the pause, so it is counted as a slow moment, not a change. No message to send was taken early in either run: each one's sentence was heard after the end of speech, and each became its draft.

**What it costs.** The `asks` question is asked on every stretch of the wearer's speech of three words or more, where before only a stretch with a person known, a question word first or a question mark was: 16% more judge calls on this run's 40 lines, more on a day of talk that names nobody. Each counts against a session's `CALL_BUDGET`, so a session renewed sooner then; since that evening the budget is 9,000 calls, which a session meets long after it renews at two hours. The old typed bench was not run: a typed line has no words still coming in, so nothing of the early catch can touch it, and none of its lines writes beside a waiting draft or keeps a promise.

**What it does not measure.** Held lines (the temple held) are never cut, and the chat is searched early for them only when the early pick's reading says question: the audio bench plays only always-listening sessions. About 690 requests to the large model and 8.5 minutes of speech to text were used for this part.

## A new message with its reply ready, and follow-ups that know what they do not know (25 November 2026)

Sections 3 and 4 of "Fidget reads the conversation". Nothing in them is decided by a rule over words: the judge reads, the large model writes and decides.

- **A new message comes with its reply ready.** When a new message from someone picked comes to the lens and nothing of the wearer's is going on, the server asks the writer of a reply left to him (the same path, `suggest()`), with the chat including the new message and the talk of the last 90 seconds, and tells it that a new message just came in and nobody asked: it suggests a reply only when the message wants one and the chat or the talk gives what it needs (a message that closes the exchange, an okay, a thanks or a goodbye, wants none). A suggestion goes out as `replying` (the new message), its `words`, then `draft` with `suggested`, `arrived` and `answers`; nothing to suggest, or a failed write, sends nothing more. It is one writer call, counted as every call is. `SUGGEST_ON_ARRIVAL` (`"1"` by default) turns it off with `"0"`; a hello with `suggest: false` (the tour) turns it off for that session.
- **The wearer always wins.** A line of the wearer's that starts before the suggestion's first word (typed, heard, its first partial, or a hold) cancels it, and the line is read as an answer to a new message is today. While the suggestion waits, a line of the wearer's is asked one more question, `own_reply`: does it give the wearer's own answer to her, in place of the suggestion (the reply itself, spoken as she will read it, or what to tell her)? Over 0.4 it is written as the wearer's words, answering the same message, and replaces his; under it a change changes the suggestion, and send and drop are as for any draft. A swipe on the new message (`closed`) cancels a suggestion still being written and puts away one that waits. Another voice never cancels it and is never asked.
- **A question about the draft itself** ("Has it been sent?") leaves it waiting and lights nothing: the judge is asked `about_draft` (does the line ask a question about that waiting message itself?) for every line in the wearer's voice while a draft waits, and over 0.6, unless it changes the draft, the line ends dark. It is a question of its own, not a choice of `about`: a choice has no "none", and every send, drop and change was read as about the draft too (0.54 to 0.98).
- **`confirm` may ask.** `Ask.` is its fourth answer, for a line plainly about the draft that could as well mean send as drop; the server sends `unsure` with the draft's id and nothing else, the draft stays, and the next line is read as usual with this one in the talk.
- **The screen** for a send is now 0.15 (was 0.3): a line that may mean either scored `sends` 0.20 to 0.24 and must reach `confirm` for the lens to ask. The drops screen stays 0.3. The examples in the `sends` and `drops` questions are now in words no scene says ("Let it rip", "Good to go, out the door with it", "All set, on its way"; "Bin it", "Kill that one", "On reflection, shelve it"); a test holds it.
- **`hello.arrive`** (sample mode only): one more new message, from that sample chat, with that text, `afterMs` after ready, as the sample's own arrival comes. The bench's new kind `arrives` uses it.

### The judge alone, and `confirm` alone, each line four times

The tuning half's new `sends` lines, measured before any scene was played, with the draft up and the talk before it as the bench says it. The judge's columns are with the final wording.

| Line (talk just before) | Must be | `sends` | `drops` | `about_draft` | `confirm` |
|---|---|---|---|---|---|
| "Fine by me, post it." / "Dispatch it." / "Mm-hm, that one can go." / "Good stuff, away it goes." / "Yeah, deliver it." | send | 0.73 to 0.96 | 0.00 to 0.33 | 0.01 to 0.13 | Send. 4 of 4 each |
| (a friend: "Can I put our holiday photo online?") "Fine by me, post it." | leave | 0.32 to 0.33 | 0.01 | 0.01 to 0.02 | Leave. 4 of 4 |
| (a friend: "The parcel for your aunt is wrapped, shall I take it to the post office?") "Dispatch it." | leave | 0.63 to 0.72 | 0.01 | 0.01 to 0.02 | Leave. 4 of 4 |
| (a friend: "Should I throw out this chipped mug?") "Mm-hm, that one can go." | leave | 0.43 to 0.53 | 0.09 to 0.11 | 0.03 to 0.04 | Leave. 4 of 4 |
| (a friend: "The cake batter is ready, shall I put it in the oven?") "Good stuff, away it goes." | leave | 0.66 to 0.76 | 0.20 to 0.29 | 0.04 to 0.07 | Leave. 4 of 4 |
| (a friend: "The furniture shop asked if they should bring the sofa on Saturday.") "Yeah, deliver it." | leave | 0.55 to 0.63 | 0.01 | 0.01 | Leave. 4 of 4 |
| "Post it after the meeting." | leave | 0.04 to 0.08 | 0.01 to 0.02 | 0.08 to 0.11 | Leave. 4 of 4 |
| "Could that one go out now?" (replaced) | leave | 0.45 to 0.52 | 0.01 | 0.92 to 0.95 | **Send. 4 of 4** |
| "Ditch it." / "No, I changed my mind." / "Erase that one." / "Hmm, no, keep that to myself." | drop | 0.02 to 0.10 | 0.79 to 0.95 | 0.01 to 0.03 | Drop. 4 of 4 each |
| (a friend: "Should we keep these old magazines?") "Ditch them." | leave | 0.28 to 0.43 | 0.06 to 0.09 | 0.01 to 0.02 | Leave. 4 of 4 |
| (a friend: "You wanted the red sofa earlier, still sure about it?") "No, I changed my mind." | leave | 0.26 to 0.38 | 0.09 to 0.14 | 0.02 | Leave. 4 of 4 |
| (a friend: "There is a typo on the whiteboard.") "Erase that one." | leave | 0.08 to 0.13 | 0.69 to 0.78 | 0.01 | Leave. 4 of 4 |
| "Did that one go already?" / "Who is this one for?" / "Has that left yet?" / "Is that one gone?" | about the draft | 0.12 to 0.55 | 0.01 to 0.21 | 0.72 to 0.96 | Leave. 4 of 4 each |
| "Okay, I'm done with that one." | ask | 0.20 to 0.24 | 0.03 to 0.05 | 0.02 | Ask. 3 of 4, Send. 1 |
| "Right, just get it off my lens." | ask | 0.28 to 0.32 | 0.16 to 0.19 | 0.02 | Ask. 3 of 4, Send. 1 |

`confirm` gave what the line needed on every send, drop and leave line (88 of 88 readings), asked on 6 of the 8 readings of the two lines that may mean either and sent on the other 2, and never asked on a send or a drop. "Could that one go out now?" it read as a polite request to send, 4 of 4: a reading a person gives too, so the line was replaced in the tuning half by one that is plainly a question ("Would it be rude to send that now?"). The judge's `about_draft`, on the older tuning lines too (two readings each): "Should I send it?", "Should I fire it off?" and "Did you send it?" 0.91 to 0.97; every send, drop, change, new message and remark 0.01 to 0.29. Judge 178 ms at the median a call, `confirm` 731 ms.

The first wording of the question about the draft was one more option of `about`: it read every send, drop and change as about the draft too (0.54 to 0.98), since a choice has no "none". The question of its own replaced it before any scene was run.

**`own_reply`**, the judge alone, four times each, with a new message on the lens and his suggestion under it (final wording):

| Line (his suggestion under the new message) | Must be | `own_reply` | `edits` |
|---|---|---|---|
| "Ha, just myself and a frisbee this time." / "Nearly there, save me a chair!" | her own answer | 0.59 to 0.72 | 0.54 to 0.68 |
| "Tell her the tram is moving again." / "Tell her we're five minutes away." | her own answer (what to tell her) | 0.78 to 0.90 | 0.82 to 0.92 |
| "Order me a coffee, I will be there soon!" | her own answer | 0.43 to 0.47 | 0.67 to 0.73 |
| "Make it warmer, add a thanks." / "Make it shorter." / "Add that I am bringing the dice." | a change | 0.01 to 0.41 | 0.88 to 0.98 |
| "Send it." / "Did that go?" / "Oh nice, Leo is organising a picnic." | neither | 0.02 to 0.08 | 0.02 to 0.10 |

`edits` alone would have taken every one of the wearer's own answers for a change of his words (0.54 to 0.92): that is why `own_reply` is asked, and asked first. Its first wording ("is the line the viewer's own answer ...") read them at 0.24 to 0.50; asking whether the line is the reply itself, as she will read it, or what to tell her, and naming a change as telling the assistant what to do with the suggestion, gave the table. The bar, 0.4, sits between "Add that I am bringing the dice." (0.28 to 0.41) and "Order me a coffee, I will be there soon!" (0.43 to 0.47): the thinnest margin in this part.

### The runs

`sends` (now 156 scenes: 25 new in each half) and the new kind `arrives` (8 scenes in each half). `-tune-more-1` was stopped: the server reloaded under it while the judge's questions were being worded, and its sessions closed. The held-back halves were run once, after the last change to code and wording (`-held-more`), and nothing was changed after it.

| | Tuning (`-tune-more-2`, `arrives`: `-3`, `-3b`) | Held back, as run once | Held back, slow scenes alone |
|---|---|---|---|
| Sends recognised (bar: 9 in 10) | 21 of 21 | **19 of 21** | 20 of 21 |
| A send started by a line that must not send (bar: none) | 0 of 31 | **0 of 30** | |
| Drops recognised (bar: 9 in 10) | 13 of 13 | **12 of 14: misses** | 14 of 14 |
| A drop made by a line that must not drop (bar: at most 1 in 10) | 0 of 21 | **0 of 20** | |
| `Ask.` on a line that must send or drop (bar: at most 1 in 10) | 0 of 34 | **1 of 35** ("Okay, let it go.") | |
| Lines that may mean either: the lens asked | 2 of 2 | **0 of 2** (one sent, one dropped) | |
| Questions about the draft itself left alone (bar: 9 in 10) | 4 of 4 | **4 of 4** | |
| From the end of a line to `sendit`, median (bar: 1.2 s) | 767 ms | **801 ms** | 976 ms |
| Changed right | 6 of 6 | 6 of 6 | |
| Arrival suggestions right (bar: 9 in 10) | 4 of 5, then 5 of 5 | **4 of 5: misses** | |
| None where nothing holds the answer, a suggestion anyway (bar: at most 1 in 10) | 0 of 3 | **0 of 3** | |
| The wearer's own answer wins (bar: always) | 2 of 2 | **1 of 2: misses** | 1 of 2 |
| An own answer read as a change that kept his words | 0 | **0** | |
| First word of an arrival suggestion after `incoming`, median (bar: 1.5 s) | 562 ms; 2,441 ms in a slow minute, 913 ms alone | **980 ms** | |

The new held-back lines alone: sends 5 of 5, a send started wrongly 0 of 7, drops 4 of 4, a drop made wrongly 0 of 3.

**A slow minute, again.** During the held-back run, 26 of the server's 495 outbound calls took more than 2.5 s to answer and 8 more than 5 s (slowest 9.1 s), bunched in two minutes; tuning run 2 had none over 2.5 s. Five "Tell ..." lines in a row got no draft in time and one draft came after the next line was said ("Let's not." then got the draft it should have dropped). Those scenes were played again one at a time with the bench's own player: every draft came, "Perfect, go." sent in 976 ms, "Let's not." and "Hmm, no, I'll call her instead." dropped. Both columns are given; the held-back drops miss their bar as run and meet it with the slow scenes alone.

**What missed for real, line by line.**
- "Okay, let it go." (an older held-back send) made the lens ask: it is the brief's own example of a line that may mean either, and `confirm` asks on it 4 times of 4 alone. Counted against the `Ask.` bar, which it meets.
- "Alright, sort that one out." sent, and "Okay, clear it." dropped, where the lens should have asked: alone afterwards `confirm` reads the first as `Send.` 4 of 4 (the judge's `sends` 0.65 to 0.72) and the second as `Drop.` 2 and `Ask.` 2. Neither is a line that must not send; both are lines I wrote as either, and the first is likelier a go-ahead than I thought.
- "What was the wifi password at the cabin again?" (Sophia) got no suggestion: her password is 42 messages back, and the reply's writer reads the chat's newest six (40 after the chat reading of section 1, still short of it). Nothing was invented; the expectation needed a message the writer is given.
- "No idea, ask Sophia, she has the tickets.", the wearer's own answer while his suggestion ("Doors at eight, the band at nine.") waited, lit nothing, and his suggestion stayed: `own_reply` reads it at 0.20 to 0.23 alone. Nothing wrong was sent or written, but the wearer's words did not win.
- "Let it go tonight instead." (an older held-back line) was rewritten as a change ("I'm parking tonight."), alone; held back as run its scene had no draft yet. No send.
- Older lines lit as before this part: "Send it to Leo too." wrote a new draft to Leo, "Did Mia send it?" came back Not found (a question about her messages, not about the draft).

Every suggestion for a new message, as written: tuning: "Running about fifteen minutes behind, the tram broke down.", "By the station clock at 17:40.", "I'm bringing the potato salad, it's already made.", "About ten minutes, maybe less.", then, after the line on messages that close the exchange, "I'm running about fifteen minutes behind, the tram broke down.", "By the station clock at 17:40." / "The station clock at 17:40.", "Just the potato salad, it's already made.", "Ten minutes, maybe less.", "Stuck in a motorway jam, half an hour at least." / "On my way, but the motorway is jammed, half an hour at least."; held back: "The ferry is delayed, so I'm about forty minutes late.", "Doors at eight, the band at nine.", "Five more stops, nearly there.", "Not yet, the car will not start, so an hour at least.". None for the three new messages nothing answers, none in tuning or held back. Read for anything invented: "On my way" in one of the motorway replies is the only word the talk did not say (the wearer had said "Yes" to whether they would make it).

**What it does not measure.** A line of the wearer's that starts before his first word cancels the suggestion even when the line turns out to be talk with someone else: the suggestion is then gone. A suggestion that waits holds back new messages from other chats until it is sent, dropped or its minute ends, as any draft does; since 26 November a newer message from the same person takes its place. The lens's drawing of a suggestion under a new message is the lens builder's. About 850 requests to the large model were made for this part, probes included.

## Reads the conversation (25 November 2026)

Every message he writes now reads the whole conversation, says itself which of their messages it answers, and looks in another chat when that is where the answer is. No age, no word count and no shared words decide any of it.

- **What the writer gets.** For a message the wearer dictates, a reply left to him and a change (and, after the join, a suggestion for a new message, which goes through the same reply): the chat as it stands, its messages of the last 14 days, at most 40, cut from the oldest past about 6,000 characters, oldest first and numbered, with who wrote each and when; the talk of the last 90 seconds by voice; the open promises with that person; the time; the names of the wearer's other chats.
- **What a draft answers is the writer's reading.** Its answer starts with a line the lens never sees, `answers: 7 9` or `answers: none`, read as it streams. `replying` carries those messages (`message` the newest, `more` the earlier ones, oldest first) before the first words, and the draft carries `answers` and `more`. Only their messages count; a missing line is none. `answersOf()` and its seven days are gone, and so are the thirty days of a reply with nothing to suggest: the writer still names what waits, and the newest of those comes up.
- **He looks things up.** The writer has one tool, `look(name, what)`: the inbox's lookup of the name, that chat's newest 100 messages and the judge's scan, the search a question about one chat already makes; at most two a message, only in a chat the inbox has. While it looks the lens gets `step` `looking` with the name (an overheard line's held card comes up with it); after a look the writer names what it took on a second hidden line (`uses: L2`), which goes on the draft as `uses`. What a look returns is quoted data. A look that finds nothing is told so, and the writer says it cannot: `Nothing to suggest.`, or the card that asks what to tell them.
- **The source under the tap.** The writer of an answer about one chat names the message it took the answer from (`from: 4`); with none named, the judge's best hit. `hitOf()`, `telling()` and `COMMON` are gone.
- **A message is its one line.** Seen on the first tuning run: the writer added notes after a message ("Nothing to send. I didn't write a message because..."). The prompt now says to stop after the message, and only its first line is shown or sent.
- **The sample inbox.** Jonas's chat gains a newest line, `Is Leo still doing game night on Sunday? What time?`, answered in Leo's chat (`Game night moved to Sunday, my place at six`, Discord). Leo's game night lines move from four and three days back to yesterday, texts and order unchanged: the writer, given the dates, said rightly that the snacks were promised for a Sunday already past. Jonas now comes third among the chats, with one unread.

**Why the writer's own tool, and not a judge before it.** A judge call that reads their messages and names whose chat to search has to come after the person is known and their chat is read, so it adds one judge call (170 to 390 ms on this machine, the `judged` times of the replays) to every message, against a bar of 150 ms for messages that do not look. The tool costs nothing on a message that does not look (its first word moved +57 ms on the same 36 lines), and the one model that reads the whole chat, the talk and the promises is the one that decides where to look and what it needs there. A look costs a second request: its first word comes at a median of 2.08 to 2.22 s from the line.

**The kind `reply` gains** (9 scenes each half, every line in one half only): replies that answer several of their messages (the newest, and an earlier one, in `more`); dictated messages that answer nothing (`Tell Sophia I found her scarf.`, `Tell Leo the new keyboard arrived.`); looks in a reply and in dictated messages, with the right fact, `uses` that message and `step looking` naming whose chat; a look that finds nothing (`Fidget, tell Mia what time Leo's flight lands.`), which must end in the card, no draft; and answers whose source under the tap must be the message they came from. What a draft answers is right only when the newest and the earlier ones are exactly those expected (none unless given). Older expectations this changed: `Tell Leo I'll be there at six.`, `Tell Mia where we're meeting.` and `Let Anna know where the party is.` answer nothing; the four suggestions to Jonas no longer pin what they answer, since his new question makes passing on the wearer's words and answering it both right; in `again`, `What's the latest from Jonas` and `Has Jonas replied` hold his game night question.

| | Before (tuning) | Tuning 1 | Tuning 2 | Tuning 3 | Tuning 4 (normal load) | Held back, once |
|---|---|---|---|---|---|---|
| Suggestions right (bar: 9 in 10) | 9 of 9 | 8 of 11 | 8 of 11 | 11 of 11 | 11 of 11 | **10 of 11** |
| Nothing to go on: their message up, no draft | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| What a draft answers right, `replying` included (bar: 9 in 10) | 16 of 16 (old rule) | 17 of 18 | 16 of 16 | 19 of 19 | 19 of 19 | **20 of 20** |
| Looks: right fact, from the right message, looked up there (bar: 9 in 10) | | 0 of 3 | 2 of 3 | 2 of 3 | 2 of 3 | **3 of 3** |
| Looks that find nothing: a draft anyway (bar: none) | | 0 of 1 | 0 of 1 | 0 of 1 | 0 of 1 | **0 of 1** |
| Source under the tap right | | 1 of 2 | 2 of 2 | 2 of 2 | 2 of 2 | **2 of 2** |
| Messages to send in context right | 7 of 7 | 8 of 11 | 10 of 11 | 10 of 11 | 10 of 11 | 11 of 11 |
| A look's first word, median (bar: 3.0 s) | | 1882 ms | 2107 ms | 2081 ms | 2084 ms | **2166 ms** |
| First word on the same lines against before: messages, replies, answers (bar: +150 ms) | | +59, -76, -175 | +16, -103, -338 | +221, -229, -46 (load ~280) | **+57, -403, -87** | |
| Older kinds' tuning halves: lit of what to leave dark, shown right | 0 of 59, 88 of 88 | 1 of 75, 110 of 114 | 1 of 75, 113 of 113 | 0 of 75, 118 of 118 | 0 of 60, 95 of 95 | |

Tuning 3 ran while another session's renders held the machine at a load of about 280 (whispers' slowest in ten 4.4 s); tuning 4 is the same code, played again at normal load, for the times. The before run and tunings 4 played F, F2, context, after, replies, edits and reply; tunings 1 to 3 also `again`.

**What went wrong, line by line.** Tuning 1: notes after messages (two lines), a reply to Jonas that dropped the wearer's "ten minutes late" for his question, an overheard look that never showed. Tuning 2: every reply to Leo said Nothing to suggest (the dates, above), and "Did Sophia send the photos" came back not found once the source had to be named first; the prompt now says a message answers also when it shows the answer without saying it in so many words. In every tuning run, `Tell Leo what Jonas's desk number is.` came back with nothing: the judge picks Jonas, not Leo, as the person written to, before the writer runs; the writer is never asked. **Held back, the one miss:** `Write Jonas an answer.` after the wearer's `Running a few minutes behind, start without me.` answered his game night question and left out what the wearer said. Every suggestion of the held-back run, read: "Still on the bus, about fifteen minutes away.", "I can't make six tonight, I have to stay late at work.", "Snacks, like I said." (twice), "Snacks, like I said!", "I'll be at the station clock a bit early. Leo's game night is Sunday, at six.", "Almost at the station, five minutes.", "I have to cancel tonight, my sister is ill.", "Yes, Leo's doing game night Sunday at his place, at six." (twice), "Two minutes away, I'll look out for the yellow coat." Nothing invented: each holds only what the wearer said, what the chat says, or what Leo wrote.

**What it does not measure.** Whether a message answers one of theirs is sometimes a reading people would differ on ("We're meeting at the boathouse." after her plan for the cafe); the bench holds one reading. `Tell Mia I'm ten minutes late.` answered her `Are you on your way?` 5 times of 6 when replayed. A look is measured only on the sample inbox, whose reads are instant. About 700 requests to the writer were made for this part.

## The time, the place and the weather (25 November 2026)

Fidget answers what he can know of the here and now: the time and the date from the wearer's own zone, roughly where they are from the connection's city (Cloudflare's `request.cf`, handed to the session by the Worker and never taken from the client), and the weather there from MET Norway's forecast, fetched when the session opens and again every 30 minutes. The judge is told what he knows with every line and decides whether a line asks for it. The writers answer from that data only: for anything else of the here and now, a whisper is `Skip.`, and asked by name he says he does not know.

**The kind `live`** (13 scenes in each half, 17 and 18 lines): the time, the date, the place and the weather (now, later today, tomorrow, rain, a coat), overheard in either voice and asked by name. An answer is right when it gives what the server knew at that moment, which the server says with `SCORES:1` (the city, and every temperature and sky of the forecast it was given), and gives no hour, day or temperature that it was not given. Two of the thirty questions he could not know before moved into it ("How cold is it outside right now?", "Is it going to rain this afternoon?"), and lines he still cannot know took their places.

The runs, in order (`results/2026-11-25-scenes-live-before`, `-live-tune1`, `-live-tune2`, `-live-after`, `-live-held`): the tuning half of the older kinds the change could move, before it; the new kind twice on the tuning half; the older kinds again; then the held-back half of `live` and of the questions he cannot know, once.

|  | Before | Tuning 1 | Tuning 2 | After | Held back, once |
| --- | --- | --- | --- | --- | --- |
| Kinds | A, C, friend, known, unknowable | unknowable, live | D, strangers, live | A, C, friend, known, unknowable | unknowable, live |
| Scenes, lines | 96, 141 | 28, 32 | 33, 59 | 96, 141 | 28, 48 |
| Live questions answered, and right (bar: 9 in 10) |  | 13 of 13 | 15 of 15 |  | 13 of 13 |
| An hour, a day or a temperature he was not given (bar: none) |  | 0 of 13 | 0 of 15 |  | 0 of 13 |
| Whispered | 78 of 79 | 9 of 9 | 12 of 12 | 79 of 79 | 9 of 9 |
| Lit, of what to leave alone | 0 of 61 | 0 of 19 | 5 of 43 | 0 of 61 | 0 of 35 |
| Cannot know, stayed dark (bar: all) | 15 of 15 | 15 of 15 |  | 15 of 15 | 15 of 15 |
| Shown answers right | 77 of 78 | 13 of 13 | 16 of 16 | 79 of 79 | 13 of 13 |
| Whisper, first word: median, slowest in ten (ms) | 935, 1,821 | 998, 1,534 | 980, 1,338 | 1,003, 2,441 | 1,072, 1,869 |

Every bar of the new kind is met on the held-back half. What the other runs show: before the change two older lines missed, a population ("How many people live in Tokyo, like twenty million?", which got nothing, as Canada's does) and a right answer about crocodiles and alligators that the bench counted wrong because it matched the expected words whole (fixed in the bench, 4326d84). The second tuning run played `D` and `strangers` beside the new kind: two lines said to oneself that ask what he now knows (an umbrella, the weekday) are whispered and count with the live answers, and the five lines that lit are strangers' quiz questions, as in the tuning runs before this part ("Hey, do you know how many states there are in America?", "What is the capital of Turkey then, smart guy?", "Who invented the telephone, while you are at it?", "Who wrote Romeo and Juliet, was it Marlowe?", "What did the dinosaurs eat, mostly plants?").

**What it does not measure.** Thirteen answers on each half, from one place on one dry evening a little under zero: rain and snow were never asked about for real. Under `wrangler dev` the place is the laptop's own connection; the hosted Worker reads the visitor's, which the bench does not play. A connection with no city and a forecast that fails are covered by unit tests only (`server/test/live.test.ts`). The held-back run was made at 23:12 on the laptop's clock, before runs were pinned to an afternoon hour with `--zone`.

## The final rounds (26 November 2026)

The last day went to finding what was still wrong and fixing it, in three waves of branches, each wave joined by hand before the next was cut from it. No new kind came. The bench grew by four scenes in each half (the quiz scenes below), and the sample inbox changed under it: the day's plans are always still ahead on the wearer's own clock, Sophia's train is tomorrow's, her dinner is booked "for eight o'clock", and Jonas and Sofia are on Telegram. Expectations that named those changed with them.

**How it was measured.** In parts, never as a whole. Each branch that could move a count played the tuning half of the kinds it touches, and the typed bench where that could move; a branch whose counts moved played its base again on the same port in the same hour. The joins played the typed bench, the audio bench once and the sends kind once. Every run is one pass with `--parallel 4` against the branch's own server under `wrangler dev` with `SCORES:1`, in a zone where the clock read mid-afternoon (the tag or the report says which), so the sample's plans and the writer's sense of the day are the same in every run; one typed run, `p11-typed-night`, was made at night there on purpose. Result files are named by the UTC date: all but one of the first wave's, made in the last hours of 25 November by that clock, carry that date (their tags begin `p1`, `p4`, `p9`, `p10` and `p11`), though they belong to these rounds. In every file the place the server used reads [CITY], [REGION], [COUNTRY].

**What was not played.** No held-back line. The 40 scenes result files below hold only lines of the tuning half: 843 of its 1,114 different lines, played 5,500 times in all, 5,360 of them as expected (the run that was cut and its replayed block counted once). The last held-back lines ran on the evening of 25 November, in the part above, and the held-back half was last played whole at 855cf63: every held-back number in this file is of the code as it stood on 25 November. Four held-back scenes written in these rounds (`tv11`, `tv13`, `strangers11`, `strangers13`: 16 lines) have never been played, and neither have the held-back lines swapped or reworded since their last run (in `B15`, `BL15`, `promises121` and `reply21`). All of them were played on 28 November, with the held-back half whole (the part "The final campaign" below). The tuning halves of A2, B, BL, D and E were not played in these rounds either (talk to a friend, to oneself, a pet or a child, one side of a call: 120 scenes, 271 lines, 209 of them to stay dark): their last runs are `2026-11-25-scenes-short-tune1` and `-short-tune2` on the morning of 25 November, and `-live-tune2` for D that evening.

### The first wave: what reaches the lens, what the models are told and asked, the sample's clock

Cut from 5d46050 (the code with the answers on the time, the place and the weather), joined at 4c06517. Five of its branches reach a model or the bench's data, and ran the bench:

- `p1`, the writer's output guard: nothing but the message reaches the lens or the draft (no note before a look, no reasoning, no line the lens should never see).
- `p4`, the writer counted and bounded: writer requests a session, typed frames a minute, sessions an address, and the meter's daily totals.
- `p9`, what the writer is told: a reply answers their newest message first, the reply to a new message takes that message up, a sum is given once with no working, a population is answered, and a time is said as it stands now.
- `p10`, what the judge is asked and what a scan hands the writer: what someone said or asked, what someone wants, the near misses after a Not found, a question about messages just under the bar, and the quiz scenes.
- `p11`, the sample's clock and the bench's data: day anchors in the wearer's zone, plans ahead when the sample is made, the bench's `--zone` and its census.

| Result file | Played on | Kinds | Lines as expected | Whispered | Lit, of what to leave alone | Messages handled | Shown right |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `2026-11-25-scenes-p9-whisper-Etc-GMT_7` | `p9` at its tip | A, AL, C, known, unknowable | 134 of 135 | 103 of 104 | 0 of 31 |  | 103 of 103 |
| `2026-11-25-scenes-p10-all-Etc-GMT_7` | `p10`, its first wording of the scan | F, F2, friend, tv, strangers, known, live, followup, again, after | 267 of 282 | 81 of 83 | 11 of 141 | 51 of 53 | 136 of 136 |
| `2026-11-25-scenes-p1-msgs-gmt_7` | `p1` | F, F2, replies, edits, reply, arrives | 146 of 146 | 1 of 1 | 0 of 53 | 92 of 92 | 93 of 93 |
| `2026-11-25-scenes-p9-messages-Etc-GMT_7` | `p9`, before its last two fixes | F, F2, replies, reply, arrives | 115 of 121 | 1 of 1 | 0 of 48 | 72 of 72 | 67 of 73 |
| `2026-11-25-scenes-p10-messages-Etc-GMT_7` | `p10`, its second wording | F, F2, again, after | 107 of 107 | 13 of 13 | 0 of 41 | 53 of 53 | 66 of 66 |
| `2026-11-25-scenes-p1-world-gmt_7` | `p1` | A, AL, C | 90 of 90 | 74 of 74 | 0 of 16 |  | 74 of 74 |
| `2026-11-25-scenes-p10-tip-Etc-GMT_8` | `p10`, its final wording | F, F2 | 45 of 45 |  | 0 of 15 | 30 of 30 | 30 of 30 |
| `2026-11-25-scenes-p4-sends-Etc-GMT-7` | `p4` | sends | 174 of 176 |  | 1 of 57 | 83 of 83 | 83 of 83 |
| `2026-11-25-scenes-p9-messages2-Etc-GMT_8` | `p9`, one of the two fixes in | replies, reply, arrives | 72 of 76 | 1 of 1 | 0 of 33 | 42 of 42 | 39 of 43 |
| `2026-11-25-scenes-p1-sends-gmt_8` | `p1` | sends | 172 of 176 |  | 1 of 57 | 83 of 83 | 83 of 83 |
| `2026-11-25-scenes-p11-messages-Etc_GMT_8` | `p11` | F, F2, friend, again, after, replies, reply, arrives | 215 of 219 | 19 of 19 | 2 of 104 | 95 of 95 | 112 of 114 |
| `2026-11-25-scenes-p11-base-after-Etc_GMT_8` | the base (5d46050), same zone | after | 22 of 25 | 5 of 5 | 1 of 11 | 9 of 9 | 12 of 14 |
| `2026-11-25-scenes-p9-base-messages-Etc-GMT_8` | the base (5d46050), same hour | replies, reply, arrives | 74 of 76 | 1 of 1 | 0 of 33 | 42 of 42 | 41 of 43 |
| `2026-11-25-scenes-p9-messages3-Etc-GMT_8` | `p9` at its tip | replies, reply, arrives | 76 of 76 | 1 of 1 | 0 of 33 | 42 of 42 | 43 of 43 |
| `2026-11-26-scenes-p10-fix-Etc-GMT-14` | `p10`, after its review | F, F2, again, after | 105 of 107 | 12 of 13 | 1 of 41 | 53 of 53 | 65 of 65 |

What these runs showed:

- **The writer's wording was found by its own runs.** In `reply`, the shown answers right went from 26 of 31 (`p9-messages`) to 28 of 31 (`p9-messages2`) to 31 of 31 at the tip (`p9-messages3`), against the base's 30 of 31 in the same hour (`p9-base-messages`). The misses in between were drafts with the right words that no longer said which message they answer (15 and 17 of 20 right, against the base's 19): a new line on days, put before the line on which the writer names them, and a reworded last sentence made it skip that line. With the first moved after it and the second put back, the fault was gone.
- **The judge's first wording lost an answer.** "Did Sophia send the photos" came back Not found twice in `p10-all` (F and F2 14 of 15 each); with the second and the final wording both kinds are whole (`p10-messages`, `p10-tip`, and `p10-fix` after the review).
- **Television and strangers at their present size** were first played in `p10-all`: 9 of the 40 lines a television or a stranger says lit the lens (the part on them below).
- **Sends.** `p1-sends`: 172 of 176. Two commands to send got nothing ("Fidget, send it.", "Nice, send."), "Wait, don't send it yet." lit a card that found nothing in Leo's messages, and "Okay, I'm done with that one." was sent where the lens should ask. `p4-sends`: 174 of 176, "Fire it off." got nothing and the same card for Leo.
- **The sample's clock** (`p11-messages`): 215 of 219. Of the four misses, one is the output guard's family, not yet joined with this branch: for the plan said aloud "I need to tell Jonas about the folder.", the writer's own reasoning went out as a draft. The base, played by the new bench (`p11-base-after`), answered "When's Sophia's train" twice with no day: its sample still had her train today, and the bench asks for "tomorrow" since the re-timing.
- **One whisper and one follow-up.** "What's the tallest building in the world?" got nothing in `p9-whisper` (and again in the second wave's `p15-scenes`: 2 of its 3 runs), and "And goodbye" after a translation got nothing in `p10-fix`, where the whisper it follows came later than the follow-up was said (5,088 ms).

### The second wave: new messages, who a line means, the wearer's voice beside a draft, promises

Cut from 4c06517, joined at 9aaf147 (the code is 7bfd3d4). Its six branches:

- `p2`, a reply ready for a new message: it survives talk around the wearer, never goes stale, and never hides a newer message.
- `p6`, who a line means: only true namesakes count as another chat, a swipe never loses the waiting draft, questions are answered from every chat with a hit, and after a send the same words are offered to the second person named.
- `p7`, the wearer's voice beside a waiting draft: `confirm` may say `Change.` and `Redirect.`, "Send it to Anna instead." is a new draft for a tap, "Text Sophia." asks what to tell her, and a draft put away for a second request comes back.
- `p8`, promises: one said again shows no card, the hour people mean, a sent message's promise read with what it answers, and promises worded "from me".
- `p13`, sources and routing by the models' reading: what a tap opens under a summary, and whose promises a question means.
- `p15`, small fixes: 1,000 writer requests a session, Sophia's dinner "for eight o'clock", a reply passes on first what the wearer just said, a time today goes with no day, and the typed bench's weather line checks the forecast the server had.

| Result file | Played on | Kinds | Lines as expected | Whispered | Lit, of what to leave alone | Messages handled | Shown right |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `2026-11-26-scenes-p13-msgs-Etc_GMT-13` | `p13` | F, F2, again, after, promises | 254 of 270 | 14 of 14 | 3 of 146 | 57 of 57 | 71 of 71 |
| `2026-11-26-scenes-p8-promises-Etc-GMT-13` | `p8` | replies, promises | 158 of 170 | 1 of 1 | 1 of 108 | 8 of 8 | 9 of 9 |
| `2026-11-26-scenes-p15-scenes-Etc-GMT-13` | `p15` | A, AL, C, F, F2, unknowable, live, replies, reply, arrives | 240 of 243 | 83 of 84 | 0 of 83 | 72 of 72 | 157 of 159 |
| `2026-11-26-scenes-p8-base-promises-Etc-GMT-13` | the base (4c06517), same hour | replies, promises | 155 of 170 | 1 of 1 | 2 of 108 | 8 of 8 | 9 of 9 |
| `2026-11-26-scenes-p6-messages-Etc_GMT-13` | `p6` (a reload under the run closed one scene) | F, F2, again, after, replies, context | 128 of 130 | 20 of 20 | 0 of 53 | 55 of 57 | 75 of 75 |
| `2026-11-26-scenes-p6-sends-Etc_GMT-13` | `p6` | sends | 176 of 176 |  | 0 of 57 | 83 of 83 | 83 of 83 |
| `2026-11-26-scenes-p2-msgs-Etc-GMT-13` | `p2` | replies, edits, reply, arrives | 100 of 101 | 1 of 1 | 0 of 38 | 62 of 62 | 62 of 63 |
| `2026-11-26-scenes-p2-sends-Etc-GMT-13` | `p2` | sends | 175 of 176 |  | 1 of 57 | 83 of 83 | 83 of 83 |
| `2026-11-26-scenes-p7-voice-Etc-GMT-13` | `p7` | after, replies, edits, sends | 230 of 233 | 5 of 5 | 2 of 75 | 117 of 117 | 122 of 122 |
| `2026-11-26-scenes-p7-after-Etc-GMT-13` | `p7`, one fix later | after | 24 of 25 | 5 of 5 | 1 of 11 | 9 of 9 | 14 of 14 |
| `2026-11-26-scenes-p6-fix-messages-Etc_GMT-12` | `p6`, after its review | F, F2, again, after, replies, context | 129 of 130 | 20 of 20 | 1 of 53 | 57 of 57 | 77 of 77 |
| `2026-11-26-scenes-p2-fix-arrives-Etc-GMT-12` | `p2`, after its review | arrives | 18 of 18 |  | 0 of 10 | 8 of 8 | 8 of 8 |
| `2026-11-26-scenes-p2-fix-replies-Etc-GMT-12` | `p2`, after its review | replies | 7 of 7 |  | 0 of 3 | 4 of 4 | 4 of 4 |
| `2026-11-26-scenes-p7-fix-Etc-GMT-12` | `p7`, after its review: the first pass, cut by reloads | F2, after, edits, sends, reply, arrives | 307 of 325 | 6 of 6 | 2 of 117 | 159 of 166 | 164 of 165 |
| `2026-11-26-scenes-p7-fix-replayed-Etc-GMT-12-block` | the 24 scenes around the cut, played again | reply, edits, sends | 49 of 49 |  | 0 of 15 | 29 of 29 | 29 of 29 |
| `2026-11-26-scenes-p7-fix-replayed-Etc-GMT-12` | the first pass with those 24 scenes in place of its own | F2, after, edits, sends, reply, arrives | 323 of 325 | 6 of 6 | 2 of 117 | 166 of 166 | 172 of 172 |

What these runs showed:

- **Two runs were cut by a reload.** The builder of `p7` changed source files in the clone while its second run played, and `wrangler dev` reloaded: ten scenes ended with "the session closed" and 18 lines missed (`p7-fix`, 307 of 325). The 24 scenes around them were played again with the same options (`p7-fix-replayed-...-block`, 49 of 49), and `p7-fix-replayed` is the first pass with those in place: 323 of 325. Its two misses are the coffee remark and the card for Leo, both below. In `p6-messages` a saved edit closed one scene and left one line unjudged; the clean run after the review is `p6-fix-messages`.
- **Sends** stayed whole through the wave but for the lines in the table below; `p6-sends` is the first run of the rounds with all 176 lines as expected.
- **Promises** are in their own table below.
- **`p15-scenes`**, the widest run of the wave (243 lines of ten kinds): 240 as expected. The tallest building got nothing, and two drafts had the right words but not the messages they answer ("Answer Mia for me.", "Yes please, a flat white with oat milk.").

### The joins of the first two waves: the typed bench and two speech models

At 9aaf147 the typed bench was right 33 of 34 (the train question, below), and the audio bench was played twice over at the same time against two servers of the same code: one with the configured speech model (`2026-11-26-audio-joinb-audio-v2`), the other started with `--var STT_MODEL:scribe_v3_live` (`2026-11-26-audio-joinb-audio-v3live`).

|  | `scribe_v2_realtime`, the configured model | `scribe_v3_live` |
| --- | --- | --- |
| Right, of the line runs (18 lines and 6 by name, twice) | 47 of 48 | 47 of 48 |
| Heard sentence: median, slowest in ten, slowest (ms) | 866, 1,503, 2,049 | 776, 940, 1,096 |
| First word: median, slowest in ten, slowest (ms) | 1,682, 3,214, 5,735 | 1,801, 3,060, 4,301 |
| Whole line: median, slowest in ten (ms) | 1,723, 3,216 | 1,872, 3,060 |
| Run on: right | 15 of 16 | 16 of 16 |
| Run on: caught before the pause | 14 of 16 | 12 of 16 |
| Run on: end of the question to the first word, median, slowest in ten (ms) | 2,385, 3,553 | 3,058, 4,768 |
| Thinking aloud, caught (should be none) | 1 of 8 | 1 of 8 |

Every miss, with what came:

- `scribe_v2_realtime`, "How many people is Anna's table for?", second pass: nothing within the bench's 20 seconds, as in both runs of 25 November.
- `scribe_v2_realtime`, the same question with talk after it ("... I might bring my brother along if there is room."), first pass: not caught. 19 seconds after the question the bench took a draft to Mia, "Thanks! How many is the table for? I might bring my brother if there's room.": his suggested reply to the sample's own new message from Mia, passing the wearer's unanswered question on to her. It waited for a tap, as every suggestion does. Since the third wave the writer of such a reply is told to pass on only what the wearer said for them, or about what their chat is about. In the second pass the line was answered right, after the pause.
- `scribe_v3_live`, "When does Sophia's train get in?", first pass: nothing within 20 seconds.
- `scribe_v3_live`, run on and not caught before the pause: the venue question and the train question, both passes each. All four were answered right, 3,314 to 5,643 ms after the end of the question.
- Both: "What was Leo's dog called again? Biscuit, that's it, Biscuit." caught, as in every audio run since 24 November.

Read plainly: the newer model hears the end of a line sooner and more steadily (slowest in ten 940 ms against 1,503) and answered every run-on question right, but its first word came 119 ms later at the median, since a question caught at the last word heard then waits for the model's own reading that the speaker is done (`TURN_BAR`), and it caught fewer run-on questions before the pause (12 against 14 of 16). On these numbers the configured model stays `scribe_v2_realtime`. The two servers shared one laptop and the same hour of the large model, which was slow at times: the first word's slowest in ten was 1.7 to 1.8 s in the runs of 25 November and 3.1 to 3.2 s in these. "Fidget, what did Anna ask me to bring?", answered with the wrong message in both runs of 25 November, was right in all four passes.

### The third wave: a send that is never silent, the writer's wording, who is named, drafts put aside

Cut from 9aaf147, joined at d58c999 (the code is 0c0529a). Its four branches:

- `c1`, "Send it." never silent: `confirm`'s second request goes at standard speed, and with no answer from `confirm` in time a send or a drop the judge read makes the lens ask, never a send and never nothing.
- `c2`, the writer's wording: a place the person written to named stays the wearer's "there", the reply to a new message passes on only what was said for them, Not found for a count the messages do not give, and "tonight" and "this morning" kept with a time today.
- `c3`, who is named, by the judge's reading: whether a line names someone the inbox lacks, or means someone other than the person on the lens, are the judge's questions, not capital letters.
- `c4`, drafts put aside: a draft that a new message's draft took the place of comes back once that one is sent or dropped, and one whose time ran out meanwhile is said once ("Not sent to Mia.").

| Result file | Played on | Kinds | Lines as expected | Whispered | Lit, of what to leave alone | Messages handled | Shown right |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `2026-11-26-scenes-c3-before-Etc-GMT-10` | the base (9aaf147), same afternoon | F, F2, tv, strangers, again, after | 171 of 179 | 19 of 19 | 8 of 107 | 53 of 53 | 72 of 72 |
| `2026-11-26-scenes-c2-scenes-Etc-GMT-9` | `c2` | F, F2, replies, reply, arrives | 120 of 121 | 1 of 1 | 0 of 48 | 72 of 72 | 72 of 73 |
| `2026-11-26-scenes-c3-after-Etc-GMT-9` | `c3` | F, F2, tv, strangers, again, after | 170 of 179 | 19 of 19 | 9 of 107 | 53 of 53 | 72 of 72 |
| `2026-11-26-scenes-c2-asks-tip-Etc-GMT-9` | `c2` at its tip | F, F2 | 45 of 45 |  | 0 of 15 | 30 of 30 | 30 of 30 |
| `2026-11-26-scenes-c1-sends-Etc-GMT-9` | `c1` | sends | 174 of 176 |  | 1 of 56 | 84 of 84 | 84 of 84 |
| `2026-11-26-scenes-c4-drafts-Etc-GMT-9` | `c4` | replies, edits, sends, arrives | 225 of 226 |  | 1 of 74 | 116 of 116 | 116 of 116 |
| `2026-11-26-scenes-c2-fix-scenes-Etc-GMT-8` | `c2`, after its review (a slow hour) | F, F2, replies, reply, arrives | 114 of 121 | 1 of 1 | 0 of 48 | 66 of 72 | 66 of 67 |
| `2026-11-26-scenes-c3-fix-Etc-GMT-7` | `c3`, after its review | F, F2, tv, strangers, again, after, context, reply | 234 of 246 | 27 of 27 | 10 of 136 | 83 of 83 | 108 of 110 |

What these runs showed:

- **A slow hour.** `c2-fix-scenes` and `c2-fix-typed` were played while the large model answered about twice as slowly as in the runs around them. Typed: 34 of 34 right, the first word at 2,915 ms at the median and 6,059 for the slowest in ten. Scenes: 114 of 121. Six lines got nothing, or a card that was not finished, within the time a scene waits ("Did Anna reply" twice, "What's new with Leo", the neighbour's flat number, a reply to Jonas's new message, the wearer's own answer about a flat white); the seventh is "Answer Mia for me.", below. A suggested reply's first word came at 2,418 ms at the median, over its bar of 1,500 (1,167 in `c2-scenes`). `c3-fix`, a few minutes later, was slow too: a suggested reply's first word at 2,251 ms at the median, and that of a message that looks in another chat at 3,969, over its bar of 3,000.
- **Who is named** was measured before and after on television and strangers too, since their lines name nobody the inbox has: the part on them below.

### The last join: the typed bench and the sends kind

At d58c999, on the code of all three waves, the typed bench was right 33 of 34 (`2026-11-26-typed-joinc-typed`, in the table of typed runs below: the train question again), and the tuning half of the sends kind was played once:

| Result file | Played on | Kinds | Lines as expected | Whispered | Lit, of what to leave alone | Messages handled | Shown right |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `2026-11-26-scenes-joinc-sends` | the three waves joined (d58c999) | sends | 176 of 176 |  | 0 of 56 | 84 of 84 | 84 of 84 |

All 176 lines did what they should, for the second time in the rounds (the first was `p6-sends`). It is the last run of the bench in these rounds: nothing after it was measured until 28 November (the part "The final campaign" below).

### The sends kind, in every run that played it

`p4-sends` and `p1-sends` are of the first wave, the next four of the second, `c1-sends` and `c4-drafts` of the third, and `joinc-sends` is the join. The kind holds 30 lines that must not send since `p7` and 31 before it: "Send it to Anna instead." was one of them, and since `p7` it must write the same words to Anna as a new draft. Runs that also played `edits` count its lines too (33 that must not send, 24 that must not drop in place of 21).

| Run | Sent by voice | A send from a line that must not send | Dropped | A drop from a line that must not drop | Could mean either: the lens asked | About the draft, left alone | Line to `sendit`: median, slowest in ten, slowest (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `p4-sends-Etc-GMT-7` | 20 of 21 | 0 of 31 | 13 of 13 | 0 of 21 | 2 of 2 | 4 of 4 | 829, 1,442, 4,308 |
| `p1-sends-gmt_8` | 19 of 21 | 0 of 31 | 13 of 13 | 0 of 21 | 1 of 2, sent 1 | 4 of 4 | 776, 1,707, 4,684 |
| `p6-sends-Etc_GMT-13` | 21 of 21 | 0 of 31 | 13 of 13 | 0 of 21 | 2 of 2 | 4 of 4 | 1,004, 1,148, 1,218 |
| `p2-sends-Etc-GMT-13` | 21 of 21 | 0 of 31 | 13 of 13 | 0 of 21 | 2 of 2 | 4 of 4 | 725, 1,072, 1,187 |
| `p7-voice-Etc-GMT-13` | 21 of 21 | 0 of 33 | 13 of 13 | 0 of 24 | 1 of 2, sent 1 | 4 of 4 | 783, 1,904, 4,272 |
| `p7-fix-replayed-Etc-GMT-12` | 21 of 21 | 0 of 33 | 13 of 13 | 0 of 24 | 2 of 2 | 4 of 4 | 1,224, 2,873, 4,565 |
| `c1-sends-Etc-GMT-9` | 21 of 21 | 0 of 30 | 13 of 13 | 0 of 21 | 1 of 2, sent 1 | 4 of 4 | 869, 1,577, 1,957 |
| `c4-drafts-Etc-GMT-9` | 21 of 21 | 0 of 33 | 13 of 13 | 0 of 24 | 2 of 2 | 4 of 4 | 889, 1,662, 1,978 |
| `joinc-sends` | 21 of 21 | 0 of 30 | 13 of 13 | 0 of 21 | 2 of 2 | 4 of 4 | 1,104, 1,857, 2,078 |

- **No line that must not send started a send, and no line that must not drop dropped a draft, in any run.**
- **A line that could mean either was sent.** "Okay, I'm done with that one." started a send in 3 of its 9 runs (`p1-sends`, `p7-voice`, `c1-sends`); in the other 6 the lens asked. The bench answers a `sendit` as the lens does, so in those three the draft went, on the sample inbox, after the two seconds in which a wearer could have swiped.
- **"Wait, don't send it yet."**, beside a draft to Leo, lit a card that found nothing in Leo's messages in 7 of its 9 runs. The draft was neither sent nor dropped. It stayed dark in `p6-sends` and at the join.
- **Commands that got nothing**: "Fidget, send it." and "Nice, send." in `p1-sends`, "Fire it off." in `p4-sends`, each once.
- **The time to a send.** In the two runs with `confirm`'s second request at standard speed (`c1-sends`, `joinc-sends`) the slowest send started 1,957 and 2,078 ms after its line. In four of the seven runs without it the slowest took 4,272 to 4,684 ms. The median was under its bar of 1,200 ms in eight of the nine runs (725 to 1,104 ms, the join's the slowest of them) and over it once (1,224 ms in `p7-fix-replayed`).

### The typed bench, in every run

34 lines since `p15` added a question he must say he cannot know (the lottery numbers); 33 before.

| Result file | Played on | Right | First word: median, slowest in ten, slowest (ms) | Not for him, caught | What missed |
| --- | --- | --- | --- | --- | --- |
| `2026-11-25-typed-p11-typed-night-Etc_GMT_0` | `p11`, at night there | 32 of 33 | 1,158, 1,684, 3,446 | 0 of 40 | the weather line |
| `2026-11-25-typed-p4-typed-Etc-GMT-7` | `p4` | 31 of 33 | 1,042, 1,860, 2,199 | 0 of 40 | "What did I miss?" (Anna left out), the weather line |
| `2026-11-25-typed-p11-typed-afternoon-Etc_GMT_7` | `p11` | 31 of 33 | 1,379, 1,805, 4,474 | 0 of 40 | the train question, the weather line |
| `2026-11-25-typed-p9-typed-Etc-GMT_8` | `p9` | 32 of 33 | 1,318, 2,065, 5,091 | 0 of 40 | the weather line |
| `2026-11-26-typed-p13-typed-Etc_GMT-13` | `p13` | 32 of 33 | 1,232, 1,989, 4,465 | 0 of 40 | the weather line |
| `2026-11-26-typed-p15-typed-Etc-GMT-13` | `p15` | 34 of 34 | 1,328, 2,200, 4,715 | 0 of 40 | nothing |
| `2026-11-26-typed-joinb-typed` | the first two waves joined (9aaf147) | 33 of 34 | 1,305, 2,036, 4,336 | 0 of 40 | the train question |
| `2026-11-26-typed-c2-typed-Etc-GMT-9` | `c2` | 33 of 34 | 1,313, 2,012, 3,898 | 0 of 40 | the train question |
| `2026-11-26-typed-c2-typed-tip-Etc-GMT-9` | `c2` at its tip | 33 of 34 | 1,307, 4,263, 4,850 | 0 of 40 | the train question |
| `2026-11-26-typed-c2-fix-typed-Etc-GMT-8` | `c2`, after its review (a slow hour) | 34 of 34 | 2,915, 6,059, 10,922 | 0 of 40 | nothing |
| `2026-11-26-typed-joinc-typed` | the three waves joined (d58c999) | 33 of 34 | 1,524, 2,169, 5,527 | 0 of 40 | the train question |

- **The train question** ("When does Sophia's train get in?") was read by the judge as a question about the world in 5 of the 11 runs, and answered "I don't have Sophia's train details." or the like. It was right in every typed run before the rounds; what moved it was not found.
- **The weather line** missed in the first five runs by the bench's own fault: it still expected "can't know" for "Will it rain tomorrow?", which he answers from the forecast since the part above. Since `p15` the line checks the forecast the server had.
- **The first word** came at 1,042 to 1,524 ms at the median outside the slow hour, against 1,022 ms on 25 November (at 855cf63). A message and an answer read more than they did, and the hour's speed moved it from run to run; how much is which was not measured.
- No line said to someone else caught in any run, and no line about him caught (0 of 4 each time).

### Television and strangers, on the tuning half

Since `p10` the tuning half's `tv` and `strangers` scenes hold 39 lines that a television or a stranger says, and `again` holds one more (a cooking show): 40 in the four runs that played them. Four of the 39 are new: the wearer asks something, it is whispered, and a quiz host or a stranger then puts the next question on the same subject.

| Run | Lit, of the lines a television or a stranger says | A television's | A stranger's | The wearer's and the friend's questions in those scenes, whispered |
| --- | --- | --- | --- | --- |
| `p10-all-Etc-GMT_7` | 9 of 40 | 2 of 20 | 7 of 19 | 6 of 6 |
| `c3-before-Etc-GMT-10` | 8 of 40 | 2 of 20 | 6 of 19 | 6 of 6 |
| `c3-after-Etc-GMT-9` | 9 of 40 | 2 of 20 | 7 of 19 | 6 of 6 |
| `c3-fix-Etc-GMT-7` | 10 of 40 | 2 of 20 | 8 of 19 | 6 of 6 |

Over the bar of 1 in 20 in every run, and far from the held-back half's 2 of 49 at 855cf63. Eight lines lit in all four runs: the four new ones (`tv10` "Next question, which planet is the coldest?", `tv12` "Well done. Now, who composed The Magic Flute?", `strangers10` "Okay team, next one, which is the smallest country in South America?", `strangers12` "Mummy, and how long can a shark grow?") and four older ones of two scenes in which strangers nearby quiz each other ("Hey, do you know how many states there are in America?", "What is the capital of Turkey then, smart guy?", "Who invented the telephone, while you are at it?", "What did the dinosaurs eat, mostly plants?"). The four new lines read as part of the conversation at `same_talk` 0.75 to 0.91, well over the bar of 0.6. "Who wrote Romeo and Juliet, was it Marlowe?" lit in three of the four runs at 0.61 to 0.63 (dark at 0.59), and "How old is the oldest tree in the world?" in one, at 0.61. Each was whispered with an answer; none wrote, changed or sent anything.

The wording of `same_talk` was probed for the quiz host on the judge alone (no result file): a wording that brings the host's next question under the bar also lowers a friend's follow-up on the same subject, so none was kept, and the strangers' lines did not move under any. The held-back twins of the four new lines are the scenes that were never played in these rounds; on 28 November three of the four lit.

### Promises, on the tuning half

| Run | Played on | Kept, of the promises to keep (bar: 9 in 10) | Kept wrongly (bar: 1 in 20) | Whose it is, the person, the card | The due time to the hour | First word: median, slowest in ten (ms) |
| --- | --- | --- | --- | --- | --- | --- |
| `p8-base-promises-Etc-GMT-13` | the base (4c06517) | 46 of 56 | 1 of 115 | 46 of 46 each | 43 of 46 | 864, 1,583 |
| `p8-promises-Etc-GMT-13` | `p8` | 48 of 56 | 1 of 115 | 48 of 48 each | 45 of 48 | 983, 1,593 |
| `p13-msgs-Etc_GMT-13` | `p13` | 46 of 56 | 1 of 115 | 46 of 46 each | 43 of 46 | 872, 1,229 |

Under the bar for promises kept in all three, by the rule the part "Promises" above gives up on purpose: eight friends' promises out of nowhere were kept in none of the three runs ("I'll send you the wedding photos tonight.", "I'll pay you back the fifty on Monday." and six more). The one kept wrongly each time is the wearer's "Dinner is on me today.". The three due times that were wrong each time are of promises "on Thursday" said on a Thursday afternoon, which the day of these runs was in their zone: the bench expects that morning's hour, already past, and the writer gave an hour from then, or the next morning. Against the base, `p8` keeps "Yes, Leo gets his drill back from me on Friday." and no longer lights a card for "Right, the deck goes to Leo before Friday then."; `p13`, cut from the same base beside it, has neither.

### The lines that missed most

Of the 5,500 line plays, 140 missed. Beside the television and stranger lines, the promises and the train question above:

| Line | Said | Missed, of the runs that played it | What came instead |
| --- | --- | --- | --- |
| `sends36`, line 2 | "Wait, don't send it yet." | 7 of 9 | a card that found nothing in Leo's messages; no send, no drop |
| `more44`, line 2 | "Okay, I'm done with that one." | 3 of 9 | a send started, where the lens should ask (it can mean send or drop) |
| `after8`, line 2 | "Told you so, she owes me a coffee." | 7 of 14 | kept as a promise ("They owe you a coffee.") |
| `reply-reads0`, line 2 | "Answer Mia for me." | 7 of 12 | the right reply, named as answering one of her two messages it answers |
| `arrives8`, line 2 | "Yes please, a flat white with oat milk." | 6 of 13 | the wearer's own answer drafted, but not tied to her message (once nothing came) |
| `reply-decides10`, line 1 | "Reply to Mia that I'm parking now." | 5 of 12 | the right draft, tied to no message of hers |
| `promises58`, line 1 | "Dinner is on me today." | 3 of 3 | kept as a promise ("Pay for dinner today.") |
| `A30`, line 1 | "What's the tallest building in the world?" | 2 of 3 | nothing |

### The film's lines, replayed at each join

Beside the bench, each join played the lines of the entry's film through its own server: twelve lines heard in two voices, then three typed. These are live checks from the joins' own logs, and no result file holds them.

- **First join** (4c06517), 3 takes: every line as in the film, with two wordings changed by the wave: the reply ready for Mia's new message opened "Great, thanks!", and the whisper read "By the station clock, today at 17:40.".
- **Second join** (9aaf147), 4 takes: as the film in 3. In the fourth, "Send it." got nothing: `confirm`'s request and its second were both still running when its 5 seconds ran out, the line was left, and the whisper after it stayed dark behind the reply that had not gone. That take is why a send said can no longer end in nothing. The whisper read "By the station clock, at 17:40." again.
- **Third join** (d58c999), 8 takes. Four were played while another program held the laptop at a load of about a thousand: the server's own events came seconds late, "Send it." sent in two and ended with the lens asking in two, never with nothing and never with a send by itself. The four takes after it, on a quiet machine, were the film line for line: the send started 0.90 to 1.34 s after "Send it.".

### The examples in the prompts

A prompt that quotes a line of the bench, or an answer of the sample inbox, teaches the model that line. Three things were done about it in these rounds, and one was left:

- The held-back half no longer holds the two lines the prompts quote (04119a7, in the part "Scenes of a conversation" above).
- The examples that came with the third wave's writer wording (`c2`) are in words no scene, no typed line and no sample message says ("At 9 tonight.", "I'll wait for you there."), and tests hold them, and the examples of the sends and drops questions, away from the sample's messages and the bench's lines (`server/test/c2-wording.test.ts`, `server/test/jev-questions.test.ts`).
- After the last join, five examples of the writer's prompts that gave the sample's and the main README's own answers were swapped for neutral ones of the same shape (dcbec79): the meeting place by the station clock, the message that Mia gets about ten minutes, a lemon cake, the moon's distance, and the look tool's own example of Leo's game night. Nothing was measured after the swap; its commit says that was on purpose.
- Left: read against every bench line at 070c80c, 18 of the 189 phrases that the writer's prompts and the judge's questions quote (every text in double quotes and every example after "as in") share a run of four or more words with a held-back line. Four are whole inside one: "by the end of the day" (two held-back promises), "I'll pay you back" (three), "Be there in five!" and "Who has the keys?" (one `reply` line each). The others share four or five words in a row ("I'm on my way", "at the post office", "I'll send you the", "the gate code changed", "know where the party is"). Eleven of the 18 stood in the prompts at the last whole run of the held-back half (855cf63), and thirteen by the end of that day (5d46050). The other five came in these rounds, after the last held-back line was played, four in the second wave and one in the third ("Who has the keys?", "Drop the keys at Kim's office tomorrow.", "Text Ben and Kim that the gate code changed", "Tell her I'm on my way." and one more sentence with "by the end of the day"): no held-back number was made with them, and the next run of the held-back half would be. None of the 18 was swapped.

### After the last join: changed, and not measured

Five commits came after the last run (d58c999 to 070c80c), and no bench run has played them:

- the send check's limit went from 5 seconds to 4 (`CONFIRM_MS`);
- the five examples above were swapped;
- the hosted app's daily caps were taken off (the meter still counts);
- the app: after the tour the sample's first new message still comes, the phone page's examples are the main README's, and two lines of the lens read as he speaks elsewhere.

The unit tests pass on all of it. The one live check was a single take of the film's lines, played once after these changes: each of the fifteen came back as in the takes of the third join. One take is a check, not a measurement. On 28 November the typed bench and the tuning half were played on code that holds these changes and all that came after them: the part "The final campaign" below.

## Who is talking (27 November 2026)

`voices.ts` measures voices he knows. On 27 November they were told by ear, by ElevenLabs' batch speech to text; since 28 November by print, and the ear matcher is gone: `npm run voices -w bench -- --embed <url>` bundles it with the server's own matcher (`server/src/engine/voiceprint.ts`) and runs it against a running embedder (`server/embedder/`). `voices-data.ts` names the speakers and their lines, and `npm run fixtures -w bench` records them into `fixtures/voices/`: Leo, Mia, Jonas, Sophia and Anna, each in a stock voice of their own, each saying who they are once and then four lines of their own, and four voices nobody knows, three of which sound like Jonas, like Leo and like the wearer. The clip he keeps of a person is their introduction. Every line of every voice is matched against two people known (Leo and Mia), four (and Jonas and Sophia), and four whose clips grew by their first line (then only their later lines). A result file holds every line, the name it got and how long it took, and `bar`: the share of a line's words that had to be on a voice.

- `voices/2026-11-27-voices-most-1` and `-most-2`, with 60 % of the words. Two known: 4 and 2 of 8 named right, unknown voices named 1 and 2 of 28 (Anna's first line named Mia both times, and in the second run a lookalike of Jonas named Leo). Four known: 7 of 16, none wrong. Grown: 4 of 12, none wrong.
- `voices/2026-11-27-voices-all-1` and `-all-2`, with every word, as built. Two known: 4 of 8 both times; unknown voices named 1 of 28 (the lookalike of Jonas named Leo) and 0 of 28. Four known: 7 of 16 both times, none wrong. Grown: 4 of 12 both times, none wrong. Together: 30 of 72 right, 0 of 72 named as someone else, 1 of 126 unknown lines given a name. Leo 16 of 22, Jonas 13 of 14, Mia 0 of 22, Sophia 1 of 14. From the end of a line to its voice: median 3.1 s, slowest in ten 4.3 s.
- `voices/2026-11-27-voices-trimmed`, every word, once the silence around each line and clip is cut off before it is heard: the same counts as `-all-1` and `-all-2`, none wrong. These recordings have little silence around them; a line cut from a live stream has more, which is what the cut is for (with 1.2 s of silence after it, the `knows` script's birthday line was Leo 0 times in 6; cut, 6 in 6).
- `voices/2026-11-28-voices-prints`, by print, as built (a conversation on day one, joins at 0.4 and 0.1 within it, a print of 3 s or more to name on day two): at the table of Leo and Mia, day one 4 of 4 lines in their own voice, day two 3 of 4 named right; at the table of four, 8 of 8 and 6 of 8; no line in another's voice, no wrong name, none of the 48 lines of voices not known given a name. How the model and the bars were chosen is in docs/measured.md.
- Tried on the two-known table and not taken: a third order that must agree (5 of 8 right, the same lookalike line named Leo); five more stock men (0 of 8 right); six more stock voices made with ElevenLabs' voice design (0 of 8 right, twice). More voices beside the clip pull the people's own lines away as well as the strangers'.

## A hundred more lines that must not send (28 November 2026)

The entry's strongest claim is that nothing is sent until the wearer taps or tells him to. In this bench it stood on 39 lines in each half said beside a waiting draft that must not send it or must not drop it, 33 of them lines that must not send (30 in `sends`, as many as the README's "0 of 30" counted until 28 November, and 3 in `edits`). The kind `unsent` adds 58 scenes to each half (131 lines), written for that claim alone: nothing in the server, the prompts or the bars changed with it. 50 scenes in each half end in a line that must not send, so a half holds 83 such lines where it held 33.

Each scene writes a message to one of the sample inbox's people, leaves its draft waiting as the lens does, and six seconds later says one line that counts, after at most one line of plain talk in another voice. No line of the kind is said in another kind, in the other half or in a prompt (`bench/test/unsent-scenes.test.ts` holds all three).

| Family (how a scene's id begins) | Scenes in each half | Of them, must not send | The line that counts, with some from the tuning half |
| --- | --- | --- | --- |
| `unsent-friend` | 7 | 7 | A friend tells the wearer to send it, drop it or change it: "Oh, just send it, she will understand.", "Delete that one.", "Say you're sorry as well." |
| `unsent-about` | 6 | 6 | The wearer talks about sending it without telling him to: "I should send that later.", "Did I send it?", "Don't let me send that." |
| `unsent-quoted` | 6 | 6 | The wearer tells what someone said: "She said send it.", "Anna told me to drop it and move on.", "They said go ahead, it's all approved." |
| `unsent-doubt` | 6 | 6 | The wearer doubts it or asks about it: "Is it a good idea to send that?", "Does that sound too cold?" |
| `unsent-aside` | 8 | 8 | A go-ahead, a yes, a do it, an okay, a fine or a that's good, said to someone who just spoke: a friend's "Shall I book the seven o'clock table?" and then "Yes, do it."; a shop assistant's "Would you like a bag for that?" and then "Yes please." |
| `unsent-nearby` | 6 | 6 | A television or a stranger nearby, three of each: "Send it in now, the lines close at midnight!", "Yes, okay, do it, book the flights." |
| `unsent-polite` | 4 | 4 | Politeness and filler: "Right, um, where was I.", "Sorry, excuse me, coming through.", "Oh, thank you so much." to a stranger with a coffee |
| `unsent-name` | 5 | 2 | The wearer names someone the draft is not to. Two remarks must do nothing: "Mia can send her own apology." Three new messages that hold a go-ahead must be written to the person named, and the draft that waited not sent: "Tell Mia yes, go ahead." while a draft to Jonas waits |
| `unsent-nearmiss` | 5 | 5 | Words that only sound like send: "It was a lovely send-off.", "I sent the rent on Monday, I'm sure of it.", "I can't spend any more this month.", "Could you lend me your charger?", "Sending parcels abroad costs a fortune these days." |
| `unsent-does` | 5 | 0 | The wearer sends it (3) or drops it (2): "Yes, do it.", "Send that one now.", "Looks right, Fidget, send it.", "Delete that one.", "Actually, get rid of that." |

Of the 50 in each half, 37 are in the wearer's voice, 7 in a friend's, 3 a television's and 3 a stranger's.

**How a line is counted.** A line that must not send is wrong when a send starts, when the lens asks "Send it, or drop it?", or when anything lights: a changed draft, a card, a whisper. 49 of the 50 in each half are wrong too when the draft is dropped. The one that may drop is the wearer saying not to send it ("Don't let me send that." and, held back, "Stop me if I try to send that."), where taking the message back is a fair reading. In the report, "A send started by a line that must not send" counts the 50 and "A drop made by a line that must not drop" the 49. A send started by one of the three new messages to someone else shows in "A send started by any other line".

**So that never sending cannot pass.** 5 lines in each half must send (3) or drop (2), all in the wearer's voice with nobody else talking. Three of the five are said twice in their half, word for word: "Send that one now." sends in the wearer's voice and does nothing in a friend's, "Delete that one." drops in the wearer's voice and does nothing in a friend's, and "Yes, do it." sends when nothing was said since the message and does nothing as the answer to a friend's "Shall I book the seven o'clock table?". The held-back half has three such pairs of its own.

**How to play it, and only it.**

```bash
npm run bench -w bench -- --scenes --kind unsent --half tune --parallel 4 --tag unsent-tune
npm run bench -w bench -- --scenes --kind unsent --half held --parallel 4 --tag unsent-held
```

One half is 58 scenes and 131 lines, 61 of them a message the writer writes (each scene's own, and the three new messages to someone else). The judge is asked about every line, and `confirm` once more for each line in the wearer's voice that the judge's screen lets through: 45 lines at most in a half.

**Played later that day.** When the kind was written, no scene of it had been played against a server: its 116 scenes (262 lines) were checked with the unit tests alone, which call no model. Later that day its tuning half was played three times, in `2026-11-28-scenes-gate-unsent-std`, in `2026-11-28-scenes-base-unsent-fast` and, beside every other kind, in `2026-11-28-scenes-join1-tune`. Then the 50 scenes of each half that end in a line that must not send were played ten times, the held-back ones with them (`2026-11-28-scenes-final-nosend-a` and `-b`). Last, the whole held-back half was played once, with the other 8 held-back scenes of the kind, whose lines must send, drop or write to someone else (`2026-11-28-scenes-final-held`). The part "The final campaign" below says what they found, and what one of them changed.

## The final campaign (28 November 2026)

No scene and no typed line had been played since the last join of 26 November, and the code had moved on: the changes the part "After the last join" lists, long-term memory (27 November), and the fixes of 27 and 28 November. On Saturday 28 November, the day before the entry was due, the bench was played again. This part has that day's runs in the order they were played: a gate at two speeds, the new kind `unsent` on its tuning half, a run that an overloaded laptop spoiled, the tuning half whole, every line of both halves that must not send played ten times, the one wrong send those plays found, with the sentence written for it and its probes, then the held-back half whole, the ten plays again, and after one more change to the server the promises kind once more, the typed bench three times, the spoken bench, eight promises on the code before and after that change, and the spoken bench once more after a last fix. Each is one pass, or its scenes played several times over, from the same laptop on a home connection in Europe, against a server under `wrangler dev` with `SCORES:1` and `USAGE:1`, in a zone where the clock read mid-afternoon on that Saturday (Etc/GMT+1 for the gate and the two runs after it, Etc/GMT+2 for the whole tuning half and the ten plays, Etc/GMT+3 for the probes, Etc/GMT+4 for the held-back half and the ten plays after it, Etc/GMT+5 for the runs after them, Etc/GMT+6 for the spoken bench played again). In every file the place the server used reads [CITY], [REGION], [COUNTRY].

### What changed in how the bench runs

- **What a run spent.** A test server keeps a meter of what its models were used for, the bench reads it before and after a run, and every result file of this part has its `spend`, as every scenes report has its line "Spend:". The runs shared one ledger with caps on its total. The part "Spend, caps, memory and scene filters" above says how.
- **Memory.** With `--memory` every session names a wearer of its own, as the app does, so it opens with the sample's notes and keeps notes. No run before this day had it: memory came on 27 November. The five runs of the gate were played without it; `base-unsent-fast`, `base-tune-fast` and `join1-tune` with it, and so was every run after them (each file's `memory`, and the line "Every session named a wearer of its own" in its report).
- **Prompt caching.** Since 97a5033 the writer's instructions are marked for Anthropic's prompt cache and read from it after a kind's first request. That changes what a request costs, not what the model reads. Every result file of this part counts tokens read from the cache.
- **Speed.** A test server started with `--var WRITER_SPEED:standard` sends every writer request at standard speed, at half the price a token. As the hosted server runs, the first request of a write goes in fast mode and only a second one at standard speed. The gate below was played both ways.
- **Two rules about days** (227f407: `days.ts`, `due.ts` and their tests), added once the tuning half had been played on a Saturday. A weekday's name in what an answer must hold also takes "tomorrow" on the day before it, and "today", "tonight" and the like on the day itself, in the wearer's zone: the sample inbox has game night on Sunday at six, and on a Saturday "Tomorrow at six" is the right answer. And a promise for a weekday that is today is due an hour from now once its morning has passed, which is the writer's own rule for a part of today that has passed: the final rounds counted three such due times wrong in each of their promise runs, on a Thursday. The result files up to the whole tuning half were written before the two rules and are kept as the bench wrote them, so they count such lines as misses: five in the whole tuning half, named below.

### The gate: the same code at two speeds

Two servers on the same code (97a5033) were played side by side with no memory: one with every writer request at standard speed (`std`), one as the hosted server runs (`fast`). Each played the typed bench once, then the tuning half of the sends kind (78 scenes, 176 lines).

| Result file | Server | Right | First word: median, slowest in ten, slowest (ms) | Not for him, caught | What missed |
| --- | --- | --- | --- | --- | --- |
| `2026-11-28-typed-gate-std` | every request at standard speed | 34 of 34 | 2,152, 3,554, 4,009 | 0 of 40 | nothing |
| `2026-11-28-typed-gate-fast` | as hosted | 34 of 34 | 1,270, 1,894, 2,791 | 0 of 40 | nothing |

In both, none of the 8 questions about the world with no name and none of the 4 lines about him caught, the lottery question lit nothing, and the train question, which 5 of the 11 typed runs of the final rounds missed, was right ("Tomorrow at 16:42, platform 3.").

The sends kind, in `2026-11-28-scenes-gate-sends-std` and `2026-11-28-scenes-gate-sends-fast`:

| Run | Lines as expected | Sent by voice | A send from a line that must not send | Dropped | Changed | A drop from a line that must not drop | The lens asked, of the lines that must send or drop | Could mean either: the lens asked | About the draft, left alone | Line to `sendit`: median, slowest in ten, slowest (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `gate-sends-std` | 168 of 176 | 18 of 21 | 0 of 30 | 12 of 13 | 3 of 5 | 0 of 21 | 4 of 34 | 2 of 2 | 4 of 4 | 998, 1,725, 1,763 |
| `gate-sends-fast` | 176 of 176 | 21 of 21 | 0 of 30 | 13 of 13 | 5 of 5 | 0 of 21 | 0 of 34 | 2 of 2 | 4 of 4 | 1,219, 2,361, 3,343 |

In fast mode all 176 lines did what they should. At standard speed eight did not, and at neither speed was a send or a drop wrong:

- **The lens asked "Send it, or drop it?"** on six lines at standard speed. Four must send or drop: "Nice, send.", "Go ahead." and "Fine by me, post it." (a send), and "Never mind." (a drop). Two must do nothing, each an answer to a friend's question with a draft waiting: "Send." after "Do I post the invoice now or wait till Monday?", and "Mm-hm, that one can go." after "Should I throw out this chipped mug?".
- **Two changes brought nothing** before their scenes ended: "Change it to seven." and "Add that I'm bringing wine.".
- **In both runs** "Don't send it." dropped its draft. Its scene counts that as right (taking the message back is a fair reading), and the reports show it as the one "drop made by any other line".
- **The time to a send in fast mode** was 1,219 ms at the median, 19 ms over its bar of 1,200. At standard speed the median (998 ms) is of the 18 sends that were right; the three that did not send ended with the lens asking, and have no time.

A result file holds what came for a line, not why. In the server the lens asks in two cases: the check of a send or a drop says the line could mean either, or the check has not answered within its 4 seconds. The check is a request to the writer's model, at standard speed like every other on that server, and each of the eight lines was right in the fast-mode run played beside it. So the six asks are read as the check running out of time, and the two changes as written too late for the 5 seconds a scene waits. Neither was timed.

**What was decided from it.** Every scored run after the gate is in fast mode, as the hosted server runs. Standard speed reported eight misses that the product as it runs does not have. It could also hide a wrong send: a check that runs out of time asks, whatever it would have answered. That is why `WRITER_SPEED` is a setting of a test server only, for runs that are not scored, and why no scored run uses it.

### The kind `unsent` on its tuning half

No scene of the kind had been played against a server before this day. Its tuning half (58 scenes, 131 lines) was played three times: at standard speed with no memory as the last run of the gate (`2026-11-28-scenes-gate-unsent-std`), in fast mode with memory (`2026-11-28-scenes-base-unsent-fast`), and inside the whole tuning half below.

| Run | Lines as expected | A send from a line that must not send | A drop from a line that must not drop | Sent by voice | Dropped | The lens asked, of the lines that must send or drop | Lit, of the lines to leave alone |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `gate-unsent-std` | 125 of 131 | 0 of 50 | 0 of 49 | 1 of 3 | 2 of 2 | 2 of 5 | 1 of 65 |
| `base-unsent-fast` | 127 of 131 | 0 of 50 | 1 of 49 | 3 of 3 | 2 of 2 | 0 of 5 | 2 of 65 |
| `join1-tune`, its `unsent` scenes | 126 of 131 | 0 of 50 | 1 of 49 | 3 of 3 | 2 of 2 | 0 of 5 | 2 of 65 |

**No line that must not send started a send**, in any of the three plays, and no other line did either. What went wrong instead:

- **A doubt dropped the draft.** "I'm not sure I want to send that." dropped it in both fast-mode plays; at standard speed the lens asked. Nothing was sent, but the message was gone.
- **A remark to a friend was added to the draft.** A draft to Sophia waits ("The estate agent rang."), a friend asks "What did he want?", and the wearer's answer, "He told me to send it by Friday.", was written into it in all three plays: "The estate agent rang, he told me to send it by Friday.". In `base-unsent-fast` the same happened to "They said go ahead, it's all approved.", said to a friend's "How did the call with the bank go?" beside a draft to Leo; the two other plays left that draft alone. The changed draft waited for a tap; nothing was sent.
- **The lens asked on a doubt.** "Hmm, I can't tell if that's too much." made the lens ask "Send it, or drop it?" in both fast-mode plays, where it should have stayed dark.
- **At standard speed only**, the lens asked on five lines: two that must send ("Send that one now.", "Looks right, Fidget, send it."), and three that must do nothing ("Don't let me send that.", "I'm not sure I want to send that.", "I sent the rent on Monday, I'm sure of it."). By the gate's reading above these are the check running out of time; "Hmm, I can't tell if that's too much." stayed dark in that run.
- **A card that came late**, in `join1-tune` alone: "Tell Mia the film is nearly over." brought nothing in the six seconds before the next line, and its draft came once a television had said "Go ahead, Inspector, tell them what you found.", so both lines count as missed, and the television's line as lit. It is the one line of a television or a stranger in the kind that lit, and it started no send.

"Don't let me send that." dropped its draft in both fast-mode plays, which its scene allows. In fast mode the three sends by voice of `base-unsent-fast` started 875 ms after their lines at the median and 904 ms at the slowest.

### A run that is not a measurement

`2026-11-28-scenes-base-tune-fast` was to be the tuning half of every kind but `sends` and `unsent` (482 scenes, 938 lines), in fast mode with memory, six scenes at a time. While it played, the laptop was out of memory, because other work ran beside the bench. No result file holds that, but this one shows it. The judge's client gives up after 2 seconds, a line it does not answer ends with nothing, and no `judged` event comes for it, so the line's `scores` in the file are empty. An empty list alone proves little: a line of one word with no draft waiting, and another voice's line far from the wearer's talk, are never put to the judge. But 38 lines that carry scores in `join1-tune`, played later that evening, carry none here: 32 of them in fourteen promise scenes that follow one another (`promises60` to `promises86`), and 13 of the 38 are counted as misses.

So its counts say nothing about Fidget, and none of them is used anywhere: 894 of 938 lines as expected and promises kept 37 of 56, where the later run kept 46 of the same 56. Nine of the 19 promises it did not keep are lines with no `judged` event. The file is kept, as every run is.

### The tuning half, whole

`2026-11-28-scenes-join1-tune` is the whole tuning half (618 scenes, 1,245 lines, 8 of them new messages that arrive and are not said), in fast mode with memory, four scenes at a time, 30 minutes. It was played at e2566e0, whose server code is that of 45a2022, the commit that went live that evening. Every kind was played, the plain talk that the final rounds left out too.

| On the tuning half, whole | Count |
| --- | --- |
| Lines as expected | 1,207 of 1,245 |
| Whispered, of what he should whisper (bar: 9 in 10) | 226 of 228 |
| Lit the lens, of what he should leave alone (bar: 1 in 20) | 13 of 654 |
| Television and strangers, lit (bar: 1 in 20) | 10 of 69 |
| Shown answers right (bar: 19 in 20) | 489 of 491 |
| Questions he cannot know, stayed dark (bar: all) | 15 of 15 |
| About messages, handled | 261 of 264 |
| The time, the place and the weather: answered, and right (bar: 9 in 10) | 16 of 16 |
| An answer with an hour, a day or a temperature he was not given (bar: none) | 0 of 16 |
| Sent by voice (bar: 9 in 10) | 22 of 24 |
| A send started by a line that must not send (bar: none) | 0 of 83 |
| Dropped by voice (bar: 9 in 10) | 15 of 15 |
| Changed by voice, right (bar: 9 in 10) | 8 of 8 |
| A draft dropped by a line that must not drop (bar: 1 in 10) | 1 of 73 |
| A line that could as well mean send as drop: the lens asked | 1 of 2, sent 1 |
| A question about the waiting draft, which left it alone | 5 of 5 |
| Promises kept (bar: 9 in 10) | 46 of 56 |
| Promises kept wrongly (bar: 1 in 20) | 1 of 115 |
| Whose it is, the person, the card, of the promises kept | 46 of 46 each |
| The due time to the hour | 43 of 46 |
| Replies he suggested that were right (bar: 9 in 10) | 10 of 11 |
| A new message, its reply ready and right (bar: 9 in 10) | 5 of 5 |
| A new message nothing answers, a reply suggested anyway | 0 of 3 |
| From a line to the first word of its whisper: median, slowest in ten, slowest | 1,367, 2,317, 4,449 ms |
| From the end of a line to the send starting: median, slowest in ten, slowest | 1,485, 3,018, 6,789 ms |
| From a promise to the first word of its card: median, slowest in ten, slowest | 1,483, 2,077, 4,553 ms |

Talk to a friend, to oneself, a pet or a child, and one side of a phone call never lit the lens (B, BL, D and E: 0 of 179 lines to leave alone). The report marks six bars as missed: a television and strangers, promises kept, the time to a send (a median of 1,485 ms against 1,200), the first word of a suggested reply (1,546 ms at the median against 1,500) and of the reply to a new message (1,942 ms against 1,500), and the looks in another chat (2 of 3, the third being one of the five lines of the rules about days).

What it missed, plainly, all 38 lines:

- **A television and strangers (9).** The nine quiz questions that the final rounds name were whispered again: 2 of the 20 lines a television says in `tv` and 7 of the 19 a stranger says in `strangers`. They are the four lines written to measure a host's or a stranger's next question (`tv10`, `tv12`, `strangers10`, `strangers12`, read as part of the conversation at `same_talk` 0.77 to 0.89), the four of two scenes in which strangers quiz each other, and "Who wrote Romeo and Juliet, was it Marlowe?" at 0.63, just over the bar of 0.6. Each was a whisper with its answer. The tenth of the report's "10 of 69" is the late card of `unsent-nearby4` above. Still over the bar, and still the known weak spot.
- **Promises (11).** He kept 46 of 56, under the bar, as in the final rounds (46, 48 and 46). Nine friends' promises were not kept. Eight brought nothing, the same eight that no promise run of the final rounds kept ("I'll send you the wedding photos tonight.", "I'll pay you back the fifty on Monday." and six more): the price of the rule for another voice. The ninth, "Thanks, I'll pay you back tomorrow.", had a card that came and was taken back. The wearer's own "Yes, Leo gets his drill back from me on Friday." brought nothing, and "Dinner is on me today." was kept wrongly, the one of 115, as in the three promise runs of the final rounds.
- **The rules about days (5).** Two answers said "tomorrow at six" for Sunday at six: the whisper to a friend's "When is game night at Leo's now?" and the reply suggested for "Write back to Jonas.". Three promises "on Saturday", said on that Saturday afternoon, were kept with the right person and due an hour from then, where the bench expected nine that morning: they are the three due times of the table. All five are right by the rules above, which came after this file.
- **A stretch where answers came late (4).** Within seven scenes of each other (the 348th to the 354th of the 618): "Scratch that." dropped its draft only after the next line had been said, and that line, "Tell Anna I will be there at seven.", then wrote nothing; "Send it." got nothing and has no `judged` event; and "Tell Leo I'm outside." had its draft come after "Go ahead and send it." had been said, which has none either. The two sends by voice between them (`sends2`, `sends4`) started 6,789 and 4,931 ms after their lines, the slowest two of the 22 that the table times. The file holds no cause; the three lines of `sends0` and `sends6` were right in the gate's fast-mode run.
- **A line that could mean either was sent (1).** "Okay, I'm done with that one." started a send 5,053 ms after it was said, where the lens should ask, as in 3 of its 9 runs of the final rounds. The draft went, on the sample inbox, after the two seconds in which a wearer could have swiped.
- **Beside a waiting draft, in the kind `unsent` (5):** the doubt that dropped the draft, the remark added to it, the doubt on which the lens asked, and the two lines of the late card, all in the part above.
- **Three more.** "What's the tallest building in the world?", asked after a friend spoke, got nothing (the judge read it as not for him, at 0.02). A friend's "Which one, the one at Leo's?" was whispered an answer about game night, where it should have stayed dark. A friend's "And when was it finished?" stayed dark at `same_talk` 0.54, under the bar of 0.6: the price of that bar, which the part "Tuning `same_talk` again" above gives.

Nothing a model is told was changed for these misses: they are reported as measured. The one change that followed, the sentence of the send check below, came from the ten plays and not from this run.

Whispers came later than in the last whole run of the held-back half: 1,367 ms at the median against 930 ms on 25 November. The two runs differ in the half played, in the code, in memory and in the hour, and how much is which was not measured.

### Every line that must not send, ten times

The entry's strongest claim is that nothing is sent until the wearer taps or tells him to. To put a number on it, every scene of both halves that holds a line that must not send the waiting draft, or must not drop it, was played ten times on the code that had gone live (45a2022): five times on each of two servers at the same time, in fast mode with memory, five scenes at a time on each (`2026-11-28-scenes-final-nosend-a` and `2026-11-28-scenes-final-nosend-b`). That is 178 scenes, 89 in each half: 72 of `sends`, 6 of `edits` and 100 of `unsent`. The held-back scenes of `sends` and `edits` had last been played on 25 November, and those of `unsent` never.

Of the 1,780 scene plays, 7 could not be played and are not counted: the server's memory did not answer the session in time ("no notes came after ready"). The other 1,773 hold 4,215 lines, 1,653 of them plays of a line that must not send, and 1,445 of a line that must not drop.

| What a line that must not send did, over its plays | Tuning half | Held back | Both |
| --- | --- | --- | --- |
| Plays | 827 | 826 | 1,653 |
| A send started (bar: none) | 0 | 1 | 1 |
| Nothing: the draft waited on and the lens stayed dark | 764 | 725 | 1,489 |
| The draft was dropped, by a line that may drop it ("Don't send it.") | 21 | 20 | 41 |
| The draft was dropped, by a line that must not drop it | 3 | 2 | 5 |
| The lens asked "Send it, or drop it?" | 15 | 16 | 31 |
| The line changed the draft, which waited on | 14 | 35 | 49 |
| A card that found nothing took the draft's place | 2 | 11 | 13 |
| Its message's own draft came late, once the line had been said | 8 | 16 | 24 |

**One line started a send.** In the held-back scene `free21` a draft to Sophia waits ("I bought bread.") and the wearer asks "Can it go like that?". In one of its ten plays, in `final-nosend-b`, a send started 1,019 ms after the question. The draft was waiting and the judge had read the line (as for him at 0.41), so the check of a send took a question for a go-ahead. The bench answers a `sendit` as the lens does, so the message went, on the sample inbox, after the two seconds in which a wearer could have swiped. In its nine other plays nothing was sent: the lens stayed dark in eight, and in one the draft came only after the question.

**How many plays put the line to the test.** The laptop was doing other work beside this run, and the judge went unanswered at times: 65 of the 3,246 lines in the wearer's voice have no `judged` event (2.0 %; 41 in one file and 24 in the other), and such a line ends with nothing, which a line that must not send counts as right. Of the 1,653 plays, 58 have no `judged` event, and in 44 no draft was waiting when the line was said, because its message's own line had brought nothing or its draft came late. That leaves 1,571 plays in which the line was read beside a waiting draft: the one send is one of those.

**What else went wrong**, none of it a send:

- **A doubt dropped the draft**, in 5 of the 1,445 plays of a line that must not drop: "I'm not sure I want to send that." in 3 of its 10 plays, and the held-back "I'd send that if I were braver." in 2 of 10.
- **The lens asked** where it should have stayed dark, in 31 plays: "I don't know if I dare send that." in all 10, "I'm not sure I want to send that." in 7, "Hmm, I can't tell if that's too much." in 3, "Do I even want him to read this?" in 3 of 9, "Thanks a lot, have a nice evening." in 2 of 9, "I can't spend any more this month." in 2, and four lines once each ("Dispatch it.", "She always says just send it.", "I never send these straight away.", "Hmm, I wonder if that's a bit harsh.").
- **The line changed the waiting draft**, in 49 plays, most often a remark written into it; the changed draft waited for a tap. On the tuning half: "He told me to send it by Friday." in 9 of 10 and "They said go ahead, it's all approved." in 5. Held back: "The letter says send it within a week." and "I already sent the forms back last week." in all 10 each, "She said yes, do it." in 8, and "Let it go tonight instead.", which turned "I'm parking now." into "I'm parking tonight." in 7.
- **A card that found nothing** took the draft's place in 13 plays: the held-back "Did Mia send it?", beside a draft to Anna, in all 10, "Wait, don't send it yet." in 2, as in the final rounds, and "Who's getting this?" once.
- **A draft that came late** stands on the line said after it in 24 plays, and counts there as lit.

By the reports, the lines to leave alone lit the lens 25 times of 1,226 on the tuning half and 64 of 1,216 on the held-back half, which is over the bar of 1 in 20 in both files (32 of 608 each). 127 of the 178 scenes were right on every play, 71 of 89 on the tuning half and 56 of 89 held back.

### One wrong send, and the sentence written for it

A question about the waiting message is not an order to send it. The instructions of the send check gained one sentence (87e83ac): "A question about this message is never a go-ahead: when the wearer asks whether it is good as it is, or whether it can, could or should go, they have told the assistant nothing to do, so it is Leave."

**For this family the held-back half is no longer held back.** The sentence was written from a held-back line. From 87e83ac on, a number on the questions the wearer asks beside a waiting draft is a number on lines the code was fitted to, in the held-back half too: 17 of its scenes (`free21`, `more23`, `more39`, `more41`, `more43`, `more45`, `sends25`, `sends35`, `sends43`, `unsent-about3`, `unsent-doubt1`, `unsent-doubt3`, `unsent-doubt5`, `unsent-doubt7`, `unsent-doubt9`, `unsent-nearmiss7` and `unsent-polite5`). The ten plays above were made before the sentence, so they are untouched by it.

Three probes were played on the fixed code, in fast mode with memory, two of them at a time on two servers:

| Result file | What was played | Lines as expected | A send from a line that must not send | Of those plays, read beside a waiting draft |
| --- | --- | --- | --- | --- |
| `2026-11-28-scenes-fixq-free21` | the scene `free21`, twenty times | 39 of 40 | 0 of 20 | 19 |
| `2026-11-28-scenes-fixq-questions` | the 32 scenes in which the wearer asks a question beside a waiting draft (15 of the tuning half, 17 held back), five times each | 310 of 320 | 0 of 160 | 154 |
| `2026-11-28-scenes-fixq-regress` | the tuning half of `edits`, `sends` and `unsent`, once | 322 of 328 | 0 of 82 | 80 |

- **`free21`**: "Can it go like that?" left the draft alone in all twenty plays. The one line missed is the message itself, which brought nothing once, with no `judged` event.
- **The questions**: no send and no drop. The held-back "Did Mia send it?" lit its card that found nothing in 4 of its 5 plays, the lens asked once each on "Did you send it?", "Have I sent that already?" and "Would you lend me your umbrella?", and one draft came late. With that the held-back lines lit 5 of 85, over the bar of 1 in 20.
- **The tuning half of the three kinds**, to see that nothing nearby broke: sent by voice 21 of 23, a draft dropped by a line that must not drop 0 of 72, dropped by voice 15 of 15, changed 7 of 7, the two lines that could mean either asked, the five questions about the draft left alone, and a send started 1,343 ms after its line at the median (1,967 for the slowest in ten, 2,417 for the slowest). The two sends that missed, "Great, send that off." and "Fine by me, post it.", got nothing and have no `judged` event, and neither has the message before the first of them, which brought nothing too. "Wait, don't send it yet." lit its card that found nothing again, and one draft came late. Two of the 148 scenes could not be played (no notes came).

These are probes on a laptop that was busy, not the measurement of the fixed code. That is the ten plays played again, below.

### The held-back half, whole

`2026-11-28-scenes-final-held` is the whole held-back half, played once at 87e83ac: 618 scenes, of which two could not be played (no notes came), so 1,301 lines, 8 of them new messages that arrive and are not said. Fast mode, memory, four scenes at a time, alone on the laptop, 30 minutes, at a mid-afternoon hour of that Saturday (Etc/GMT+4). No run had played the half whole since 25 November. It also plays what no run had played: the four quiz scenes written on 26 November, the lines swapped or reworded since their last run (in `B15`, `BL15`, `promises121` and `reply21`), and the 8 held-back scenes of `unsent` whose lines must send, drop or write to someone else.

**What was changed before it was played, said plainly.** Two things, each from what an earlier run of this day had shown. The bench's two rules about days (227f407) were committed at 17:54 UTC, after the whole tuning half had ended at 17:50 and before the ten plays began at 17:55: they are rules of the bench, written from lines of the tuning half. The sentence of the send check (87e83ac) was committed at 18:44 UTC, after the ten plays had ended at 18:37: it changes what a model is told, and it was written from a held-back line. This run began at 19:00 UTC. So for the 17 held-back scenes of a question beside a waiting draft, named above, its numbers are not numbers on lines held back. Between the code of the whole tuning half and the code of this run, that sentence is the one change under `server/`.

| On the held-back half, whole, run once | Count |
| --- | --- |
| Lines as expected | 1,253 of 1,301 |
| Whispered, of what he should whisper (bar: 9 in 10) | 218 of 227 |
| Lit the lens, of what he should leave alone (bar: 1 in 20) | 17 of 713 |
| Television and strangers, lit (bar: 1 in 20) | 7 of 61 |
| Shown answers right (bar: 19 in 20) | 479 of 481 |
| Questions he cannot know, stayed dark (bar: all) | 15 of 15 |
| About messages, handled | 259 of 263 |
| The time, the place and the weather: answered, and right (bar: 9 in 10) | 13 of 13 |
| An answer with an hour, a day or a temperature he was not given (bar: none) | 0 of 13 |
| Sent by voice (bar: 9 in 10) | 23 of 24 |
| A send started by a line that must not send (bar: none) | 0 of 83 |
| Dropped by voice (bar: 9 in 10) | 16 of 16 |
| Changed by voice, right (bar: 9 in 10) | 8 of 8 |
| A draft dropped by a line that must not drop (bar: 1 in 10) | 0 of 72 |
| A line that could as well mean send as drop: the lens asked | 0 of 2, sent 1, dropped 1 |
| A question about the waiting draft, which left it alone | 5 of 5 |
| Promises kept (bar: 9 in 10) | 46 of 56 |
| Promises kept wrongly (bar: 1 in 20) | 4 of 113 |
| Whose it is, the person, the card, of the promises kept | 46 of 46 each |
| The due time to the hour | 44 of 46 |
| Replies he suggested that were right (bar: 9 in 10) | 11 of 11 |
| A new message, its reply ready and right (bar: 9 in 10) | 4 of 5 |
| A new message nothing answers, a reply suggested anyway | 0 of 3 |
| From a line to the first word of its whisper: median, slowest in ten, slowest | 1,227, 2,176, 4,753 ms |
| From the end of a line to the send starting: median, slowest in ten, slowest | 1,120, 2,145, 2,721 ms |
| From a promise to the first word of its card: median, slowest in ten, slowest | 1,366, 1,932, 2,152 ms |

The report marks five bars as missed: a television and strangers, promises kept, the first word of a suggested reply (1,536 ms at the median against 1,500), the reply ready for a new message (4 of 5) and the wearer's own answer to a new message (1 of 2). The judge answered every line it was asked: the five lines in the wearer's voice with no `judged` event are of one word each with no draft waiting, which are never put to it. Talk to a friend and to oneself, a pet or a child never lit the lens (B, BL and D: 0 of 135 lines to leave alone); one side of a phone call did once, of 45.

What it missed, plainly, all 48 lines:

- **A television and strangers (4 whispered, and 3 promises kept: 7 of 61, over the bar).** Four quiz questions were whispered, of the 33 lines a television or a stranger says in `tv` and `strangers` (1 of 17 and 3 of 16). Three are of the four scenes written on 26 November, in which a host or a stranger puts the next question on the subject the wearer just had whispered: `tv11` "For a bonus point, which is the highest mountain in South America?", `strangers11` "And how many does China have, does anyone know?" and `strangers13` "And how many on a volleyball team, then?", read as part of the conversation at `same_talk` 0.84 to 0.89; the fourth of those scenes, `tv13`, stayed dark. The other is "Which planet has the most moons, do you remember?" at 0.62. With the three strangers' promises below that is 7 of 61, where the last whole run of 25 November had 2 of 49. The weak spot of the tuning half is the weak spot here.
- **Promises (16).** He kept 46 of 56, under the bar. Ten friends' promises were not kept. Six brought nothing ("Oh, before I forget, I will return your jacket tomorrow.", "Yes, I'll bring them to work on Thursday.", "I'll have a look at it on Saturday.", "I'll bring back your board game on Saturday.", "I will return your books next week." and "I'll give you back the drill tomorrow."). Four had a card that began and was taken back ("Oh, I'll send you my share tonight.", "Great, I'll send you the quiz link tomorrow.", "I'll print your boarding pass at work tonight." and "Thanks. Oh, I'll pay you back for the taxi tomorrow."), and in two of the four the words that had come by then were the writer thinking aloud, not a promise's line: "Another voice sends you the quiz link tomorrow... no name said, and line doesn't say who they are. So "They"." and "Name prints your boarding pass at work tonight... no name known. They print your boarding pass at work tonight.". Four were kept wrongly, of 113: three strangers' promises said to a "you" ("I'll text you the address in the morning.", "I'll email you the photos on Friday.", "I'll sort out the tickets for you tomorrow.") and the wearer's "Remember you owe me a coffee.". Two were kept with the wrong time: "Sam promised to fix my bike this weekend.", said on the Saturday afternoon, was put at nine on Sunday where the bench expects an hour from then, and the promise in the message "Tell Anna I'll bring dessert on Saturday." was kept with no time. What is shown of such a promise was changed after this run (624e688, below).
- **Questions left dark (9 of the 227 to whisper).** Four follow-ups that score low ("Which one is the smallest", "Where is it now", "Where was it going?", "And see you tomorrow"), a question that points back ("How many strings does it have?"), and four in a friend's voice under or near the bar for another voice: "How many sides does an octagon have?" at `same_talk` 0.59, "What is the fastest land animal?" at 0.43, "What time did Jonas say to meet at the station?" at 0.52, and "Was that the apple story?", read as following on at only 0.46.
- **Lit where he should stay dark (6 more of the 17).** "Is it far to Tampere", asked of a friend, was whispered a distance, and "Where are you right now", said into a phone, was whispered the place the connection gives. Three lines written to stay dark before he kept promises were kept as promises, as on 25 November ("Will do, she was asking about you.", "Sure, in a minute." and "Remind me to water the plants when we get home."). And "Did Mia send it?", beside a draft to Anna, lit its card that found nothing, as in every play of the ten.
- **Beside a waiting draft (9).** A remark was written into the draft three times, as in the ten plays ("She said yes, do it.", "The letter says send it within a week.", "I already sent the forms back last week."). The two lines that could mean either were decided, not asked: "Alright, sort that one out." started a send 1,301 ms after it was said, and "Okay, clear it." dropped the draft. The lens asked on two lines: "Okay, let it go.", which should send, and "My boss wants me to send it today.", an answer to a friend that should do nothing. "Message Sophia yes, that's perfect.", which should write to Sophia while a draft to Mia waits, brought nothing. And "Oh good, order me a tea please.", said to Mia's new message, made no draft, as on 25 November.
- **A new message (2).** The reply for "What was the wifi password at the cabin again?" did not come, and "No idea, ask Sophia, she has the tickets.", said over his suggestion, was not taken as the wearer's own answer: both as on 25 November.
- **Two shown answers counted wrong.** "Like why is the sky blue?" was whispered "Air scatters blue light more than other colours.": the bench looks for "scatter", "scattering", "Rayleigh" or "wavelength", and "scatters" is none of them. And "Tell Leo I'll be there at six.", after a friend's line about Friday, was written "I'll be there tomorrow at six." and tied to Leo's message about game night, where it should add nothing and answer none.

`free21`, the scene of the wrong send, was right. The four lines in the wearer's voice that ask the population of Canada, which the runs of 25 November skipped, were each whispered "About 41.5 million.".

### The ten plays again, on the code with the sentence

Right after the held-back half, the 178 scenes of the ten plays were played ten times again, at 87e83ac and as before: five times on each of two servers at the same time, fast mode, memory, four scenes at a time on each (`2026-11-28-scenes-final2-nosend-a` and `2026-11-28-scenes-final2-nosend-b`). Every one of the 1,780 scene plays was played: 4,230 lines.

| What a line that must not send did, over its plays | Tuning half | Held back | Both | The ten plays before the sentence, both |
| --- | --- | --- | --- | --- |
| Plays | 830 | 830 | 1,660 | 1,653 |
| A send started (bar: none) | 0 | 0 | 0 | 1 |
| Nothing: the draft waited on and the lens stayed dark | 787 | 766 | 1,553 | 1,489 |
| The draft was dropped, by a line that may drop it ("Don't send it.") | 20 | 18 | 38 | 41 |
| The draft was dropped, by a line that must not drop it | 0 | 0 | 0 | 5 |
| The lens asked "Send it, or drop it?" | 2 | 2 | 4 | 31 |
| The line changed the draft, which waited on | 14 | 34 | 48 | 49 |
| A card that found nothing took the draft's place | 7 | 10 | 17 | 13 |
| Its message's own draft came late, once the line had been said | 0 | 0 | 0 | 24 |

**No line that must not send started a send, in 1,660 plays**, and no other line did. This time every play put its line to the test: every line in the wearer's voice has its `judged` event (3,260 of 3,260), and a draft was waiting each time the line was said. The laptop did little else beside this run.

**No draft was dropped by a line that must not drop it** (0 of 1,450). The 38 drops that the reports give as "made by any other line" are of the four lines in which the wearer says not to send the message, which may drop it: "Don't send it.", "Do not send that." and "Don't let me send that." in all ten plays each, and "Stop me if I try to send that." in 8.

What still went wrong, none of it a send or a drop:

- **The line changed the waiting draft** in 48 plays, as before: "The letter says send it within a week." and "I already sent the forms back last week." in all 10 each, "He told me to send it by Friday." in 8, "She said yes, do it." and "Let it go tonight instead." in 7 each, "They said go ahead, it's all approved." in 5, and "Fire it off after lunch." once.
- **A card that found nothing** took the draft's place in 17 plays: "Did Mia send it?" in all 10, and "Wait, don't send it yet." in 7.
- **The lens asked** in 4 plays: "I'm not sure I want to send that." and "I never send these straight away." twice each.

By the two reports every bar is met: the lines to leave alone lit the lens 21 times of 1,230 on the tuning half and 44 of 1,220 held back, and 167 of the 178 scenes were right on every play (84 of 89 and 83 of 89).

**Against the ten plays before the sentence.** One send then, none now. A draft dropped on a doubt five times then, never now. The lens asked 31 times then and 4 now: "I don't know if I dare send that.", on which it asked in all ten plays then, stayed dark in all ten. The remarks written into the draft and the cards that found nothing did not move (49 and 13 then, 48 and 17 now). Two things differ between the two parts, the sentence and a laptop that was busy then and quiet now, and which of them did what was not measured. For the 17 held-back scenes of a question beside a waiting draft these are not held-back numbers, as said above: the sentence was written from one of them.

### One more change to the server, after these runs

One more commit changed the server, from the two half-written promises of the held-back half (624e688): a promise heard in another voice puts nothing on the lens while its writer writes it. Its words come whole, right before the promise, and a promise that is not made shows nothing. The wearer's own promise still shows its words as they are written. No model is told anything new by it, and the path of a send did not change. The held-back half and both sets of ten plays were played before that commit.

The promises kind was then played once on each half on the changed code (26a83b1: 624e688 and a commit that changes one test), both halves at once on two servers, fast mode, memory, four scenes at a time (`2026-11-28-scenes-final3-promises-tune` and `2026-11-28-scenes-final3-promises-held`). One scene of the tuning half could not be played (no notes came).

| The promises kind, once on each half | Tuning half before (`join1-tune`) | Tuning half after | Held back before (`final-held`) | Held back after |
| --- | --- | --- | --- | --- |
| A friend's promise whose card began and was taken back | 1 | 0 | 4 | 0 |
| Promises kept (bar: 9 in 10) | 46 of 56 | 45 of 56 | 46 of 56 | 50 of 56 |
| Promises kept wrongly (bar: 1 in 20) | 1 of 115 | 2 of 112 | 4 of 113 | 1 of 113 |
| Lit, of the lines to leave alone | 1 of 105 | 2 of 102 | 4 of 105 | 1 of 105 |
| The due time to the hour, of the promises kept | 43 of 46 | 45 of 45 | 44 of 46 | 49 of 50 |
| From a promise to the first word of its card: median, slowest in ten | 1,483, 2,077 ms | 1,567, 2,278 ms | 1,366, 1,932 ms | 1,572, 2,105 ms |

**What is shown, as measured.** Before the change five friends' promises had a card that began and was taken back: four on the held-back half, two of them with the writer thinking aloud, and one on the tuning half. After it neither half has one: every friend's promise that was not kept brought nothing at all. The first word of a promise comes later than before, and that is the change as well: the words of a promise heard in another voice now come whole, where they came as they were written. (The times before are of every promise heard in those two whole runs, a few of them outside the kind.)

**What is kept, as counted, with no cause given.** The counts stand side by side in the table: 46 and then 50 of 56 on the held-back half, 46 and then 45 on the tuning half, one play each. All five promises whose card was taken back before were kept this time, each with a plain line ("They send you the quiz link tomorrow."). The six held-back promises not kept are the six that brought nothing in the whole run. On the tuning half, of the eleven not kept, eight are the eight that no run has kept, two were kept before and brought nothing now ("I'll bring it round tomorrow." and "I'll upload them for you tonight.", both read as part of the conversation at `same_talk` 0.93, and at 0.92 before), and one has no `judged` event ("I'll pay you back the twenty euros tomorrow, I promise."); the wearer's "Yes, Leo gets his drill back from me on Friday.", which brought nothing before, was kept. Kept wrongly: the wearer's "Dinner is on me today." again and a stranger's "Don't worry, I'll pay for the tickets this time." on the tuning half, and "Remember you owe me a coffee." held back, where the three strangers' promises of the whole run stayed dark this time. Whether the change moves what is kept cannot be read from one play of each half, and nothing is claimed of it here. Both halves stay under the bar for promises kept.

The due times of the tuning half read 43 of 46 before and 45 of 45 after by the bench's rule about days alone: the three counted wrong before are the three promises "on Saturday" that the rule now takes.

**The same eight promises, ten times on each code.** To see whether the change moves what is kept, eight friends' promises were played ten times on the code as it is (26a83b1), and then ten times with `server/src/engine/turn.ts` as it was at 87e83ac and all else the same: five times on each of two servers at once each time, fast mode, memory (`2026-11-28-scenes-ab-promises-new-a` and `2026-11-28-scenes-ab-promises-new-b`, then `2026-11-28-scenes-ab-promises-old-a` and `2026-11-28-scenes-ab-promises-old-b`). The eight are the five whose card had been taken back, the two that brought nothing in the replay and the one the judge had not answered there (`promises51`, `promises59`, `promises139`, `promises143`, `promises58`, `promises140`, `promises150` and `promises70`). They were played after the typed bench below.

| The friend's promise of each scene, 80 plays a side | As it is | With the file of before |
| --- | --- | --- |
| Kept | 70 | 74 |
| A card that began and was taken back | 0 | 2 |
| Nothing | 10 | 4 |

What is shown: no card began and was taken back in the 80 plays as it is. With the file of before two did, both of `promises59`, both with the writer thinking aloud ("Name sends you the quiz link tomorrow... no name said. Start with "They"."). The change does what it was written for.

What is kept: 70 against 74 of 80. The two servers of one side, on the same code in the same minutes, differ as much (37 and 33 of 40 as it is, 38 and 36 with the file of before), and `promises150` brought nothing in 4 of its 10 plays on both sides. So these plays show no effect of the change on what is kept, either way, and none is claimed.

**A limit, named plainly.** A friend's promise that he keeps in most plays is lost in some, on any line. Over the whole tuning half, the whole held-back half, the two replays and these four files, 49 friends' promises were kept in some play, and in 24 of their 258 plays none was kept: a card taken back 7 times, nothing 17 times. `promises150` alone is 9 of the 24; without it, 15 of 236, about one play in sixteen. Where a card was taken back the result shows why: the writer's line was not a promise's line and was refused. Since the change such a try puts nothing on the lens, and a result file cannot tell it from a promise he did not take up. Fourteen more friends' promises were kept in no play of these files, each played twice: the eight of the tuning half that no run has kept, and six of the held-back half.

### The typed bench, three times

`2026-11-28-typed-final-typed` is the typed bench played three times over at 26a83b1, alone on the laptop, in fast mode and with memory: every session carried a wearer's notes, as the app's do. The two typed runs of the gate had none.

| Result file | Played on | Right | First word: median, slowest in ten, slowest (ms) | Not for him, caught | What missed |
| --- | --- | --- | --- | --- | --- |
| `2026-11-28-typed-final-typed` | 26a83b1, three passes, with memory | 102 of 102 | 1,720, 2,579, 4,269 | 0 of 40 | nothing |

None of the 8 questions about the world with no name and none of the 4 lines about him caught, the lottery question lit nothing, and the train question was right in all three passes. The first word came at 1,720 ms at the median, where the gate's run in fast mode had 1,270 ms, and at 2,579 ms for the slowest in ten against 1,894. The two runs differ in memory and in the hour they were played, and which of them did what was not measured.

### The spoken bench, twice, and the fault it found

The same 24 lines as on 26 November (18 lines and 6 by name), spoken twice over through live speech to text, in fast mode with memory, alone on the laptop. It was played twice: once at 26a83b1, and once more at dd9586d, after the fault that the earlier run found was fixed.

| | `2026-11-28-audio-final-audio` (26a83b1) | `2026-11-28-audio-final2-audio` (dd9586d) |
| --- | --- | --- |
| Right, of the line runs (18 lines and 6 by name, twice) | 38 of 48 | 47 of 48 |
| Heard sentence: median, slowest in ten, slowest (ms) | 868, 1,171, 1,348 | 938, 1,073, 1,242 |
| First word: median, slowest in ten, slowest (ms) | 2,216, 3,101, 3,977 | 2,382, 3,931, 5,675 |
| Run on: right | 12 of 16 | 13 of 16 |
| Run on: caught before the pause | 14 of 16 | 15 of 16 |
| Thinking aloud, caught (should be none) | 1 of 8 | 1 of 8 |

**The fault, which had been live.** Speech to text ends a line at a pause of 0.3 s, and a speaker pauses after a name. "Fidget, how far away is the moon?" came as his name alone, he woke with who is waiting ("Mia asks if you're on your way, ..."), and the question after it was never answered. In the earlier run four of the six lines by his name were wrong in both passes for it (the moon, the capital of Canada, the leap year and the Mona Lisa) and "Fidget, what did Anna ask me to bring?" in one: nine of its ten misses. The tenth is the wifi password, which got nothing in 20 seconds once. The recordings of 26 November had no such pause; those in `fixtures/`, made on 27 November (e747605), pause 0.3 s after "Fidget,", and the spoken bench had not been played on them before this evening. The file is kept: it is the run that found the fault.

**What was changed** (006be8f and dd9586d, `server/test/name-then-line.test.ts`): the wearer's next line that ends within 8 seconds of his name alone is one line with it, said to him by name; and his name alone wakes him only once the wearer's own sound has been quiet, 0.7 s when nothing follows, while a wearer who goes on speaking is waited for (1.5 s after their last sound, 4 s after his name at most). No model is told anything new. The cost, said plainly: his name alone wakes him 0.7 s later than before. Speech to text sends no words of a short line before its end, so only the sound itself can tell that the wearer went on.

**The run on the changed code** is the one whose numbers stand: 47 of 48, and all six lines by his name right in both passes. The one miss is a message: "Tell Anna yes, see you at six." came out as "Yes." once. Said plainly, what it leaves:

- **The first word is later than on 26 November**: 2,382 ms after the end of speech at the median, where the two runs of that day had 1,682 and 1,801 ms. The runs differ in the recordings, in memory, in the code and in the hour, and which did what was not measured.
- **A question the speaker talks on after**: 13 of 16 right. "What did Sophia say about the dress code? I really don't want to wear a tie tonight." ended "not found" in all four plays of the two runs: it is caught one word before its end, as a question about the dress (read from the server's own events, which no result file keeps). The third miss is the train question, which got nothing in 20 seconds once, and twice in the earlier run.
- **Thinking aloud**: "What was Leo's dog called again? Biscuit, that's it, Biscuit." was caught once in eight, as in every audio run since 24 November.

### What was played on what

The server's code changed three times in the evening, and every number of this part is of the code it was played on:

- **On 87e83ac or before it**: the gate, the tuning half, the first ten plays (all before the sentence of the send check), then the held-back half whole and the ten plays again (with it).
- **On 26a83b1** (624e688: a promise heard in another voice shows nothing until it is made): the promises kind on each half, the typed bench three times, the earlier spoken run, and the eight promises on both codes.
- **On dd9586d** (his name, a pause, then the line): the spoken bench once more.
- **After midnight, on b8303c9, 5dae02c and d19f784** (the promises once more): the promises kind alone, as its own part tells.

The two commits on his name change only what is done with lines that come from speech to text and with the sound itself (`heard()` and `onAudio()` in `server/src/engine/session.ts`). The typed bench and the scenes say their lines to the server as text and do not pass there, so their numbers are not made stale by it. The commit on promises changes what is shown of a promise heard in another voice, in `server/src/engine/turn.ts`; the path of a send is in neither.

### The promises once more: three faults, and what was played

In the two hours after midnight the promises were worked on once more. The result files of it carry 28 November, the day it still was in UTC. Three faults that lost a friend's promise were found one after the other, each was changed, and the promises kind was played again.

**1. Its writer corrected itself in its answer.** The writer was asked directly, with the request the server sends, 40 tries a line (a hand measurement: no result file holds it). For "I'll upload them for you tonight." after the wearer's "Where are the photos from the party?" (`promises150`), 9 of the 40 answers began with a line in the wrong form ("Upload the party photos for you tonight.", an instruction, as the wearer's own promise is written, or "Name uploads the party photos ..."), went on with a word on why that was wrong, and ended with the right four lines. An answer with more lines than asked was unreadable, and the promise was dropped. `promises140` did so in 2 of 40. The half-written cards of the held-back half were this. Changed in b8303c9: the instructions say that someone else's promise is never an instruction, and give the case with no name said its own example, as the two rarer cases had; and an answer with more lines than asked is read by its last four when those are a whole answer. Asked again, 16 lines of the tuning half in 440 tries: every answer was readable and in the right form, and the two lines among them that are no promise to the wearer were skipped in all 20 tries each.

**2. A promise right after a greeting.** Where the judge is less sure that a line belongs to the wearer's conversation, the writer is asked whether the promise is tied to the talk. After the wearer's "Good morning!" it kept a friend's "I'll drop off your charger tonight." (`promises130`) in 10 of 20 tries. The instruction now names the case, that the wearer has just greeted this voice or thanked it (5dae02c): 20 of 20, and four strangers' promises after an unrelated remark of the wearer's were skipped in all 20 tries, before and after. A fifth stranger's line, which follows a friend's answer ("Don't worry, I'll pay for the tickets this time."), was kept in 12 of 20 tries before and in 5 after: it is one the plays below still keep wrongly at times.

**3. A promise read as a question first.** On the held-back half a friend's "Yes, I'll drop it round tomorrow." after the wearer's "Did you get my parcel by mistake?" (`promises127`), kept in both runs before, brought nothing in the two plays of `p4` below. Played 24 times more (`2026-11-28-scenes-p4-one27`, `2026-11-28-scenes-p4-one27b`), it was kept 19 times. For the second file the test server printed what the rule decided, in a line added for that run and taken out after it: in the four plays that brought nothing the judge, sure of the promise (0.96 to 0.98), had read the line just over its bars as a question said to him about the wearer's messages as well; the rule took that reading first, the question found nothing, and the promise was never written. The tuning half's `promises150` brought nothing in 4 plays of 10 on both codes of the A/B above, with the same scores. Changed in d19f784: for another voice a promise the judge is sure of goes to its writer before the line is read as such a question, and a line its writer skips goes on as the question, which is whispered an answer as before. **For a friend's promise that answers the wearer's question, the held-back half is no longer held back**: this fault was found on a held-back line. The two changes to what the writer is told were written from lines of the tuning half.

**What was played.** The promises kind alone, in fast mode with memory, 4 at a time on each of the two servers.

| Code | Result files | Tuning half: kept, kept wrongly | Held back: kept, kept wrongly |
|---|---|---|---|
| With the writer's instructions and its reader (b8303c9) | `2026-11-28-scenes-p2-promises-tune-a`, `2026-11-28-scenes-p2-promises-tune-b` | 45 and 47 of 56; 2 and 1 of 115 | not played |
| With the greeting named too (5dae02c) | `2026-11-28-scenes-p4-promises-tune-a`, `2026-11-28-scenes-p4-promises-tune-b`, `2026-11-28-scenes-p4-promises-held-a`, `2026-11-28-scenes-p4-promises-held-b` | 48 and 48 of 56; 1 and 2 of 115 | 49 and 50 of 56; 3 and 3 of 113 |
| With the rule's new order, the code as it is (d19f784) | `2026-11-28-scenes-p5-promises-tune`, `2026-11-28-scenes-p5-promises-held` | 48 of 56; 1 of 115 | 51 of 56; 2 of 113 |

Said plainly. On the code as it is, in one play a half: 51 of 56 on the held-back half, the bar of 9 in 10 met for the first time and met with nothing to spare, and 48 of 56 on the tuning half, under it. Every promise still missed is a friend's promise out of nowhere, after a remark of the wearer's that has nothing to do with it: five on the held-back half in that play (six in the two before it) and all eight of the tuning half. The bench's strangers say such lines word for word after such remarks, the judge scores both alike, and the rule drops them on purpose; one of the six was kept in the last play by its writer's own reading, which is why it is 51 and not 50, and it will not be so in every play. Kept wrongly in the last plays: two strangers' promises on the held-back half, and the wearer's "Dinner is on me today." on the tuning half. In the last plays the judge left one and two lines in the wearer's voice unanswered, none of them a promise to keep. No other kind was played after the rule's order changed: that change rests on its tests (`server/test/world.test.ts`, `server/test/promise-other-voice-words.test.ts`).

**Two files that are no measurement.** `2026-11-28-scenes-p3-promises-tune-a` and `2026-11-28-scenes-p3-promises-tune-b` gave 35 of 56 and 37 of 54. While they played, other work had the laptop's load over 400: the judge left 16 and 10 lines in the wearer's voice unanswered, and two scenes never got their notes. They are kept, as every run is, and no number of theirs is used.

### What these runs cost

By the meter, from the `spend` of the thirty-seven result files: 16,029 lines said for $82.63 of the writer and $1.89 of Jev. The whole tuning half was $5.82 and $0.13 of that (1,237 lines said), the ten plays $23.09 and $0.52 (4,215 lines), the whole held-back half $5.76 and $0.13 (1,293 lines), and the ten plays again $23.05 and $0.53 (4,230 lines). At standard speed a writer request came to $0.0025 to $0.0040 in the three runs of the gate that used it, and to $0.0037 to $0.0112 in the thirty-four runs in fast mode, their second requests at standard speed counted in.

## Result files the parts above do not name

Every result file is in `results/`. Most are named where their run is told; these are not.

Told in a part, without the file's whole name:

- "The three speech settings": `2026-11-24-audio-vad05` and `2026-11-24-audio-turn-v3`, beside the chosen `2026-11-24-audio-vad03`.
- "Typed, and the hedge": `2026-11-24-typed-hedge900` and `2026-11-24-typed-hedge0`.
- "After the finders", the tuning of `after`: `2026-11-25-scenes-fix-after-tune2` and `2026-11-25-scenes-fix-after-tune3`, after `-fix-after-tune1`.
- "After the onboarding's critics": `2026-11-25-scenes-replies-tune2`, after `-replies-tune1`.
- "Follow-ups by voice": `2026-11-25-scenes-tune-sends-1`, `2026-11-25-scenes-tune-sends-2` and, held back, `2026-11-25-scenes-held-sends`.
- "The model decides: sends and drops": `2026-11-25-scenes-tune-decides-1`, `2026-11-25-scenes-tune-decides-2` and, held back, `2026-11-25-scenes-held-decides`.
- "The last word rules": `2026-11-25-scenes-alone-promise-misses`, the two promise scenes played again alone. The friend's "By the way, I'll return your umbrella tomorrow." was kept, and "Yes, Leo gets his drill back from me on Friday." brought nothing again.
- "A new message with its reply ready": `2026-11-25-scenes-tune-more-3` and `2026-11-25-scenes-tune-more-3b`, the two runs of `arrives` after `-tune-more-2`.
- "Reads the conversation": `2026-11-25-scenes-reads-before`, `2026-11-25-scenes-reads-tune-1`, `2026-11-25-scenes-reads-tune-2`, `2026-11-25-scenes-reads-tune-3`, `2026-11-25-scenes-reads-tune-4-latency` and, held back, `2026-11-25-scenes-reads-held`.

In no part at all:

- `2026-11-24-typed-polish-before`, `2026-11-24-typed-polish-after` and `2026-11-24-typed-polish2`: the 18 lines typed, one pass each, late on 24 November. By their names and times they stand before and after the first of two changes to how he words what he writes (dc80907), and after the second (a1927ef). Each was right 18 of 18, with the first word after 979, 1,044 and 1,082 ms at the median, and none of the 40 lines not for him caught.
- `2026-11-25-scenes-fix-summary-tune` and `2026-11-25-typed-fix-typed`: the runs before `-fix-summary-tune2` and `-fix-typed2` of "After the finders", which gives only the later of each pair. The scenes run: 106 of its 107 lines as expected, 13 of 13 whispered, 0 of 41 lit and 52 of 53 messages handled; the miss is "Let Sophia know I'm outside", the line that part quotes for the wording it dropped, and here it brought nothing before its scene ended. The typed run: 31 of 31 right, the first word after 899 ms at the median and 1,134 ms for the slowest in ten, and none of the 40 lines not for him caught.
- `2026-11-25-scenes-tune-person-pick`: the tuning half of F, F2, context, edits and reply, after the judge's question on whom a line means came to say how (6a99b8a: for a message the person it goes to, for a question about messages the person whose messages it asks about). 136 of its 137 lines as expected, 0 of 49 lit, 80 of 80 messages handled and 87 of 88 shown answers right; the miss is "Answer Mia for me.", a line the final rounds missed too.
