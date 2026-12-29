# Kapalı Kart (Face-Down Card)

An anonymous question game for friends and family, played on phones in the browser. Everyone writes a question, the cards are shuffled and one is drawn. Everyone answers it, and the answers are turned over one by one without showing who wrote them.

**Play it:** https://kapali-zarf.kapalizarf.workers.dev (the game is in Turkish)

<p>
  <img src="docs/home.png" width="240" alt="Opening a room: choose friends or family and the number of rounds">
  <img src="docs/question.png" width="240" alt="Writing a question before the timer ends">
  <img src="docs/reveal.png" width="240" alt="Answers turned over one by one with emoji reactions">
</p>

*Screenshots were taken with the built-in test bots.*

## Features

- Rooms for 2 to 8 players, joined with a five-letter code and no account
- Two question sets: bolder for friends, lighter for family
- Timed rounds, with ready-made questions for anyone who runs out of ideas
- Cards turn over for everyone at the same time
- Emoji reactions and awards at the end of the game
- Optional notification when someone you played with opens a room
- Test bots for trying the game alone

## Tech stack

| Part | Used |
| --- | --- |
| Server | Cloudflare Workers |
| Rooms and live state | Durable Objects with WebSockets, one object per room |
| Notifications | Web Push, with signing and encryption written on the Web Crypto API |
| Front end | HTML, CSS and JavaScript, no framework |
| Build | esbuild, everything bundled into one Worker file |

## Run it locally

You need Node.js 22 or newer.

```bash
npm ci
npm run dev
```

No secrets are needed. The Worker creates its own notification key on first use and keeps it in its own storage, not in this repository.

## Code guide

| File | Purpose |
| --- | --- |
| `src/worker.js` | requests, rooms and game rules |
| `src/push.js` | Web Push signing and encryption |
| `src/bank.js` | ready-made questions |
| `src/app.js`, `src/style.css` | the player's page |

More detailed notes in Turkish are in [docs/gelistirme-notlari.md](docs/gelistirme-notlari.md).

## How it was built

I designed this game and built it with AI assistance (Claude). I came up with the idea and the rules, chose the stained-glass look and decided what to change. The AI wrote much of the code.

## Status

This project is still being developed.
