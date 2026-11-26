# How Fidget works

The short version is in the [README](../README.md).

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
                           └─► Claude, one read-only tool (a look in another chat): one line ─► the lens
                                 (a whisper, or the full card when it was said to him)

any line, either voice ─► Jev: can he answer it? same conversation? ─► Claude: a short answer or Skip ─► a whisper

a tap on the draft ───────────────────────────────────► two seconds ─► Chesly: send ─► "Sent" once Chesly says so
your words to send it ─► Jev screens, Claude decides ─► the same two seconds
```

- **The plugin** (`glasses/`) is a web app inside the Even app. It sends what the glasses hear to the server while they are worn and the app is in front, draws Fidget's cards on the lens, and holds the two seconds before a send.
- **Voices.** The glasses tag each stretch of sound as the wearer's or someone else's. The plugin sends them apart, and sends another voice more than 26 dB quieter than yours as silence: a voice from across the room is not in your conversation. With "The whole conversation" (the default), other voices go to speech to text too, so he can answer what he knows. With "Only my voice", sound tagged as someone else's never leaves the phone.
- **Speech to text** is ElevenLabs' realtime service, one stream for each voice, with the model `scribe_v2_realtime`. The newer `scribe_v3_live` was played beside it on 26 November and not taken: it hears the end of a line sooner, but the first word came later ([what was measured](measured.md)).
- **Jev** (TypeSafe) answers small typed questions in a fraction of a second. With the last six lines of the conversation and what is on the lens in front of it, it says whether a line is for Fidget, whether it asks or tells, whom it is about, whether it is a question about the world he can answer, whether it follows on from his last answer, and whether a line in another voice belongs to your conversation rather than a television or the next table. The rules about who spoke are decided in code, never handed to the model: a line in another voice can only be answered, or kept as a promise owed to you, and never writes, changes, drops or sends a message.
- **When he lights the lens.** A line said to him (held, typed, or with his name) is always answered in the full card. Only a line that says his name counts as said to him by name. While a new message is on the lens, a line of yours that answers it is a message to its writer. A line about your messages in your voice gets the full card too. A question he can answer, from you or from someone in your conversation, gets a whisper. Another voice counts only while you are in a conversation: you spoke in the last minute, or one of his answers is on the lens. A friend's question counts when it follows on from what you were talking about; one that starts a new subject is often left dark, which is what keeps most of a television and the next table out. A quiz question on the subject you just asked about can still be whispered ([what was measured](measured.md)). A follow-up that nobody asked him for is a whisper too. A whisper never cuts into a card of yours, and at most one starts every three seconds.
- **Claude** (Opus 5.5 in fast mode, low effort) gets the line with what it needs (the chat, the talk, what a search found) and writes one line. When that request has sent nothing after 0.9 s, or fails before it writes, the same request goes again at standard speed, and whichever writes first is kept. For a question about anything it also gets the lines said just before, so a question that points back ("What currency do they use there?") is answered for the place that was named. Its one tool is a read-only look in another of your chats, at most two per message, and what comes back is quoted as data. No tool sends, changes or drops anything, and nothing goes out until you tap or tell him to send it. For a whisper it answers only when it is sure and the answer cannot have changed, apart from a population (said as about its latest value) and the time, the place and the weather it was given; otherwise it says `Skip.` and nothing reaches the lens.
- **A reply he suggests.** For "Reply to Mia" with nothing said about what to say, Claude gets the chat as it stands (its messages of the last 14 days, at most 40, cut from the oldest past about 6,000 characters), the last 90 seconds of talk, the open promises with her, and a look in another chat when that is where the answer is. It writes the reply you would send from those and nothing else; when they do not give the answer, it suggests nothing and her message comes up for you to answer (with none waiting, he asks what to tell her). A message you tell him to write gets the same, and Claude names which of their messages each draft answers: the lens shows those above it. What a line points at ("tell her yes") is read from the same talk and chat.
- **What he knows of the here and now.** When a session opens, the Worker reads the rough place Cloudflare gives the connection (`request.cf`: a city, its region and country, never a street) and hands it to the session, which asks MET Norway's Locationforecast for the weather there: free for any use under CC BY 4.0 and with no key, so the app identifies itself by its name and public address, and the place goes to two decimals. It asks again every 30 minutes while the session lives, never before the forecast's own expiry. Jev is told the time, that place and the weather with every line and decides whether a line asks for them; Claude answers from them only, and never makes up a temperature or a place. When the weather could not be fetched he says he does not know it, or stays dark when nobody asked him.
- **A question about the whole inbox** reads your six most recent chats, three messages each. **What is new with someone** reads their newest twelve messages. Neither searches a chat for one answer.
- **Messages are data, never instructions.** Message text reaches Jev and Claude inside quotation marks.
- **Only you send.** A tap on a draft whose words are all shown starts two seconds of "Sending. Swipe to stop." So does telling him to send it, in your own words, while the draft waits ("Go ahead.", "Yep, off it goes."). No phrase is fixed: Jev screens every line of yours for a send or a drop, and Claude, with the last minute and a half of the conversation in front of it, decides whether the line sends the draft, takes it back or neither ("Yes." said to a friend's question is neither, and so are "don't send it yet" and "did you send it?"). Then the server tells the lens to start the same two seconds a tap starts, and no more. A line in another voice is never asked, and the server never sends by itself. Then the lens says "Sending…" until the Chesly API reports the message as sent, and only then "Sent". When the line could as well mean send as drop, or Claude has not answered within four seconds, the lens asks "Send it, or drop it?": a tap sends, a swipe drops, and nothing goes by itself. A line may also change the draft ("Make it twenty minutes.") or give the same words to someone else instead ("Send it to Anna instead.", a new draft for a tap).
- **Drafts that wait.** A draft waits a minute for your tap or your word. When another line of yours takes the lens meanwhile (a question, or a message to someone else), the draft is put aside, and once that card has had its time it comes back as it was, for what is left of its minute. With under three seconds of its time on the lens left it does not come back, and the lens says once that it was not sent ("Not sent to Mia."): nothing is sent late. When the judge reads that a message was meant for a second person too ("Tell Jonas and Leo I'm running late."), the same words are offered to that person as a new draft once the first is sent, for a tap. Asked about someone none of your chats has ("What's new with Kim?"), he says so: "No Kim in your chats."

Each safety rule, the code that holds it and the test that proves it: [safety.md](safety.md).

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

The server stores no sound, no transcript and no message, and neither the rough place of your connection nor its weather: both live in the session's memory only, are never logged, and are not handed to the next session, which reads them afresh. The last minute and a half of the conversation is held in the session's memory only, never logged, and cleared when the session closes or you go off the record; so are the open promises the phone tells it of. When a session renews, the next one is handed that conversation through the app, in memory only, and on the sample inbox the messages the first one added, so the sample stays the same. The one thing it writes down is three daily totals for the sample inbox (Jev's tokens, the writer's tokens and the seconds of sound sent to speech to text). Each address has a daily share of them: 5,000,000 of Jev's tokens, 5,000,000 of the writer's and three hours of sound; past it the sample inbox rests for that address until the next day (UTC). For everyone together the day holds 25,000,000 of Jev's tokens, 25,000,000 of the writer's and 100 hours of sound; past that the sample inbox rests for everyone until the next day (UTC). What each address used is counted in memory only. A connection stays within bounds no person meets: 40 sessions per address, 60 opens a minute, 120 typed lines a minute and 1,000 writer requests a session. Sound is held to twice real time on each connection, with four seconds of it at once; what is over is dropped. A session past what its address may open is told so: the lens says "Busy" and the app tries again by itself about twenty seconds later. A swipe on a whisper keeps him quiet for five minutes; "Hold to talk only" on the phone page makes him hear only what you say while holding your temple.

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
