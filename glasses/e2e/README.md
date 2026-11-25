# A scripted run in the simulator

`run.mjs` plays the app's script mode in Even's simulator and keeps a picture of every card the lens showed. It has no dependencies.

## Run it

Start the server and the plugin, each in its own terminal, from the repository's root:

```
npm run dev -w server
VITE_FIDGET_URL=ws://127.0.0.1:8787/session npm run dev -w glasses
```

Then:

```
npm run e2e -w glasses -- --script incoming,shots,today,anything,twenty,voice,promises,reply,voices
```

`--simulator <path>` names the simulator to start; without it, `evenhub-simulator` is taken from the PATH. `npx` does not put it there, so install it once first:

```
npm install -g @evenrealities/evenhub-simulator@0.9.5
```

One simulator window opens for the length of the run and closes at the end.

`--film` also films the lens, to judge the motion frame by frame (see below).

`--lane` opens the app with `?lane=1`: every write to the lens then takes as long as it takes on real glasses (a text 80 ms, a picture 112 ms and 0.06 ms a byte, a page 165 ms with its blank flash), one at a time, and the app logs each write. The run keeps that log in `out/lane.txt`, beside the card and script lines, each with the page's time. The simulator's own timers can fire late, so the gaps between writes in the log are a little longer than on glasses; the `took` of each write is the glasses' time.

`--gallery` plays the gallery of cards in place of a script: the app opens with `?gallery=1`, puts a set of cards on the lens one after another with no server, no phone page and no microphone, and the run needs only the plugin. `--plugin-port <port>` and `--automation-port <port>` move the plugin's address (5317 without it) and the simulator's automation port (9941 without it), and `--server-port <port>` the server whose health is checked (8787 without it), so a run can go on beside another simulator:

```
npx vite --host 127.0.0.1 --port 5318 --strictPort   # in glasses/
node glasses/e2e/run.mjs --gallery --plugin-port 5318 --automation-port 9943
```

## What it does

1. Checks that the server answers on `http://127.0.0.1:8787/health` (or `--server-port`; not for the gallery) and the plugin on `http://127.0.0.1:5317/`, and that nothing already holds port 9941.
2. Starts the simulator from `glasses/e2e/out/` with `--no-glow --automation-port 9941 http://127.0.0.1:5317/?script=<names>` (or `?gallery=1`).
3. Every 500 ms it sends a click (script mode ignores clicks from the glasses; they keep a hidden window's timers running) and reads the page's console.
4. 1.2 s after each new card it saves the lens as `out/<script>-<n>-<card>.png`, and again at 3.5 s as `out/<script>-<n>-<card>-later.png` when no other card has come by then, so the hint of a card that stays is seen too. Cards outside a script are saved as `between-<n>-<card>.png`. The splash is written before any card, so it is seen only on the film. A dark lens is not saved.
5. Once the console says `fidget:scripts over`, or after 10 minutes, it stops the simulator, writes `out/index.html` (the pictures in order on a black ground), `out/console.json` and `out/simulator.log`, and prints the cards in order.

With `--film` it also asks for the lens as often as the simulator answers, aiming at one picture every 100 ms, for the whole run. Each picture is saved as `out/film/<script>-<ms>.png`, where `<ms>` is the time since that script began (by the page's own clock, padded to six digits so the files sort in order; pictures before the first script are `between-<ms>.png`). A picture's time is the middle of its request. `out/film.json` lists every picture with its time and how long the simulator took to give it, and every `fidget:card` and `fidget:script` line with its time. It also saves the phone page once, 4 seconds in, as `out/phone.png`.

It exits 1 when a script failed or never ended, when a script's cards do not include its `until` cards in order, or when a `sent` card appeared in `twenty`, `voice`, `today`, `anything`, `voices` or `promises`, or when a waiting draft in `reply` did not show the message it answers (its card line has no `answering`).

## The console lines it reads

| Line | Logged by |
|---|---|
| `fidget:card <kind>`, `fidget:card <draft, home or whisper> <state>`, `fidget:card today <i>` or `fidget:card <kind> leaving`, with `answering` after it when the card shows the message a draft answers, and `suggested` after a draft Fidget proposed | the app, on every change of card |
| `fidget:script start <name> <until cards, comma separated>` | the app, as a script begins |
| `fidget:script heard <name> <step> <self or other>` | the app, as a script says a line as heard in a voice (never its words), so what follows it can be timed |
| `fidget:script done <name>` | the app, when every step of the script came |
| `fidget:script failed <name> <step>` | the app; steps count from 1, and 0 means the script never began (an unknown name, or no server ready within 30 seconds) |
| `fidget:scripts over` | the app, after the last script |
| `fidget:tour <step>` | the app, as the tour reaches a step: `P0` to `P5` on the phone, `G1` to `G14` on the lens, `off` once it is over; 1.2 s later the run saves the phone page as `out/phone-<n>-<step>.png` |
| `fidget:lane <n> <kind> <box> <bytes>B wait <ms>ms took <ms>ms at <ms>ms` | the app with `?lane=1`, after each write: `kind` is `text`, `picture` or `page`; `wait` is how long it stood since it fell due |
| `fidget:lane drop <fidget, meter or bars>` | a frame that was due and never sent, because words or another write went first |
| `fidget:lane repeat <box>` and `fidget:lane held-redraw` | a write equal to what the glass shows, and a page under a held finger: neither must ever appear, and the run prints them when they do |
| `fidget:lane tally text <n> picture <n> page <n> drop <n> busy <ms> span <ms>` | when the lens goes dark: what the card that was up cost |

## The scripts

They are in `glasses/src/script.ts`. `tour`, `tour-phone` and `tour-idle` play the onboarding from its first phone screen to the dark lens, each alone in a run: `tour` presses the phone's buttons through the phone part and then does every glasses step as a wearer would, by gesture and typed line (the last line overheard in the wearer's voice, so it is whispered); `tour-phone` does all of it with the phone's buttons; `tour-idle` starts the glasses part from the phone and then does nothing, so each step's help carries it to the end. A `step` waits for the tour to reach a step and fails after 30 seconds, and a `phone` step presses a button of the tour's phone screens. Their two sends go to the sample inbox, as the tour's always do. `shots` is the sample inbox's shot list, and its one tap sends a message to the sample inbox. `twenty` says every line of `bench/lines.ts`, then "Scratch that." after a draft and "Off the record.", and never taps. `voice` plays one tell and one ask from `bench/fixtures` to the app as the wearer's voice, and never taps. `incoming` lets Mia's messages reach the lens, waits for her new one, answers it with a typed line and sends it, sees her answer come, then lets nobody reach the lens again; her message comes 20 seconds after the session is ready, so `incoming` must be the first script of a run. `today` taps the dark lens, waits for who is waiting, walks today's trail up two and back down to the home card, and closes it; it needs three exchanges in the trail, so it comes after scripts that leave them. `anything` holds while it plays a question about the world, asks Fidget by name spoken and then typed, and wakes him with his name alone; it never taps. `voices` plays a scene of two voices, the wearer and a friend, with typed lines sent as heard in their voice (`say` with `heard: true` and `who`): the wearer asks the friend something Fidget knows and a whisper comes; the friend asks one and it comes; the friend asks where Jonas said to meet and the whisper comes from his message; the friend says "Tell Mia I'm running late" and the lens stays dark; small talk stays dark; a tap keeps a whisper as an answer; and a swipe hushes him, last, since he then stays quiet for five minutes. A `dark` step fails the script when anything lights the lens within its time. `voices` goes last in a run: its last swipe hushes him for five minutes, and a promise heard while he is hushed is kept with no card. `promises` plays a scene of promises with typed lines in both voices, heard for real by the server: the wearer promises a friend something in an hour, a line that only sounds like a promise stays dark, the wearer tells of what Leo promised, and a swipe forgets one. Then the clock moves on (a `later` step, played on a dark lens): one promise falls due and a tap ticks it off, Leo's falls due and a tap nudges him, up to the draft, which a swipe drops. The wearer promises Mia the photos in an hour, Leo promises to pay the wearer back later today, a swipe forgets a line that was no promise, then an hour on the photos fall due and a tap ticks them off, and three hours more Leo's falls due and a tap nudges him: the draft to him comes, and a swipe drops it. Nothing is sent. Its `nudge` reaches the server too, so once the server answers it, two drafts may come. `reply` plays replies in context with typed lines in both voices, heard for real on the sample inbox: a friend asks if the wearer is still coming, and the wearer says they are stuck in traffic, twenty minutes at least (both stay dark); "Reply to Mia." brings Fidget's suggestion with her "Are you on your way?" above it; "Add that she should order for me." changes it; "Send it." sends it with no tap, on the sample inbox, so `reply` is not one of the scripts that may never send; then "Tell Anna six works." shows her "Are we still on for 6 tonight?" above the draft, and "Drop it." drops it. It needs the server of the build "Fidget in context" (the `replying`, `sendit` and `answers` it sends). While a script plays, the whole conversation is heard, whatever the wearer chose. While a script plays, the app uses the sample inbox whatever key is saved, starts with nobody picked, and reads and stores none of the wearer's picks or trail. Before each script the app waits for the splash to end and the lens to go dark (or to show the tour's own card), puts the wearer back on the record if needed, and waits 2 more seconds. `gallery` is played only with `--gallery`: an answer, its message view with a thread of four, a message view with only the wearer's own message, a long message that is cut, a message view that is leaving, and the catch for a question about the whole inbox; then new messages that come to the lens (short, long and cut, long with its gist, and leaving), an answer about the whole inbox typed while it is written and then done, answers that are not about one chat (short, long, one that needs something live, and leaving), the home card a tap on a dark lens shows (its bars, nobody waiting, three people waiting, and leaving), and today's trail from the newest to the oldest (one with a long thing said), and empty; then the shared page (a hold, a tell from its catch to sent, a long question and a long draft, a send that may not have gone, a scratched draft, not found, an error and off the record); then a hold over a new message that answers it, a question about the world with its answer and the home card after it, the right label on every other network, not sent for certain with its pulse, can't write that, a draft that waited too long, a long message with its gist leaving, and the home card with nothing coming in hold to talk only and off the record; then a send stopped in its window over its draft already shown, a thread of four around a long message, four short ones that all fit, and can't write that straight from its catch; then a whisper typed as its words come, whole, and kept with a tap, and one about a message whose question is cut to its line, hushed with a swipe; then a promise heard, typed, whole with when it comes back and forgotten, one with no time, one an hour away, the longest he writes and one he was asked to remember; and a promise that is due under every title (the wearer's, ticked off; a friend's in a message, with a nudge, leaving; the wearer's in a message to nobody named, put off; one owed by nobody named; one to remember); and last, a draft that answers a message: "Reply to Mia." caught, her message coming above it, his suggestion typed and waiting, the wearer's change of it, its window, sending and sent, then a long message of Sophia's on two lines over a short reply and on one line over a reply as long as the lens takes, and a reply dropped. Its holds and menu changes reach only the lens.
