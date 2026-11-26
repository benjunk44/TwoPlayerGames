// Sends "your turn" push notifications when a game changes.
// Deployed with `npm run deploy` (needs the Firebase Blaze plan; normal use stays in the free tier).
const { onDocumentWritten } = require('firebase-functions/v2/firestore')
const { logger } = require('firebase-functions')
const { initializeApp } = require('firebase-admin/app')
const { getFirestore, FieldValue } = require('firebase-admin/firestore')
const { getMessaging } = require('firebase-admin/messaging')

initializeApp()

const GAME_NAMES = { word: 'Tile Words', checkers: 'Checkers' }
const APP_URL = process.env.APP_URL || `https://${process.env.GCLOUD_PROJECT}.web.app`

function describeLast(state, names) {
  const last = state.history[state.history.length - 1]
  if (!last) return ''
  const who = names[last.player]
  if (last.type === 'play') return `${who} played ${(last.words || []).join(', ')} for ${last.score}.`
  if (last.type === 'exchange') return `${who} swapped tiles.`
  if (last.type === 'pass') return `${who} passed.`
  if (last.type === 'resign') return `${who} resigned.`
  if (last.type === 'move') {
    if (last.captures) return `${who} jumped ${last.captures} piece${last.captures === 1 ? '' : 's'}${last.promoted ? ' and got a king' : ''}.`
    return last.promoted ? `${who} got a king.` : `${who} moved.`
  }
  return ''
}

function describeResult(state, names) {
  if (state.winner === null || state.winner === undefined) return "It's a tie."
  return `${names[state.winner]} wins!`
}

/** Exported for tests: which notifications a game change should produce. */
function notificationsFor(before, after) {
  if (!after) return []
  const game = GAME_NAMES[after.kind] || 'your game'
  const names = after.playerNames || []
  const uids = after.playerUids || []

  // Opponent joined an invite.
  if (before && before.status === 'waiting' && after.status === 'active') {
    const firstUp = after.turnUid === uids[0]
    return [{ uid: uids[0], title: `${names[1]} joined your ${game} game`, body: firstUp ? "You go first — it's your turn!" : `${names[1]} goes first.` }]
  }
  // Rematch created with both players already in it.
  if (!before && after.status === 'active' && uids.length === 2) {
    return [{ uid: uids[1], title: `${names[0]} started a ${game} rematch`, body: after.turnUid === uids[1] ? "You go first — it's your turn!" : `${names[0]} goes first.` }]
  }
  if (!before || !(after.version > before.version)) return []

  const state = JSON.parse(after.stateJson)
  const last = state.history[state.history.length - 1]
  if (!last) return []
  const opponentUid = uids[last.player === 0 ? 1 : 0]
  const text = describeLast(state, names)

  if (after.status === 'finished') {
    return [{ uid: opponentUid, title: `${game}: game over`, body: `${text} ${describeResult(state, names)}`.trim() }]
  }
  if (after.turnUid && after.turnUid !== before.turnUid) {
    return [{ uid: after.turnUid, title: `Your turn in ${game}`, body: text }]
  }
  return []
}

async function send(gameId, note) {
  const db = getFirestore()
  const userRef = db.collection('users').doc(note.uid)
  const user = await userRef.get()
  const tokens = (user.exists && user.get('fcmTokens')) || []
  if (tokens.length === 0) return

  const response = await getMessaging().sendEachForMulticast({
    tokens,
    notification: { title: note.title, body: note.body },
    webpush: {
      notification: { icon: `${APP_URL}/icon-192.png`, tag: gameId, renotify: true },
      fcmOptions: { link: `${APP_URL}/game/${gameId}` },
    },
  })

  // Forget devices that uninstalled the app or revoked permission.
  const dead = []
  response.responses.forEach((r, i) => {
    const code = r.error && r.error.code
    if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') {
      dead.push(tokens[i])
    } else if (r.error) {
      logger.warn('push failed', { code, message: r.error.message })
    }
  })
  if (dead.length) await userRef.update({ fcmTokens: FieldValue.arrayRemove(...dead) })
}

exports.notifyTurn = onDocumentWritten('games/{gameId}', async (event) => {
  const before = event.data.before.exists ? event.data.before.data() : null
  const after = event.data.after.exists ? event.data.after.data() : null
  const notes = notificationsFor(before, after)
  await Promise.all(notes.filter((n) => n.uid).map((n) => send(event.params.gameId, n)))
})

exports.notificationsFor = notificationsFor
