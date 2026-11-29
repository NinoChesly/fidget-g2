# Fidget in six minutes

Fidget is a squirrel in the corner of the G2 lens with no wake word. He follows the conversation you are in, lights the lens only when he can help, and a tap or your word sends what he wrote. No keys, no sign-in and no glasses: the app talks to Fidget's hosted server and starts on an invented sample inbox (Mia, Anna, Sophia, Jonas, Leo and Sofia). In the browser a click on the lens is a tap, and the buttons under it swipe; in the simulator a click is a tap, and up and down are the two swipes.

## 0:00 Start

**In your browser:** https://fidget.chesly.app/app/ (no install; "Talk to him" turns on the microphone, and typing works without it). The site around it is at https://fidget.chesly.app.

**In Even's simulator**, the second way. You need Node 22.18 or later:

    npm install
    npm run dev -w glasses

and in a second terminal:

    npx @evenrealities/evenhub-simulator@0.9.5 http://127.0.0.1:5317

**On real G2**, if you have a pair: the packed app is at https://fidget.chesly.app/fidget.ehpk, and Fidget is on Even Hub as a beta. A beta tester ran it on real G2 on 29 November and reported that it worked; ours are away for repair, so the two ways above are the ones we measured.

Either way, the lens opens beside the phone page. The first time, a tour of about a minute and a half plays: press Skip, since this path walks through what the tour shows. "Show me around again" under Help on the phone page's Settings tab plays it later.

## 0:30 A new message, answered out loud

About twenty seconds after the tour (or a Skip), Mia writes "I got us the table by the window." (it waits while a draft is up). It comes by itself: wait for it. Then answer as you would across a table, with no name: `On my way, see you in ten!` Say it out loud with "Talk to him" on, or type it: the phone page opens on its Home tab, where a line typed under "Try it" goes with "Say it". Watch: your words become the draft to her, under her message. One click sends it.

## 1:15 Read and write in one tap

On the sample inbox whoever you send to answers a few seconds later (Mia: "Okay, see you soon!"), and a swipe puts it away. Now type each line under "Try it" and press "Say it".

1. `Tell Mia I'm ten minutes late.` Watch: a draft "To Mia", Telegram on the right, "Not sent yet." under it.
2. `Make it twenty minutes.` Watch: the same draft, written again.
3. `Go ahead.` Watch: two seconds of "Sending. Swipe to stop.", then "Sent". A click does the same, and a swipe in those two seconds stops it. The sample inbox sends nowhere.

## 2:15 He looks things up

- `Reply to Jonas.` Jonas asked whether Leo's game night is still on. Watch: the looking line, then the reply, with where it came from under it.
- `Where did Jonas say to meet?` Watch: the meeting place from Jonas's message. Click to see the message it came from, and click again to go back.
- `Do I need a jacket?` Watch: the weather where your connection is, from MET Norway.

## 3:15 No wake word

Click "Play a conversation" under "Try it": you and a friend talk on the live session. Watch: the friend's questions come back as quiet whispers, the small talk stays dark, and your "I'll send you the photos tonight." is caught as a promise and shown on the Today tab, under "Promises".

## 4:00 He remembers

Tap `When is Leo's birthday?` under "Try it": "Monday, 14 December." comes at once, from a note he kept this week, with who said it and when under it, as in "└ Leo said it on Thursday at 19:20" (the day is the one two days before you opened the demo). On the sample inbox he starts with a few sample notes, listed on the phone page's Memory tab, under "What he remembers". `Tell Mia what I'm getting Leo.` writes her a draft from another: the board game.

## 4:30 He knows who is talking

Open https://fidget.chesly.app/app/?script=knows (in the simulator, "http://127.0.0.1:5317/?script=knows"). It plays about a minute of recorded speech in three voices, on a memory of its own; in the browser the words of each line stand under the lens as it plays, with whose voice it is. Watch for three things:

- Monday at dinner a new voice says "Hi, I'm Leo.": the lens stays dark, and on the phone page's Memory tab, which the script opens, Leo appears under "Voices he knows" ("New voice: Leo", linked to Leo Salminen).
- On Wednesday the same voice, with no name said: "Don't forget, my birthday's the fourteenth of December." The lens stays dark; the note "Leo's birthday is on 14 December." appears under "What he remembers".
- On Friday you ask "When's Leo's birthday again?": "Monday, 14 December.", with "└ Leo said it on Wednesday at 19:20" under it.

A browser and the simulator tag no voice, so with your own microphone every voice counts as yours: the script plays the others as other voices.

## 5:30 What to look for

- Safety: only your voice writes, changes, drops or sends. Only a click or your own words start the two seconds, and when he cannot tell whether you meant send or drop, the lens asks "Send it, or drop it?". Each rule, the code that holds it and the test that proves it: [docs/safety.md](docs/safety.md).
- Privacy: "What Fidget hears and keeps", under Privacy on the phone page's Settings tab. The server keeps no message, and no sound or transcript apart from the voices you let him learn (on until you turn them off: each kept as a print, numbers made from its sound, never the sound, and for three days the last lines of a voice he cannot name yet); it keeps his notes for you until you forget them.
- The numbers: [docs/measured.md](docs/measured.md). On the held-back half, played whole on 28 November: 218 of 227 questions whispered, 479 of 481 answers right, 17 of 713 lines that should stay dark lit, and no send started by a line that must not send (0 of 83). Before that run every such line of both halves was played ten times, and one started a send, once in 1,653 plays: the page says which, and what was changed for it. Played ten times again after that change, none did (0 of 1,660).
- The tests: `npm test` and `npm run typecheck` (no test calls the network).
- Your real messages: Fidget reads and sends through the [Chesly API](https://agents.chesly.app), hosted, on 17 networks and email; paste a Chesly key at the end of the tour, where Fidget asks for it, or on the phone page's Settings tab.
- Known limits, said plainly:
  - Fidget was measured in Even's simulator and in a browser (a beta tester has since run it on real G2; ours is away for repair). Neither tags a voice, so there every voice counts as yours.
  - A quiz question on the television or from the next table can still get whispered: on the held-back scenes their lines lit the lens 7 times of 61.
  - A question you talk on after without a pause can be caught a word early: one such line of the spoken bench was answered "not found" every time.
  - In a slow minute of the model, a spoken "Send it." can end in the lens asking instead; a click always sends.

## With five more minutes

- **The whole conversation of two voices** (about a minute). Open https://fidget.chesly.app/app/?script=voices, or in the simulator stop it (Ctrl+C) and open "http://127.0.0.1:5317/?script=voices": the friend's "Tell Mia I'm running late, would you?" lights nothing, since only your voice writes. `?script=arrives` plays a new message that comes with its reply ready, and [glasses/e2e/README.md](glasses/e2e/README.md#the-scripts) lists every script.
- **A note made.** Type `Anna's new flat is on Mannerheimintie 12, I should bring her a plant.` A typed line is spoken to him, so the lens answers it first, as any remark. About twenty seconds later its notes stand on the Memory tab, under "What he remembers", and the tab shows a dot. Reload the page (a new session) and type `Where is Anna's new flat?`: the answer comes from that note. Forget it there and ask again: he no longer knows.
- **Your voice, opt-in.** On the phone page's Settings tab, under "Your voice", click "Teach him my voice" and read the text it shows (in the browser, with "Talk to him" on). It stands on the lens too, its words light up as you read, and "Got it. I know your voice." says he heard you to the end. The tour asks for the same once, on the lens, after you wake him; Skip passes it. From then on he learns your voice better each time you speak.
  - Then have someone else say `Tell Mia I'm ten minutes late.`: the draft comes with "Was that you?" under it and cannot be sent until you click yes; a swipe or eight seconds drops it.
  - Or let someone else say who they are and talk for a few seconds: in a browser every voice comes in as yours, yet theirs is clearly not, so after the talk pauses their name stands under "Voices he knows" on the Memory tab (or, with no name said, their line under "Who said it?"). Nothing they say can write or send for you. `?script=table` plays the same with recordings.
