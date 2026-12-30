import { translate } from '@/i18n/i18n'

/** The default profile's stored label is the fixed English 'Default'; show it in the UI language. */
export function browserProfileDisplayLabel(profile: { scope: string; label: string }): string {
  return profile.scope === 'default'
    ? translate('auto.components.settings.BrowserPane.4399c77caa', 'Default')
    : profile.label
}
