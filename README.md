# Two Player Games

A phone app for playing two-player games against each other: **Tile Words** (a
crossword-style tile game), **Checkers**, **Four in a Row**, **Sea Battle**, **Go**,
**Rummy 500**, and **Highland Exploration** (an expedition card game).
Each game has a "How to play" guide. Open the app, pick a game, then:

- **Online:** each player signs in on their own phone; moves sync live through Firebase,
  and you get a **"your turn" notification** when the other player moves.
- **Play on this phone:** pass-and-play on one device, no sign-in needed.

Built with Expo (React Native + TypeScript). It's published as an installable **web app**
(free Firebase Hosting) that you add to each phone's Home Screen.

## Setup — one time, about 20 minutes

You need a computer with Node.js, and a Google account.

### 1. Firebase project

Use a **new** project (deploying this app's rules into the Flash Deck project would
replace Flash Deck's rules).

1. [console.firebase.google.com](https://console.firebase.google.com) → **Add project**.
2. **Build → Authentication → Get started → Email/Password → Enable.**
3. **Build → Firestore Database → Create database** (production mode, any region).
5. Project settings → **General → Your apps → Web (`</>`)** → register an app → copy the
   config values.

Optional — "your turn" notifications: upgrade to the **Blaze plan** (needed for the Cloud
Function that sends them), create a key under Project settings → **Cloud Messaging → Web
Push certificates**, put it in `.env` as `EXPO_PUBLIC_FIREBASE_VAPID_KEY`, then run
`npm run deploy:notifications` and `npm run deploy`. Without the key, the app simply never
offers notifications.

### 2. Configure and deploy

```bash
git clone https://github.com/benjunk44/twoplayergames && cd twoplayergames
npm install && (cd functions && npm install)
cp .env.example .env              # paste the config values
npx firebase-tools login
npx firebase-tools use --add      # pick your project, alias "default"
npm run deploy                    # builds the web app; deploys it and the database rules
```

The app is now live at `https://<your-project-id>.web.app`. After later code changes, run
`npm run deploy` again (or `npm run deploy:web` when only the app changed).

### 3. Install on both phones

- **iPhone:** open the link in **Safari** → Share → **Add to Home Screen**. Open it from the
  Home Screen icon (notifications only work that way on iPhone, iOS 16.4+).
- **Android:** open the link in Chrome → ⋮ menu → **Install app** / **Add to Home screen**.

Then each of you creates an account.

### 4. Automatic deploys (one time)

Every push to `main` (or the current development branch) is tested, built, and published by
GitHub Actions (`.github/workflows/deploy.yml`). It needs permission to publish to Firebase:

```powershell
del .firebaserc                         # now part of the repo; remove your local copy first
git pull
npx firebase-tools init hosting:github
```

Answer the prompts: repository `benjunk44/twoplayergames`; **No** to "run a build script";
**No** to "deploy when a PR is merged". This stores a `FIREBASE_SERVICE_ACCOUNT_TWOPLAYERGAMES_FAF29`
secret in the GitHub repo. It may also create files in `.github/workflows/` other than
`deploy.yml` — delete those. Database rule changes (`firestore.rules`) still need
`npx firebase-tools deploy --only firestore` from your computer.

## Development

```bash
npx expo start      # press w for web, or scan the QR code with Expo Go
npm test            # rules-engine unit tests (both games)
npm run typecheck
```

## How a game works

1. Pick a game, then one player taps **New online game** and gets a 6-letter invite code (with a Share button).
2. The other taps **Join with a code**. Who goes first is a coin flip.
3. The home screen lists games under **Your turn / Waiting on them / Finished**.

## Tile Words rules

- Classic 15×15 bonus-square layout and the standard 100-tile set and letter values, 7-tile racks.
- Drag tiles from your rack onto the board (or tap a tile, then a square); drag placed tiles to
  move them, or off the board to take them back. The live preview shows the words, the score,
  and whether every word is valid before you submit. Invalid words can't be played (no challenges).
- Four color themes (Traditional, Midnight, Blossom, Ocean), chosen per player via 🎨 Theme.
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
package, with two-letter words aligned exactly to the official North American tournament list
plus a few recent official additions (`npm run build:dictionary` regenerates it). The official
tournament dictionaries themselves are licensed and can't be bundled.

## Checkers rules

Standard American checkers: 8×8, men move diagonally forward, kings both ways, captures
are mandatory and multi-jumps must be finished, reaching the far row crowns a king (and
ends that move). You lose when you have no legal move. 40 moves each with no capture and
no man moving is a draw. Online, each player sees their own pieces at the bottom.

## Code layout

- `src/games/` — pure rules engines (`word/`, `checkers/`) with unit tests, and
  `index.ts`, the registry the rest of the app uses. No UI or network code.
- `src/components/word/`, `src/components/checkers/` — each game's screen.
- `src/lib/notifications.web.ts` + `public/firebase-messaging-sw.js` — web push sign-up.
- `functions/index.js` — Cloud Function that sends "your turn" / "game over" pushes.
- `public/` — web app manifest, icons, and HTML template.
- `src/lib/games.ts` — online games in Firestore (create/join/move in transactions).
- `src/lib/localGames.ts` — pass-and-play games stored on the device.
- `app/` — screens (Expo Router).
- `firestore.rules` — who can read/write games, and only on their turn.

## Known limitations / next up

- Both racks are stored in the shared game document, so a determined player *could* peek at
  the other's tiles via the Firebase API (the app never shows them). Fixing that needs a
  Cloud Function — fine to skip when playing with someone you trust.
- Notifications are for the installed web app. A native app-store build would need
  `expo-notifications` added.
