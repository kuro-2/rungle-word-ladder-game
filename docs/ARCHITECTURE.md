# Architecture

Read `PRD.md` first. This file says how to build it on free services.

## 1. Overview

```
 Phone browser
   |  loads app, dictionary, puzzles          |  live moves, friends, matchmaking
   v                                          v
 Render static site (always awake)          Render web service, free (sleeps when idle)
 apps/web: React + Vite                     apps/server: Fastify + Socket.IO
 Bot and Solo run fully here                Decides every online move
                                              |
                                              v
                                            Neon Postgres, free
                                            players, friends, rooms, finished games
```

**Why two services.** Render's free web service sleeps after 15 minutes without traffic and takes about a minute to wake. Free static sites do not sleep. With the app on the static site, a friend who taps the link sees the game at once, along with a friendly "waking up" screen and Solo to play meanwhile.

**Why one server process.** Live rooms, the match queue and online status sit in memory. That is simple and fast, and one free instance is all we have. Never run two instances of the server without first adding a shared store.

## 2. Free services

Limits checked on 31 December 2026. Check again before launch.

| Need | Choice | Free limit that matters | How we stay inside it |
|---|---|---|---|
| App hosting | Render static site | Shares the monthly bandwidth allowance | Dictionary split by length, cached on the phone |
| Game server | Render free web service, Singapore | 750 hours a month, 512 MB memory, sleeps after 15 idle minutes | One process, wake-up screen |
| Database | Neon free Postgres, Singapore | 1 GB storage, 100 compute hours a month, sleeps after 5 idle minutes | No polling, few writes (section 8) |
| Sign-in | Guest token, plus Google Identity Services | None that matters here | Google is optional |
| Missing words | Wiktionary, asked live | Fair use, no key | See section 5 |
| Meanings | WordNet, bundled in the app | No limit, no API | Built by our script |
| Word list | `word-list` package (MIT) | No limit | Built by our script |
| Name filter | `obscenity` package (MIT) | No limit | Runs on the server |
| Link sharing | WhatsApp link and Web Share | No limit | |

**Do not use Render's own free Postgres.** It expires 30 days after creation.

**Neon's 100 hours** are counted at compute size x time. At the smallest size (0.25) that is about 400 hours awake each month, so the database must be allowed to sleep. Set the project's maximum compute size to 0.25.

**Word frequency data** (`subtlex-word-frequencies`) is only used while building, to tell everyday words from rare ones. The package is ISC licensed, but check the terms of the original SUBTLEX-US data before charging money for the game.

## 3. Stack

Node 22, TypeScript in strict mode, npm workspaces.

- **Web:** React 19, Vite, React Router, Zustand, socket.io-client, plain CSS modules with design tokens, vite-plugin-pwa
- **Server:** Fastify 5, Socket.IO 4, Zod, Drizzle ORM with `pg`, google-auth-library, obscenity, pino
- **Tests:** Vitest, Playwright

## 4. Folders

```
apps/
  web/
    public/dict/            built files, committed to git
    src/
      screens/              Home, Me, Setup, Invite, Finding, Game, BotPick, Friends
      components/           Tile, Rung, Ladder, Keyboard, MeaningSheet, Avatar, Button
      game/                 local controller (bot, solo), online controller, same interface
      net/                  socket, api, wake-up check
      styles/tokens.css
  server/
    src/
      index.ts  config.ts
      http/                 auth, me, friends, health
      realtime/             socket auth, room handlers, queue, presence
      rooms/                RoomManager, snapshot
      db/                   schema.ts, migrations/, queries.ts
packages/
  shared/src/
    engine/                 pure game rules, no I/O
    bots/                   Pip, Dot, Max
    protocol.ts             Zod schemas and types for every message
    brand.ts
scripts/build-dictionary.mjs, extra-definitions.json
docs/  design/  render.yaml  CLAUDE.md
```

The rules live once, in `packages/shared/engine`. The phone uses them for instant feedback, bots and solo. The server uses the same code as the final word.

## 5. Dictionary

Three parts: word data the game carries, a live check for everything else, and puzzles made while playing.

**Word data.** `npm run dict` writes `<N>.txt` to `apps/web/public/dict`. Commit the output, so deploys do not depend on the script. The server copies the same files at build time and drops the meanings to save memory. It has to be on the phone: bots, hints and the best route look at thousands of words per move, and Bot and Solo must work offline.

| Letters | Accepted words | Everyday words | Can start or end a puzzle | Size, compressed |
|---|---|---|---|---|
| 3 | 1,397 | 528 | 335 | 38 KB |
| 4 | 5,618 | 1,570 | 893 | 139 KB |
| 5 | 12,771 | 2,288 | 1,045 | 284 KB |
| 6 | 22,637 | 2,739 | 1,064 | 479 KB |

One word per line, split by tabs: word, level (1 accepted, 2 everyday, 3 may start or end a puzzle), base word or empty, then up to three `kind:meaning`. No meaning means a real word we cannot explain yet.

The `word-list` package leaves out rude words and many innocent ones with them (PAWN, LUST, SNATCH). The script puts the ordinary ones in WordNet back. `scripts/slang.txt` adds slang, swear words and short forms (LOL, DNA). They are all accepted but never start or end a puzzle. No real word is refused for being rude. Insults in `words/unsaid.ts` are accepted from players, but bots and hints go around them when there is another way.

**Live check.** A word that is not in the data is looked up on Wiktionary before it is refused (`words/lookup.ts`). Slang, swear words and short forms count. Names, symbols and misspellings do not. Online the server asks; in Bot and Solo the phone asks. Found words are remembered, on the phone and in the server's memory, never in the database. If Wiktionary cannot be reached the player sees "We couldn't check DOSA just now." It is free and needs no key. Its text is CC BY-SA, credited on the Privacy page.

**Puzzles.** `makePuzzle` picks a start word, walks outwards through everyday words, then picks a distance from 3 to 7 swaps and a target at that distance. So every puzzle is solvable and its best route is known. It leaves out the last 400 words the player had (kept on the phone, and per player in the server's memory). Possible puzzles: about 87,000 for 3 letters, 566,000 for 4, 35,000 for 5 and 4,500 for 6.

WordNet has no entry for words such as THE and WITH, so `extra-definitions.json` supplies those. Some WordNet meanings are stiff (SOOT is "a black colloidal substance"). Add friendlier ones to that file over time: it wins over WordNet.

**Six-letter words connect far less often.** The largest linked group holds 388 of the 2,739 everyday words, against 1,438 of 1,571 for 4 letters. SCHOOL and FRIEND have no everyday neighbour at all, and WINTER to SUMMER takes 20 swaps. Always check a pair before starting.

## 6. Game engine

```ts
type Move = { word: string; by: PlayerSlot | null; index: number | null }  // start word: by and index null
type Ladder = { start: string; target: string; moves: Move[]; banned: string[] }
type Reject = 'WRONG_LENGTH' | 'NOT_ONE_LETTER' | 'NOT_A_WORD' | 'ALREADY_USED' | 'BANNED'

neighbours(word, words): string[]
checkMove(ladder, next, words): { ok: true; index: number } | { ok: false; reason: Reject }
applyMove(ladder, next, by): Ladder
route(from, target, words, blocked): string[] | null        // breadth-first search
bestRoute(ladder, everyday, all): string[] | null            // everyday first, then all
status(ladder, all): 'playing' | 'won' | 'stuck' | 'noRoute'
hint(ladder, level, everyday, all): { index: number; letter?: string } | null
```

- `route` tries 25 x N changed words per step and looks each up in a Set. It takes milliseconds, so no prebuilt graph is needed.
- `blocked` holds used and banned words but never the target.
- Two words that differ in 3 letters may still need more than 3 moves.

## 7. Realtime

### Connecting
The socket sends its token in `auth`. The server looks up the player once and keeps them on the socket. A new socket for the same player in the same room replaces the older one.

### Messages from the phone
Every message is checked with Zod and answered with an ack: `{ ok: true, ... }` or `{ ok: false, code }`.

| Event | Data | Notes |
|---|---|---|
| `room:create` | `{ letters, style, timer, start?, target? }` | No words given: server picks a puzzle |
| `room:join` | `{ code }` | Returns the full room state. Also used after reconnecting |
| `room:leave` | `{}` | |
| `move:play` | `{ word, version }` | |
| `move:hint` | `{ level: 1 or 2 }` | Refused in Race |
| `undo:ask`, `undo:answer` | `{}`, `{ yes }` | |
| `round:next` | `{}` | Starts when both ask |
| `react` | `{ id: 0 to 9 }` | One every 2 seconds |
| `chat:send` | `{ playerId, text }` | Friends, or both in the same open game. 8 in 10 seconds. Returns the message |
| `chat:seen` | `{ playerId }` | Marks their messages read |
| `queue:join`, `queue:leave` | `{ letters }`, `{}` | |
| `friend:invite` | `{ playerId, code }` | Friends only |

### Messages from the server

| Event | Data |
|---|---|
| `room:state` | Full `RoomView` for this player |
| `move:played` | `{ move, version, turn, turnEndsAt, bestRoute }` |
| `race:progress` | `{ slot, toGo }`, never the other player's words |
| `game:over` | `{ winner, ladders, bestRoute }` |
| `undo:asked`, `undo:done` | `{ by }`, `{ version }` |
| `player:presence` | `{ slot, online, graceEndsAt }` |
| `queue:matched` | `{ code }` |
| `reacted` | `{ slot, id }` |
| `chat:message` | `{ message: { id, from, to, text, at }, name }`, to both people |
| `friend:invited`, `friend:changed` | `{ from, code }`, `{}` |
| `room:closed` | `{ reason }`: `replaced` (open in a newer tab), `noShow` (a match never answered), `gone` (account deleted) |

### A move, step by step
1. The phone checks the move with the shared engine and shows it as pending.
2. The phone sends `move:play` with the word and the `version` it has seen.
3. The server checks: in this room, their turn, version matches, `checkMove` passes.
4. The server applies it, adds 1 to `version`, sets the next turn and timer, and broadcasts.
5. On a refusal the phone removes the pending word and shows the reason. On `STALE` it asks for the full state.

`version` also stops a double tap from counting twice. Handle a room's messages one at a time, in order. Race has one version per ladder.

### Room life

```
waiting -> playing -> finished -> playing (new words)
              |
              +-> stuck -> playing (go back one) or new words
any state, 24 hours without a move -> expired
```

### Matchmaking
One waiting list per word length, in memory. On join: take the first waiting player who is connected and where neither has blocked the other, and create a Together room with a 60 second timer. Otherwise wait. Losing the connection removes you after 10 seconds.

### Reconnecting
Socket.IO retries by itself. After connecting, the phone sends `room:join` and replaces its state. Also do this when the page becomes visible again, because phones freeze background tabs.

### Waking the server
On load the app calls `GET /healthz`. No answer in 2 seconds: show the waking screen only where the server is needed, retry every 3 seconds for up to 90, then offer "Try again". Home, Bot and Solo never wait.

## 8. Saving data

Memory runs the game. The database is there for restarts and history.

| When | Write |
|---|---|
| Room created, second player joins | `rooms` row |
| During play | Snapshot of the room, at most once every 5 seconds, only if changed |
| Game over | `games` row and final snapshot, in one transaction |
| Server gets SIGTERM (deploy, sleep) | Snapshot every changed room, then close |

If a `room:join` arrives for a code not in memory, load the snapshot. Turn timers restart in full after a restore.

**To let Neon sleep:** no scheduled queries, `/healthz` never touches the database, online status is memory only, `last_seen_at` is written once on disconnect. Clean expired rooms when the server starts and when a room is created. Keep a pool of 5 with `idleTimeoutMillis` of 10 seconds, handle pool `error` events, and retry a query once when the connection was dropped.

### Tables

```sql
players(
  id uuid primary key, username text unique not null, name text not null,
  avatar smallint not null, google_sub text unique,
  created_at timestamptz not null, last_seen_at timestamptz )

sessions(
  token_hash text primary key, player_id uuid not null references players on delete cascade,
  created_at timestamptz not null, expires_at timestamptz not null )

friendships(                       -- one row per pair, a < b
  a uuid references players on delete cascade, b uuid references players on delete cascade,
  status text not null,            -- 'pending' | 'accepted'
  asked_by uuid not null, created_at timestamptz not null,
  primary key (a, b), check (a < b) )

blocks( blocker uuid references players on delete cascade,
        blocked uuid references players on delete cascade, primary key (blocker, blocked) )

reports( id uuid primary key, reporter uuid references players on delete set null,
         reported uuid references players on delete cascade,
         room_code text, reason text not null, created_at timestamptz not null )

rooms(
  code text primary key, style text not null, letters smallint not null, status text not null,
  player1 uuid references players on delete set null, player2 uuid references players on delete set null,
  state jsonb not null, updated_at timestamptz not null, expires_at timestamptz not null )

games(
  id uuid primary key, style text not null, letters smallint not null,
  start_word text not null, target_word text not null, best_route smallint,
  player1 uuid references players on delete set null, player2 uuid references players on delete set null,
  winner uuid references players on delete set null,   -- null in Together
  ladders jsonb not null, hints smallint not null default 0, finished_at timestamptz not null )
```

`messages(id, sender, recipient, text, seen, created_at)` holds chat. Messages older than 30 days are deleted together with old rooms, never on a schedule. `reports.messages` keeps the last 20 as proof.

Indexes: `friendships(b)`, `sessions(player_id)`, `rooms(expires_at)`, `games(player1, finished_at)`, `games(player2, finished_at)`. Games against bots and solo games are not saved.

## 9. Accounts

- `POST /auth/guest` with a name and avatar makes a player and a random 32-byte token. The phone stores it in `localStorage` and sends `Authorization: Bearer`. The database stores only its SHA-256 hash. It lasts 180 days and renews with use.
- **Use a token, not cookies.** The app and server are on two different `onrender.com` addresses, and browsers block cookies between them.
- `POST /auth/google` with a Google ID token: check it with `google-auth-library` against our client ID. New Google account: attach it to the current guest. Known Google account: switch to that player and merge the guest's friends and games in one transaction. Only `sub` is stored. No client secret is needed.
- If `VITE_GOOGLE_CLIENT_ID` is empty, hide the Google button. Everything else must still work.

### HTTP routes

| Route | Does |
|---|---|
| `GET /healthz` | `{ ok: true }`, no database |
| `POST /auth/guest`, `POST /auth/google` | Above |
| `GET /me`, `PATCH /me`, `DELETE /me` | Profile, rename or change face, delete |
| `GET /friends` | Friends with online status, and requests |
| `POST /friends` `{ username }` | Ask. If they already asked you, accept |
| `POST /friends/:id/accept`, `DELETE /friends/:id` | Accept. Decline or remove |
| `POST /blocks/:id`, `DELETE /blocks/:id` | Block ends the friendship |
| `GET /chats/:id` | Last 100 messages with this person, and marks them read |
| `POST /reports` | Report |

## 10. Safety

- The server never trusts the phone about turn, word, winner, time or hints.
- Room codes: 6 random characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, made with `crypto`. The mockup's PLUM47 is only an example.
- Limits per player: 20 socket messages in 10 seconds, 5 new rooms a minute, 20 friend requests an hour. Per address: 10 guest accounts an hour, 20 wrong room codes a minute. Trust Render's proxy header for the address.
- CORS and Socket.IO accept only `WEB_ORIGIN`. Largest socket message 4 KB.
- React escapes names. Never insert HTML from a player.
- Logs hold player ids, not tokens or names.

## 11. Settings

| Name | Where | Value |
|---|---|---|
| `DATABASE_URL` | Server | Neon pooled connection string, with `sslmode=require` |
| `WEB_ORIGIN` | Server | Address of the static site, no slash at the end |
| `GOOGLE_CLIENT_ID` | Server | Optional |
| `PORT` | Server | Set by Render. Listen on `0.0.0.0` |
| `VITE_SERVER_URL` | Web, at build | Address of the server |
| `VITE_GOOGLE_CLIENT_ID` | Web, at build | Optional, same as above |

`VITE_` values are baked in at build. After changing one, redeploy the static site.

## 12. Putting it live

`render.yaml` in the main folder describes both services.

1. Make a free Neon project in Singapore. Copy the **pooled** connection string.
2. Push the code to GitHub.
3. In Render choose New, Blueprint, and pick the repo. Paste `DATABASE_URL`. For the two addresses, enter the expected ones: `https://rungle.onrender.com` and `https://rungle-server.onrender.com`.
4. If Render gave different addresses because a name was taken, correct `WEB_ORIGIN` and `VITE_SERVER_URL` and redeploy both.
5. Optional Google sign-in: in Google Cloud make an OAuth client of type Web application, add the static site's address as an authorised JavaScript origin, and put the client ID in both services.
6. Run the launch checklist in the PRD on two real phones.

Database migrations run at the start of the server, before it accepts connections. That is safe because there is only one instance.

**Keeping the server awake** is optional. A free uptime checker calling `/healthz` every 10 minutes does it. That uses nearly all of the 750 free hours, so do not run another free Render service in the same workspace.

## 13. When it grows

| Sign | Next step |
|---|---|
| The one-minute wake-up annoys people | Paid Render instance. No code change |
| Database hours run out | Neon's paid plan. No code change |
| Thousands playing at once | Second server with the Socket.IO Redis adapter, and move rooms and queue into Redis |

## 14. Tests that must exist

- **Engine:** every reject reason, win, stuck, no route, banned words, best route for TOOL to SHOE is 4 and COLD to WARM is 4, SCHOOL to FRIEND has no everyday route
- **Dictionary:** 200 puzzles in a row solve in their stated swaps without a repeat; real, fake and unreachable live checks
- **Rooms:** wrong turn, stale version, double tap, both Race players finishing together, undo refused, timer running out, restore after restart
- **Friends:** both ask at once, block during a game, guest merged into Google
- **End to end:** two browser contexts finish a Together game and a Race, with one refresh in the middle
