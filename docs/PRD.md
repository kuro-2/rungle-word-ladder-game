# Rungle: product requirements

"Rungle" is a working name (rung + jungle). Change it in one place: `packages/shared/src/brand.ts`.

## 1. What we are building

A mobile web game for the word ladder puzzle. Two people turn one word into another by swapping one letter at a time, and every step must be a real word. Example: TOOL, TOOT, SOOT, SHOT, SHOE.

People can play with a friend through a link, with a random person anywhere, with a bot, or alone. It opens in the browser with nothing to install and no sign-up.

**The main job:** two friends on two phones, sharing one ladder live, playing within 30 seconds of someone tapping a WhatsApp link (when the server is awake).

## 2. Rules of the game

| # | Rule |
|---|---|
| R1 | Start and target have the same length: 3, 4, 5 or 6 letters. |
| R2 | A move changes exactly one letter. Letters are never added, removed or moved. |
| R3 | Each new word must be a real English word: in our word list, or found in the live dictionary. Slang, swear words and short forms such as LOL count. Names and misspellings do not. |
| R4 | A word can appear once per ladder. The start word counts. |
| R5 | In Together, players alternate. One move per turn. The room creator goes first, then first turn alternates on each new round. |
| R6 | The game ends when a move produces the target word. |
| R7 | A game never starts unless a ladder exists between the two words. |

**Stuck.** R4 can leave no legal move. When the current word has no unused neighbour, the server marks the ladder stuck and offers "Go back one" (removes the last word) or "New words". A word removed this way stays banned for that ladder, so players cannot loop.

**No route left.** Moves may exist while every route to the target is blocked by used words. Show "No way through from here" in place of the swap count, with the same two options.

### Game styles

| Style | How it works | Result |
|---|---|---|
| **Together** (default) | One shared ladder, alternating turns | Both win. Show swaps used against the best route. |
| **Race** | Same two words, separate ladders, both play at once | First to reach the target wins, by server time. Fewer swaps does not beat faster. |

In Race you see the other player's "swaps to go", never their words. Both ladders are shown at the end.

**Best route.** The shortest ladder using everyday words only. If there is none, the shortest using the full list. During play it starts from the current word and avoids words already used. It is one number everywhere: setup, game and results. A player who knows rare words can beat it: then say "You found a shorter way than we did!"

## 3. Ways to play

| Mode | Opponent | Needs server | Styles |
|---|---|---|---|
| Friend | Someone with the link, or a friend who is online | Yes | Together, Race |
| Anyone | Random online player | Yes | Together |
| Bot | Pip, Dot or Max | No, runs on the phone | Together |
| Solo | Nobody | No, runs on the phone | One ladder |

Bot and Solo must keep working when the server is asleep or the phone is offline after first load.

## 4. Features

P0 = needed for launch. P1 = soon after. P2 = later.

### 4.1 Getting in (P0)
- First visit: choose a name (2 to 14 characters) and one of 8 faces. No email or password.
- The app makes a guest account and keeps it on that phone.
- "Sign in with Google" is optional. It keeps friends when someone changes phone. Signing in from a guest account keeps its name, friends and history.
- If a guest arrives from an invite link, ask for the name, then put them straight into that room.
- Names go through a rude-word filter.
- Each player gets a unique username made from the name plus digits, such as `aarav.42`.

### 4.2 Choosing words (P0)
- Pick 3, 4, 5 or 6 letters.
- **Suggest words:** show a solvable pair and its best route. "Show another pair" gives a new one.
- **Pick our own:** two inputs. Check as they type and give one clear message:

| Case | Message |
|---|---|
| Wrong length | Both words need 4 letters. |
| Same word twice | Pick two different words. |
| Unknown word | ZZXY isn't in our word list. |
| No route | There's no ladder between these. Try another pair. |
| Good | This works. Best route: 5 swaps. |

- Turn timer: Off, 30s or 60s. Default Off for friends, 60s for Anyone. Shown for Together only. When time runs out the turn passes with no word added. Three missed turns in a row by one player ends an Anyone game.

### 4.3 Playing (P0)
1. Tap a letter in the current word. It lifts up and turns yellow.
2. Tap a new letter on the game's keyboard. The word previews in place.
3. Tap "Place SHOT". The word locks in as a new rung.

- Typing on a physical keyboard also works: number keys choose the position, letters fill it, Enter places it.
- The changed letter keeps the colour of the player who changed it: blue for you, orange for them.
- A rejected word costs nothing and does not end the turn. Say why: not in the list, already on the ladder, or same word.
- Always show the target, whose turn it is, and "Best route: N swaps".
- **Hint:** first tap shows which letter to change, second tap shows the new letter. Hints are counted and shown at the end. No hints in Race.
- **Go back one** in Together needs both players to agree. In Bot and Solo it is immediate.
- **Leave** asks for confirmation when a game is running.

### 4.4 Word meanings (P0)
- "Meaning" opens a sheet for the word on screen. If a valid preview word is showing, it uses that one.
- Tapping any word on the ladder opens its meaning.
- Show up to 3 meanings with their part of speech. For forms such as WENT, say "A form of GO".
- If there is no meaning: "This is a real word, but we don't have its meaning yet."
- Opening a meaning never pauses or changes the turn.
- To stop people fishing for words, a preview that is not a real word shows the normal rejection message, not a blank sheet.

### 4.5 Friend link (P0)
- Making a game creates a 6-character room code and a link such as `/r/PLUM47`.
- Share by WhatsApp, copy link, or the phone's own share sheet.
- The game starts when the second person joins. A third visitor sees "This ladder already has two climbers" and a button to start their own.
- Rooms last 24 hours after the last move. A friend can close the page and return to the same ladder.
- "New words" keeps both people in the same room for another round.

### 4.6 Play with anyone (P0)
- Join a queue by word length and get matched with the next waiting player.
- After 20 seconds, offer a bot game. The queue place is kept while they play the bot, and a match shows "Someone's here. Join them?" with 15 seconds to answer.
- Blocked players are never matched. Avoid the same pair twice in a row when others are waiting.
- If someone disconnects, wait 45 seconds, then offer the other player a bot to finish the ladder.

### 4.7 Friends (P0)
- Add by username, by personal link (`/add/aarav.42`), or from the end of a game.
- Requests can be accepted or declined. A decline is silent.
- See who is online, in a game, or away. Invite an online friend straight into a room.
- Remove or block anyone.

### 4.8 Bots (P0)

| Bot | Level | Behaviour |
|---|---|---|
| Pip | Easy | 50% best step, 50% random legal everyday word. Never leaves the ladder stuck. |
| Dot | Medium | 85% best step, 15% random legal everyday word |
| Max | Hard | Always a shortest step |

Bots use everyday words only and wait 1 to 2 seconds before a move. If no everyday word works, they use the full list.

### 4.9 Safety with strangers (P0)
- Chat is allowed during the game (changed from "no free text" at the owner's request, see 4.12). Phone numbers, emails and links are hidden between strangers, rude words everywhere.
- A report keeps the reported player's last 20 messages to the one reporting.
- Report and block from the game screen and the results screen. Block takes effect at once.
- Never show location, email, Google name or Google photo.
- A short privacy page states what is stored. Players can delete their account from "Me".

### 4.10 Finished screen (P0)
- Swaps used, best route, and the full ladder with colours. Tap a word for its meaning.
- "New words", "Share ladder" (text and link, without spoiling the middle words) and "Add as a friend".

### 4.11 Later
- P1: installable app icon (PWA).
- P1: a friends invite as a phone notification.
- P2: daily puzzle, streaks, group play for 3 to 6 people, Hindi and other languages.

### 4.12 Chat, sounds and teasing
- **Chat in a game** takes the keyboard's place, so the ladder stays in view. Tapping a letter in the word goes back to playing.
- **Chat:** friends can write to each other any time, from the Friends screen or in a game. People who are not friends can write only while they share a game. Up to 300 letters, 8 messages in 10 seconds, kept for 30 days. A block ends it at once.
- **Quick lines:** the four reactions plus teasing ones such as "Too slow!". At most one every 2 seconds.
- **Teasing lines:** the game jokes after a wrong word or a long think, and bots comment on their moves. Always about the climb, never about the person. Can be switched off.
- **Music:** silly circus music (tuba, kazoo, whistle, quacks) while a game is being played, in every mode. The game writes it as it goes, so it does not loop and works offline. It speeds up in the last 10 seconds of your turn and stops when the game ends or the app is hidden. It has its own switch on the Me screen. The sound button in a game silences music and sounds together.
- **Sounds and vibration:** tap, place, the other player's move, wrong word, hint, go back, message, last 5 seconds, win and lose. Each has a switch on the Me screen, and sound has a button in the game. iPhones do not let websites vibrate.

## 5. Screens

| Screen | Route | Image |
|---|---|---|
| Home | `/` | `design/01-home.png` |
| Pick a name, Me | `/me` | `design/02-welcome.png` |
| Set up a game | `/new` | `design/03-setup.png` |
| Invite, waiting room | `/r/:code` | `design/04-invite.png` |
| Finding a player | `/anyone` | `design/05-finding.png` |
| Game | `/r/:code`, `/bot`, `/solo` | `design/06-game.png`, `11`, `12`, `13` |
| Word meaning | sheet | `design/07-meaning.png` |
| Finished | panel on the game screen | `design/08-finished.png` |
| Choose a bot | `/bot/new` | `design/09-bot.png` |
| Friends | `/friends` | `design/10-friends.png` |

Solo has no separate design for choosing words. Reuse the setup screen without style and timer, with the button "Start climbing".

States without an image that must be built: server waking up, reconnecting, other player left, stuck, room full, room expired, no friends yet, no internet.

## 6. Quality bar

- Works from 340 px wide. On desktop, keep the phone layout centred, 430 px at most.
- Home usable within 3 seconds on a mid-range Android phone on 4G. Load only the chosen length's dictionary.
- A move reaches the other phone within 300 ms when both have a normal connection.
- A refresh, a locked phone or a network change never loses a ladder.
- Buttons at least 44 px, except keyboard keys (32 by 46). Text contrast at least 4.5:1. Every action works with a keyboard and has a screen-reader label. Respect reduced motion.
- Runs on free plans only.

## 7. Launch checklist

- [ ] Two phones on different networks finish a Together game from a WhatsApp link
- [ ] The same for Race
- [ ] Two strangers get matched, finish and become friends
- [ ] Refresh mid-game on both phones and carry on
- [ ] Redeploy the server mid-game and carry on
- [ ] Bot and Solo work in airplane mode after first load
- [ ] Words of all four lengths, both suggested and self-picked
- [ ] A pair with no ladder is refused
- [ ] THE, WITH and WENT all show a meaning
- [ ] Block, report and delete account work

## 8. Not in version 1

Group chat, pictures in chat, voice, ads, payments, leaderboards, native apps, languages other than English.
