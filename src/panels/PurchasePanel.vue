<script setup lang="ts">
import { computed, onBeforeUnmount } from 'vue';
import { BETS } from '../game/rules';
import { t } from '../locales/i18n';
import { copy } from '../locales/source-copy';
import { asset, symbolArt } from '../shared/assets';

const props = defineProps<{ online: boolean; buyPrice?: string; bet: number; money: (value: number) => string }>();
const emit = defineEmits<{
  choose: [kind: 'rushConfirm' | 'buyConfirm'];
  adjust: [direction: number];
  hold: [direction: number, event: PointerEvent];
  release: [];
}>();
const offers = computed(() => ([
  { kind: 'rushConfirm', name: 'rush', action: 'activate', price: props.money(Math.round(props.bet * 1.2)) },
  { kind: 'buyConfirm', name: 'zeusPower', action: 'buy', price: props.buyPrice },
] as const).filter(offer => offer.kind === 'buyConfirm' ? !!props.buyPrice : !props.online));

// A second pointer can open the confirmation while a bet button is still held.
onBeforeUnmount(() => emit('release'));
</script>

<template>
  <article v-for="offer in offers" :key="offer.kind" class="purchase-card" :class="{ 'zeus-card': offer.kind === 'buyConfirm' }">
    <img :src="symbolArt(9)" alt="">
    <h3>{{ t(offer.name) }}</h3>
    <p>{{ offer.name === 'rush' ? copy('rushCard') : t('buyDescription') }}</p>
    <strong>{{ offer.price }}</strong>
    <button class="gold-button" :class="{ 'rush-button': offer.name === 'rush' }" @click="emit('choose', offer.kind)">
      <span>{{ offer.price }}</span>{{ t(offer.action) }}
    </button>
  </article>
  <div class="buy-inline-bet">
    <span>{{ t('bet') }}</span>
    <strong>{{ money(bet) }}</strong>
    <button
      v-for="direction in [-1, 1]"
      :key="direction"
      :aria-label="`${t('bet')} ${direction < 0 ? '−' : '+'}`"
      :disabled="bet === (direction < 0 ? BETS[0] : BETS[BETS.length - 1])"
      @pointerdown="event => { if (event.isPrimary && event.button === 0) emit('hold', direction, event) }"
      @pointerup="emit('release')"
      @pointercancel="emit('release')"
      @lostpointercapture="emit('release')"
      @click="event => { if (event.detail === 0) emit('adjust', direction) }"
    >
      <img :src="asset(`sprites/common/images/new_ic_${direction < 0 ? 'subtract' : 'add'} color_normal.png`)" alt="">
    </button>
  </div>
</template>
