import { Text } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import Screen from '../../src/components/Screen'
import Guide from '../../src/components/Guides'
import { GAMES, isGameKind } from '../../src/games'
import { colors } from '../../src/lib/theme'

export default function Rules() {
  const { kind } = useLocalSearchParams<{ kind: string }>()
  if (!isGameKind(kind)) {
    return (
      <Screen title="How to play" back>
        <Text style={{ color: colors.textMuted }}>Unknown game.</Text>
      </Screen>
    )
  }
  return (
    <Screen title={`How to play ${GAMES[kind].name}`} back>
      <Guide kind={kind} />
    </Screen>
  )
}
