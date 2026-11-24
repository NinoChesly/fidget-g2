# Fidget for G2

Fidget is a voice assistant for your messages on Even Realities G2 glasses. Ask what someone said, or say what you want someone told, and send it with one tap.

Built during Heads Up, the Even Realities hackathon (23 to 29 November 2026). This is work in progress, and this page grows as the app does.

## What existed before 23 November

The hackathon rules ask entries to say this, so here it is in full:

- **The Chesly API** (https://agents.chesly.app). Fidget reads and sends messages through it. It is a public API made by the same author.
- **Fidget himself.** The squirrel's pixel drawings and the look of the lens were drawn between 18 and 22 November as design mock-ups. There was no app code.
- **Open-source libraries**, and Even's own SDK and tools.

Everything else in this repository is written during the hackathon.

## Develop

You need Node 22.18 or later (Node 24 works too): the bench runs its TypeScript directly, which Node does on its own only from 22.18. From the repository root:

```bash
npm install         # installs every workspace: shared, server, bench
npm test            # runs the unit tests (they never call the network)
npm run typecheck   # checks the types of shared and server
```

## Run the server

The server is a Cloudflare Worker. Running it on your own computer needs no Cloudflare account.

1. Copy `server/.dev.vars.example` to `server/.dev.vars` and fill in the three keys: Anthropic, TypeSafe (Jev) and ElevenLabs. Git ignores `.dev.vars`, so the keys stay on your computer.
2. Start it:

   ```bash
   npm run dev -w server   # serves http://127.0.0.1:8787
   ```

   `GET /health` answers `ok`. The glasses connect to `ws://127.0.0.1:8787/session`.
3. In a second terminal, check it end to end with the sample inbox:

   ```bash
   node scripts/smoke.mjs   # or: node scripts/smoke.mjs ws://127.0.0.1:8791/session
   ```

   It asks for a message to Mia, sends the draft, and prints `PASS` once the sample inbox says it was sent. This makes one Claude request and a few Jev requests on your keys.

The settings (the speech-to-text mode, the call budget per session, the sample inbox's limits) are the `vars` in `server/wrangler.jsonc`. Change one for a single run with `npx wrangler dev --var NAME:value` from `server/`.
