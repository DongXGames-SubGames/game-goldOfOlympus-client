<script setup lang="ts">
import { t } from '../locales/i18n'
import SpineCanvas from '../shared/SpineCanvas.vue'
defineProps<{ count: number; width: number; height: number; speed: number }>()
const layers = [{ name: 'zs_freespine', animation: 'in', next: 'idle' }]
</script>
<template>
  <div class="add-free" role="status">
    <SpineCanvas :width="width" :height="height" :layers="layers" :speed="speed" />
    <div>
      <strong>+{{ count }}</strong
      ><span>{{ t('freeSpins') }}</span>
    </div>
  </div>
</template>
