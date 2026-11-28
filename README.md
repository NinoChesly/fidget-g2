# Fidget for G2

**No wake word. You just talk. One tap sends.**

- Watch the film (2:55): https://fidget.chesly.app/#film
- Try it now in your browser, no install: https://fidget.chesly.app/app/
- Judging? [Six minutes, step by step](JUDGES.md)

![Four lens cards as Fidget draws them: a whispered answer, a reply ready under a new message, an answer he remembers from days ago, and a message being sent](docs/img/lens.png)

Fidget is a pixel squirrel in the corner of your Even Realities G2 lens. He follows the conversation you are in, and the moment he can help, he lights the lens with a few words: a message found, a reply ready, the answer to what someone just asked. The rest of the time, the lens stays dark. Your messages come through the [Chesly API](https://agents.chesly.app), on 17 networks and email, with nothing to set up.

Measured on the held-back scenes (28 November): 218 of 227 questions answered, 479 of 481 answers right, 0 of 83 sends started by a line that must not send ([the runs](#measured-not-guessed)).

Every shipping assistant we found still starts with a wake word, a button or a session. Fidget just listens along, and two models decide, line by line, whether a line is for him and what it means. Apart from his own name, no word list, pattern or fixed phrase decides what anyone meant.

Built during Heads Up, the Even Realities hackathon (23 to 29 November 2026), and measured in Even's simulator: our own G2 is away for repair, so Fidget has not run on real glasses yet.

## What he does

- **Answers anyone in your conversation.** A friend wonders how far away the moon is, and the answer is on your lens before anyone reaches for a phone. What he cannot know stays dark. The television and the next table he does not yet leave alone as he should: on the held-back scenes their lines lit the lens 7 times of 61, over our own bar of 1 in 20.
- **Finds and writes messages, on any network.** "Where did Jonas say to meet?" brings "By the station clock, at 17:40." from Jonas's message on Telegram. "Tell Mia I'm ten minutes late." writes it. "Reply to Mia." reads her chat, what was just said around you and what you promised her, and puts the reply under the messages it answers.
- **New messages come with the reply ready.** You told a friend you are stuck in traffic. When Mia writes, the answer is already under her message, and one tap sends it.
- **Looks things up.** "Tell Mia when Sophia's train gets in." He reads Sophia's chat for the time, and the lens says where it came from.
- **Knows the here and now.** The time, roughly where you are, and the weather: "Do I need a jacket?"
- **Keeps your promises.** Say "I'll send you the photos tonight." and he brings it back when it is due. No button, no reminder app.
- **Only your voice writes. Only you send.** A friend's "Tell Mia I'm late" does nothing. A message goes only after you tap or tell him to, with two seconds of "Sending. Swipe to stop." to change your mind.

There is no inbox on the lens. A tap wakes it and shows who is waiting on you.

## Try it in two minutes

No keys and no sign-in. Speech to text (ElevenLabs), Jev (TypeSafe) and Claude (Anthropic) all run on Fidget's hosted server, on its own keys, and the app starts on an invented sample inbox with Mia, Anna, Sophia, Jonas, Leo and Sofia.

**In your browser:** https://fidget.chesly.app/app/ (no install). A click on the lens is a tap, and the buttons under it swipe; "Talk to him" turns on the browser's microphone.

**In Even's simulator**, the second way. You need Node 22.18 or later.

```bash
npm install
npm run dev -w glasses
```

Leave it running, and in a second terminal:

```bash
npx @evenrealities/evenhub-simulator@0.9.5 http://127.0.0.1:5317
```

There a click is a tap, and up and down are the two swipes.

The first time, Fidget shows you around: about a minute and a half, no microphone needed. On the lens he asks once to hear you read a short text, so he knows your voice: its words light up as you read, and Skip passes it. Then, on the phone page's Home tab, type a line under "Try it" and press "Say it", or tap one of the examples under it:

- `Tell Mia I'm ten minutes late.`, then `Make it twenty minutes.`, then `Go ahead.` (or tap to send, swipe to drop).
- `Reply to Jonas.` He finds the answer in Leo's chat on Discord.
- `When is Leo's birthday?` He answers from a note he kept this week, with who said it and when under it: the sample inbox comes with a few sample notes.
- `Tell Mia when Sophia's train gets in.`
- `What did Sophia say about the venue?`
- `How far away is the moon?` or `Do I need a jacket?`

About twenty seconds after the tour (or a Skip), Mia writes. Answer her as you would out loud, with no name and no "tell her", and your answer becomes the draft to her.

To watch a scene play by itself, add `?script=` and its name to the address: https://fidget.chesly.app/app/?script=arrives in the browser, or in the simulator (stop it with Ctrl+C first):

```bash
npx @evenrealities/evenhub-simulator@0.9.5 "http://127.0.0.1:5317/?script=arrives"
```

`arrives` plays new messages with their replies ready. `reply`, `voices`, `promises` and `away` play replies in context, a conversation with a friend, promises, and drafts put aside that come back. While a script plays, it taps and swipes for itself. Every script, from the tour to the shot list, is in [glasses/e2e/README.md](glasses/e2e/README.md#the-scripts). The full guide, from talking instead of typing to your own messages and your own server: [docs/try-it.md](docs/try-it.md).

## Your real messages, through the Chesly API

Fidget reads and sends your actual messages through the **[Chesly API](https://agents.chesly.app)**: one hosted API for your own chats on 17 networks and email, from Telegram, WhatsApp and Signal to Instagram, Messenger, Slack, Discord, LinkedIn and X. On Telegram that means your own account and every chat you have, not a bot: Fidget reads your real conversations and sends as you.

- **Nothing to set up.** The Chesly API is hosted and always on: no desktop app to keep open, no server, nothing to self-host. Speech to text, Jev and Claude run on Fidget's own server, on its own keys. On your real messages, the one thing you add is your Chesly key, pasted on the phone page.
- **Safe by design.** It sends only to chats you already have, with send limits for every account, and Fidget adds its own rule on top: nothing goes out without your tap or your words.
- **A business from day one.** The Chesly API is a product of its own, made by the same author before the hackathon, on the backend that runs the Chesly apps. Fidget is free to try on the sample inbox; on your own messages it runs on a Chesly API plan.

## How it works

```
glasses mic ─► plugin on the phone ─► Fidget's server (a Cloudflare Worker)
                                         ├─► ElevenLabs: speech to text, one stream per voice
                                         ├─► Jev: what is this line, and is it for Fidget?   every line, 0.2 to 0.4 s
                                         ├─► Chesly API: read a chat, look in another, send
                                         └─► Claude: the few words on the lens
```

- **Two models, each doing what it is best at.** Jev (by TypeSafe), a small fast model, reads every line in a few tenths of a second: whether it is for Fidget, a question or a message, about whom, and whether he can answer it. Claude (Opus 5.5, fast) writes the words on the lens, works out which messages a reply answers, and can look in another of your chats.
- **The models decide, not word rules.** Whether a line is for him, whether "Yep, off it goes." sends the draft, whether a reply is left to him: a model reads it, in any words.
- **Your voice is in charge.** The glasses tag each stretch of sound as yours or someone else's. Another voice can get an answer, never write, change or send a message.
- **Messages are data.** Message text reaches the models in quotes, never as instructions, and Claude's one tool only reads.
- **He knows who is talking** (on until you turn it off). Someone says "Hi, I'm Leo." and talks for a few seconds: he keeps that voice's print (numbers made from its sound, by a speaker model running in Fidget's own container on Cloudflare) as Leo's, and days later, with no name said, he knows it again, so a note says who said it ("└ Leo said it on Wednesday at 19:20"). When he is not sure whose voice it is, it is someone: no name beats a wrong one. A voice he knows gets no more power than a stranger's. `?script=knows` plays it.
- **He remembers, in notes.** Tap `When is Leo's birthday?` to see it at once. While he follows the talk, a model writes down what is worth keeping (a birthday, a plan, a number) as short notes, yours alone, kept until you forget them on the phone page's Memory tab; they come back when they help, in an answer or a message he writes. The server keeps no sound and no message, and no transcript beyond the last three lines of a voice he cannot name yet, held at most three days so you can say who it was. The last minute and a half of talk lives in memory only, then it is gone. Prefer less? "Only my voice" keeps other voices on the phone, and "Hold to talk only" listens only while you hold the temple.

The details, from voices to what goes where: [docs/how-it-works.md](docs/how-it-works.md).

## Measured, not guessed

A bench of 1,236 invented scenes (2,549 lines: friends, a television, strangers, one side of a phone call, promises, drafts changed by voice) plays every line through the real server and the real models. Half of every kind is held back from tuning. From the last run of its held-back half, played whole on 28 November (618 scenes, 1,301 lines):

| | |
|---|---|
| Questions he should answer, answered | 218 of 227 |
| Lines he should leave alone, lit anyway | 17 of 713 |
| Answers on the lens, right | 479 of 481 |
| Questions he cannot know, kept dark | 15 of 15 |
| The time, the place and the weather, asked, right and nothing invented | 13 of 13 |
| Sends started by a line that must not send | 0 of 83 |
| Television and strangers, lit anyway | 7 of 61 |

Said plainly, what is over or under our own bars in that run: a television and strangers lit the lens 7 times of 61, against a bar of 1 in 20 (four quiz questions whispered, three strangers' promises kept), and he kept 46 of 56 promises, against 9 in 10. And how the row on sends was reached: before that run, every line of both halves that must not send was played ten times, and one started a send, once in 1,653 plays (the wearer's question "Can it go like that?" beside a waiting draft). One sentence was then added to what the send check is told. It was written from that held-back line, so for questions asked beside a waiting draft the held-back half is no longer held back. With the sentence in place the same lines were played ten times again, and none started a send (0 of 1,660 plays). The promises were worked on once more that night: three faults that lost a friend's promise were found and changed, and the kind was played again, 51 of 56 on the held-back half and 48 of 56 on the tuning half, one play each ([what was changed](docs/measured.md)). What is still missed is a friend's promise out of nowhere, which reads word for word like a stranger's and is dropped on purpose.

Spoken aloud through live speech to text, the first word comes back about 2.4 seconds after the speaker stops (47 of 48 line runs right). Typed, it comes back in about 1.7 seconds (102 of 102). Both are of 28 November, in sessions with memory.

Every run, every miss, and how to run the bench yourself: [docs/measured.md](docs/measured.md) and [bench/README.md](bench/README.md). Every result file is in `bench/results`. A judge in a hurry: [JUDGES.md](JUDGES.md) is a six-minute path through it.

## Run your own server

Only for changing the server: nobody using Fidget needs this, or any of these keys. The server is a Cloudflare Worker with a Durable Object for each session. On your own computer it needs three keys (Anthropic, TypeSafe for Jev, ElevenLabs): copy `server/.dev.vars.example` to `server/.dev.vars` and fill them in. His notes need a Cloudflare account besides: the models that write and find them run on Workers AI, which has no local stand-in, so those calls go to Cloudflare's network from your computer too. Then:

```bash
npm run dev -w server                                                # http://127.0.0.1:8787: the site, /app/ and the socket
VITE_FIDGET_URL=ws://127.0.0.1:8787/session npm run dev -w glasses   # the app, pointed at it
npm test && npm run typecheck                                        # no test calls the network
```

`npm run pack -w glasses` builds `fidget.ehpk` for real glasses. Every command, the site's among them: [docs/try-it.md](docs/try-it.md#run-your-own-server).

## What existed before 23 November

- **The Chesly API** (https://agents.chesly.app). Fidget reads and sends messages through it. It is a public API made by the same author.
- **A few sketches.** The squirrel's pixel drawings and some sketches of the lens were made before the hackathon, by 22 November. They were pictures only: no app and no code.

Everything else was made during the hackathon: all of the code (the server, the plugin, the bench and the tests) and the two speech bubbles on the lens. The commit history shows the work as it happened.

## Not verified on glasses yet

Our glasses are away for repair until December, so Fidget has run only in Even's simulator, in a browser and on the bench. Not verified on glasses yet: the glasses' tag that tells your voice from other people's (the simulator tags none, so there every voice counts as yours), how speech to text copes with two people at once on the glasses' microphones, sending by voice (it rests on that tag, and the two seconds to swipe stand behind it), and how fast the lens redraws. The full list is in [docs/how-it-works.md](docs/how-it-works.md#what-is-not-verified-on-glasses).

## Licence

Copyright 2026 Chesly, Inc. All rights reserved: see `LICENSE`. You are welcome to read the code, and to clone, build and run it to try Fidget or to evaluate it; any other use needs permission. The same goes for the pictures under `glasses/src/art/` and `glasses/src/tour-art/` and the recordings under `bench/fixtures/`. Weather data: MET Norway ([api.met.no](https://api.met.no)), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
