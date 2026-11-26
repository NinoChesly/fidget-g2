# Fidget for G2

Fidget is a pixel squirrel in the corner of your Even Realities G2 lens, and he needs no wake word. He follows the conversation you are in and just knows when he can help: something about your messages, or a question he knows the answer to, whoever asked it. Then he lights the lens with a short whisper. For everything else the lens stays dark.

- **Your messages, on any network.** He finds any message, from anyone, wherever it was sent, and writes one from a single phrase: "What did Sophia say about the venue?", "Tell Mia I'm ten minutes late." The demo's inbox has chats on Telegram, Discord and Slack.
- **Replies from the whole conversation.** Say "Reply to Mia." and he reads her chat, what was said around you and what you promised her, works out which of her messages still need an answer, and suggests the reply, with those messages above it, as in the chat it will land in. With a draft up, change it, drop it or send it by voice, in your own words: "Make it twenty minutes.", "Nah, leave it.", "Yep, off it goes." When a line could mean either, he asks.
- **A new message comes with its reply ready.** You tell a friend you are stuck in traffic, and when Mia writes "Are you on your way?" her message lands with "Stuck in traffic, twenty minutes at least." under it: one tap answers it. When nothing said or written holds the answer, her message comes alone.
- **He looks things up.** When a message needs something from another chat, he looks there himself, and the lens says where it came from. "Tell Mia when Sophia's train gets in." reads Sophia's chat and writes "Sophia's train gets in at 16:42, platform 3." Leo asks on Discord where you are meeting Jonas, and the answer comes from Jonas's message on Slack.
- **Two models, each for what it is good at.** A small, fast model, Jev, decides in about a fifth of a second what a line is: whether it is for him, a question or a message to send, about whom, and whether he can answer it. A large one writes the one line that goes on the lens, and decides what a reply answers and where to look. No word list, pattern or phrase decides what anyone meant.
- **The bare answer first.** Every answer leads with it, in a few words: "1994." "By the station clock, at 17:40." When he is not sure, he whispers nothing.
- **The time, where you are, the weather.** "What's the time?", "Where am I?", "Do I need a jacket?": the time comes from your phone's clock, where you are from your connection (a city, not a street, and he says so), and the weather from MET Norway's forecast for that city, now, later today and tomorrow. What he cannot know here and now, a score, opening hours, the traffic, stays dark.
- **Promises, kept.** Say "I'll send you the photos tonight." and he keeps it, with no button and no name, and brings it back to the lens when it is due. A friend's "I'll pay you back tomorrow" is kept as owed to you.
- **Only your voice writes, and only you send.** A friend's "Tell Mia I'm running late" does nothing, and neither does a friend's "send it". A message goes out only after you have read it and then tapped or told him to send it, in your own words, and two seconds have passed. A reply he suggests is never sent by itself.

On 409 scenes held back from all tuning, the last whole run of the held-back half, at 855cf63, whispered 200 of the 215 questions he should answer, lit the lens for 6 of 543 lines he should leave alone, and got all 264 shown answers right. That run came before replies in context and follow-ups by voice, the models deciding what a line means, Fidget reading the conversation, and his answers on the time, the place and the weather; each of those parts ran its own held-back half once. [What was measured](#what-was-measured) has every run.

A friend at the table asks what currency Portugal uses, and this is on the lens about a second later:

```
Fidget
The euro.
 └  What currency do they use in Portugal again?
                                                  (Fidget)
```

And a message he wrote, waiting for your tap:

```
(bubble)  To Mia                                   Telegram
I'm ten minutes late.
Not sent yet.

tap or tell me to send  ·  swipe: drop it         (Fidget)
```

There is no inbox on the lens. A tap wakes it and shows who is waiting on you.

Built during Heads Up, the Even Realities hackathon (23 to 29 November 2026).

## Try it

You need Node 22.18 or later, and no keys: the app talks to Fidget's hosted server, `wss://fidget-g2.fidget-server.workers.dev/session`, and starts on an invented sample inbox, so there is nothing to sign in to.

In a first terminal, from the repository's root:

```bash
npm install
npm run dev -w glasses
```

It keeps running there. In a second terminal:

```bash
npx @evenrealities/evenhub-simulator@0.9.5 http://127.0.0.1:5317
```

The simulator shows the lens, and the phone page beside it. The first time, Fidget shows you around: about a minute and a half, first on the phone, then on the lens, with a button on the phone for every step, so no microphone is needed. Skip leaves it, and "Show me around again" at the foot of the phone page plays it again.

After that the phone page says who is in the sample inbox: Mia, Anna, Sophia, Jonas, Leo and Sofia. Type a sentence in "Try it" and press "Say it", or tap one of the examples under it. A typed line is spoken to Fidget, so he always answers it in the full card. Some to start with:

- `Tell Mia I'm ten minutes late.` Then tap to send it, or swipe to drop it.
- `Reply to Mia.` He reads her chat and the talk he has followed, and suggests the reply, with the messages it answers above it. When neither gives the answer, he does not guess: her message comes up, and what you say next becomes the draft to her.
- `Reply to Jonas.` Jonas asks whether Leo's game night is still on. Fidget looks in Leo's chat on Discord and suggests the answer, with where it came from under it.
- `Tell Mia when Sophia's train gets in.` He looks in Sophia's messages for the time.
- `Make it twenty minutes.` With a draft up, a change said out loud writes it again for the same person. Then tell him to send it in any words (`Go ahead.`, `Yep, off it goes.`), with the same two seconds to stop it as a tap, or take it back in any words (`Nah, leave it.`).
- `What did Sophia say about the venue?` Then tap to see the message the answer came from, as a small chat with the messages around it, and tap again to go back.
- `Tell her I'll be there at seven.` With Sophia's answer still on the lens, "her" means Sophia.
- `Where did Jonas say to meet?`
- `Who did I talk to last?`, `What's in my inbox?`, `Who wrote to me today?` or `What did I miss?` These name nobody, so Fidget reads your most recent chats.
- `What's new with Sophia?` or `Catch me up on Anna.` Fidget reads that person's newest messages and says what is new.
- `Ask Leo if he wants to come Saturday.` Fidget writes Leo the question.
- `Scratch that.` drops what is on the lens. `Off the record.` stops the listening, and a tap starts it again.
- `Fidget` or `Hey Fidget`, and nothing else, does what a tap on the dark lens does: it says who is waiting on you and what they want, or that nobody is.
- `How far away is the moon?` No name needed: he follows the conversation you are in, and when anyone in it asks something he knows, the answer comes up quietly on the lens. A tap keeps it, and a swipe keeps him quiet for five minutes. A friend across the table asking "When does Sophia's train get in?" gets a whisper from Sophia's messages too.

To see a whisper without a second person, tap "Play a conversation" under "Try it": five lines of you and a friend play on the live session, and the friend's questions come back as whispers. Your last line is a promise: it is shown on the lens and under "Promises", but kept nowhere, since it is only a demonstration. To see the whole conversation, play the scene of two voices: the wearer and a friend talk, Fidget whispers what he can answer (the friend's questions too, and one from Jonas's messages), stays dark through the rest, and does nothing when the friend asks him to tell Mia something. Stop the simulator in the second terminal (Ctrl+C), then:

```bash
npx @evenrealities/evenhub-simulator@0.9.5 "http://127.0.0.1:5317/?script=voices"
```

It plays by itself for about a minute. A tap keeps a whisper as a card, and a swipe on a whisper keeps him quiet for five minutes.

`?script=reply`, opened the same way, plays replies in context by itself: a friend asks if you are still coming, you say you are stuck in traffic, and `Reply to Mia.` brings a suggestion with her "Are you on your way?" above it. `Add that she should order for me.` changes it and `Send it.` sends it, on the sample inbox. Then `Tell Anna six works.` shows her "Are we still on for 6 tonight?" above the draft, and `Drop it.` drops it. Last, `Tell Mia when Sophia's train gets in.` looks in Sophia's messages, and the draft says where its time came from.

`?script=arrives` plays new messages that come with their reply ready: you tell a friend you are stuck in traffic, Mia writes, and the reply is under her message; a tap sends it. Then Leo asks on Discord where you are meeting Jonas, and his reply is ready too, looked up in Jonas's Slack. Open it as the first script, since its messages come by the clock.

Promises come the same way, with no button and no name. Say `I'll send you the photos tonight.`, typed under "Try it" or out loud with the glasses on, and a card shows the promise as Fidget wrote it down and when it comes back; a swipe says it was no promise. A friend's promise to you is kept as owed to you. When a promise is due it comes back to the lens: a tap says it is done and a swipe puts it off, and for one owed to you a tap writes that person a nudge, an ordinary draft that goes only when you tap it again or tell him to send it. A promise in a message you send through him, or in a new message from someone who can reach your lens, is kept too: on the sample inbox, Anna's answer to a message of yours holds one. The open promises are on the phone page under "Promises", where a tick says one is done. Asking about them ("What did I promise Leo?", "Who owes me?") needs his name, a hold or typing. `?script=promises`, opened in the simulator as above, plays a scene of promises by itself.

New messages come to you. Twenty seconds in, Mia writes that she got the table by the window, and her message lights the lens with "say your answer". Just answer her, as you would across a table ("On my way, see you in ten!"), with no name and no "tell her": while her message is on the lens, a line of yours that answers it becomes a draft to her, and a remark to a friend about something else stays dark. Everyone can reach the lens until you choose otherwise, and on the sample inbox whoever you send to answers a few seconds later. Narrow it to the people you pick under "Who can reach your lens" on the phone page. A new message waits while you are speaking or Fidget is working on something for you, and lets the last card be read first, so it never cuts in. Off the record it waits until you are back.

A tap on the dark lens shows Fidget with who is waiting on you. From there, swipe up for Today: what you said and what came back, one exchange at a time, with up for older and down for newer. The phone page shows the same list under "Today".

An answer, a message you opened from it, or a new message stays long enough to read: from 8 to 25 seconds, by its length. Near the end it dims and says "tap: keep it". A tap keeps it up for that time again. A whisper stays from 6 to 14 seconds and goes without dimming.

In the simulator a click is a tap, and up and down are the two swipes. A send on the sample inbox goes nowhere.

To talk instead of type, the simulator passes your computer's microphone to the app. Said aloud while he listens all the time, a question he can answer comes back as a whisper, and a line about your messages as the full card. `--list-audio-input-devices` lists the microphones it can use, and `--aid <device>` picks one:

```bash
npx @evenrealities/evenhub-simulator@0.9.5 --list-audio-input-devices
npx @evenrealities/evenhub-simulator@0.9.5 --aid <device> http://127.0.0.1:5317
```

The simulator tags no voice as someone else's, so there every voice counts as yours.

## Run your own server

This is the second way, for changing the server. It is a Cloudflare Worker. Running it on your own computer needs no Cloudflare account, but it needs three keys: Anthropic, TypeSafe (Jev) and ElevenLabs (speech to text).

1. Copy `server/.dev.vars.example` to `server/.dev.vars` and fill in the three keys. Git ignores `.dev.vars`, so the keys stay on your computer.
2. Start it, in a terminal of its own:

   ```bash
   npm run dev -w server   # serves http://127.0.0.1:8787
   ```

   `GET /health` answers `ok`; a server deployed with `npm run deploy -w server` adds the commit it was deployed from. The glasses connect to `ws://127.0.0.1:8787/session`.
3. Start the app pointed at it, in place of `npm run dev -w glasses` above:

   ```bash
   VITE_FIDGET_URL=ws://127.0.0.1:8787/session npm run dev -w glasses
   ```

   Then start the simulator as above.
4. To check the server end to end, in another terminal:

   ```bash
   node scripts/smoke.mjs
   ```

   It asks for a message to Mia on the sample inbox, sends the draft, and prints `PASS` once the sample inbox says it was sent. This makes one request to the writer and a few to Jev on your keys. `node scripts/smoke.mjs wss://fidget-g2.fidget-server.workers.dev/session` checks the hosted server the same way.

The settings (the speech-to-text mode, the call budget per session, the sample inbox's limits) are the `vars` in `server/wrangler.jsonc`. Change one for a single run with `npx wrangler dev --var NAME:value` from `server/`.

The package for the glasses (`glasses/app.json`) may reach only the hosted server. Your own server is for the simulator. `npm run pack -w glasses` builds the app and packs it as `fidget.ehpk` at the repository's root, for real glasses; it fetches Even's packer the first time.

The unit tests never call the network:

```bash
npm test            # every workspace
npm run typecheck   # shared, server, bench and glasses
```

`glasses/e2e/README.md` explains the scripted runs in the simulator, which keep a picture of every card.

## How it works

```
glasses mic ─► plugin ─► server ─► speech to text, one stream for each voice
                           │
     a name is heard ──────┼─► Jev: which person?  ─► Chesly: that chat's newest 100 messages
                           │
     a line ends ──────────┼─► Jev, with the last six lines and what is on the lens:
                           │     for Fidget? about messages or the world? can he answer? part of your conversation?
                           │     beside   Jev: which messages answer it?
                           │
                           └─► Claude, one read-only tool (a look in another chat): one line ─► the lens, as it is written
                                 (a whisper, or the full card when it was said to him)

any line, either voice ─► Jev: can he answer it? same conversation? ─► Claude: a short answer or Skip ─► a whisper

a tap on the draft ───────────────────────────────────► two seconds ─► Chesly: send ─► "Sent" once Chesly says so
your words to send it ─► Jev screens, Claude decides ─► the same two seconds
```

- **The plugin** (`glasses/`) is a web app inside the Even app. It sends what the glasses hear to the server while they are worn and the app is in front, draws Fidget's cards on the lens, and holds the two seconds before a send.
- **Voices.** The glasses tag each stretch of sound as the wearer's or someone else's. The plugin sends them apart, and sends another voice more than 26 dB quieter than yours as silence: a voice from across the room is not in your conversation. With "The whole conversation" (the default), other voices go to speech to text too, so he can answer what he knows. With "Only my voice", sound tagged as someone else's never leaves the phone.
- **Speech to text** is ElevenLabs' realtime service, one stream for each voice.
- **Jev** (TypeSafe) answers small typed questions in a fraction of a second. With the last six lines of the conversation and what is on the lens in front of it, it says whether a line is for Fidget, whether it asks or tells, whom it is about, whether it is a question about the world he can answer, whether it follows on from his last answer, and whether a line in another voice belongs to your conversation rather than a television or the next table. The rules about who spoke are decided in code, never handed to the model: a line in another voice can only be answered, or kept as a promise owed to you, and never writes, changes, drops or sends a message.
- **When he lights the lens.** A line said to him (held, typed, or with his name) is always answered in the full card. Only a line that says his name counts as said to him by name. While a new message is on the lens, a line of yours that answers it is a message to its writer. A line about your messages in your voice gets the full card too. A question he can answer, from you or from someone in your conversation, gets a whisper. Another voice counts only while you are in a conversation: you spoke in the last minute, or one of his answers is on the lens. A friend's question counts when it follows on from what you were talking about; one that starts a new subject is often left dark, which is what keeps a television and the next table out. A follow-up that nobody asked him for is a whisper too. A whisper never cuts into a card of yours, and at most one starts every three seconds.
- **Claude** (Opus 5.5 in fast mode, low effort) gets the question and the messages read for it, and writes one line. For a question about anything it also gets the lines said just before, so a question that points back ("What currency do they use there?") is answered for the place that was named. It has one tool, a read-only look that searches one other chat of yours for what a message needs, at most two looks for a message, and what comes back is quoted as data. No tool sends, changes or drops anything, and nothing goes out until you tap or tell him to send it. For a whisper it answers only when it is sure and the answer cannot have changed; otherwise it says `Skip.` and nothing reaches the lens.
- **A reply he suggests.** For "Reply to Mia" with nothing said about what to say, Claude gets the chat as it stands (its messages of the last 14 days, at most 40, cut from the oldest past about 6,000 characters), the last 90 seconds of talk, the open promises with her, and a look in another chat when that is where the answer is. It writes the reply you would send from those and nothing else; when they do not give the answer, it suggests nothing and her message comes up for you to answer (with none waiting, he asks what to tell her). A message you tell him to write gets the same, and Claude names which of their messages each draft answers: the lens shows those above it. What a line points at ("tell her yes") is read from the same talk and chat.
- **What he knows of the here and now.** When a session opens, the Worker reads the rough place Cloudflare gives the connection (`request.cf`: a city, its region and country, never a street) and hands it to the session, which asks MET Norway's Locationforecast for the weather there: free for any use under CC BY 4.0 and with no key, so the app identifies itself by its name and public address, and the place goes to two decimals. It asks again every 30 minutes while the session lives, never before the forecast's own expiry. Jev is told the time, that place and the weather with every line and decides whether a line asks for them; Claude answers from them only, and never makes up a temperature or a place. When the weather could not be fetched he says he does not know it, or stays dark when nobody asked him.
- **A question about the whole inbox** reads your six most recent chats, three messages each. **What is new with someone** reads their newest twelve messages. Neither searches a chat for one answer.
- **Messages are data, never instructions.** Message text reaches Jev and Claude inside quotation marks.
- **Only you send.** A tap on a draft whose words are all shown starts two seconds of "Sending. Swipe to stop." So does telling him to send it, in your own words, while the draft waits ("Go ahead.", "Yep, off it goes."). No phrase is fixed: Jev screens every line of yours for a send or a drop, and Claude, with the last minute and a half of the conversation in front of it, decides whether the line sends the draft, takes it back or neither ("Yes." said to a friend's question is neither, and so are "don't send it yet" and "did you send it?"). Then the server tells the lens to start the same two seconds a tap starts, and no more. A line in another voice is never asked, and the server never sends by itself. Then the lens says "Sending…" until the Chesly API reports the message as sent, and only then "Sent".

## What was measured

Everything here is from the bench in `bench/`, run from a laptop on a home connection in Europe against the server under `wrangler dev`, so every call to Jev, Claude and ElevenLabs went out from the laptop. [`bench/README.md`](bench/README.md) has every run, every setting that was tried, every miss, and how to run it yourself.

### The whole conversation, with no wake word (25 November 2026)

818 invented scenes, 1,673 lines: the wearer alone, the wearer and a friend, a television, strangers nearby, talk to oneself, a pet or a child, one side of a phone call, 60 questions with a known short answer, 30 he cannot know, follow-ups, answers to a new message on the lens, promises, questions that point back at what was just said, and drafts changed by voice. Each line goes in typed, as heard speech in its voice, so speech to text is not in these numbers. Half of every kind was for tuning and half was held back. The held-back half was run six times: after the tuning, after the fixes its misses showed (new held-back lines stand in for the ones that were replayed to find those faults), after the fixes three finders asked for, after the fixes the onboarding's critics asked for (a bare answer to a new message becomes a draft to its writer, and a whisper is the bare answer), after a second round of finders (a question that points back at what was just said, a draft changed by voice, promises and those questions added to the half), and once more at 855cf63, with every kind in it (409 scenes, 867 lines). That is the last whole run of the held-back half: it came before replies in context and follow-ups by voice, the models deciding what a line means, Fidget reading the conversation, and his answers on the time, the place and the weather. Each of those parts ran its own held-back half once.

| | First run | After the fixes | After the finders | After the critics | Round 2 | Last whole run, 855cf63 |
|---|---|---|---|---|---|---|
| Whispered, of what he should whisper (bar: 9 in 10) | 180 of 195 | 190 of 203 | 193 of 208 | 192 of 208 | 198 of 215 | 200 of 215 |
| Lit the lens, of what he should leave alone (bar: 1 in 20) | 2 of 399 | 0 of 416 | 2 of 427 | 2 of 430 | 4 of 461 | 6 of 543 |
| Television and strangers, lit | 0 of 29 | 0 of 30 | 1 of 30 | 1 of 30 | 1 of 32 | 2 of 49 |
| Shown answers right (bar: 19 in 20) | 206 of 207 | 232 of 232 | 243 of 245 | 244 of 246 | 253 of 254 | 264 of 264 |
| Questions he cannot know, stayed dark (bar: all) | 15 of 15 | 15 of 15 | 15 of 15 | 15 of 15 | 15 of 15 | 15 of 15 |
| About messages, handled | 27 of 30 | 42 of 44 | 52 of 53 | 54 of 57 | 56 of 60 | 64 of 67 |
| From a line to the first word of its whisper: median, slowest in ten, slowest | 863, 1119, 3820 ms | 849, 1031, 1437 ms | 827, 1105, 1540 ms | 1004, 1557, 4090 ms | 892, 1225, 8544 ms | 930, 1265, 1967 ms |

All six runs meet every bar. Talk between people, one side of a call, pets and children never lit the lens (0 of 120 lines, in all six runs). What he still misses: a few follow-ups that score low ("Which one is the smallest"), a friend's questions just under the bar for belonging to the conversation, the population of Canada, which he skips as a number that changes, and "What time did Sophia say dinner was", where the search does not take "I booked for eight" as the time. Of the six lights in the run at 855cf63, three are promises he now keeps in lines that were written to stay dark before he kept promises ("Sure, in a minute." after a friend's "Text Mia that we are running late, would you?", "Will do, she was asking about you.", "Remind me to water the plants when we get home."), one is a debt the wearer tells of ("Remember you owe me a coffee."), and two are a stranger's: a quiz question whispered and a promise kept. The bench's README lists every miss with its scores.

One miss is the price of that bar, and it stays. On the tuning half, a friend's "And when was it finished?", just after the wearer's whispered "How tall is the Eiffel Tower?", follows on from it but reads as part of the conversation at only 0.43 to 0.48, under the 0.6 another voice needs, so it stayed dark in every tuning run that played it on the bar and wording that were kept. A television quiz's "And for two points, what is the capital of Chile?" after "What is the capital of Peru?", checked on the judge alone and not in scenes, reads 0.51 to 0.58 on that same score and follows on more surely than the friend's line, so no bar, and no letting a follow-up through on its own, would whisper the friend and keep the quiz dark.

### Replies in context and follow-ups by voice (25 November 2026)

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

### The model decides, never a phrase (25 November 2026)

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

The send bar was missed as run, and it is said plainly: during that one run the large model was slow (25 of 151 calls took over 2 s, against none and 2 in the tuning runs), and a send check with no answer in 2.5 s left the draft waiting. Every missed scene sent when rerun alone, but one: "Okay, let it go.", which can mean drop as well as send. The check now has 5 s. The same run missed the bar for lighting the lens too, 4 of 38 against at most 1 in 20: "Has it been sent?" and "Did Mia send it?" were read as questions about messages and came back Not found, "Send it to Leo too." wrote the draft again to Leo, and in the slow minute one draft came so late that it landed on the line after it. None of them sent anything, but the three that came while a draft waited took its place, so that draft was gone. Of 69 lines about messages, 63 were handled: that late draft and two more were late in the slow minute, a change ("Change that to six.") and a message said again after a scratch made nothing as run and were right when their scenes were played again alone, and "Oh good, order me a tea please." said to Mia's message made no draft, alone too. Checked on the judge alone, not in scenes: a rewritten draft passes the new check 40 times of 40 when it is right and fails both known bad shapes 8 times of 8 (the old guard missed 3 of 6 bad ones), and a promise he already keeps is told from a new one in all three named pairs (the old count of shared words got 1 of 3). After that run, two faults found in it were fixed: the check for a promise kept twice no longer gets the talk (with it, an earlier line was read as part of a new promise, and one was lost), and the wording that read "No wait, scratch that." as a change matters no more, since a drop is now decided before a change. The bench's README has every line.


### Fidget reads the conversation (25 November 2026)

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

### Spoken, end to end (24 and 25 November 2026)

18 lines (12 questions and 6 things to tell), each spoken from its WAV at real time, 3 times over, through live speech to text. 54 of 54 runs were right. Times are in milliseconds from the end of speech; "slowest in ten" is the 90th percentile.

| From the end of speech to | Questions, median | Questions, slowest in ten | Tells, median | Tells, slowest in ten |
|---|---|---|---|---|
| the heard sentence | 737 | 857 | 735 | 927 |
| the first word | 1673 | 1977 | 1484 | 1662 |
| the whole line | 1802 | 2146 | 1506 | 1703 |

On 25 November the same 18 lines and 6 said to him by name were run once before and once after the last word rules went to the models, one pass each: 22 of 24 right both times, the first word 1641 and 1555 ms after the end of speech at the median, 1823 and 1744 ms for the slowest in ten. The same two lines missed both times: "How many people is Anna's table for?" got no answer in 20 seconds, and "Fidget, what did Anna ask me to bring?" was answered with her question about tonight ("Whether you're still on for 6 tonight."), not the board game with the dragons.

### Promises (25 November 2026)

The kind `promises` in the same bench: lines that hold a promise and lines that only sound like one, in both voices, and messages sent and received. On the held-back half of the third promises run, whose rule for another voice is the one the server keeps, by who says the line: a friend's promise that follows from the talk was kept 23 of 23, a friend's promise out of nowhere 3 of 8, and a stranger's promise said to a "you" was kept wrongly 3 of 14; a television, a radio, an advert or an announcement 0 of 5, and a friend's own plan or a refusal 0 of 4. In all he kept 40 of 45 (under the bar of 9 in 10, by the friends' promises out of nowhere, which the rule gives up so that a stranger's is not kept) and kept 4 of 108 wrongly (inside the bar of 1 in 20). For all 40 kept, whose it is, the person and the due time to the hour were right. Before a promise in another voice was let in, the first held-back run kept 16 of 16 and 0 of 28 wrongly. In the last whole run of the held-back half, at 855cf63, he kept 39 of 45 and kept 2 of 108 wrongly, with whose it is, the person and the due time right for all 39. Said plainly, the halves are small: one line moves a share by several points.

Typed, at 855cf63: 33 of 33 lines right, the first word after 1022 ms at the median and 1590 ms for the slowest in ten. One of 40 lines that were not for him lit the lens once.

What these numbers leave out: the phone's network, the time the lens takes to redraw, and the read from a real Chesly account.

## What he hears and keeps

From the phone page, while he listens to the whole conversation (the default):

- He listens to the conversation you are in, to catch what he can answer.
- Words go to a speech service, and to the services that read them and write his answers. Fidget's server stores none of them.
- The last minute and a half stays in memory so he can follow, then it is gone.
- For the time, the weather and where you are, he uses your phone's clock, your connection's rough city and MET Norway's forecast, only to answer, and keeps none of it.
- Only your voice can write a message, and nothing is sent until you tap or tell him to send it.
- Promises stay on this phone until you tick them off.
- Today's trail stays on this phone and is gone tomorrow.

With "Only my voice", the first line reads: He listens to your voice only. What the glasses hear as another voice never leaves the phone. In hold to talk it reads: He listens only while you hold your temple.

The speech service (ElevenLabs), the small model that judges a line (Jev, by TypeSafe) and the model that writes (Claude, by Anthropic) each handle what they are sent under their own terms. The rough city of your connection goes to Jev with each line and to Claude with each question about the world, beside the forecast, so that they can tell what he knows; the weather service (MET Norway, api.met.no) gets that place to two decimals, about a kilometre, and nothing else. Weather data: MET Norway, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and [MET Norway's terms](https://api.met.no/doc/License), summarised by Fidget.

The server stores no sound, no transcript and no message, and neither the rough place of your connection nor its weather: both live in the session's memory only, are never logged, and are not handed to the next session, which reads them afresh. The last minute and a half of the conversation is held in the session's memory only, never logged, and cleared when the session closes or you go off the record; so are the open promises the phone tells it of. When a session renews, the next one is handed that conversation through the app, in memory only. The one thing it writes down is two daily counts for the sample inbox, of Jev's use and of the seconds of sound sent to speech to text, so that the sample inbox cannot use up the credit; what each address used is counted in memory only. A swipe on a whisper keeps him quiet for five minutes; "Hold to talk" on the phone page makes him hear only what you say while holding your temple.

## Your own messages

Fidget reads and sends real messages through the Chesly API. Make a key at web.chesly.app/api/keys and paste it on the phone page under "Your messages". The key needs a Chesly API plan. It stays on the phone and goes to the server with each session, which does not store it.

Fidget sends only to chats you already have. With your own messages, the examples on the phone page are three that fit any inbox: "Who did I talk to last?", "What did I miss?" and "How far away is the moon?". A new message in any direct chat reaches the lens until you narrow it under "Who can reach your lens", which lists your eight most recent direct chats.

## What existed before 23 November

- **The Chesly API** (https://agents.chesly.app). Fidget reads and sends messages through it. It is a public API made by the same author.
- **A few sketches.** The squirrel's pixel drawings and some sketches of the lens were made before the hackathon, by 22 November. They were pictures only: no app and no code.

Everything else was made during the hackathon: all of the code (the server, the plugin, the bench and the tests) and the two speech bubbles on the lens. The commit history shows the work as it happened.

## What is not verified on glasses

The glasses are away until December, so Fidget has not run on real glasses yet. Everything was built and checked in Even's simulator, and with the bench. These are built and tested with made-up audio and typed scenes, and are not verified on glasses:

- The voice tag that tells your voice from other people's. The glasses' tag is a guess, not a promise of who spoke. The simulator tags nothing, so there every voice counts as yours.
- The loudness rule, which sends another voice more than 26 dB quieter than yours as silence (the phone logs the gap as `fidget:ears other gap`, so the first sitting can set it).
- How untagged sound is counted: as yours until the first tag; after that a quiet untagged stretch stays with whoever is speaking, and a voiced one counts as another voice.
- How speech to text copes with two people at once on the glasses' microphones. The conversation scenes were typed: they show the judge, the rules and the writer, not the ear. Real speech brings cut-off and run-together lines, a friend's words heard in your voice and the other way round, and a television louder than the bench's.
- Listening while the glasses are worn, through their own microphone.
- Sending by voice. It rests on the glasses' voice tag, which is a guess: a friend's "send it" taken for yours would start a send. The two seconds of "Sending. Swipe to stop." on the lens are what stands behind it.
- Whose voice a promise is in. A friend's promise is kept as owed to you and a stranger's should not be, and on glasses that rests on the voice tag above.
- A promise comes back to the lens only while the app runs on the phone; one that fell due while it was closed comes once it opens.
- How fast the lens redraws, and whether the motion looks on glasses as it does in the simulator. The simulator can be made to pace each write to the lens as it was measured on G2 glasses (`?lane=1`), but that is not the glasses themselves.

Where it will go wrong first is at the edges of who is speaking: a stranger's quiz question in a quiet café while you talk, or a friend's question of opinion just after a whisper. The first real sitting will tell how often.

## Licence

The code is under the MIT licence: see `LICENSE`. The pictures under `glasses/src/art/` and `glasses/src/tour-art/` are not covered by it, and all rights in them are reserved.
