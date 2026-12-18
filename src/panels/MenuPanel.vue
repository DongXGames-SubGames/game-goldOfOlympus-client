<script setup lang="ts">
import { t } from '../locales/i18n';
import { asset } from '../shared/assets';

defineProps<{ muted: boolean; musicEnabled: boolean }>();
const emit = defineEmits<{ sound: []; music: []; open: [kind: 'paytable' | 'history'] }>();
const icon = (name: string) => asset(`sprites/common/images/new_ic_${name}.png`);
</script>

<template>
  <button class="menu-item" role="switch" :aria-checked="!muted" @click="emit('sound')">
    <img :src="icon('sound')" alt="">{{ t('sound') }}
    <img class="native-switch" :src="icon(muted ? 'off' : 'on')" alt="">
  </button>
  <button class="menu-item" role="switch" :aria-checked="musicEnabled" @click="emit('music')">
    <img :src="icon('music')" alt="">{{ t('music') }}
    <img class="native-switch" :src="icon(musicEnabled ? 'on' : 'off')" alt="">
  </button>
  <button v-for="key in (['paytable', 'history'] as const)" :key="key" class="menu-item" @click="emit('open', key)">
    <img :src="icon(key)" alt="">{{ t(key) }}
  </button>
</template>
