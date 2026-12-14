import { LoginScreen, useAuth } from '@runners-im/app-kit'
import { Stack, useRouter } from 'expo-router'
import { useEffect } from 'react'

const icon = require('../assets/icon.png')

export default function SignInRoute() {
  const { status } = useAuth()
  const router = useRouter()
  // 로그인하면 머리줄 단추가 판다 + 별명으로 바뀐 홈으로 돌아간다.
  useEffect(() => {
    if (status === 'signedIn' && router.canGoBack()) {
      router.back()
    }
  }, [status, router])
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: '' }} />
      <LoginScreen icon={icon} />
    </>
  )
}
