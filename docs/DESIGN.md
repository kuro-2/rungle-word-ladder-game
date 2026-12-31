# Design guide

Pictures of every screen are in `design/`. The markup behind them is in `design/source/*.dc.html`: use it for exact sizes, colours and SVG paths. Those files need a special viewer, so read them as reference and rebuild as React components. Do not ship them.

## The idea

Letters are chunky toy blocks. The word you want sits at the top and you climb towards it. **Every changed letter keeps the colour of the person who changed it**, so a finished ladder shows who did what. That is the one thing to protect in every screen.

## Colour

| Token | Hex | Use |
|---|---|---|
| `ink` | `#1D1B3A` | Text, target tiles, outlines |
| `sun` | `#FFCB2E` | Home, chosen letter, finished panel |
| `sun-edge` | `#D79F00` / chosen tile `#C98F00` | Bottom edge of sun blocks |
| `me` | `#2B50E8`, edge `#17308F` | You, main buttons. White text |
| `them` | `#FF7A2F` | Other player. Ink text, never white |
| `sky` | `#DDE6FF`, edge `#A9BCF5` | Game background |
| `rail` | `#8EA5EE`, faint `#B9C8F7` | Ladder rails, rungs still to climb |
| `key` | `#EFF3FF`, edge `#C3CFF5` | Keyboard, inputs |
| `mint` | `#D6F2E3`, edge `#97D6B5` | Meaning, bot screen |
| `butter` | `#FFE28A`, edge `#E3B62B` | Hint, suggestions |
| `blush` | `#F7A6C4` | Friends header |
| `good` | `#12704A` | Success text |
| `bad` | `#B3261E` | Error text |

"Blue is me" is always from the viewer's side. The other phone shows the colours the other way round. The avatar chosen in "Me" is used everywhere else; inside a game the two player pills take blue and orange.

## Type

- **Baloo 2** 800 for tiles and titles, 700 for buttons. Line height 1.05 for titles.
- **Figtree** 500, 600, 700 for everything else. Body 16 to 19 px, never below 15.
- Self-host both with `@fontsource/baloo-2` and `@fontsource/figtree`.
- Tile letters are uppercase. Interface text is sentence case.

## Blocks

A block is a flat colour with a solid edge under it: `box-shadow: 0 6px 0 <edge>`. No blur and no gradients. Pressing moves the block down 4 px and shrinks the edge to 2 px over 80 ms.

| Block | 4 letters | 5 letters | 6 letters | Radius |
|---|---|---|---|---|
| Current word tile | 62 px | 52 px | 43 px | 17 / 15 / 13 |
| Target tile | 54 px | 48 px | 41 px | 15 / 13 / 12 |
| Past rung tile | 38 px | 36 px | 32 px | 11 |
| Keyboard key | 32 x 46 px | same | same | 11 |

3-letter words use the 4-letter sizes. Tiles below 44 px wide keep a 44 px tap area. Main buttons are 60 to 62 px high with radius 22. Panels have radius 28 to 32 on the top corners only.

## Game screen, top to bottom

1. Back, two player pills (the active one is raised and white), reactions
2. Target word
3. Faint rungs for the steps left (at most 2) and "Best route: N swaps"
4. Current word, large
5. Past words, newest first. This part scrolls.
6. Panel: one line of guidance, then Hint, Meaning, Place, then the keyboard

Keep the current word and keyboard visible without page scroll on a 340 x 640 screen. Shrink part 3 first, then part 5.

## Motion

| Moment | Motion |
|---|---|
| Choose a letter | Tile lifts 6 px, 120 ms |
| Place a word | Current word shrinks into the past rungs while the new one drops in with a small bounce, 320 ms |
| Not a word | Current word shakes twice, 240 ms, and the message appears |
| Their move | Their letter flips to orange, 300 ms |
| Finished | Rungs light up from bottom to top, 60 ms apart, then blocks pop out from behind the panel |

With reduced motion, use a plain 120 ms fade.

## Words on screen

Short, friendly, no jargon. Say what happened and what to do next.

- Your turn. Tap the letter you want to change.
- Meera is thinking
- SOAT isn't in our word list.
- SOOT is already on the ladder.
- Waking up the game server. This can take a minute. Want to climb solo meanwhile?
- You lost connection. Your ladder is safe, reconnecting.
- Meera left. Finish with a bot?
- No friends here yet. Share your link to add one.

## Do not add

Emoji as icons, gradients, blurred shadows, glass effects, or a fake phone status bar.
