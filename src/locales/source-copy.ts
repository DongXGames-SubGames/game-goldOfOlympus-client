import { t, type Key } from './i18n'
type SourceKey<K> = K extends `copy_${infer Name}` ? Name : never
export type CopyKey = SourceKey<Key>
export const copy = (key: CopyKey) => t(`copy_${key}`)
