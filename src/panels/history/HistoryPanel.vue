<script setup lang="ts">
import { ref, computed } from 'vue'
import { type History } from '../../game/ledger'
import { t, money, formatDate, formatTime } from '../../locales/i18n'
import { copy } from '../../locales/source-copy'
import { art, asset, symbolArt } from '../../shared/assets'
import MultiplierArt from '../../symbols/MultiplierArt.vue'
const props = defineProps<{ items: History[]; selectedHistory: History | null }>()
const emit = defineEmits<{ open: [item: History]; navigate: [] }>()
const historySpin = ref(0),
  historyStep = ref(0)
const replaySpin = computed(() => props.selectedHistory?.round.spins[historySpin.value])
const replayStep = computed(() => replaySpin.value?.steps[historyStep.value])
const historyTotals = computed(() =>
  props.items.reduce((a, h) => ({ bet: a.bet + h.round.cost, win: a.win + h.round.totalWin }), {
    bet: 0,
    win: 0,
  }),
)
const multiplierArt = (n: number) => art(`bet_bg_${n >= 100 ? 4 : n >= 20 ? 3 : n >= 10 ? 2 : 1}`)

function replayNavigate(direction: number) {
  if (!props.selectedHistory) return
  const spins = props.selectedHistory.round.spins
  let s = historySpin.value,
    n = historyStep.value + direction
  if (n < 0) {
    if (s === 0) return
    s--
    n = spins[s]!.steps.length - 1
  }
  if (n >= spins[s]!.steps.length) {
    if (s === spins.length - 1) return
    s++
    n = 0
  }
  historySpin.value = s
  historyStep.value = n
  emit('navigate')
}
function selectSpin(index: number) {
  historySpin.value = index
  historyStep.value = 0
}
</script>
<template>
  <template v-if="!selectedHistory"
    ><p v-if="!items.length" class="empty-history">{{ t('noHistory') }}</p>
    <template v-else
      ><div class="history-table">
        <div class="history-table-head">
          <span>{{ t('time') }}</span
          ><span>{{ copy('transaction') }}</span
          ><span>{{ t('bet') }}</span
          ><span>{{ t('win') }}</span
          ><span>{{ copy('replay') }}</span>
        </div>
        <button v-for="item in items" :key="item.round.id" @click="emit('open', item)">
          <span
            >{{ formatDate(item.round.created) }}<small>{{ formatTime(item.round.created) }}</small></span
          ><span class="history-id">{{ item.round.id }}</span
          ><span>{{ money(item.round.cost) }}</span
          ><span>{{ money(item.round.totalWin) }}</span
          ><img :src="asset('sprites/common/images/new_ic_replay_normal.png')" :alt="copy('replay')" />
        </button>
      </div>
      <div class="history-stats">
        <span>{{ copy('records') }} {{ items.length }}</span
        ><span>{{ t('bet') }} {{ money(historyTotals.bet) }}</span
        ><span>{{ t('win') }} {{ money(historyTotals.win) }}</span>
      </div></template
    ></template
  >
  <template v-else-if="selectedHistory && replaySpin && replayStep"
    ><p class="transaction-id">{{ copy('transaction') }} {{ selectedHistory.round.id }}</p>
    <div class="detail-totals">
      <span
        >{{ t('time') }}
        <b
          >{{ formatDate(selectedHistory.round.created) }} {{ formatTime(selectedHistory.round.created) }}</b
        ></span
      ><span
        >{{ t('cost') }} <b>{{ money(selectedHistory.round.cost) }}</b></span
      ><span
        >{{ t('totalWin') }} <b>{{ money(selectedHistory.round.totalWin) }}</b></span
      ><span
        >{{ t('balance') }} <b>{{ money(selectedHistory.balanceAfter) }}</b></span
      >
    </div>
    <div class="replay-navigation">
      <button
        @click="replayNavigate(-1)"
        :disabled="historySpin === 0 && historyStep === 0"
        :aria-label="t('back')"
      >
        ‹</button
      ><span
        >{{ t(replaySpin.free ? 'freeSpins' : 'spin') }} {{ historySpin + 1 }} /
        {{ selectedHistory.round.spins.length
        }}<small>{{ copy('tumble') }} {{ historyStep + 1 }} / {{ replaySpin.steps.length }}</small></span
      ><button
        @click="replayNavigate(1)"
        :disabled="
          historySpin === selectedHistory.round.spins.length - 1 &&
          historyStep === replaySpin.steps.length - 1
        "
        :aria-label="t('continue')"
      >
        ›
      </button>
    </div>
    <div class="mini-board">
      <div v-for="(col, c) in replayStep.board" :key="c">
        <div
          v-for="tile in col"
          :key="tile.id"
          :class="{ 'replay-winning': replayStep.pays.some((pay) => pay.ids.includes(tile.id)) }"
        >
          <img
            :src="tile.symbol === 10 ? multiplierArt(tile.multiplier!) : symbolArt(tile.symbol)"
            alt=""
          /><MultiplierArt v-if="tile.symbol === 10" :value="tile.multiplier!" />
        </div>
      </div>
    </div>
    <p>
      {{ t('multiplier') }} ×{{ replaySpin.multiplier }} · {{ t('tumbleWin') }}
      {{ money(replayStep.rawWin) }} · {{ t('win') }} {{ money(replaySpin.totalWin) }}
    </p>
    <div class="replay-spin-list">
      <button
        v-for="(spin, i) in selectedHistory.round.spins"
        :key="i"
        :class="{ selected: i === historySpin }"
        @click="selectSpin(i)"
      >
        {{ i + 1 }}<small>{{ money(spin.totalWin) }}</small>
      </button>
    </div></template
  >
</template>
