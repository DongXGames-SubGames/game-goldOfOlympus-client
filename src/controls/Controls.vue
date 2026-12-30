<script setup lang="ts">
import { ref, watch } from 'vue'
import { VolumeX } from 'lucide-vue-next'
import { asset, art } from '../shared/assets'
import { t, type Key } from '../locales/i18n'
import { BETS } from '../game/rules'
import SpineCanvas from '../shared/SpineCanvas.vue'
import RollingAmount from '../shared/RollingAmount.vue'
const props = defineProps<{
  busy: boolean
  needsRecovery: boolean
  freeMode: boolean
  freeRemaining: number
  autoRemaining: number
  turbo: boolean
  muted: boolean
  balancePulse: boolean
  canBuy: boolean
  wallet?: string
  displayBalance: number
  cost: number
  bet: number
  money: (amount: number) => string
  captionWin: number
  status: Key
  phase: string
  blocked: boolean
  hideSpin: boolean
  testSpeed: number
  spinSequence: number
}>()
const emit = defineEmits<{
  buy: []
  panel: [name: string]
  spin: []
  stop: []
  turbo: []
  adjust: [direction: number]
}>()
const spinFlash = ref(false)
const buttonLayers = [{ name: 'zs_anniu', animation: 'hszz_anniu', loop: false }]
watch(
  () => props.spinSequence,
  () => {
    spinFlash.value = true
  },
)
</script>
<template>
  <div class="win-caption" aria-live="polite">
    <template v-if="captionWin > 0"
      ><span>{{ t(freeMode ? 'totalWin' : 'win') }}</span
      ><strong>{{ money(captionWin) }}</strong></template
    ><span v-else>{{ t(status) }}</span>
  </div>
  <footer class="controls">
    <div class="control-row">
      <button
        v-if="canBuy"
        class="round-control bonus-control"
        :disabled="busy || needsRecovery"
        @click="emit('buy')"
        :aria-label="t('buyBonus')"
      >
        <span>{{ t('buy') }}<br />{{ t('bonus') }}</span>
      </button>
      <button class="round-control menu-control" @click="emit('panel', 'menu')" :aria-label="t('menu')">
        <img :src="asset('sprites/common/images/new_ic_list_normal.png')" alt="" />
      </button>
      <button
        v-show="!hideSpin"
        class="spin-control"
        @click="emit('spin')"
        :disabled="blocked || (busy && !['spin', 'drop'].includes(phase) && autoRemaining === 0)"
        :aria-label="t(busy || autoRemaining > 0 ? 'stop' : 'spin')"
        data-testid="spin"
      >
        <SpineCanvas
          v-if="spinFlash"
          :key="spinSequence"
          :layers="buttonLayers"
          :height="240"
          :width="240"
          :speed="testSpeed"
          @frame="
            (elapsed) => {
              if (elapsed * testSpeed >= 1.3667) spinFlash = false
            }
          "
        /><img v-show="!freeMode" class="spin-base" :src="art('spin_base')" alt="" /><img
          v-show="freeMode"
          class="spin-base spin-free-base"
          :src="art('spin_free')"
          alt=""
        /><template v-if="freeMode"
          ><span class="spin-free-label">{{ t('freeSpins') }}</span
          ><b>{{ freeRemaining }}</b></template
        ><template v-else-if="autoRemaining > 0"
          ><b>{{ autoRemaining }}</b></template
        ><img
          v-show="!freeMode && autoRemaining === 0 && busy"
          class="spin-stop"
          :src="art('spin_stop')"
          alt=""
        /><img
          v-show="!freeMode && autoRemaining === 0 && !busy"
          class="spin-arrows"
          :src="art('spin_icon')"
          alt=""
        />
      </button>
      <button
        v-if="!wallet" class="round-control auto-control"
        :class="{ active: autoRemaining > 0 }"
        :disabled="busy && autoRemaining === 0"
        @click="autoRemaining > 0 ? emit('stop') : emit('panel', 'auto')"
        :aria-label="t('auto')"
      >
        <img :src="asset('sprites/common/images/new_ic_AUTO_normal.png')" alt="" />
      </button>
      <button
        class="round-control turbo-control"
        :class="{ active: turbo }"
        @click="emit('turbo')"
        :aria-label="t('turbo')"
        :aria-pressed="turbo"
      >
        <img :src="asset(`sprites/common/images/new_ic_speed ${turbo ? 'on' : 'off'}_normal.png`)" alt="" />
      </button>
    </div>
    <div class="amounts">
      <button class="amount balance-amount" @click="emit('panel', 'about')">
        <span>{{ t('balance') }}</span
        ><b :class="{ 'balance-pulse': balancePulse }" data-testid="balance"
          ><span v-if="wallet">{{ wallet }}</span><RollingAmount v-else :value="displayBalance" :format="money" :speed="testSpeed"
        /></b>
      </button>
      <div class="bet-amount">
        <button
          class="bet-step"
          :disabled="busy || needsRecovery || bet === BETS[0]"
          @click="emit('adjust', -1)"
          :aria-label="`${t('bet')} −`"
        >
          <img :src="asset('sprites/common/images/new_ic_subtract_normal.png')" alt="" /></button
        ><button class="amount" :disabled="busy || needsRecovery" @click="emit('panel', 'bet')">
          <span>{{ t('bet') }}</span
          ><b>{{ money(cost) }}</b></button
        ><button
          class="bet-step"
          :disabled="busy || needsRecovery || bet === BETS[BETS.length - 1]"
          @click="emit('adjust', 1)"
          :aria-label="`${t('bet')} +`"
        >
          <img :src="asset('sprites/common/images/new_ic_add_normal.png')" alt="" />
        </button>
      </div>
    </div>
  </footer>
  <div v-if="muted" class="muted-indicator"><VolumeX /></div>
</template>
