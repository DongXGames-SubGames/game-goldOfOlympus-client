<script setup lang="ts">
import { Check } from 'lucide-vue-next'
import { languages, locale, setLocale, t, type Key, type Locale } from '../locales/i18n'
import type { Scenario } from '../game/rules'
import type { Preview } from './previews'
import { previews } from './previews'
defineProps<{ scenario: Scenario; expanded: boolean }>()
defineEmits<{ choose: [value: Scenario]; preview: [value: Preview] }>()
const cases: [Scenario, Key][] = [
  ['random', 'random'],
  ['no-win', 'noWin'],
  ['win', 'sampleWin'],
  ['multiplier', 'sampleMultiplier'],
  ['free', 'sampleFree'],
]
</script>
<template>
  <div v-if="expanded" class="tools">
    <label
      >{{ t('language') }}
      <select
        data-testid="debug-locale"
        :value="locale"
        @change="setLocale(($event.target as HTMLSelectElement).value as Locale)"
      >
        <option v-for="language of languages" :key="language.value" :value="language.value">
          {{ language.name }}
        </option>
      </select>
    </label>
    <h3>{{ t('previewOnly') }}</h3>
    <div class="previews">
      <button
        v-for="sample in previews"
        :key="sample.id"
        :data-testid="'preview-' + sample.id"
        @click="$emit('preview', sample)"
      >
        {{ sample.kind === 'bigwin' ? sample.title : t(sample.kind === 'free' ? 'zeusPower' : 'totalWin') }}
      </button>
    </div>
    <h3>{{ t('nextRound') }}</h3>
  </div>
  <button
    v-for="[value, key] in cases"
    :key="value"
    :data-testid="'scenario-' + value"
    class="language-option"
    :class="{ selected: scenario === value }"
    @click="$emit('choose', value)"
  >
    <span>{{ t(key) }}</span
    ><Check v-if="scenario === value" />
  </button>
</template>
<style scoped>
.tools label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
select {
  padding: 14px 24px;
  border: 2px solid #78716c;
  border-radius: 12px;
  color: white;
  background: #313132;
  max-width: 63%;
}
h3 {
  font-size: 0.95em;
  color: #fedb94;
  margin: 25px 0 16px;
  font-weight: 500;
}
.previews {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.previews button {
  background: #503e2c;
  padding: 16px 8px;
  min-height: 90px;
  border: 2px solid #997444;
  border-radius: 10px;
  font-size: 0.94em;
}
.previews button:hover {
  background: #755332;
}
</style>
