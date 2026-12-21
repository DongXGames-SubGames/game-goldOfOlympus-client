<script setup lang="ts">
import { ref } from 'vue'
import { Minus, Plus } from 'lucide-vue-next'
import { BETS } from '../../game/rules'
import { money, t } from '../../locales/i18n'
const props = defineProps<{ bet: number }>()
defineEmits<{ confirm: [amount: number]; cancel: [] }>()
const index = ref(BETS.indexOf(props.bet))
function adjust(direction: number) {
  index.value = Math.max(0, Math.min(BETS.length - 1, index.value + direction))
}
let pointer: number | undefined,
  start = 0
function down(e: PointerEvent) {
  if (e.button !== 0 || !e.isPrimary) return
  pointer = e.pointerId

  start = e.clientY
  ;(e.currentTarget as HTMLElement).setPointerCapture(pointer)
}
function move(e: PointerEvent) {
  if (pointer !== e.pointerId) return
  const delta = start - e.clientY
  const step = Math.max(14, (e.currentTarget as HTMLElement).getBoundingClientRect().height * 0.32)
  const ticks = Math.trunc(delta / step)
  if (!ticks) return

  adjust(ticks)
  start -= ticks * step
}
function release() {
  pointer = undefined
}
</script>
<template>
  <p class="muted-text">{{ t('betDraft') }}</p>
  <div
    class="bet-picker"
    @wheel.prevent="adjust(Math.sign($event.deltaY))"
    @keydown.up.prevent="adjust(1)"
    @keydown.down.prevent="adjust(-1)"
  >
    <button @click="adjust(-1)" :disabled="index === 0" :aria-label="t('bet') + ' −'"><Minus /></button>
    <strong
      role="slider"
      tabindex="0"
      :aria-label="t('bet')"
      :aria-valuenow="BETS[index] / 100"
      :aria-valuemin="BETS[0] / 100"
      :aria-valuemax="BETS[BETS.length - 1] / 100"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="release"
      @pointercancel="release"
      @lostpointercapture="release"
      >{{ money(BETS[index]) }}</strong
    >
    <button @click="adjust(1)" :disabled="index === BETS.length - 1" :aria-label="t('bet') + ' +'">
      <Plus />
    </button>
  </div>
  <div class="bet-options">
    <button v-for="(value, i) in BETS" :key="value" :class="{ selected: i === index }" @click="index = i">
      {{ money(value) }}
    </button>
  </div>
  <div class="button-pair">
    <button class="secondary-button" @click="$emit('cancel')">{{ t('cancel') }}</button>
    <button class="gold-button" @click="$emit('confirm', BETS[index])">{{ t('confirm') }}</button>
  </div>
</template>
<style scoped>
.bet-picker strong {
  flex: 1;
  text-align: center;
  cursor: ns-resize;
  touch-action: none;
}
</style>
