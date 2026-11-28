# Fidget in five minutes

Fidget is a squirrel in the corner of the G2 lens with no wake word. He follows the conversation you are in, lights the lens only when he can help, and one tap sends what he wrote. No keys, no sign-in and no glasses: the app talks to Fidget's hosted server and starts on an invented sample inbox (Mia, Anna, Sophia, Jonas, Leo and Sofia). In the browser a click on the lens is a tap, and the buttons under it swipe; in the simulator a click is a tap, and up and down are the two swipes.

## 0:00 Start

**In your browser:** https://fidget.chesly.app/app/ (no install; "Talk to him" turns on the microphone, and typing works without it). The site around it is at https://fidget.chesly.app.

**In Even's simulator**, the second way. You need Node 22.18 or later:

    npm install
    npm run dev -w glasses

and in a second terminal:

    npx @evenrealities/evenhub-simulator@0.9.5 http://127.0.0.1:5317

Either way, the lens opens beside the phone page. The first time, a tour of about a minute and a half plays; Skip leaves it, and "Show me around again" under Help on the phone page's Settings tab plays it later.

## 0:30 Read and write in one tap

The phone page opens on its Home tab: type each line under "Try it" and press "Say it".

1. `Tell Mia I'm ten minutes late.` Watch: a draft "To Mia", Telegram on the right, "Not sent yet." under it.
2. `Make it twenty minutes.` Watch: the same draft, written again.
3. `Go ahead.` Watch: two seconds of "Sending. Swipe to stop.", then "Sent". A click does the same, and a swipe in those two seconds stops it. The sample inbox sends nowhere.

## 1:30 A new message, answered out loud

About twenty seconds after the tour (or a Skip), Mia writes "I got us the table by the window." (it waits while a draft is up). Answer as you would across a table, with no name: `On my way, see you in ten!` Watch: your words become the draft to her, under her message. One click sends it.

## 2:30 He looks things up

- `Reply to Jonas.` Jonas asked whether Leo's game night is still on. Watch: the looking line, then the reply, with where it came from under it.
- `Where did Jonas say to meet?` Watch: the meeting place from Jonas's message. Click to see the message it came from, and click again to go back.
- `Do I need a jacket?` Watch: the weather where your connection is, from MET Norway.

## 3:30 No wake word

Click "Play a conversation" under "Try it": you and a friend talk on the live session. Watch: the friend's questions come back as quiet whispers, the small talk stays dark, and your "I'll send you the photos tonight." is caught as a promise and shown on the Today tab, under "Promises". For the whole scene (about a minute), open https://fidget.chesly.app/app/?script=voices, or in the simulator stop it (Ctrl+C) and open "http://127.0.0.1:5317/?script=voices": the friend's "Tell Mia I'm running late, would you?" lights nothing, since only your voice writes. `?script=arrives` plays a new message that comes with its reply ready, and [glasses/e2e/README.md](glasses/e2e/README.md#the-scripts) lists every script.

## 4:00 He remembers

Tap `When is Leo's birthday?` under "Try it": "14 December." comes at once, from a note he kept this week, with "you heard it" and when under it. On the sample inbox he starts with a few sample notes, listed on the phone page's Memory tab, under "What he remembers". `Tell Mia what I'm getting Leo.` writes her a draft from another: the board game.

To see a note made, type `Anna's new flat is on Mannerheimintie 12, I should bring her a plant.` A typed line is spoken to him, so the lens answers it first, as any remark. About twenty seconds later its notes stand on the Memory tab, under "What he remembers", and the tab shows a dot. Reload the page (a new session) and type `Where is Anna's new flat?`: the answer comes from that note. Forget it there and ask again: he no longer knows.

## 4:30 He knows who is talking

Open https://fidget.chesly.app/app/?script=knows (in the simulator, "http://127.0.0.1:5317/?script=knows"). It plays about a minute of recorded speech in three voices, on a memory of its own, with "Voices he knows" turned on; in the browser the words of each line stand under the lens as it plays, with whose voice it is. Monday at dinner a new voice says "Hi, I'm Leo.": the lens stays dark, and on the phone page's Memory tab, which the script opens, Leo appears under "Voices he knows" ("New voice: Leo", linked to Leo Salminen). On Wednesday the same voice, with no name said: "Don't forget, my birthday's the fourteenth of December." The lens stays dark; the note "Leo's birthday is on 14 December." appears under "What he remembers". On Friday you ask "When's Leo's birthday again?": "Monday, 14 December.", with "└ Leo said it on Wednesday at 19:20" under it. A browser and the simulator tag no voice, so with your own microphone every voice counts as yours: the script plays the others as other voices.

Another way, with your own voice: on the phone page's Settings tab, under "Your voice", click "Teach him my voice" and read the text it shows (with "Talk to him" on). From then on he learns your voice better each time you speak. Then let someone else say who they are and talk for a few seconds: in a browser every voice comes in as yours, yet theirs is clearly not, so after the talk pauses their name stands under "Voices he knows" on the Memory tab (or, with no name said, their line under "Who said it?"). Nothing they say can write or send for you. `?script=table` plays the same with recordings.

## 5:00 What to look for

- Safety: only your voice writes, changes, drops or sends. Only a click or your own words start the two seconds, and when he cannot tell whether you meant send or drop, the lens asks "Send it, or drop it?". Each rule, the code that holds it and the test that proves it: [docs/safety.md](docs/safety.md).
- Your voice, opt-in: on the phone page's Settings tab, under "Your voice", click "Teach him my voice" and read the text it shows (in the browser, with "Talk to him" on). It stands on the lens too, its words light up as you read, and "Got it. I know your voice." says he heard you to the end. The tour asks for the same once, on the lens, after you wake him; Skip passes it.
- Then have someone else say `Tell Mia I'm ten minutes late.`: the draft comes with "Was that you?" under it and cannot be sent until you click yes; a swipe or eight seconds drops it.
- Privacy: "What Fidget hears and keeps", under Privacy on the phone page's Settings tab. The server keeps no message, and no sound or transcript apart from the voices you let him learn (on until you turn them off: each kept as a print, numbers made from its sound, never the sound, and for three days the last lines of a voice he cannot name yet); it keeps his notes for you until you forget them.
- The numbers: [docs/measured.md](docs/measured.md). On the held-back half: 200 of 215 questions whispered, 264 of 264 answers right, 6 of 543 lines that should stay dark lit, and no send started by a line that must not send.
- The tests: `npm test` and `npm run typecheck` (no test calls the network).
- Your real messages: Fidget reads and sends through the [Chesly API](https://agents.chesly.app), hosted, on 17 networks and email; paste a Chesly key on the phone page's Settings tab.
- Known limits, said plainly:
  - Fidget has run only in Even's simulator and in a browser; our G2 is away for repair. Neither tags a voice, so there every voice counts as yours.
  - A quiz question on the television can still get whispered.
  - In a slow minute of the model, a spoken "Send it." can end in the lens asking instead; a click always sends.
