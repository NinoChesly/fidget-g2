# Trying Fidget

The whole guide: the sample inbox, the scripts, talking instead of typing, your own messages and your own server. The short version is in the [README](../README.md); the site is at https://fidget.chesly.app.

## In your browser

https://fidget.chesly.app/app/ is the same app as on the glasses, in a plain browser, on the same hosted server and the same invented sample inbox. There is nothing to install and nothing to sign in to. The lens is drawn on the page, with the phone page beside it (under it on a phone), and the first time the same tour plays. The phone page is an app of four tabs, with the bar at its foot: Home (Fidget, off the record, "Try it", the newest exchange and the next promise), Today (today's trail, then the promises), Memory (what he remembers and the voices he knows) and Settings (your name, your messages, who can reach your lens, listening, your voice, what he hears and keeps, and the tour again). A dot on a tab says something new came there.

- A click on the lens is a tap. The buttons under it tap, swipe up, swipe down, and hold to talk for as long as you press it.
- On the keyboard, space or enter taps, and the up and down arrows swipe, except while you are typing in a field.
- Type a line under "Try it", on the phone page's Home tab, and press "Say it". Every example under [The sample inbox](#the-sample-inbox) works here as in the simulator.
- "Talk to him" asks for the browser's microphone, and he listens until you click it again ("Stop listening"). Nothing is heard before that click, and typing works without it. While the page is hidden behind another tab, he does not listen.
- What the app keeps on the phone stays in the browser's own storage.
- A scene plays by itself with `?script=` and its name, as in the simulator: https://fidget.chesly.app/app/?script=arrives. Scripts that speak recordings (`voice`, `anything`, `knows`, `table` and `teach`) play here too.
- `?tab=` and a tab's name (`home`, `today`, `memory` or `settings`) opens the phone page on that tab: https://fidget.chesly.app/app/?tab=memory.

## In Even's simulator

The second way. You need Node 22.18 or later, and no keys: the app talks to Fidget's hosted server, `wss://fidget-g2.fidget-server.workers.dev/session`, and starts on an invented sample inbox, so there is nothing to sign in to.

In a first terminal, from the repository's root:

```bash
npm install
npm run dev -w glasses
```

It keeps running there. In a second terminal:

```bash
npx @evenrealities/evenhub-simulator@0.9.5 http://127.0.0.1:5317
```

The simulator shows the lens, and the phone page beside it. The first time, Fidget shows you around: about a minute and a half, first on the phone, then on the lens, with a button on the phone for every step, so no microphone is needed. Right after you wake him he asks you to read a short text out loud so he knows your voice, on the lens and the phone, its words lighting up as you read; Skip passes it, and so does waiting. Skip leaves it, and "Show me around again", under Help on the phone page's Settings tab, plays it again.

## The sample inbox

The same in the browser and in the simulator. The sample inbox has Mia, Anna, Sophia, Jonas, Leo and Sofia (the phone page's Settings tab lists them under "Your messages"). Type a sentence in "Try it" and press "Say it", or tap one of the examples under it. A typed line is spoken to Fidget, so he always answers it in the full card. Some to start with:

- `Tell Mia I'm ten minutes late.` Then tap to send it, or swipe to drop it.
- `Reply to Mia.` He reads her chat and the talk he has followed, and suggests the reply, with the messages it answers above it. When neither gives the answer, he does not guess: her message comes up, and what you say next becomes the draft to her.
- `Reply to Jonas.` Jonas asks whether Leo's game night is still on. Fidget looks in Leo's chat on Discord and suggests the answer, with where it came from under it.
- `When is Leo's birthday?` He answers "Monday, 14 December." from a note he kept this week, with who said it and when under it, as in "└ Leo said it on Thursday at 19:20" (the day is the one two days before you opened the demo): on the sample inbox he starts with a few sample notes, listed on the phone page's Memory tab, under "What he remembers". `What do I know about Leo?` gives what he has on Leo in brief, and `Tell Mia what I'm getting Leo.` writes her the board game from another note.
- `Tell Mia when Sophia's train gets in.` He looks in Sophia's messages for the time.
- `Make it twenty minutes.` With a draft up, a change said out loud writes it again for the same person. Then tell him to send it in any words (`Go ahead.`, `Yep, off it goes.`), with the same two seconds to stop it as a tap, or take it back in any words (`Nah, leave it.`).
- `Send it to Anna instead.` With a draft up, he writes the same words to Anna as a new draft for a tap. Nothing is sent by it.
- `What did Sophia say about the venue?` Then tap to see the message the answer came from, as a small chat with the messages around it, and tap again to go back.
- `Tell her I'll be there at seven.` With Sophia's answer still on the lens, "her" means Sophia.
- `Where did Jonas say to meet?`
- `Who did I talk to last?`, `What's in my inbox?`, `Who wrote to me today?` or `What did I miss?` These name nobody, so Fidget reads your most recent chats.
- `What's new with Sophia?` or `Catch me up on Anna.` Fidget reads that person's newest messages and says what is new. Asked about someone the inbox does not have (`What's new with Kim?`), he says so: "No Kim in your chats."
- `Ask Leo if he wants to come Saturday.` Fidget writes Leo the question.
- `Scratch that.` drops what is on the lens. `Off the record.` stops the listening, and a tap starts it again.
- `Fidget` or `Hey Fidget`, and nothing else, does what a tap on the dark lens does: it says who is waiting on you and what they want, or that nobody is.
- `How far away is the moon?` No name needed: he follows the conversation you are in, and when anyone in it asks something he knows, the answer comes up quietly on the lens. A tap keeps it, and a swipe keeps him quiet for five minutes. A friend across the table asking "Where did Jonas say to meet?" gets a whisper from Jonas's message too.

From 17:00 on your clock the sample's plans are tomorrow's: Anna then asks "Are we still on for 6 tomorrow?", and Jonas says to meet tomorrow at 17:40.

To see a whisper without a second person, tap "Play a conversation" under "Try it": five lines of you and a friend play on the live session, and the friend's questions come back as whispers. Your last line is a promise: it is shown on the lens and on the Today tab, under "Promises", but kept nowhere, since it is only a demonstration. To see the whole conversation, play the scene of two voices: the wearer and a friend talk, Fidget whispers what he can answer (the friend's questions too, and one from Jonas's messages), stays dark through the rest, and does nothing when the friend asks him to tell Mia something. Stop the simulator in the second terminal (Ctrl+C), then:

```bash
npx @evenrealities/evenhub-simulator@0.9.5 "http://127.0.0.1:5317/?script=voices"
```

In the browser, open https://fidget.chesly.app/app/?script=voices instead. It plays by itself for about a minute, tapping and swiping for itself: your clicks do nothing while it plays. Outside a script, a tap keeps a whisper as a card, and a swipe on a whisper keeps him quiet for five minutes.

`?script=reply`, opened the same way in either, plays replies in context by itself: a friend asks if you are still coming, you say you are stuck in traffic, and `Reply to Mia.` brings a suggestion with her "Are you on your way?" above it. `Add that she should order for me.` changes it and `Send it.` sends it, on the sample inbox. Then `Tell Anna six works.` shows her "Are we still on for 6 tonight?" above the draft, and `Drop it.` drops it. Last, `Tell Mia when Sophia's train gets in.` looks in Sophia's messages, and the draft says where its time came from.

`?script=arrives` plays new messages that come with their reply ready: you tell a friend you are stuck in traffic, Mia writes, and the reply is under her message; a tap sends it. Then Leo asks on Discord where you are meeting Jonas, and his reply is ready too, looked up in Jonas's Telegram. Open it as the first script, since its messages come by the clock.

`?script=away` plays drafts put aside: `Tell Anna I'm at the pharmacy.` waits, `Ask Mia if she can feed the cat tonight.` takes its place, and a tap sends Mia's. Anna's then comes back as it was, for the rest of its minute, and a tap sends it too. Then a draft to Leo waits most of its minute while a question is answered: with too little of the minute left to come back, the lens says once "Not sent to Leo.", and it is never sent.

Promises come the same way, with no button and no name. Say `I'll send you the photos tonight.`, typed under "Try it" or out loud with the glasses on, and a card shows the promise as Fidget wrote it down and when it comes back; a swipe says it was no promise. A friend's promise to you is kept as owed to you. When a promise is due it comes back to the lens: a tap says it is done and a swipe puts it off, and for one owed to you a tap writes that person a nudge, an ordinary draft that goes only when you tap it again or tell him to send it. A promise in a message you send through him, or in a new message from someone who can reach your lens, is kept too: on the sample inbox, Anna's answer to a message of yours holds one. The open promises are on the phone page under "Promises", where a tick says one is done. Asking about them ("What did I promise Leo?", "Who owes me?") needs his name, a hold or typing. `?script=promises`, opened in the simulator as above, plays a scene of promises by itself.

New messages come to you. About twenty seconds after the tour (or a Skip), Mia writes that she got the table by the window, and her message lights the lens with "say your answer". Just answer her, as you would across a table ("On my way, see you in ten!"), with no name and no "tell her": while her message is on the lens, a line of yours that answers it becomes a draft to her, and a remark to a friend about something else stays dark. Everyone can reach the lens until you choose otherwise, and on the sample inbox whoever you send to answers a few seconds later. Narrow it to the people you pick under "Who can reach your lens" on the phone page. A new message waits while you are speaking or Fidget is working on something for you, and lets the last card be read first, so it never cuts in. Off the record it waits until you are back.

A tap on the dark lens shows Fidget with who is waiting on you. From there, swipe up for Today: what you said and what came back, one exchange at a time, with up for older and down for newer. The phone page shows the same list on its Today tab, above the promises, and its Home tab shows the newest under "Latest".

An answer, a message you opened from it, or a new message stays long enough to read: from 8 to 25 seconds, by its length. An answer with no message to open says "tap: keep it" as soon as it is whole, and the others near the end, where each dims. A tap keeps it up for that time again. A whisper stays from 6 to 14 seconds and goes without dimming.

In the simulator a click is a tap, and up and down are the two swipes; in the browser, see [In your browser](#in-your-browser). A send on the sample inbox goes nowhere.

Every script, and what each plays, is in [`glasses/e2e/README.md`](../glasses/e2e/README.md#the-scripts): `tour`, `tour-phone` and `tour-idle` (the tour), `shots`, `twenty`, `voice`, `incoming`, `today`, `anything`, `voices`, `promises`, `reply`, `arrives`, `away`, `remembers`, `knows`, `table`, `teach` and `gallery`.

To talk instead of type, the simulator passes your computer's microphone to the app. Said aloud while he listens all the time, a question he can answer comes back as a whisper, and a line about your messages as the full card. `--list-audio-input-devices` lists the microphones it can use, and `--aid <device>` picks one:

```bash
npx @evenrealities/evenhub-simulator@0.9.5 --list-audio-input-devices
npx @evenrealities/evenhub-simulator@0.9.5 --aid <device> http://127.0.0.1:5317
```

The simulator tags no voice as someone else's, so there every voice counts as yours.

## Your own messages

Fidget reads and sends real messages through the Chesly API. Make a key at web.chesly.app/api/keys and paste it at the end of the tour, where Fidget asks for it, or on the phone page's Settings tab, under "Your messages". With a key in, the sample's examples, today's trail from the sample inbox and the sample notes are gone: the notes of your own inbox are a memory of their own. The key needs a Chesly API plan. It stays on the phone and goes to the server with each session, which does not store it.

Fidget sends only to chats you already have. With your own messages, the examples under "Try it" are three that fit any inbox: "Who did I talk to last?", "What did I miss?" and "How far away is the moon?". A new message in any direct chat reaches the lens until you narrow it under "Who can reach your lens", on the Settings tab, which lists your eight most recent direct chats.

## Run your own server

This is the second way, for changing the server. It is a Cloudflare Worker. Running it on your own computer needs three keys: Anthropic, TypeSafe (Jev) and ElevenLabs (speech to text). His notes need a Cloudflare account besides: the models that write and find them run on Workers AI, which has no local stand-in, so under `wrangler dev` those calls go to Cloudflare's network (the `AI` binding in `server/wrangler.jsonc` is marked `"remote": true`).

1. Copy `server/.dev.vars.example` to `server/.dev.vars` and fill in the three keys. Git ignores `.dev.vars`, so the keys stay on your computer.
2. Start it, in a terminal of its own:

   ```bash
   npm run dev -w server   # serves http://127.0.0.1:8787
   ```

   `GET /health` answers `ok`; a server deployed with `npm run deploy -w server` adds the commit it was deployed from. The glasses connect to `ws://127.0.0.1:8787/session`. The same server serves the app in a browser at http://127.0.0.1:8787/app/ (see below).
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

### Voices he knows on your own server

A dev server runs no container, so it needs no Docker: every voice is someone, and nothing else changes. To hear voices by print, give it an embedder, one of two ways:

- **The container, as deployed.** With Docker running, from `server/`: `npx wrangler dev --enable-containers`. Wrangler builds `server/embedder/Dockerfile` the first time (it fetches the model, about 27 MB, and the packages) and starts a container on the first line in another voice.
- **A plain local process, no Docker.** In a Python venv: `pip install sherpa-onnx==2.0.3 numpy==2.3.5`, fetch `3dspeaker_speech_eres2net_sv_en_voxceleb_16k.onnx` from sherpa-onnx's release `speaker-recongition-models`, and run `MODEL=<that file> PORT=8793 python server/embedder/server.py`. Then start the server with `npx wrangler dev --var EMBED_URL:http://127.0.0.1:8793` from `server/`. The voices bench uses the same: `npm run voices -w bench -- --embed http://127.0.0.1:8793`.

### The app in a browser

The server's Worker also serves static files: the app in a plain browser at `/app/`, and the site at `/` once it has been built. `/session` and `/health` always reach the Worker itself, and a path with no file is a 404: the site's own page for it to a browser, plain words to anything else. `npm run assets -w server` builds the app for the browser (`npm run build:web -w @fidget/glasses`, into `glasses/dist-web/`) and the site when there is one, and assembles both in `server/assets/`, which git ignores; `npm run dev -w server` and `npm run deploy -w server` run it first.

What the page does, `?script=` included, is in [In your browser](#in-your-browser). `?gallery=` works as in the simulator, and `?say=` puts a line in the "Try it" field, ready to send. To serve the app alone with your own server, start `npm run dev:web -w @fidget/glasses` with `VITE_FIDGET_URL=ws://127.0.0.1:8787/session`.

The settings (the speech-to-text mode, the call budget per session, the sample inbox's limits) are the `vars` in `server/wrangler.jsonc`. Change one for a single run with `npx wrangler dev --var NAME:value` from `server/`.

- A test server takes two more vars, given at start and never set in `server/wrangler.jsonc`: `npx wrangler dev --var USAGE:1 --var WRITER_SPEED:standard --persist-to <a folder of its own>` from `server/`.
- `USAGE:1` keeps what the models were used for since that state folder was made, and `GET /usage` answers it as JSON: Jev's calls and tokens, and the writer's requests and tokens (input, output, cache read, cache write), fast mode and standard speed apart. Without it that path is a plain 404.
- `WRITER_SPEED:standard` sends every writer request at standard speed. Without it the first request of a write goes in fast mode, and only a second one at standard speed.

The package for the glasses (`glasses/app.json`) may reach only the hosted server. Your own server is for the simulator. `npm run pack -w glasses` builds the app and packs it as `fidget.ehpk` at the repository's root, for real glasses; it fetches Even's packer the first time.

The unit tests never call the network:

```bash
npm test            # every workspace
npm run typecheck   # shared, server, bench, glasses and site
```

Every command, by workspace:

| Command | What it does |
|---|---|
| `npm run dev -w glasses` | the app for the simulator, on 5317 |
| `npm run dev:web -w @fidget/glasses` | the app for a browser alone, on 5341, with the recordings scripts speak |
| `npm run build -w glasses`, `npm run build:web -w @fidget/glasses` | the app for the glasses (`glasses/dist/`) and for a browser (`glasses/dist-web/`) |
| `npm run pack -w glasses` | `fidget.ehpk` for real glasses |
| `npm run e2e -w glasses` | a scripted run in the simulator ([`glasses/e2e/README.md`](../glasses/e2e/README.md)) |
| `npm run dev -w server` | the server on 8787, with the site at `/` and the app at `/app/` |
| `npm run assets -w server` | builds the app for a browser and the site, into `server/assets/` |
| `npm run deploy -w server` | the same, then deploys the Worker |
| `npm run dev -w site`, `npm run build -w site`, `npm run preview -w site` | the site alone on 5342, built into `site/dist/`, and the built site |
| `npm run media -w site` | fills `site/media/` (git ignores it) from the folder `FIDGET_MEDIA` names: the film, its poster and the glasses pictures |
| `npm run og -w site` | the social picture, from the built site's first screen |
| `npm run bench -w bench`, `npm run fixtures -w bench`, `npm run voices -w bench` | the bench, its recorded lines, and the bench of voices he knows ([`bench/README.md`](../bench/README.md)) |
| `node scripts/smoke.mjs` | one message to Mia, end to end, on a server |
| `node scripts/lens-art.mjs` | the lens pictures drawn by code, into `glasses/src/art/` |

[`glasses/e2e/README.md`](../glasses/e2e/README.md) explains the scripted runs in the simulator, which keep a picture of every card.
