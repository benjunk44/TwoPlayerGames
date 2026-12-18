import { useEffect, useMemo, useState } from 'react'
import { Modal, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import GameArt from '../src/components/GameArt'
import GameSections from '../src/components/GameList'
import InfoButton, { type PageInfo } from '../src/components/InfoButton'
import { PAGE_INFO } from '../src/lib/pageInfo'
import PushCard from '../src/components/PushCard'
import TextField from '../src/components/TextField'
import { Button } from '../src/components/Screen'
import { GAMES, GAME_KINDS, type GameKind } from '../src/games'
import { useAuth } from '../src/lib/AuthContext'
import { signOutUser } from '../src/lib/auth'
import { isFirebaseConfigured } from '../src/lib/firebaseConfig'
import { acceptInvite, cancelGame, isYourTurn, type Game } from '../src/lib/games'
import { disablePush, setYourTurnCount } from '../src/lib/notifications'
import { addFriendByCode, ensureProfile, type Profile } from '../src/lib/social'
import { SCORING_KINDS, useFriends, type Friend } from '../src/lib/useFriends'
import { useMyGames } from '../src/lib/useGames'
import { AI_LEVELS, type AiLevel } from '../src/games/checkers/ai'
import { isMuted, playSound, setMuted } from '../src/lib/sounds'
import { colors } from '../src/lib/theme'

type Tab = 'new' | 'current' | 'friends'
let lastTab: Tab = 'new' // remembered while the app is open
const seenInvites = new Set<string>() // invitations already popped up this session

export default function Home() {
  const { user } = useAuth()
  const { games, visible, error } = useMyGames()
  const insets = useSafeAreaInsets()
  const [tab, setTabState] = useState<Tab>(lastTab)
  const setTab = (t: Tab) => {
    lastTab = t
    setTabState(t)
  }
  const [profile, setProfile] = useState<Profile | null>(null)

  useEffect(() => {
    if (!user) return setProfile(null)
    ensureProfile(user).then(setProfile).catch(() => {})
  }, [user])

  const incoming = games.filter((g) => g.status === 'invited' && g.playerUids[1] === user?.uid)
  const yourTurn = games.filter((g) => g.mode === 'online' && isYourTurn(g, user?.uid)).length
  const badge = yourTurn + incoming.length
  useEffect(() => setYourTurnCount(badge), [badge])

  // Pop up new invitations once per session.
  const popup = incoming.find((g) => !seenInvites.has(g.id))
  const [busyInvite, setBusyInvite] = useState(false)

  async function accept(g: Game) {
    if (!user) return
    setBusyInvite(true)
    try {
      await acceptInvite(user, g.id)
      seenInvites.add(g.id)
      router.push(`/game/${g.id}`)
    } finally {
      setBusyInvite(false)
    }
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.content}>
        {tab === 'new' && <NewGameTab signedIn={!!user} />}
        {tab === 'current' && <CurrentTab games={visible} uid={user?.uid} error={error} onAccept={accept} />}
        {tab === 'friends' && <FriendsTab games={games} profile={profile} />}
      </ScrollView>

      <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {(
          [
            ['new', '🎲', 'New Game'],
            ['current', '🕹️', 'Current Games'],
            ['friends', '👥', 'Friends'],
          ] as const
        ).map(([id, icon, label]) => (
          <Pressable key={id} style={styles.tabButton} onPress={() => setTab(id)} accessibilityLabel={`${label} tab`}>
            <View>
              <Text style={[styles.tabIcon, tab !== id && { opacity: 0.55 }]}>{icon}</Text>
              {id === 'current' && badge > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{badge}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.tabLabel, tab === id && styles.tabLabelOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <Modal visible={!!popup} transparent animationType="fade" onRequestClose={() => popup && seenInvites.add(popup.id)}>
        {popup && (
          <View style={styles.modalBackdrop}>
            <View style={styles.modal}>
              <GameArt kind={popup.kind} />
              <Text style={styles.modalTitle}>
                {popup.playerNames[0]} invited you to {GAMES[popup.kind].name}!
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Decline"
                    variant="secondary"
                    disabled={busyInvite}
                    onPress={async () => {
                      seenInvites.add(popup.id)
                      setBusyInvite(true)
                      try {
                        await cancelGame(popup.id)
                      } finally {
                        setBusyInvite(false)
                      }
                    }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Later"
                    variant="secondary"
                    onPress={() => {
                      seenInvites.add(popup.id)
                      setTab('current')
                    }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button label={busyInvite ? 'Starting…' : 'Accept'} disabled={busyInvite} onPress={() => accept(popup)} />
                </View>
              </View>
            </View>
          </View>
        )}
      </Modal>
    </View>
  )
}

// ---------------- New Game ----------------

function NewGameTab({ signedIn }: { signedIn: boolean }) {
  const { user } = useAuth()
  return (
    <>
      <View style={styles.hero}>
        <View style={styles.pageTitleRow}>
          <Text style={styles.title}>Two Player Games</Text>
          <InfoButton info={PAGE_INFO.newGame} />
        </View>
        <Text style={styles.subtitle}>Pick a game</Text>
      </View>
      <View style={styles.grid}>
        {GAME_KINDS.map((kind) => (
          <Pressable key={kind} style={styles.gridCard} onPress={() => router.push(`/play/${kind}`)} accessibilityLabel={`game ${GAMES[kind].name}`}>
            <GameArt kind={kind} />
            <Text style={styles.gridTitle} numberOfLines={2}>
              {GAMES[kind].name}
            </Text>
          </Pressable>
        ))}
      </View>
      {user && <PushCard uid={user.uid} />}
      {!signedIn && (
        <View style={styles.account}>
          {isFirebaseConfigured ? (
            <Pressable onPress={() => router.push('/sign-in')}>
              <Text style={styles.link}>Sign in to play online</Text>
            </Pressable>
          ) : (
            <Text style={styles.muted}>Online play isn't set up yet — you can still play on this phone.</Text>
          )}
        </View>
      )}
    </>
  )
}

// ---------------- Current Games ----------------

function CurrentTab({
  games,
  uid,
  error,
  onAccept,
}: {
  games: Game[]
  uid?: string
  error: string | null
  onAccept: (g: Game) => Promise<void>
}) {
  const incoming = games.filter((g) => g.status === 'invited' && g.playerUids[1] === uid)
  const outgoing = games.filter((g) => g.status === 'invited' && g.playerUids[0] === uid)
  const rest = games.filter((g) => g.status !== 'invited')
  const [busy, setBusy] = useState<string | null>(null)

  async function run(id: string, fn: () => Promise<void>) {
    setBusy(id)
    try {
      await fn()
    } catch {
      // The live list will show the real state.
    } finally {
      setBusy(null)
    }
  }

  const invitations = (
    <>
      {incoming.map((g) => (
        <View key={g.id} style={[styles.row, styles.inviteRow]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{g.playerNames[0]} invited you</Text>
            <Text style={styles.rowDetail}>{GAMES[g.kind].name}</Text>
          </View>
          <Pressable onPress={() => run(g.id, () => cancelGame(g.id))} disabled={!!busy} style={styles.smallButton}>
            <Text style={styles.smallButtonText}>Decline</Text>
          </Pressable>
          <Pressable onPress={() => run(g.id, () => onAccept(g))} disabled={!!busy} style={[styles.smallButton, styles.smallPrimary]}>
            <Text style={[styles.smallButtonText, { color: '#fff' }]}>{busy === g.id ? '…' : 'Accept'}</Text>
          </Pressable>
        </View>
      ))}
      {outgoing.map((g) => (
        <View key={g.id} style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Waiting for {g.playerNames[1]} to accept</Text>
            <Text style={styles.rowDetail}>{GAMES[g.kind].name} · invite you sent</Text>
          </View>
          <Pressable onPress={() => run(g.id, () => cancelGame(g.id))} disabled={!!busy} style={styles.smallButton}>
            <Text style={styles.smallButtonText}>Cancel</Text>
          </Pressable>
        </View>
      ))}
    </>
  )

  return (
    <>
      <PageTitle title="Current Games" info={PAGE_INFO.current} />
      {error && <Text style={styles.error}>{error}</Text>}
      <GameSections
        games={rest}
        uid={uid}
        showGameName
        extra={[{ id: 'invitations', title: 'Invitations', count: incoming.length + outgoing.length, content: invitations }]}
      />
      {games.length === 0 && <Text style={styles.empty}>No games yet — start one from the New Game tab.</Text>}
    </>
  )
}

function PageTitle({ title, info }: { title: string; info: PageInfo }) {
  return (
    <View style={styles.pageTitleRow}>
      <Text style={styles.pageTitle}>{title}</Text>
      <InfoButton info={info} />
    </View>
  )
}

// ---------------- Friends ----------------

function FriendsTab({ games, profile }: { games: Game[]; profile: Profile | null }) {
  const { user } = useAuth()
  const { friends, highScores } = useFriends(games)
  const [code, setCode] = useState('')
  const [adding, setAdding] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [open, setOpen] = useState<string | null>(null)

  if (!user) {
    return (
      <>
        <PageTitle title="Friends" info={PAGE_INFO.friends} />
        <Text style={styles.muted}>Sign in to add friends, invite them to games, and see your records.</Text>
        {isFirebaseConfigured && <Button label="Sign in" onPress={() => router.push('/sign-in')} />}
        <ComputerRecords games={games} />
      </>
    )
  }

  async function add() {
    setAdding(true)
    setMessage(null)
    try {
      const name = await addFriendByCode(user!, code)
      setMessage({ ok: true, text: `You're now friends with ${name}!` })
      setCode('')
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message })
    } finally {
      setAdding(false)
    }
  }

  async function signOut() {
    await disablePush(user!.uid)
    await signOutUser()
  }

  return (
    <>
      <PageTitle title="Friends" info={PAGE_INFO.friends} />

      <View style={styles.codeCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.codeLabel}>Your friend code</Text>
          <Text style={styles.code}>{profile?.friendCode ?? '······'}</Text>
        </View>
        {profile && (
          <Pressable
            style={[styles.smallButton, styles.smallPrimary]}
            onPress={() =>
              Share.share({ message: `Add me on Two Player Games! My friend code is ${profile.friendCode}` })
            }
          >
            <Text style={[styles.smallButtonText, { color: '#fff' }]}>Share</Text>
          </Pressable>
        )}
      </View>

      <View style={styles.addRow}>
        <View style={{ flex: 1 }}>
          <TextField
            label="Add a friend by their code"
            value={code}
            onChangeText={(t) => setCode(t.toUpperCase())}
            autoCapitalize="characters"
            maxLength={6}
            placeholder="ABC234"
          />
        </View>
        <Pressable onPress={add} disabled={adding || code.trim().length !== 6} style={[styles.addButton, (adding || code.trim().length !== 6) && { opacity: 0.4 }]}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>{adding ? '…' : 'Add'}</Text>
        </Pressable>
      </View>
      {message && <Text style={message.ok ? styles.okText : styles.error}>{message.text}</Text>}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Your high scores</Text>
        <View style={styles.scoreGrid}>
          {SCORING_KINDS.map((k) => (
            <View key={k} style={styles.scoreCell}>
              <Text style={styles.scoreGame}>{GAMES[k].name}{k === 'caljo' ? ' (best win)' : ''}</Text>
              <Text style={styles.scoreValue}>{highScores[k]?.score ?? '—'}</Text>
              {highScores[k] && <Text style={styles.scoreVs}>vs {highScores[k]!.vs}</Text>}
            </View>
          ))}
        </View>
      </View>

      <ComputerRecords games={games} />

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Your friends</Text>
        {friends.length === 0 && <Text style={styles.muted}>Play someone online or add their friend code, and they'll appear here.</Text>}
        {friends.map((f) => (
          <FriendRow key={f.uid} friend={f} open={open === f.uid} onToggle={() => setOpen(open === f.uid ? null : f.uid)} />
        ))}
      </View>

      <SoundSetting />

      <View style={styles.account}>
        <Text style={styles.muted}>Signed in as {user.displayName || user.email}</Text>
        <Pressable onPress={signOut}>
          <Text style={styles.link}>Sign out</Text>
        </Pressable>
      </View>
    </>
  )
}

/** Your record against the computer, per game and difficulty (finished games, hidden ones included). */
function ComputerRecords({ games }: { games: Game[] }) {
  const rows = new Map<string, { kind: GameKind; level: number; w: number; l: number; t: number }>()
  for (const g of games) {
    if (!g.ai || g.status !== 'finished') continue
    const key = `${g.kind}:${g.ai.level}`
    const r = rows.get(key) ?? { kind: g.kind, level: g.ai.level, w: 0, l: 0, t: 0 }
    const human = g.ai.seat === 0 ? 1 : 0
    if (g.state.winner === null) r.t++
    else if (g.state.winner === human) r.w++
    else r.l++
    rows.set(key, r)
  }
  const list = [...rows.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.level - b.level)
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Vs the computer</Text>
      {list.length === 0 ? (
        <Text style={styles.muted}>No finished games against the computer yet — try Checkers → Play the computer.</Text>
      ) : (
        <View style={styles.statTable}>
          <View style={styles.statRow}>
            <Text style={[styles.statHead, { flex: 2.4, textAlign: 'left' }]}>Game · level</Text>
            {['Won', 'Lost', 'Tied'].map((h) => (
              <Text key={h} style={styles.statHead}>
                {h}
              </Text>
            ))}
          </View>
          {list.map((r) => (
            <View key={`${r.kind}${r.level}`} style={styles.statRow}>
              <Text style={[styles.statCell, { flex: 2.4, textAlign: 'left' }]}>
                {GAMES[r.kind].name} · {r.level} {AI_LEVELS[r.level as AiLevel].name}
              </Text>
              {[r.w, r.l, r.t].map((n, i) => (
                <Text key={i} style={styles.statCell}>
                  {n}
                </Text>
              ))}
            </View>
          ))}
        </View>
      )}
    </View>
  )
}

/** One sound on/off switch for every game (saved on this phone). */
function SoundSetting() {
  const [muted, setMutedState] = useState(isMuted)
  return (
    <Pressable
      style={styles.row}
      onPress={() => {
        setMuted(!muted)
        setMutedState(!muted)
        if (muted) playSound('chime')
      }}
      accessibilityLabel="sound effects"
    >
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{muted ? '🔇' : '🔊'} Sound effects</Text>
        <Text style={styles.rowDetail}>For every game, on this phone</Text>
      </View>
      <View style={[styles.switch, !muted && styles.switchOn]}>
        <View style={[styles.knob, !muted && styles.knobOn]} />
      </View>
    </Pressable>
  )
}

function FriendRow({ friend, open, onToggle }: { friend: Friend; open: boolean; onToggle: () => void }) {
  const t = friend.total
  const kinds = useMemo(() => GAME_KINDS.filter((k) => friend.byGame[k]), [friend])
  return (
    <Pressable style={styles.row} onPress={onToggle} accessibilityLabel={`friend ${friend.name}`}>
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={[styles.rowTitle, { flex: 1 }]}>{friend.name}</Text>
          <Text style={styles.rowDetail}>
            {t.played === 0 ? 'No finished games yet' : `${t.wins}W · ${t.losses}L${t.ties ? ` · ${t.ties}T` : ''}`}
          </Text>
          <Text style={styles.chevron}>{open ? '⌃' : '⌄'}</Text>
        </View>
        {open && (
          <View style={styles.statTable}>
            <View style={styles.statRow}>
              <Text style={[styles.statHead, { flex: 2 }]}>Game</Text>
              {['Played', 'Won', 'Lost', 'Tied'].map((h) => (
                <Text key={h} style={styles.statHead}>
                  {h}
                </Text>
              ))}
            </View>
            {kinds.length === 0 && <Text style={[styles.muted, { padding: 8 }]}>No finished games together yet.</Text>}
            {kinds.map((k: GameKind) => {
              const r = friend.byGame[k]!
              return (
                <View key={k} style={styles.statRow}>
                  <Text style={[styles.statCell, { flex: 2, textAlign: 'left' }]}>{GAMES[k].name}</Text>
                  {[r.played, r.wins, r.losses, r.ties].map((n, i) => (
                    <Text key={i} style={styles.statCell}>
                      {n}
                    </Text>
                  ))}
                </View>
              )
            })}
          </View>
        )}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingBottom: 32, gap: 16, maxWidth: 560, width: '100%', alignSelf: 'center' },
  hero: { paddingTop: 8, gap: 2 },
  title: { fontSize: 32, fontWeight: '800', color: colors.text, flexShrink: 1 },
  subtitle: { fontSize: 16, color: colors.textMuted },
  pageTitle: { fontSize: 28, fontWeight: '800', color: colors.text },
  pageTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  gridCard: {
    width: '47.5%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 14,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  gridTitle: { fontSize: 16, fontWeight: '800', color: colors.text, textAlign: 'center' },
  section: { gap: 8 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  row: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  inviteRow: { borderColor: colors.accent, borderWidth: 2 },
  rowTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  rowDetail: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  chevron: { fontSize: 16, color: colors.textMuted, marginLeft: 8 },
  smallButton: { borderRadius: 999, borderWidth: 1, borderColor: colors.border, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: colors.surface },
  smallPrimary: { backgroundColor: colors.accent, borderColor: colors.accent },
  smallButtonText: { fontWeight: '700', color: colors.text },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 12 },
  error: { color: colors.danger },
  okText: { color: colors.accent, fontWeight: '600' },
  codeCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.accentSoft, borderRadius: 14, padding: 14 },
  codeLabel: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  code: { fontSize: 30, fontWeight: '800', letterSpacing: 5, color: colors.text },
  addRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  addButton: { backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 18 },
  scoreGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  scoreCell: { width: '48%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.border },
  scoreGame: { fontSize: 13, color: colors.textMuted, fontWeight: '600' },
  scoreValue: { fontSize: 24, fontWeight: '800', color: colors.text },
  scoreVs: { fontSize: 12, color: colors.textMuted },
  statTable: { borderRadius: 8, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  statRow: { flexDirection: 'row', paddingVertical: 6, paddingHorizontal: 8, borderBottomWidth: 1, borderColor: colors.border },
  statHead: { flex: 1, fontSize: 11, fontWeight: '700', color: colors.textMuted, textAlign: 'right' },
  statCell: { flex: 1, fontSize: 14, color: colors.text, textAlign: 'right' },
  tabBar: { flexDirection: 'row', borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingTop: 8 },
  tabButton: { flex: 1, alignItems: 'center', gap: 2 },
  tabIcon: { fontSize: 22 },
  tabLabel: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  tabLabelOn: { color: colors.accent, fontWeight: '800' },
  badge: {
    position: 'absolute',
    top: -6,
    right: -14,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#D93025',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  modal: { backgroundColor: colors.surface, borderRadius: 16, padding: 20, gap: 14, width: '100%', maxWidth: 380, alignItems: 'center' },
  modalTitle: { fontSize: 19, fontWeight: '800', color: colors.text, textAlign: 'center' },
  account: { alignItems: 'center', gap: 4, marginTop: 8 },
  switch: { width: 48, height: 28, borderRadius: 14, backgroundColor: colors.border, padding: 3, justifyContent: 'center' },
  switchOn: { backgroundColor: colors.accent },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' },
  knobOn: { alignSelf: 'flex-end' },
  muted: { color: colors.textMuted, fontSize: 14 },
  link: { color: colors.accent, fontSize: 15, fontWeight: '600', padding: 8 },
})
