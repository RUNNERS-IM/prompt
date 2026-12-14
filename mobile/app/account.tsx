import { AccountScreen, useAuth } from '@runners-im/app-kit'
import { Stack, useRouter } from 'expo-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

export default function AccountRoute() {
  const { status } = useAuth()
  const router = useRouter()
  const { t } = useTranslation('kit')
  // 로그아웃하면 홈으로 돌아간다. 컴퓨터 연결은 그대로 남는다.
  useEffect(() => {
    if (status === 'signedOut' && router.canGoBack()) {
      router.back()
    }
  }, [status, router])
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: t('account.title') }} />
      <AccountScreen />
    </>
  )
}
