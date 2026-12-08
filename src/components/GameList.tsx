import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { GAMES } from '../games'
import { isYourTurn, type Game } from '../lib/games'
import { colors } from '../lib/theme'
import { useMyGames } from '../lib/useGames'

// Which sections are collapsed, remembered while the app is open.
const collapsed = new Set<string>()

/**
 * Groups games into Your turn / Waiting on them / (extra sections) / Finished.
 * `extra` sections (e.g. Invitations) go just before Finished.
 */
export default function GameSections({
  games,
  uid,
  showGameName,
  extra,
}: {
  games: Game[]
  uid?: string
  showGameName?: boolean
  extra?: { id: string; title: string; count: number; content: ReactNode }[]
}) {
  const active = games.filter((g) => g.status !== 'invited')
  const yourTurn = active.filter((g) => isYourTurn(g, uid))
  const theirTurn = active.filter((g) => g.status !== 'finished' && !isYourTurn(g, uid))
  const finished = active.filter((g) => g.status === 'finished').slice(0, 20)
  const rows = (list: Game[]) => list.map((g) => <GameRow key={g.id} game={g} uid={uid} showGameName={showGameName} />)
  return (
    <>
      <Section id="your-turn" title="Your turn" count={yourTurn.length} highlight>
        {rows(yourTurn)}
      </Section>
      <Section id="waiting" title="Waiting on them" count={theirTurn.length}>
        {rows(theirTurn)}
      </Section>
      {extra?.map((x) => (
        <Section key={x.id} id={x.id} title={x.title} count={x.count} highlight={x.id === 'invitations'}>
          {x.content}
        </Section>
      ))}
      <Section id="finished" title="Finished" count={finished.length}>
        {rows(finished)}
      </Section>
    </>
  )
}

/** A collapsible list section with a count bubble. Hidden when empty. */
export function Section({
  id,
  title,
  count,
  highlight,
  children,
}: {
  id: string
  title: string
  count: number
  highlight?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(!collapsed.has(id))
  if (count === 0) return null
  const toggle = () => {
    if (open) collapsed.add(id)
    else collapsed.delete(id)
    setOpen(!open)
  }
  return (
    <View style={styles.section}>
      <Pressable style={styles.sectionHeader} onPress={toggle} accessibilityLabel={`${title} section`}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <View style={[styles.count, highlight && styles.countHot]}>
          <Text style={[styles.countText, highlight && { color: '#fff' }]}>{count}</Text>
        </View>
        <Text style={styles.caret}>{open ? '▾' : '▸'}</Text>
      </Pressable>
      {open && children}
    </View>
  )
}

export function GameRow({ game, uid, showGameName }: { game: Game; uid?: string; showGameName?: boolean }) {
  const { remove } = useMyGames()
  const info = GAMES[game.kind]
  const me = game.mode === 'online' ? (Math.max(0, game.playerUids.indexOf(uid ?? '')) as 0 | 1) : 0
  const them = me === 0 ? 1 : 0
  const title = game.mode === 'local' ? `${game.playerNames[0]} vs ${game.playerNames[1]}` : `vs ${game.playerNames[them] ?? '…'}`
  let detail: string
  if (game.status === 'waiting') detail = `Invite code ${game.inviteCode}`
  else if (game.status === 'invited') detail = me === 1 ? 'Invited you — tap to accept' : 'Invite sent'
  else detail = info.detail(game.state, me, game.mode === 'local') + (game.mode === 'local' ? ' · on this phone' : '')

  // Finished games, unused invite codes and phone games can be removed from the list.
  const removable = game.status === 'finished' || game.status === 'waiting' || (game.mode === 'local' && game.status !== 'invited')
  const removeLabel = game.status === 'waiting' ? 'Cancel code?' : game.mode === 'local' && game.status !== 'finished' ? 'Delete game?' : 'Remove?'

  return (
    <Pressable style={styles.row} onPress={() => router.push(`/game/${game.id}`)}>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowDetail}>
          {showGameName ? `${info.name} · ` : ''}
          {detail}
        </Text>
      </View>
      {removable ? <RemoveButton label={removeLabel} onRemove={() => remove(game)} /> : <Text style={styles.chevron}>›</Text>}
    </Pressable>
  )
}

function RemoveButton({ label, onRemove }: { label: string; onRemove: () => Promise<void> }) {
  const [armed, setArmed] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <Pressable
      hitSlop={8}
      accessibilityLabel="remove game"
      onPress={async (e) => {
        e.stopPropagation?.()
        if (!armed) return setArmed(true)
        setBusy(true)
        try {
          await onRemove()
        } finally {
          setBusy(false)
          setArmed(false)
        }
      }}
      style={[styles.remove, armed && styles.removeArmed]}
    >
      <Text style={[styles.removeText, armed && { color: '#fff' }]}>{busy ? '…' : armed ? label : '✕'}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  count: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  countHot: { backgroundColor: '#D93025' },
  countText: { fontSize: 12, fontWeight: '800', color: colors.text },
  caret: { marginLeft: 'auto', fontSize: 16, color: colors.textMuted },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  row: { backgroundColor: colors.surface, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  rowTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  rowDetail: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  remove: { minWidth: 30, height: 30, borderRadius: 15, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border },
  removeArmed: { backgroundColor: colors.danger, borderColor: colors.danger },
  removeText: { color: colors.textMuted, fontWeight: '800', fontSize: 13 },
  chevron: { fontSize: 24, color: colors.textMuted },
})
