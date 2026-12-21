<script setup lang="ts">
import { art, symbolArt } from '../shared/assets'
import { t } from '../locales/i18n'
import type { Pay } from '../game/rules'
defineProps<{ pays: Pay[]; freeMode: boolean; payOffset: number; money: (amount: number) => string }>()
const emit = defineEmits<{ scroll: [direction: number] }>()
</script>
<template>
  <div class="win-panel">
    <img class="pay-background" :src="art(freeMode ? 'panel_bg1' : 'panel_bg0')" alt="" /><img
      v-for="side in ['top', 'bottom']"
      :key="side"
      class="pay-arrow"
      :class="side"
      :src="art(freeMode ? 'arrow1' : 'arrow0')"
      alt=""
    /><img class="pay-frame" :src="art(freeMode ? 'panel_frame1' : 'panel_frame0')" alt="" />
    <div class="win-panel-content">
      <div
        class="pay-scroll"
        :style="{ transform: `translateY(${Math.max(0, 3 - pays.length) * 60 - payOffset * 60}px)` }"
      >
        <div
          v-for="(pay, i) in pays"
          :key="i"
          class="pay-line"
          :style="{ backgroundImage: 'url(' + art(freeMode ? 'item_bg1' : 'item_bg0') + ')' }"
        >
          <img :src="symbolArt(pay.symbol)" alt="" /><b>{{ pay.count }}</b
          ><strong>{{ money(pay.amount) }}</strong>
        </div>
      </div>
    </div>
    <button
      v-if="pays.length > 3"
      class="pay-up"
      @click="emit('scroll', -1)"
      :disabled="payOffset === 0"
      :aria-label="t('back')"
    >
      ⌃</button
    ><button
      v-if="pays.length > 3"
      class="pay-down"
      @click="emit('scroll', 1)"
      :disabled="payOffset >= pays.length - 3"
      :aria-label="t('continue')"
    >
      ⌄
    </button>
  </div>
</template>

<style scoped>
.win-panel > .pay-background {
  inset: 9px;
  width: 304px;
  height: 263px;
}
.win-panel > .pay-arrow {
  inset: auto;
  left: 101px;
  width: 120px;
  height: 38px;
}
.win-panel > .top {
  top: -31px;
}
.win-panel > .bottom {
  bottom: -31px;
  rotate: 180deg;
}
.pay-line {
  background-size: 100% 100%;
}
</style>
