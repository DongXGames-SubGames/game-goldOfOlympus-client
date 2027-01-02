import { computed, ref } from 'vue'
import { createScoreFormatter } from '../../vendor/game-client-sdk/src/index.js'
import messages from './messages.json'

export const LOCALE_FIELDS = { zh: 'chinese', en: 'english', id: 'indonesian', mm: 'burmese' } as const
export type Locale = keyof typeof LOCALE_FIELDS
export type Key = keyof typeof messages
const dictionary = messages satisfies Record<Key, Record<(typeof LOCALE_FIELDS)[Locale], string>>
export const languages: { value: Locale; name: string }[] = [
  { value: 'zh', name: '简体中文' },
  { value: 'en', name: 'English' },
  { value: 'id', name: 'Bahasa Indonesia' },
  { value: 'mm', name: 'မြန်မာ' },
]
const storageKey = 'gold-of-olympus.locale'
function normalize(value: string | null): Locale | undefined {
  const code = value?.toLowerCase().split(/[-_]/)[0]
  if (code === 'my') return 'mm'
  if (code === 'zh' || code === 'en' || code === 'id' || code === 'mm') return code
}
let stored: string | null = null
try {
  stored = localStorage.getItem(storageKey)
} catch {}
const params = new URLSearchParams(location.search)
export const locale = ref<Locale>(
  normalize(params.get('lang')) ??
    normalize(params.get('language')) ??
    normalize(stored) ??
    normalize(navigator.language) ??
    'en',
)
const htmlLang = () => (locale.value === 'mm' ? 'my' : locale.value)
document.documentElement.lang = htmlLang()
export const t = (key: Key) => dictionary[key][LOCALE_FIELDS[locale.value]]
const intl = computed(() => ({ zh: 'zh-CN', id: 'id-ID', mm: 'my-MM', en: 'en-US' })[locale.value])
const coins = computed(() =>
  createScoreFormatter({ scoreUnit: '100', displayDecimals: 2, numberLocale: intl.value }),
)
export const money = (cents: number) => coins.value(cents)
const date = computed(() => new Intl.DateTimeFormat(intl.value, { dateStyle: 'short' }))
const time = computed(() => new Intl.DateTimeFormat(intl.value, { timeStyle: 'medium' }))
export const formatDate = (timestamp: number) => date.value.format(timestamp)
export const formatTime = (timestamp: number) => time.value.format(timestamp)

export function setLocale(value: Locale) {
  locale.value = value
  document.documentElement.lang = htmlLang()
  try {
    localStorage.setItem(storageKey, value)
  } catch {}
  const url = new URL(location.href)
  url.searchParams.set('lang', value)
  history.replaceState(history.state, '', url)
}
