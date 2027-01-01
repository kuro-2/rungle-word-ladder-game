# Rungle

A mobile web word ladder game: swap one letter at a time, every step a real word. Play with a friend by link, with anyone, with a bot, or solo.

Read these before writing code:
1. `docs/PRD.md`: what to build and the exact rules
2. `docs/ARCHITECTURE.md`: how to build it, messages, tables, limits
3. `docs/DESIGN.md` and the pictures in `design/`: how it must look

If they disagree: PRD wins on behaviour, ARCHITECTURE on technology, DESIGN on looks. Tell the user about the conflict.

## Rules
- Free services only. Do not add Supabase, a paid API or a second server process.
- Game rules live only in `packages/shared/engine`. The server decides every online move.
- Bot and Solo must work with the server off.
- No scheduled database queries. `/healthz` never touches the database.
- Free text chat is allowed between friends, and between two people in the same game. Hide rude words everywhere, and contact details between strangers.
- Never commit `.env` or real connection strings.
- Match the pictures. Open the matching PNG before building a screen, and compare with a 390 x 844 screenshot after.
- Files in `design/source` are reference only. Do not import them.

## Commands to set up
`npm run dev` (web and server), `npm test`, `npm run test:e2e`, `npm run typecheck`, `npm run lint`, `npm run dict`, `npm run db:generate`, `npm run build`

The scripts used by `render.yaml` must exist: `npm run build:web`, `npm run build:server`, `npm run start:server`.

Local work must not need Neon: use Postgres in Docker, or PGlite when `DATABASE_URL` is empty.

## Build order
Finish one step, run typecheck and tests, show the user, then go on.

1. **Base:** workspaces, TypeScript, lint, tests, tokens, fonts. Check that the dictionary files in `apps/web/public/dict` are there and that `npm run dict` rebuilds them.
2. **Engine:** all of `packages/shared` with tests. No screens yet.
3. **Solo:** Tile, Ladder, Keyboard, Game screen, Meaning sheet, Finished panel, Setup.
4. **Bots:** Pip, Dot, Max. The game is now playable, so deploy the static site.
5. **Server:** health, guest accounts, database, migrations.
6. **Friend rooms:** create, join by link, Together, reconnect, snapshots. Deploy and try on two phones.
7. **Race,** turn timer, undo, reactions.
8. **Anyone:** queue, bot offer while waiting, disconnects, block and report.
9. **Friends:** requests, online status, invites.
10. **Finish:** Google sign-in, PWA, motion, accessibility, the PRD launch checklist.

Steps 1 to 6 are the smallest version worth sharing.
