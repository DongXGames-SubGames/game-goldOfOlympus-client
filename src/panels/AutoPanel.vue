<script setup lang="ts">
import { AUTO_COUNTS, type LimitMode } from '../game/autoplay';
import { t } from '../locales/i18n';
import { art } from '../shared/assets';
import AutoLimit from './AutoLimit.vue';

const emit = defineEmits<{ start: [] }>();
const advanced = defineModel<boolean>('advanced', { required: true });
const count = defineModel<number>('count', { required: true });
const stopOnFeature = defineModel<boolean>('stopOnFeature', { required: true });
const loss = defineModel<string>('loss', { required: true });
const win = defineModel<string>('win', { required: true });
const lossMode = defineModel<LimitMode>('lossMode', { required: true });
const winMode = defineModel<LimitMode>('winMode', { required: true });
const error = defineModel<string>('error', { required: true });
</script>

<template>
  <div class="auto-tabs">
    <button :aria-expanded="advanced" @click="advanced = !advanced; error = ''">
      {{ t(advanced ? 'basic' : 'advanced') }}
    </button>
  </div>
  <p class="auto-label">{{ t('rounds') }}</p>
  <div class="auto-options">
    <button v-for="n in AUTO_COUNTS" :key="n" :class="{ selected: count === n }" :aria-pressed="count === n" @click="count = n">
      {{ n }}
    </button>
  </div>
  <div v-if="advanced" class="advanced-options" @input="error = ''" @click="error = ''">
    <label class="checkbox-row"><input v-model="stopOnFeature" type="checkbox">{{ t('stopFeature') }}</label>
    <AutoLimit v-model="loss" v-model:mode="lossMode" :label="t('lossLimit')" />
    <AutoLimit v-model="win" v-model:mode="winMode" :label="t('singleWinLimit')" />
    <p class="limit-note">{{ t('zeroNoLimit') }}</p>
    <p class="auto-error" role="alert">{{ error }}</p>
  </div>
  <button class="auto-start" :aria-label="t('startAuto')" @click="emit('start')">
    <img :src="art('spin_auto')" alt="">
  </button>
</template>
