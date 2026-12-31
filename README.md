# Rungle

A word ladder game for two phones. Swap one letter at a time, every step a real word.

## Run it on this computer

You need Node 22 or newer. No database or account is needed.

```
npm install
npm run dev
```

Open http://localhost:5173. To play both sides on one computer, open the invite link in a private window.
To use a real phone on the same Wi-Fi, open the "Network" address that `npm run dev` prints.

With `DATABASE_URL` empty, the server uses a small built-in database in `.data/`. Delete that folder to start fresh.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Web app on 5173, server on 3000 |
| `npm test` | Rules, dictionary, rooms, friends |
| `npm run test:e2e` | Whole games in real browsers. First time: `npx playwright install chromium` |
| `npm run typecheck`, `npm run lint` | Checks |
| `npm run dict` | Rebuilds the word lists |
| `npm run db:generate` | Makes a migration after changing `apps/server/src/db/schema.ts` |
| `npm run build` | Builds both apps |
| `npm run start:neon` | Runs the built server against the **live** Neon database, using `.env.local`. Needs `npm run build` first |
| `neon deploy` | Applies `neon.ts` (database size limits) and refreshes `.env.local` |

Going live: `docs/ARCHITECTURE.md`, section 12.
