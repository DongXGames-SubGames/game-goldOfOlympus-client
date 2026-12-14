<script setup lang="ts">
import { ref,watch,onBeforeUnmount } from 'vue';
const props=withDefaults(defineProps<{value:number;format:(value:number)=>string;speed?:number}>(),{speed:1});
const displayed=ref(props.value);let raf=0;
watch(()=>props.value,(to)=>{cancelAnimationFrame(raf);const from=displayed.value;let age=0,last=0;const tick=(now:number)=>{if(last&&!document.hidden)age+=Math.min(80,now-last)*props.speed;last=now;const p=Math.min(1,age/400);displayed.value=Math.round(from+(to-from)*(1-Math.pow(1-p,2)));if(p<1)raf=requestAnimationFrame(tick);};raf=requestAnimationFrame(tick);});
onBeforeUnmount(()=>cancelAnimationFrame(raf));
</script>
<template><span>{{format(displayed)}}</span></template>
