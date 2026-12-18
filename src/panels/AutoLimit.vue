<script setup lang="ts">
import type { LimitMode } from '../game/autoplay';
import { copy } from '../locales/source-copy';

defineProps<{ label: string }>();
const mode = defineModel<LimitMode>('mode', { required: true });
const amount = defineModel<string>({ required: true });

function preset(value: number) {
  mode.value = 'multiple';
  amount.value = String(value);
}
</script>

<template>
  <div class="source-auto-limit">
    <h3>{{ label }}</h3>
    <div class="limit-presets">
      <button
        v-for="n in [0, 20, 50, 100]"
        :key="n"
        :class="{ selected: mode === 'multiple' && amount === String(n) }"
        @click="preset(n)"
      >{{ n === 0 ? copy('noLimit') : `${n}×` }}</button>
    </div>
    <div class="auto-limit">
      <select v-model="mode" :aria-label="`${label} ${copy('amount')}`">
        <option value="multiple">{{ copy('multiple') }}</option>
        <option value="amount">{{ copy('custom') }}</option>
      </select>
      <input v-model="amount" inputmode="decimal" :aria-label="label">
    </div>
  </div>
</template>
