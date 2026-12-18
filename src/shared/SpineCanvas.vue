<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Container, Renderer } from 'pixi.js';
import { Spine } from '@pixi-spine/runtime-3.8';
import { loadSpine } from './spine';
import type { SpineLayer } from '../game/presentation';
const props=withDefaults(defineProps<{layers:SpineLayer[];height:number;width?:number;speed?:number;centered?:boolean}>(),{width:1080,speed:1});
const emit=defineEmits<{frame:[elapsed:number,spines:Spine[]];ready:[];error:[error:unknown]}>();
const canvas=ref<HTMLCanvasElement>();
let renderer:Renderer|undefined,root=new Container(),spines:Spine[]=[],raf=0,last=0,elapsed=0,revision=0,disposed=false,loaded=false;
function tick(now:number){
  raf=0;if(disposed||document.hidden)return;
  const delta=last?Math.min((now-last)/1000,.07):0;last=now;
  if(loaded){elapsed+=delta;for(const spine of spines)spine.update(delta*props.speed);emit('frame',elapsed,spines);}
  renderer?.render(root);raf=requestAnimationFrame(tick);
}
function visibility(){last=0;if(document.hidden){cancelAnimationFrame(raf);raf=0;}else if(!raf)raf=requestAnimationFrame(tick);}
function clear(){for(const spine of spines){root.removeChild(spine);spine.destroy({children:true,texture:false,baseTexture:false});}spines=[];}
// Positioning must not recreate live tracks when the player rotates the screen.
function place(spine:Spine, layer:SpineLayer){
  const x=props.centered ? props.width/2+(layer.x??0) : (layer.x??props.width/2);
  spine.position.set(x,props.height/2+(layer.y??0));
}
async function build(){
  const token=++revision;loaded=false;
  try{
    const data=await Promise.all(props.layers.map(layer=>loadSpine(layer.name)));
    if(disposed||token!==revision)return;
    clear();elapsed=0;last=0;
    spines=props.layers.map((layer,i)=>{
      const spine=new Spine(data[i]!);spine.autoUpdate=false;
      place(spine,layer);spine.scale.set(layer.scale??1);
      if(layer.skin){spine.skeleton.setSkinByName(layer.skin);spine.skeleton.setSlotsToSetupPose();}
      spine.state.setAnimation(0,layer.animation,layer.loop??!layer.next);
      if(layer.next)spine.state.addAnimation(0,layer.next,true,0);
      spine.update(0);root.addChild(spine);return spine;
    });loaded=true;emit('ready');
  }catch(error){if(!disposed&&token===revision)emit('error',error);}
}
watch(()=>props.layers,()=>{if(renderer)void build();},{deep:true});
watch(()=>[props.height,props.width,props.centered],()=>{
  renderer?.resize(props.width,props.height);
  spines.forEach((spine,i)=>{const layer=props.layers[i];if(layer)place(spine,layer);});
});
onMounted(()=>{renderer=new Renderer({view:canvas.value,width:props.width,height:props.height,backgroundAlpha:0,antialias:true,resolution:1,powerPreference:'low-power'});document.addEventListener('visibilitychange',visibility);raf=requestAnimationFrame(tick);void build();});
onBeforeUnmount(()=>{disposed=true;revision++;cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',visibility);clear();root.destroy();renderer?.destroy(false);});
</script>
<template><canvas ref="canvas" class="native-spine-canvas" aria-hidden="true"></canvas></template>
<style scoped>.native-spine-canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}</style>
