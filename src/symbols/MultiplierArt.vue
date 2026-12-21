<script setup lang="ts">
import { computed } from 'vue';
import { asset } from '../shared/assets';
const props=defineProps<{value:number}>();
const chars=computed(()=>`x${props.value}`.split(''));
const size=computed(()=>Math.min(1,138/(chars.value.length*30+26)));
const x=(char:string)=>char==='x'?570:Number(char)*57;
</script>
<template><span class="native-multiplier" :style="{width:`${chars.length*30+26}px`,transform:`translate(-50%,-50%) scale(${size})`}" :aria-label="`×${value}`"><i v-for="(char,i) in chars" :key="i" :style="{left:`${i*30}px`,backgroundImage:`url(${asset('resources/goldOfOlympus/main/fonts/numBet.png')})`,backgroundPosition:`-${x(char)}px 0`}"></i></span></template>
<style scoped>.native-multiplier{position:absolute;left:50%;top:50%;height:56px;pointer-events:none;z-index:3}.native-multiplier i{position:absolute;top:0;width:56px;height:56px;background-repeat:no-repeat}</style>
