# Fidget for G2

Fidget is a voice assistant for your messages on Even Realities G2 glasses. You say one sentence, like "Tell Mia I'm ten minutes late." or "What did Sophia say about the venue?", and Fidget writes the message or answers the question on the lens. You can also ask about your whole inbox, like "What did I miss?", or what is new with one person. A message goes out only after you have read it, tapped, and let two seconds pass.

This is what a draft looks like on the lens:

```
(bubble)  To Mia                                   Telegram
Running ten minutes late, sorry!
Not sent yet.

tap: send  ·  swipe: drop it                      (Fidget)
```

The lens stays dark until there is something for you: an answer, a draft, or a new message from someone you picked. A tap wakes it and shows who is waiting on you. There is no inbox on it.

Built during Heads Up, the Even Realities hackathon (23 to 29 November 2026).

## Try it

You need Node 22.18 or later. The app keeps running in its terminal, so the simulator needs a second one. In the first, from the repository's root:

```bash
npm install
npm run dev -w glasses
```

In a second terminal:

```bash
npx @evenrealities/evenhub-simulator@0.9.5 http://127.0.0.1:5317
```

**The hosted server's address goes here before the repository is made public.**

Until then, the app talks to a Fidget server on your own computer. Start one in a third terminal, as described in [Run your own server](#run-your-own-server), before you open the simulator.

Fidget starts on an invented sample inbox, so there is nothing to sign in to. The phone page beside the lens says who is in it: Mia, Anna, Sophia, Jonas, Leo and Sofia. Type a sentence in "Try it" and press "Say it", or tap one of the examples under it. Some to start with:

- `Tell Mia I'm ten minutes late.` Then tap to send it, or swipe to drop it.
- `What did Sophia say about the venue?` Then tap to see the message the answer came from, as a small chat with the messages around it, and tap again to go back.
- `Tell her I'll be there at seven.` With Sophia's answer still on the lens, "her" means Sophia.
- `Where did Jonas say to meet?`
- `Who did I talk to last?`, `What's in my inbox?`, `Who wrote to me today?` or `What did I miss?` These name nobody, so Fidget reads your most recent chats.
- `What's new with Sophia?` or `Catch me up on Anna.` Fidget reads that person's newest messages and says what is new.
- `Scratch that.` drops what is on the lens. `Off the record.` stops the listening, and a tap starts it again.
- `Fidget` or `Hey Fidget`, and nothing else, does what a tap on the dark lens does: it says who is waiting on you and what they want, or that nobody is.
- `Fidget, how far away is the moon?` Fidget answers other things too, in a sentence or two. While he listens all the time, say his name first, so that talk around you stays yours. A question about your messages needs no name, and nor does a line you type or say while holding your temple.

You do not have to stop after a question. Fidget catches it while you keep talking, and answers.

New messages come to you. Twenty seconds in, Mia writes that she got the table by the window, and her message lights the lens with "say your answer". Say it, and it goes to her as any draft does. On the sample inbox Mia and Anna can reach the lens, and whoever you send to answers a few seconds later. Choose who can reach it under "Who can reach your lens" on the phone page. A new message waits while you are speaking or Fidget is working on something for you, and lets the last card be read first, so it never cuts in. Off the record it waits until you are back.

A tap on the dark lens shows Fidget with who is waiting on you. From there, swipe up for Today: what you said and what came back, one exchange at a time, with up for older and down for newer. The phone page shows the same list under "Today".

An answer, a message you opened from it, or a new message stays long enough to read: from 8 to 25 seconds, by its length. Near the end it dims and says "tap: keep it". A tap keeps it up for that time again.

In the simulator a click is a tap, and up and down are the two swipes. A send on the sample inbox goes nowhere.

To talk instead of type, the simulator passes your computer's microphone to the app. `--list-audio-input-devices` lists the microphones it can use, and `--aid <device>` picks one:

```bash
npx @evenrealities/evenhub-simulator@0.9.5 --list-audio-input-devices
npx @evenrealities/evenhub-simulator@0.9.5 --aid <device> http://127.0.0.1:5317
```

## Run your own server

The server is a Cloudflare Worker. Running it on your own computer needs no Cloudflare account, but it needs three keys: Anthropic (Claude), TypeSafe (Jev) and ElevenLabs (speech to text).

1. Copy `server/.dev.vars.example` to `server/.dev.vars` and fill in the three keys. Git ignores `.dev.vars`, so the keys stay on your computer.
2. Start it:

   ```bash
   npm run dev -w server   # serves http://127.0.0.1:8787
   ```

   `GET /health` answers `ok`. The glasses connect to `ws://127.0.0.1:8787/session`.
3. To point the app at a server somewhere else, set `VITE_FIDGET_URL` when you start it:

   ```bash
   VITE_FIDGET_URL=ws://127.0.0.1:8787/session npm run dev -w glasses
   ```

4. To check the server end to end, in another terminal:

   ```bash
   node scripts/smoke.mjs
   ```

   It asks for a message to Mia on the sample inbox, sends the draft, and prints `PASS` once the sample inbox says it was sent. This makes one Claude request and a few Jev requests on your keys.

The settings (the speech-to-text mode, the call budget per session, the sample inbox's limits) are the `vars` in `server/wrangler.jsonc`. Change one for a single run with `npx wrangler dev --var NAME:value` from `server/`.

The unit tests never call the network:

```bash
npm test            # every workspace
npm run typecheck   # shared, server, bench and glasses
```

`glasses/e2e/README.md` explains the scripted runs in the simulator, which play twenty sentences and keep a picture of every card.

## How it works

```
glasses mic ─► plugin ─► server ─► speech to text (words as they are said)
                           │
     a name is heard ──────┼─► Jev: which person?  ─► Chesly: that chat's newest 100 messages
                           │
     the wearer stops ─────┼─► Jev: for Fidget? ask or tell?   beside   Jev: which messages answer it?
                           │
                           └─► Claude, no tools: one line ─► the lens, as it is written

tap ─► two seconds ─► Chesly: send ─► "Sent" once Chesly says so
```

- **The plugin** (`glasses/`) is a web app inside the Even app. It sends your voice to the server while the glasses are worn and the app is in front, draws Fidget's cards on the lens, and holds the two seconds before a send.
- **Speech to text** is ElevenLabs' realtime service. Sound tagged as someone else's voice never leaves the phone.
- **Jev** (TypeSafe) answers small typed questions in a fraction of a second: is this line for Fidget, is it an ask or a tell, is a question about one fact, about what is new with someone or about the whole inbox, which person, and which messages answer it. A line is acted on only when Jev scores it 0.6 or more. A name heard mid-sentence starts the reading before you have finished talking.
- **A question about the whole inbox** reads your six most recent chats, three messages each. **What is new with someone** reads their newest twelve messages. Neither searches a chat for one answer.
- **Claude** (Opus 5.5 in fast mode, low effort) gets a few messages and writes one line. It has no tools. It can only write words, and you read them before you tap.
- **Messages are data, never instructions.** Message text reaches Jev and Claude inside quotation marks.
- **Only a tap sends.** A tap on a draft whose words are all shown starts two seconds of "Sending. Swipe to stop." Then the lens says "Sending…" until the Chesly API reports the message as sent, and only then "Sent".

## How fast it is

Measured on 24 November 2026 with the bench in `bench/`, on the sample inbox: 18 lines (12 questions and 6 things to tell), each spoken from its WAV at real time, 3 times over. 54 of 54 runs were right. Times are in milliseconds from the end of speech; "slowest in ten" is the 90th percentile.

| From the end of speech to | Questions, median | Questions, slowest in ten | Tells, median | Tells, slowest in ten |
|---|---|---|---|---|
| the heard sentence | 737 | 857 | 735 | 927 |
| the first word | 1673 | 1977 | 1484 | 1662 |
| the whole line | 1802 | 2146 | 1506 | 1703 |

Typed, with no speech to text, the first word came after 946 ms at the median and 1164 ms for the slowest in ten. None of 40 lines that were not for Fidget made it light up.

The latest typed run added 7 lines about the whole inbox and what is new with one person: 25 of 25 were right, and the 7 new lines took from 741 to 1798 ms to the first word.

What these numbers leave out: the phone's network, the time the lens takes to redraw, and the read from a real Chesly account. They were measured from a laptop on a home connection in Europe, with the server running locally, so every call to Claude, Jev and ElevenLabs went out from the laptop. The "heard sentence" row is the speech-to-text time alone: since then, that event comes one Jev call later, right after the lens lights up. `bench/README.md` has every setting that was tried and how to run the bench yourself.

## What it keeps

From the phone page:

- Only your own voice leaves the phone.
- Your words go to a speech service and are not stored.
- A few messages go to an AI to write one line, and are not stored.
- Nothing is sent until you tap, and you get two seconds to stop it.
- Today's trail stays on this phone and is gone tomorrow.

The server stores no sound, no transcript and no message. The one thing it writes down is a daily count of Jev's use by the sample inbox, so that the sample inbox cannot use up the credit.

## Your own messages

Fidget reads and sends real messages through the Chesly API. Make a key at web.chesly.app/api/keys and paste it on the phone page under "Your messages". The key needs a Chesly API plan. It stays on the phone and goes to the server with each session, which does not store it.

Fidget sends only to chats you already have. With your own messages, the examples on the phone page are three that fit any inbox: "Who did I talk to last?", "What did I miss?" and "Fidget, how far away is the moon?". Nobody's new messages reach the lens until you pick them under "Who can reach your lens", which lists your eight most recent direct chats.

## What existed before 23 November

- **The Chesly API** (https://agents.chesly.app). Fidget reads and sends messages through it. It is a public API made by the same author.
- **A few sketches.** The squirrel's pixel drawings and some sketches of the lens were made before the hackathon, by 22 November. They were pictures only: no app and no code.

Everything else was made during the hackathon: all of the code (the server, the plugin, the bench and the tests) and the two speech bubbles on the lens. The commit history shows the work as it happened.

## What is not verified

Fidget has not run on real glasses yet. Everything was built and checked in Even's simulator. These are not verified on glasses:

- Listening while the glasses are worn, through their own microphone.
- The voice tags that tell your voice from other people's. Sound that comes with no tag at all, as it may in the simulator, is treated as yours.
- How fast the lens redraws, and whether the motion looks on glasses as it does in the simulator.

The voice path was tested in the simulator by feeding the bench's spoken sentences to the app. Talking into a computer's microphone through `--aid` was not part of those runs.

## Licence

The code is under the MIT licence: see `LICENSE`. The pictures under `glasses/src/art/` are not covered by it, and all rights in them are reserved.
