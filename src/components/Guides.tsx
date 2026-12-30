import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { GameKind } from '../games'
import type { Color } from '../games/go/engine'
import { colors } from '../lib/theme'
import GoBoard, { type PointMark } from './go/GoBoard'

const H = ({ children }: { children: ReactNode }) => <Text style={styles.h}>{children}</Text>
const P = ({ children }: { children: ReactNode }) => <Text style={styles.p}>{children}</Text>
const B = ({ children }: { children: ReactNode }) => <Text style={styles.b}>{children}</Text>
const Li = ({ children }: { children: ReactNode }) => (
  <View style={styles.li}>
    <Text style={styles.p}>•</Text>
    <Text style={[styles.p, { flex: 1 }]}>{children}</Text>
  </View>
)

/** A small Go diagram from a picture like ["..b..", ".bwb.", ...]; '+' marks a highlighted empty point. */
function Diagram({ rows, caption, highlight = 0 }: { rows: string[]; caption: string; highlight?: Color }) {
  const size = rows.length
  const board: (Color | null)[] = []
  const marks: PointMark[] = []
  rows.join('').split('').forEach((ch, i) => {
    board.push(ch === 'b' ? 0 : ch === 'w' ? 1 : null)
    marks[i] = ch === '+' ? { territory: highlight } : ch === 'B' ? { ghost: 0 } : ch === 'x' ? { territory: 1 } : {}
  })
  return (
    <View style={styles.diagram}>
      <GoBoard size={size} board={board} width={size * 30} marks={(i) => marks[i]} />
      <Text style={styles.caption}>{caption}</Text>
    </View>
  )
}

function GoGuide() {
  return (
    <>
      <P>
        Go is over 2,500 years old and has very few rules — the depth comes from how they combine. One player has black
        stones, the other white. <B>The goal is to surround more of the board than your opponent.</B>
      </P>

      <H>1. Taking turns</H>
      <Li>Black goes first (in this app, whoever wins the coin flip plays Black).</Li>
      <Li>On your turn, place one stone on any empty intersection — where the lines cross, not inside the squares.</Li>
      <Li>Stones never move once placed. They only leave the board if they're captured.</Li>
      <Li>Instead of playing, you may pass.</Li>

      <H>2. Liberties</H>
      <P>
        The empty points directly next to a stone (up, down, left, right — not diagonal) are its <B>liberties</B>. Stones
        of the same color that touch along the lines form a <B>group</B> and share their liberties.
      </P>
      <Diagram rows={['.....', '..+..', '.+b+.', '..+..', '.....']} caption="This black stone has 4 liberties (marked)." />

      <H>3. Capturing</H>
      <P>
        When you take away a group's last liberty, it's <B>captured</B>: those stones are removed and count as your
        prisoners.
      </P>
      <Diagram
        rows={['.....', '..b..', '.bwb.', '..B..', '.....']}
        caption="White has one liberty left. Black playing the faded stone captures it."
      />

      <H>4. Two rules about where you can't play</H>
      <Li>
        <B>No suicide:</B> you can't place a stone where your own group would have no liberties — unless that move
        captures something, which frees up space.
      </Li>
      <Li>
        <B>Ko:</B> you can't make a move that puts the board back exactly how it was before your opponent's last move.
        This stops the two of you capturing a single stone back and forth forever. If you're blocked by ko, play
        somewhere else first; next turn you may retake.
      </Li>

      <H>5. Territory and life</H>
      <P>
        Empty points that are completely surrounded by only your stones are your <B>territory</B>. A group that can't be
        captured — usually because it has two separate empty "eyes" inside it — is <B>alive</B>. A group that's trapped
        and will inevitably be captured is <B>dead</B>, even if it's still on the board.
      </P>
      <Diagram
        rows={['++b....', '++b....', '++b....', 'bbb....', '.......', '.......', '.......']}
        caption="Black's wall surrounds the 6 marked points in the corner — that's Black's territory."
      />

      <H>6. Ending the game</H>
      <Li>When neither player can gain anything more, you both pass in a row. The game then moves to scoring.</Li>
      <Li>
        The player to move taps any groups that are dead (they'll fade), checks the score preview, and taps{' '}
        <B>Propose score</B>.
      </Li>
      <Li>
        The other player taps <B>Accept score</B> to end the game — or <B>Resume play</B> if they disagree, and you play
        on to settle it on the board.
      </Li>

      <H>7. Scoring</H>
      <P>
        This app uses <B>area scoring</B>: your score is your stones on the board plus the empty points you surround.
        Dead stones are removed first. White gets <B>6.5 bonus points (komi)</B> to make up for Black moving first — the
        half point means there are no ties. The little squares on empty points during scoring show who owns them.
      </P>

      <H>Tips for your first games</H>
      <Li>Start on 9×9. Games take 10–20 minutes and teach you the shapes quickly.</Li>
      <Li>Corners are easiest to claim, then edges, then the center.</Li>
      <Li>Keep your stones connected; separated groups are easier to capture.</Li>
      <Li>Watch for groups with only one liberty left (in "atari") — yours and theirs.</Li>
      <Li>Try to give your groups two eyes so they can't be captured.</Li>
    </>
  )
}

const GUIDES: Record<GameKind, () => ReactNode> = {
  go: GoGuide,
  word: () => (
    <>
      <P>Build words crossword-style using your 7 letter tiles. Highest score wins.</P>
      <Li>The first word must cover the center ★. Every later word must connect to tiles on the board.</Li>
      <Li>Place tiles in one row or column. Every word formed — including crossings — must be a real word; the preview checks as you go.</Li>
      <Li>2L / 3L double or triple a letter; 2W / 3W double or triple the word, only on the turn they're covered.</Li>
      <Li>Using all 7 tiles in one turn earns 50 bonus points.</Li>
      <Li>Instead of playing, you can swap tiles (if 7+ remain in the bag) or pass.</Li>
      <Li>The game ends when someone uses their last tile with the bag empty, or after 6 scoreless turns in a row. Leftover tiles count against you.</Li>
      <Li>Drag tiles to the board (or tap a tile, then a square). Double-tap or pinch to zoom, and pick a color theme with 🎨.</Li>
      <Li>Rearrange before you play: drag a placed tile to a new square or onto another placed tile to swap them — or tap it to pick it up, then tap where it should go. Tap it twice to put it back on your rack.</Li>
    </>
  ),
  checkers: () => (
    <>
      <P>Capture all of your opponent's pieces — or leave them with no legal move.</P>
      <Li>Pieces move one square diagonally forward onto an empty dark square.</Li>
      <Li>Jump over an opponent's piece into the empty square beyond to capture it. Jumps are mandatory, and you must keep jumping while you can.</Li>
      <Li>Reach the far row to become a king (♛). Kings move and jump diagonally both ways.</Li>
      <Li>40 moves each with no capture and no ordinary piece moving is a draw.</Li>
    </>
  ),
  four: () => (
    <>
      <P>Be the first to line up four of your discs.</P>
      <Li>Tap a column to drop a disc; it falls to the lowest empty space.</Li>
      <Li>Four in a row horizontally, vertically, or diagonally wins.</Li>
      <Li>If the board fills up with no four in a row, it's a draw.</Li>
      <Li>Tip: the center column gives the most ways to make four. Watch for your opponent setting up two threats at once.</Li>
    </>
  ),
  rummy: () => (
    <>
      <P>Score points by laying down sets and runs. The first player to <B>500</B> points wins the match.</P>
      <H>The cards</H>
      <Li>52 cards plus 2 wild jokers. Each player gets 13 cards; one card starts the discard pile.</Li>
      <Li><B>Sets:</B> 3 or 4 cards of the same rank (7♠ 7♥ 7♦). <B>Runs:</B> 3+ cards in a row in one suit (5♥ 6♥ 7♥).</Li>
      <Li>Aces can be low (A-2-3) or high (Q-K-A), but not both (no K-A-2). Jokers stand in for any card.</Li>
      <H>Your turn</H>
      <Li><B>Draw:</B> tap the stock, or tap a card in the discard pile. Taking a card from deeper in the pile takes every card above it too — and you must meld that deepest card this turn.</Li>
      <Li><B>Meld:</B> select 3+ cards and tap Meld. <B>Lay off:</B> tap any meld on the table (yours or theirs), select cards that extend it, and tap Lay off.</Li>
      <Li><B>Discard:</B> select one card and tap Discard to end your turn.</Li>
      <Li><B>Undo:</B> before you discard, tap ↩ Undo to take back your last meld or lay-off (as many times as you like). Draws and discards can't be undone.</Li>
      <H>Ending a round</H>
      <Li>A round ends when someone discards their last card (you must keep one card to discard — you can't meld your whole hand), or when the stock runs out.</Li>
      <Li>You score the cards you melded or laid off, <B>minus</B> the cards still in your hand. Rounds can score negative.</Li>
      <Li>Card values: Ace 15 (only 5 when used low in A-2-3), K/Q/J/10 = 10, 2–9 face value, Joker 15.</Li>
      <H>Tips</H>
      <Li>Lay down melds early — points left in your hand count against you if your opponent goes out.</Li>
      <Li>Watch the discard pile: grabbing a deep card can pull in a whole run of useful cards.</Li>
    </>
  ),
  twentytwo: () => (
    <>
      <P>
        A trick-taking game where suits don't matter and you <B>don't</B> want to win the last trick. Whoever does takes a penalty, and
        reaching <B>22</B> penalty points knocks you out — the other player wins.
      </P>
      <H>Setup</H>
      <Li>A 52-card deck, Aces high down to 2s. Each player gets 7 cards in the first hand; the rest are the stock.</Li>
      <Li><B>Exchange:</B> starting with the player who isn't dealing, each of you may once swap any number of cards for new ones from the stock — or keep your hand.</Li>
      <H>Playing tricks</H>
      <Li><B>Leading:</B> play one card, or several of the same rank (like a pair of Queens). You must always keep at least one card back for the last trick.</Li>
      <Li><B>Following:</B> play the same number of cards. Either play cards that each <B>match or beat</B> the lead's rank — they don't have to match each other, so a Queen and an Ace answer two 10s — or play your <B>lowest</B> cards.</Li>
      <Li>The higher play wins the trick and leads next. A tie goes to whoever played second.</Li>
      <H>The last trick</H>
      <Li>When you each have one card left, that's the last trick. Whoever wins it keeps their card as a penalty: <B>Ace 11, K/Q/J 10</B>, other cards their number. If you <B>tie</B> (same rank), you <B>both</B> take your card as a penalty.</Li>
      <Li>Penalty cards stay out of the deck for the rest of the game. Whoever took the penalty deals the next hand, and the penalty card's value is <B>how many cards each player gets</B>: a 5 means 5 cards, a 10 or face card 10 cards, an Ace 11.</Li>
      <H>Tips</H>
      <Li>Get rid of your high cards early, while winning a trick doesn't hurt.</Li>
      <Li>Save a low card for the end — a 2 almost never wins the last trick.</Li>
    </>
  ),
  caljo: () => (
    <>
      <P>
        Get rid of your high cards. Each round you try to finish with the <B>lowest</B> total. Scores add up from round to round, and
        the game ends when someone reaches <B>100</B> — lowest total wins. (A quick game is just one round.)
      </P>
      <H>The cards</H>
      <Li>150 cards from −2 to 12: five −2s, ten −1s, fifteen 0s, and ten of each from 1 to 12.</Li>
      <Li>Each player gets 12 face-down cards in 3 rows of 4. One card starts the discard pile; the rest are the deck.</Li>
      <H>Starting a round</H>
      <Li>Both players flip <B>2 of their cards</B> at the same time. In round 1, whoever's two cards add up higher goes first (a coin flip breaks a tie). After that, whoever ended the last round goes first.</Li>
      <H>Your turn</H>
      <Li>Take the top card of the <B>discard pile</B>: you must swap it for one of your cards (face up or face down).</Li>
      <Li>Or draw from the <B>deck</B>: swap it for one of your cards, or <B>discard it and flip</B> one of your face-down cards.</Li>
      <Li>The card you swap out goes face up on the discard pile.</Li>
      <Li><B>Three of a kind in a column</B> (all face up) is removed — those cards score nothing.</Li>
      <H>End of a round</H>
      <Li>When one player has all their cards face up, the other player gets <B>one last turn</B>. Then every card is turned over and counted (matching columns are still removed).</Li>
      <Li>Careful: if the player who ended the round doesn't have strictly the lowest score, their round score is <B>doubled</B> (only when it's above zero).</Li>
      <H>Tips</H>
      <Li>Low and negative cards are gold. Swap out 9–12s early.</Li>
      <Li>Watch what your opponent discards and what they're collecting in a column.</Li>
    </>
  ),
  highland: () => (
    <>
      <P>
        Lead expeditions across five Highland routes — 🌊 Lochs, 🌲 Glens, 🌸 Moors, 🏔️ Peaks and 🏰 Ruins. Every route you start costs
        20 points, so only commit where you can make it pay. Scores add up over 3 rounds (or 1 for a quick game).
      </P>
      <H>The cards</H>
      <Li>60 cards: each route has numbers 2–10 and three 🤝 Backers. Each player holds 8 cards.</Li>
      <H>Your turn — play one card, then draw one</H>
      <Li>Tap a card in your hand, then choose <B>Play</B> (onto your own route of that color) or <B>Discard</B> (onto that route's discard pile in the middle).</Li>
      <Li>On a route, numbers must go <B>up</B> — gaps are fine (2, 5, 9), but you can never play lower than your highest card there.</Li>
      <Li>🤝 Backers must be played on a route <B>before</B> any numbers.</Li>
      <Li><B>Draw</B> from the deck or take the top card of any discard pile — but not the one you just discarded.</Li>
      <H>Scoring each route</H>
      <Li>Routes you never started score 0.</Li>
      <Li>Add up the numbers, then <B>subtract 20</B>.</Li>
      <Li>Multiply by 2, 3 or 4 for 1, 2 or 3 Backers — this multiplies losses too!</Li>
      <Li>+20 bonus for a route with 8 or more cards.</Li>
      <P>
        Example: 🤝 + 3, 5, 7, 9 → 24 − 20 = 4 → ×2 = 8 points. Under each route you'll see the score before the multiplier (green or
        red), the multiplier in the route's color, and the +20 bonus once a route reaches 8 cards.
      </P>
      <H>Callie's Custom Ruleset</H>
      <Li>Pick it when starting a game. Each player starts with <B>10 cards</B> instead of 8.</Li>
      <Li>When the deck runs out, the round isn't over yet: each player makes <B>2 more plays</B> from their hand (play or discard, no drawing), taking turns.</Li>
      <Li>Each player gets <B>1 mulligan per round</B>. Tap a card that's too low for its route and choose <B>🎲 Mulligan</B> to play it there anyway — for example a 🤝 or a 2 after 🤝 4 5. It counts as your play for that turn. The button is greyed out when the card can be played normally or your mulligan is used up.</Li>
      <Li>Changed your mind? After you play, discard or mulligan — but before you draw — tap <B>↩ Undo</B> to take the card back (a mulligan is returned too).</Li>
      <H>End of a round</H>
      <Li>The round ends the moment the last deck card is drawn. Keep an eye on the deck count — sometimes drawing from discards stalls the round so you can finish a route.</Li>
    </>
  ),
  battle: () => (
    <>
      <P>Hide your fleet, then find and sink every one of your opponent's ships first.</P>
      <Li>Each player secretly places 5 ships on a 10×10 grid: Carrier (5), Battleship (4), Cruiser (3), Submarine (3), Destroyer (2). Ships can't overlap or bend. Both players place their ships at the same time.</Li>
      <Li>Tap a ship to pick it up, tap a square to move it, Rotate to turn it, or Shuffle for a random layout.</Li>
      <Li>✂️ Callie only: pick up a ship and tap <B>Split</B> to break it into single squares, then put each square anywhere. A split ship sinks once all its squares are hit.</Li>
      <Li>Once both fleets are ready, the coin-flip winner fires first. Then take turns firing one shot. ✕ is a hit, a white dot is a miss. You'll be told when you sink a ship.</Li>
      <Li>Sink the whole fleet to win.</Li>
      <Li>Tip: once you hit something, try the squares next to it to find which way the ship runs.</Li>
    </>
  ),
}

export default function Guide({ kind }: { kind: GameKind }) {
  const Content = GUIDES[kind]
  return <View style={{ gap: 10 }}>{Content()}</View>
}

const styles = StyleSheet.create({
  h: { fontSize: 18, fontWeight: '800', color: colors.text, marginTop: 10 },
  p: { fontSize: 15, lineHeight: 22, color: colors.text },
  b: { fontWeight: '800' },
  li: { flexDirection: 'row', gap: 8, paddingRight: 8 },
  diagram: { alignItems: 'center', gap: 6, marginVertical: 4 },
  caption: { fontSize: 13, color: colors.textMuted, textAlign: 'center', maxWidth: 280 },
})
