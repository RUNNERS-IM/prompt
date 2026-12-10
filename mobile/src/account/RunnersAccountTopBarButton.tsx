import { AccountHeaderButton, useAuth } from '@runners-im/app-kit'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Pressable, Text } from 'react-native'
import { colors } from '../theme/mobile-theme'
import { themedStyleSheet } from '../theme/themed-styles'

/** 홈 머리줄 오른쪽: 로그인 전에는 「로그인」, 로그인 뒤에는 판다 + 별명(누르면 계정 화면). */
export function RunnersAccountTopBarButton() {
  const { status } = useAuth()
  const router = useRouter()
  const { t } = useTranslation('kit')
  if (status === 'signedIn') {
    return <AccountHeaderButton onPress={() => router.push('/account')} />
  }
  if (status !== 'signedOut') {
    return null
  }
  return (
    <Pressable
      style={({ pressed }) => [styles.signIn, pressed && styles.signInPressed]}
      onPress={() => router.push('/sign-in')}
      hitSlop={6}
      accessibilityRole="button"
    >
      <Text style={styles.signInText}>{t('login.submit')}</Text>
    </Pressable>
  )
}

const styles = themedStyleSheet(() => ({
  signIn: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center'
  },
  signInPressed: { backgroundColor: colors.bgRaised },
  signInText: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' }
}))
