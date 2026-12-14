import { configureKit, initI18n } from '@runners-im/app-kit'
import i18next from 'i18next'
import { getMobileUiLocale, subscribeMobileUiLanguage } from '../i18n/mobile-i18n'

// RUNNERS 계정(로그인 · 계정 화면)은 Split · Monitor · Remotrol 휴대폰과 같은 kit 부품을 쓴다
// (2026-12-10 사용자 답 「휴대폰 앱 통일 묶음」 2A). 로그인은 고르는 것이라 컴퓨터 연결(QR 페어링)과 닿지 않는다.
// kit 문구는 전역 i18next 를 쓰고 Prompt 문구는 따로 만든 mobileI18n 을 쓰므로 둘이 부딪치지 않는다.
// 휴대폰 언어 이름(zh-Hans · zh-Hant 등)은 kit 과 같아서 그대로 넘긴다.
configureKit({
  projectName: 'PROMPT',
  ...(process.env.EXPO_PUBLIC_API_URL ? { apiUrl: process.env.EXPO_PUBLIC_API_URL } : {})
})

void initI18n().then(() => i18next.changeLanguage(getMobileUiLocale()))

subscribeMobileUiLanguage(() => {
  void i18next.changeLanguage(getMobileUiLocale())
})
