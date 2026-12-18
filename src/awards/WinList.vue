<script setup lang="ts">
import {art, symbolArt} from '../shared/assets'
import {t} from '../locales/i18n'
import type {Pay} from '../game/rules'
defineProps<{pays:Pay[];freeMode:boolean;payOffset:number;money:(amount:number)=>string}>()
const emit=defineEmits<{scroll:[direction:number]}>()
</script>
<template>
          <div class="win-panel"><img :src="art(freeMode?'panel_frame1':'panel_frame0')" alt=""><div class="win-panel-content"><div class="pay-scroll" :style="{transform:`translateY(${Math.max(0,3-pays.length)*60-payOffset*60}px)`}"><div v-for="(pay,i) in pays" :key="i" class="pay-line"><img :src="symbolArt(pay.symbol)" alt=""><b>{{pay.count}}</b><strong>{{money(pay.amount)}}</strong></div></div></div><button v-if="pays.length>3" class="pay-up" @click="emit('scroll',-1)" :disabled="payOffset===0" :aria-label="t('back')">⌃</button><button v-if="pays.length>3" class="pay-down" @click="emit('scroll',1)" :disabled="payOffset>=pays.length-3" :aria-label="t('continue')">⌄</button></div>

</template>
