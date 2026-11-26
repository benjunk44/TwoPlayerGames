# Two Player Games

A phone app for playing simple two-player games against each other: **Tile Words**
(a crossword-style tile game) now, **Checkers** next.

- **Online:** each player signs in on their own phone; moves sync live through Firebase.
  Play at your own pace, turn by turn.
- **Play on this phone:** pass-and-play on one device (no sign-in needed). Tiles are hidden
  between turns while you hand the phone over.

Built with Expo (React Native + TypeScript), so the same code runs on iPhone, Android, and the web.

## Run it

```bash
npm install
npx expo start
```

Install **Expo Go** on your phone and scan the QR code. Pass-and-play works right away;
online play needs the Firebase setup below.

```bash
npm test            # rules-engine unit tests
npm run typecheck
```

## Firebase setup (for online play) — one time

Use a **new** Firebase project (deploying this app's rules into the Flash Deck project would
replace Flash Deck's rules).

1. [console.firebase.google.com](https://console.firebase.google.com) → **Add project**.
2. **Build → Authentication → Get started → Email/Password → Enable.**
3. **Build → Firestore Database → Create database** (production mode, any region).
4. Firestore → **Rules** tab → paste the contents of [`firestore.rules`](firestore.rules) → **Publish**.
5. Project settings → **Your apps → Web (`</>`)** → register an app → copy the config values.
6. `cp .env.example .env` and fill in the values. Restart `npx expo start`.

## How a game works

1. One player taps **New online game** and gets a 6-letter invite code (with a Share button).
2. The other taps **Join with a code**. Who goes first is a coin flip.
3. The home screen lists games under **Your turn / Waiting on them / Finished**.

## Tile Words rules

- 15×15 board, 100 tiles (2 blanks), 7-tile racks.
- First word must cover the center ★ and is doubled.
- Words must be in a single row or column, connect to existing tiles, and every word formed
  (including crossings) must be in the dictionary.
- Bonus squares (2L, 3L, 2W, 3W) only count the turn they're covered.
- Using all 7 tiles in one turn: +50.
- Swap (when 7+ tiles remain in the bag), pass, or resign.
- Game ends when someone uses their last tile with the bag empty (they gain the opponent's
  remaining tile values), or after 6 scoreless turns in a row (everyone loses their own
  remaining tile values).

The dictionary (~270k words) is the MIT-licensed [`word-list`](https://www.npmjs.com/package/word-list)
package, bundled into the app (`npm run build:dictionary` regenerates it).

## Code layout

- `src/games/word/` — pure rules engine (`engine.ts`), board/tile setup (`rules.ts`),
  dictionary, and tests. No UI or network code, so it's easy to test and reuse.
- `src/components/word/` — board, rack, and game screen.
- `src/lib/games.ts` — online games in Firestore (create/join/move in transactions).
- `src/lib/localGames.ts` — pass-and-play games stored on the device.
- `app/` — screens (Expo Router).
- `firestore.rules` — who can read/write games, and only on their turn.

## Known limitations / next up

- Both racks are stored in the shared game document, so a determined player *could* peek at
  the other's tiles via the Firebase API (the app never shows them). Fixing that needs a
  Cloud Function — fine to skip when playing with someone you trust.
- No push notifications yet ("your turn").
- Checkers is next.
