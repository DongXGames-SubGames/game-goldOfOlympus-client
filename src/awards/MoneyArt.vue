<script setup lang="ts">
import { computed } from 'vue';
import { money } from '../locales/i18n';
import { asset } from '../shared/assets';
const props=withDefaults(defineProps<{value:number;maxWidth?:number}>(),{maxWidth:940});
const text=computed(()=>money(props.value));
const glyphs=computed(()=>[...text.value].map(c=>({c,x:c==='.'?2164:c===','?2101:Number(c)*191,width:/[.,]/.test(c)?62:190})));
const naturalWidth=computed(()=>glyphs.value.reduce((sum,g)=>sum+g.width-45,0)+45);
const fit=computed(()=>Math.min(1,props.maxWidth/naturalWidth.value));
</script>
<template>
  <span class="money-art" :aria-label="text" :style="{width:`${maxWidth}px`}"><span class="money-art-glyphs" aria-hidden="true" :style="{width:`${naturalWidth}px`,transform:`translateX(-50%) scale(${fit})`}"><span v-for="(glyph,i) in glyphs" :key="i" :style="{width:`${glyph.width}px`,backgroundImage:`url(${asset('resources/goldOfOlympus/main/fonts/numWin.png')})`,backgroundPosition:`-${glyph.x}px 0`}"></span></span></span>
</template>
<style scoped>.money-art{display:block;position:relative;height:190px}.money-art-glyphs{position:absolute;left:50%;top:0;display:flex;height:190px;transform-origin:center}.money-art-glyphs>span{display:block;height:190px;flex-shrink:0;margin-right:-45px;background-repeat:no-repeat}</style>
