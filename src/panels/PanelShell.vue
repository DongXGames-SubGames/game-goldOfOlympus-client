<script setup lang="ts">
import { computed } from 'vue';
import { Settings } from 'lucide-vue-next';
import { t } from '../locales/i18n';
import { copy } from '../locales/source-copy';
import { asset } from '../shared/assets';

const props = defineProps<{ kind: string; title: string }>();
const emit = defineEmits<{ close: []; back: []; settings: [] }>();
const sheet = computed(() => ['buy', 'auto', 'menu'].includes(props.kind));
const locked = computed(() => props.kind === 'recover');
const heading = computed(() => {
  if (props.kind === 'menu') return 'Gold Of Olympus';
  if (props.kind === 'settings') return copy('settings');
  return locked.value ? t('recover') : props.title;
});
</script>

<template>
  <div
    class="modal-cover"
    :class="[`${kind}-cover`, { 'sheet-cover': sheet }]"
    @click.self="!locked && emit('close')"
  >
    <section :key="kind" class="dialog" :class="`${kind}-dialog`" role="dialog" aria-modal="true" :aria-label="heading">
      <header class="dialog-header">
        <button v-if="kind === 'menu'" class="more-settings" :title="copy('settings')" :aria-label="copy('settings')" @click="emit('settings')">
          <Settings />
        </button>
        <button v-else-if="!sheet && !locked" class="icon-button panel-back" :aria-label="t('back')" @click="emit('back')">
          <img :src="asset('sprites/common/images/new_ic_goback.png')" alt="">
        </button>
        <h2>{{ heading }}</h2>
        <button v-if="!locked" class="icon-button panel-close" :aria-label="t('close')" @click="emit('close')">
          <img :src="asset('sprites/common/images/new_ic_off_normal.png')" alt="">
        </button>
      </header>
      <div class="dialog-body"><slot /></div>
    </section>
  </div>
</template>
