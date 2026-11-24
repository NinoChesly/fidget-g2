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

You need Node 22 or later. From the repository root:

```bash
npm install         # installs every workspace: shared, server, bench
npm test            # runs the unit tests (they never call the network)
npm run typecheck   # checks the types of shared and server
```
