import { QrCode } from 'lucide-react-native'
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { colors, radii } from '../theme/mobile-theme'
import { themedStyleSheet } from '../theme/themed-styles'
import { useMobileColorScheme } from '../theme/use-mobile-color-scheme'

export function MobileHomeEmptyState(props: {
  bottomInset: number
  contentMaxWidth: number
  isWideLayout: boolean
  onPairDesktop: () => void
}) {
  const t = useMobileTranslation()
  useMobileColorScheme()
  const { height } = useWindowDimensions()
  const compact = height < 640
  // 안내 문단 · 연결 방법은 두지 않는다(12-14 사용자 「모든 안내문구 최소화」). 제목과 단추만.
  return (
    <ScrollView
      contentContainerStyle={[
        styles.emptyContainer,
        { paddingBottom: props.bottomInset },
        props.isWideLayout && {
          maxWidth: props.contentMaxWidth,
          width: '100%',
          alignSelf: 'center'
        }
      ]}
    >
      <View style={[styles.emptyHero, compact && styles.emptyHeroCompact]}>
        <Text style={styles.emptyTitle}>{t('home.emptyState.title', 'Connect your desktop')}</Text>
        <Pressable style={styles.primaryButton} onPress={props.onPairDesktop}>
          <QrCode size={17} color={colors.bgBase} />
          <Text style={styles.primaryButtonText}>
            {t('home.emptyState.pairDesktop', 'Pair Desktop')}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  )
}

const styles = themedStyleSheet(() => ({
  emptyContainer: { flexGrow: 1, justifyContent: 'center' },
  emptyHero: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingTop: 48,
    paddingBottom: 96
  },
  emptyHeroCompact: { paddingTop: 24, paddingBottom: 48 },
  emptyTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: 24
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.textPrimary,
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: radii.card
  },
  primaryButtonText: { color: colors.bgBase, fontSize: 15, fontWeight: '700' }
}))
