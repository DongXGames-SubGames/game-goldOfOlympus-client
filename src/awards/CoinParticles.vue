<script setup lang="ts">
import { onMounted,onBeforeUnmount,ref } from 'vue';
import { asset,decodeImage } from '../shared/assets';
const props=withDefaults(defineProps<{tier:number;height:number;width?:number;speed:number;stopped:boolean}>(),{width:1080});
const canvas=ref<HTMLCanvasElement>();
type Coin={x:number;y:number;vx:number;vy:number;gravity:number;angle:number;rotation:number;age:number;life:number;scale:number;fps:number;reverse:boolean;bottom:boolean};
type Config={lifetime:{min:number;max:number};maxParticles:number;behaviors:Array<{type:string;config:Record<string,any>}>};
let images:HTMLImageElement[]=[],configs:Config[]=[],particles:Coin[]=[],raf=0,last=0,clock=0,disposed=false,acc=[0,0,0];
const range=(a:number,b:number)=>a+Math.random()*(b-a);
function emit(config:Config,index:number){
  const get=(name:string)=>config.behaviors.find(b=>b.type===name)?.config;
  const shape=get('spawnShape')!.data,rotation=get('rotation')??get('rotationStatic')!,motion=get('moveAcceleration')??get('moveSpeedStatic')!,scale=get('scaleStatic')!;
  const bottom=index===2,angle=range(rotation.minStart??rotation.min,rotation.maxStart??rotation.max),speed=range(motion.minStart??motion.min,motion.maxStart??motion.max),rad=angle*Math.PI/180;
  particles.push({x:range(shape.x,shape.x+shape.w),y:range(shape.y,shape.y+shape.h),vx:Math.cos(rad)*speed,vy:Math.sin(rad)*speed,gravity:motion.accel?.y??0,angle,rotation:bottom?0:range(rotation.minSpeed,rotation.maxSpeed),age:0,life:bottom?config.lifetime.max:props.tier===1?4:3,scale:range(scale.min,scale.max),fps:bottom?30:12,reverse:Math.random()>.5,bottom});
}
function tick(now:number){
  raf=0;if(disposed)return;const dt=last&&!document.hidden?Math.min((now-last)/1000,.07)*props.speed:0;last=now;clock+=dt;
  const context=canvas.value?.getContext('2d');if(!context)return;context.clearRect(0,0,props.width,props.height);
  if(configs.length&&!props.stopped){const frequency=[.12,.1,.08,.05,.02][props.tier]??.1;configs.forEach((config,i)=>{if(i===2&&clock<1)return;acc[i]!+=dt;while(acc[i]!>=frequency&&particles.length<configs.reduce((n,c)=>n+c.maxParticles,0)){acc[i]!-=frequency;emit(config,i);}});}
  particles=particles.filter(p=>p.age<p.life);
  for(const p of particles){p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt+.5*p.gravity*dt*dt;p.vy+=p.gravity*dt;p.angle+=p.rotation*dt;const frame=Math.floor(p.age*p.fps)%10,img=images[p.reverse?9-frame:frame];if(!img)continue;context.save();context.translate(props.width/2+p.x,props.height/2+p.y);context.rotate(p.angle*Math.PI/180);context.globalAlpha=p.bottom?(p.age/p.life<.1?0:p.age/p.life<.3?(p.age/p.life-.1)/.2:1-(p.age/p.life-.3)/.7*.2):1;context.drawImage(img,-img.naturalWidth*p.scale/2,-img.naturalHeight*p.scale/2,img.naturalWidth*p.scale,img.naturalHeight*p.scale);context.restore();}
  raf=requestAnimationFrame(tick);
}
onMounted(async()=>{const result=await Promise.all([Promise.all(Array.from({length:10},(_,i)=>decodeImage(asset(`resources/goldOfOlympus/main/particles/money/jinbi_0${i}.png`)))),Promise.all(['gold_top_r','gold_top_l','gold_bottom'].map(n=>fetch(asset(`animation-data/goldOfOlympus/main/particles/money/${n}.json`)).then(r=>{if(!r.ok)throw Error(n);return r.json();})))]);if(disposed)return;images=result[0];configs=result[1];raf=requestAnimationFrame(tick);});
onBeforeUnmount(()=>{disposed=true;cancelAnimationFrame(raf);particles=[];});
</script>
<template><canvas ref="canvas" :width="width" :height="height" class="source-coin-particles" aria-hidden="true"></canvas></template>
<style scoped>.source-coin-particles{position:absolute;inset:0;pointer-events:none;width:100%;height:100%;z-index:4}</style>
