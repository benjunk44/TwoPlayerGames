import type { PageInfo } from '../components/InfoButton'

/** "What to do on this page" summaries for the (i) buttons. */
export const PAGE_INFO = {
  newGame: {
    title: 'New Game',
    lines: [
      'Tap a game to see its options.',
      'From there you can start an online game (invite a friend or send a code), join with a code, or play on this phone by passing it back and forth.',
      'Each game has a “How to play” guide.',
    ],
  },
  current: {
    title: 'Current Games',
    lines: [
      'Your turn: games waiting on your move — tap one to jump in.',
      'Waiting on them: games where it’s your opponent’s move (or an invite code nobody has used yet).',
      'Invitations: accept or decline games friends invited you to, or cancel ones you sent.',
      'Finished: your recent completed games.',
      'Tap a section heading to collapse or expand it. The red number on the tab counts games waiting on you.',
    ],
  },
  friends: {
    title: 'Friends',
    lines: [
      'Share your friend code so others can add you, or type a friend’s code to add them.',
      'Anyone you’ve played online is added automatically.',
      'Tap a friend to see your wins, losses and ties with them in each game.',
      'Your high scores come from finished online games.',
      'Friends can be invited straight into a game from New Game — no code needed.',
    ],
  },
  hub: {
    title: 'Game page',
    lines: [
      'New online game: invite a friend, or get a 6-letter code to send.',
      'Join with a code: enter a code someone sent you.',
      'Play on this phone: pass-and-play on one device.',
      'How to play: the full rules.',
      'Your games of this kind are listed below.',
    ],
  },
  newOnline: {
    title: 'Start an online game',
    lines: [
      'Choose any options first (like board size or rules).',
      'Tap Invite next to a friend — they get a pop-up to accept.',
      'Or tap “Get an invite code instead” and send the code to anyone.',
      'Who goes first is a coin flip.',
    ],
  },
  newLocal: {
    title: 'Play on this phone',
    lines: [
      'Enter both names (optional) and any options, then start.',
      'Pass the phone back and forth — hidden cards and tiles stay covered until the next player taps to reveal them.',
      'These games are saved on this phone only and don’t count toward online records.',
    ],
  },
  computer: {
    title: 'Play the computer',
    lines: [
      'Pick a difficulty from 1 (Beginner) to 5 (Expert).',
      'You play on this phone; the computer takes its turns automatically.',
      'Your record against each difficulty is shown in the Friends tab.',
    ],
  },
  join: {
    title: 'Join a game',
    lines: ['Type the 6-letter code your opponent sent you and tap Join.', 'You’ll go straight into the game once you join.'],
  },
  signIn: {
    title: 'Sign in',
    lines: [
      'You need an account to play online, so the app knows whose turn it is.',
      'New here? Tap “Create an account” and pick the name your opponents will see.',
      'Playing on one phone doesn’t need an account.',
    ],
  },
  waiting: {
    title: 'Waiting for your opponent',
    lines: [
      'Send the code to your opponent (Share makes it easy).',
      'They open the app, tap Join with a code, and enter it.',
      'This screen switches to the game automatically when they join.',
    ],
  },
  invite: {
    title: 'Game invitation',
    lines: [
      'If you were invited: Accept to start playing, or Decline.',
      'If you sent it: the game starts automatically once they accept. You can cancel it until then.',
    ],
  },
  rules: {
    title: 'How to play',
    lines: ['The full rules for this game. Tap Back to return.'],
  },
} satisfies Record<string, PageInfo>
