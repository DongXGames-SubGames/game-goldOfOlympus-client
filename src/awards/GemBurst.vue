<script setup lang="ts">
import { computed } from 'vue';
import layouts from '../game/gem-layouts.json';
import { art } from '../shared/assets';
const props=defineProps<{kind:'bigwin'|'summary';tier:number;height:number;elapsed:number;duration:number}>();
const items=computed(()=>layouts[props.kind==='summary'?'SUMMARY':(['BIG','SUPER','MEGA','EPIC'] as const)[props.tier-1]!]??[]);
const progress=computed(()=>Math.min(1,Math.max(0,(props.elapsed-.233)/(props.duration+2))));
const size=computed(()=>props.kind==='summary'?1-Math.pow(1-Math.min(1,props.elapsed),3):props.elapsed<.233?props.elapsed/.233*[.95,.9,.8,.7][props.tier-1]!:([.95,.9,.8,.7][props.tier-1]!+(1-[.95,.9,.8,.7][props.tier-1]!)*progress.value));
const sway=computed(()=>props.elapsed>1?(1-Math.cos((props.elapsed-1)*Math.PI))/2:0);
function motion(x:number,y:number){const amount=props.kind==='summary'?sway.value:progress.value;return {x:x+Math.sign(x)*(props.kind==='summary'?-10:30)*amount,y:y+Math.sign(y)*(props.kind==='summary'?-5:20)*amount,rotation:props.kind==='summary'?-Math.sign(x)*3*sway.value:0};}
</script>
<template><div class="source-gem-group" :style="{top:`${height/2}px`,transform:`scale(${size})`}" aria-hidden="true"><img v-for="(item,i) in items" :key="i" :src="art(item.name)" :style="{left:`${motion(item.x,item.y).x-item.width/2}px`,top:`${motion(item.x,item.y).y-item.height/2}px`,width:`${item.width}px`,height:`${item.height}px`,transform:`rotate(${motion(item.x,item.y).rotation}deg)`}" alt=""></div></template>
<style scoped>.source-gem-group{position:absolute;left:50%;width:0;height:0;pointer-events:none;z-index:3}.source-gem-group img{position:absolute;max-width:none;object-fit:contain}</style>
