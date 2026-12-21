<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import type { Spine } from '@pixi-spine/runtime-3.8';
import SpineCanvas from '../shared/SpineCanvas.vue';
import MoneyArt from './MoneyArt.vue';
import { art, background } from '../shared/assets';
import { t } from '../locales/i18n';
import { copy } from '../locales/source-copy';
import CoinParticles from './CoinParticles.vue';
import GemBurst from './GemBurst.vue';
import IntroSlides from '../opening/IntroSlides.vue';
import { featureLayers, type FeatureKind } from './featureLayers';
import { bigWinTier, bigWinDuration } from '../game/presentation';
const props=withDefaults(defineProps<{kind:FeatureKind;width?:number;landscape?:boolean;amount:number;count:number;bet:number;height:number;speed?:number;hold?:boolean;autoClose?:number}>(),{width:1080,landscape:false,speed:1,hold:false,autoClose:0});
const emit=defineEmits<{done:[];reveal:[];sound:[name:string];error:[error:unknown]}>();
const content=ref<HTMLElement>(), ready=ref(false), failed=ref(false), closing=ref(false), finished=ref(false), displayed=ref(0), elapsed=ref(0), page=ref(0);
const element=ref<HTMLElement>();
let closeAt=-1, finishAt=-1, completed=false,revealed=false,lastSlide=3.5;
const tier=computed(()=>bigWinTier(props.amount,props.bet)||1);
const tierLabel=computed(()=>['','BIG WIN','SUPER WIN','MEGA WIN','EPIC WIN'][tier.value]);
const layers=computed(()=>featureLayers(props.kind,tier.value));
const introLocked=computed(()=>!ready.value||closing.value||(!failed.value&&elapsed.value<3.5));
const tapOffset=computed(()=>{
  const preferred=props.kind==='summary'?450:props.kind==='free'?530:620;
  return Math.min(preferred,props.height/2-120);
});
function done(){if(completed)return;completed=true;emit('done');}
function finishCounter(spines?:Spine[]){
  if(finished.value)return;
  displayed.value=props.amount;finished.value=true;finishAt=elapsed.value;
  emit('sound',props.kind==='bigwin'?'bigwin_end':'totalwin_counter_end');
  if(props.kind==='bigwin'&&spines?.[1]){spines[1].visible=true;spines[1].state.setAnimation(0,`dingping${tier.value}`,false);}
}
function frame(seconds:number,spines:Spine[]){
  elapsed.value=seconds*props.speed;
  const time=elapsed.value;
  if(props.kind==='free'&&content.value&&spines[2]){
    const bone=spines[2].skeleton.findBone('zi_guadian');
    if(bone)content.value.style.transform=`translate(${spines[2].x+bone.worldX-20}px,${spines[2].y+bone.worldY-68}px)`;
    content.value.style.opacity=String(closing.value?Math.max(0,1-(time-closeAt)/.66):Math.min(1,Math.max(0,(time-1)/.5)));
  }
  if(props.kind==='intro'&&spines[1]){
    const board=spines[1],logo=board.skeleton.findBone('logo_guadian');
    if(spines[2]){const logoSpine=spines[2];const fraction=Math.min(1,time/(25/30));logoSpine.scale.set(1-(1-.46)*fraction);if(time<.9)logoSpine.position.set(board.x+2.5,board.y-(props.landscape?100+350*fraction:450));else if(logo)logoSpine.position.set(board.x+logo.worldX,board.y+logo.worldY);}
    ['fire_guadian','fire_guadian2','fire_guadian3','fire_guadian4'].forEach((name,i)=>{const bone=board.skeleton.findBone(name);if(bone&&spines[i+3]){spines[i+3]!.position.set(board.x+bone.worldX,board.y+bone.worldY);spines[i+3]!.visible=time>=[1,1,2.1,2.1][i]!;}});
    if(!closing.value&&time-lastSlide>=3.5&&time>=7){page.value=1-page.value;lastSlide=time;}
  }
  if(props.kind==='bigwin'||props.kind==='summary'){
    if(!finished.value){const duration=props.kind==='summary'?2:bigWinDuration(props.amount,props.bet);const fraction=Math.min(1,time/Math.max(.1,duration));displayed.value=Math.round(props.amount*(props.kind==='summary'?Math.sin(fraction*Math.PI/2):fraction));if(fraction===1)finishCounter(spines);}
    if(props.kind==='bigwin'&&spines[1])spines[1].visible=finished.value&&time-finishAt<.8667;
    if(props.kind==='bigwin'&&!props.hold&&finished.value&&time-finishAt>=1&&!closing.value){closing.value=true;closeAt=time;spines[0]?.state.setAnimation(0,`out${tier.value}`,false);}
    if(props.kind==='summary'&&props.autoClose>0&&!props.hold&&time>=props.autoClose&&!closing.value){closing.value=true;closeAt=time;}
  }
  if(props.kind==='free'&&!props.hold&&time>=4&&!closing.value){closing.value=true;closeAt=time;}
  if(closing.value){
    if(props.kind==='free'&&!revealed){revealed=true;emit('reveal');}
    const age=time-closeAt;
    if(props.kind==='free'){
      const zoom=1+3.8*(.5-.5*Math.cos(Math.min(1,age/2)*Math.PI));
      spines[1]?.scale.set(zoom);spines[2]?.scale.set(zoom);
      if(spines[0])spines[0].visible=false;
      if(spines[1])spines[1].alpha=Math.max(0,1-age/1.166);
      if(spines[2])spines[2].alpha=Math.max(0,1-Math.max(0,age-1));
    }
    if(props.kind==='bigwin'&&element.value)element.value.style.opacity=String(Math.max(0,1-age));
    if(props.kind==='summary'&&element.value)element.value.style.opacity=String(Math.max(0,1-age/.5));
    if(age>=(props.kind==='free'?4:props.kind==='intro'?1.9:props.kind==='bigwin'?1:.5))done();
  }
}
let activeSpines:Spine[]=[];
function onFrame(seconds:number,spines:Spine[]){activeSpines=spines;frame(seconds,spines);}
function activate(){
  if(!ready.value||closing.value)return;
  if(failed.value){done();return;}
  if((props.kind==='free'||props.kind==='intro')&&elapsed.value<(props.kind==='intro'?3.5:1.5))return;
  if(props.kind==='summary'||props.kind==='bigwin'){
    if(!finished.value){finishCounter(activeSpines);return;}
    if(elapsed.value-finishAt<.8)return;
  }
  closeAt=elapsed.value;closing.value=true;
  if(props.kind==='bigwin')activeSpines[0]?.state.setAnimation(0,`out${tier.value}`,false);
  if(props.kind==='intro'){activeSpines[1]?.state.setAnimation(0,'jieshao_out',false);emit('sound','startPage_trans');}
}
function changeSlide(index:number){
  if(introLocked.value)return;
  page.value=index;
  lastSlide=elapsed.value;
  emit('sound','click_arrow');
}
function error(error:unknown){failed.value=true;void onReady();emit('error',error);}
function focusButton(){
  const target=element.value?.querySelector<HTMLButtonElement>('.feature-button:enabled');
  (target??element.value)?.focus({preventScroll:true});
}
async function onReady(){ready.value=true;await nextTick();focusButton();}
watch(introLocked,locked=>{
  if(!locked&&props.kind==='intro'&&document.activeElement===element.value)focusButton();
},{flush:'post'});
function containTab(event:KeyboardEvent){
  if(!element.value?.querySelector('button:enabled'))event.preventDefault();
}
defineExpose({activate});
</script>
<template>
  <section ref="element" class="source-feature" :class="[kind,{closing,ready,'counter-complete':finished}]" role="dialog" aria-modal="true" tabindex="-1" @keydown.tab="containTab" :aria-label="kind==='bigwin'?tierLabel:t(kind==='intro'?'rules':kind==='free'?'freeSpins':'totalWin')" :data-kind="kind" :data-tier="kind==='bigwin'?tier:undefined" :data-final="finished" @click="activate">
    <div v-if="kind==='intro' && landscape" class="intro-environment" :style="{ backgroundImage: 'url('+background('bg_base')+')' }"></div>
    <img v-if="kind==='summary'" class="source-summary-bg" :src="background('bg_totalwin')" alt="">
    <SpineCanvas centered :width="width" :height="height" :speed="speed" :layers="layers" @ready="onReady" @frame="onFrame" @error="error"/>
    <img v-if="kind==='summary'" class="source-summary-fg" :src="background('fg_totalwin')" alt="">
    <div v-if="kind==='free'" ref="content" class="source-free-copy">
      <h2>{{t('zeusPower')}}</h2><div class="source-free-award"><span>{{t('youWon')}}</span><strong>{{count}}</strong><span>{{t('freeSpins')}}</span></div>
      <p>{{copy('freeCopy')}}</p><small>{{t('tapContinue')}}</small>
    </div>
    <IntroSlides v-else-if="kind==='intro'" :landscape="landscape" :page="page" :locked="introLocked"
      :speed="speed" :closing="closing" @select="changeSlide" @continue="activate"/>
    <template v-else>
      <img v-if="kind==='summary'" class="source-summary-title" :style="{top:`${height/2-265}px`}" :src="art('totalwin')" :alt="t('totalWin')">
      <div class="source-win-number" :class="{'number-finished':finished}" :style="{top:`${height/2+(kind==='bigwin'?125:-106)}px`}"><MoneyArt :value="displayed"/></div>
      <GemBurst :kind="kind as 'bigwin'|'summary'" :tier="tier" :height="height" :elapsed="elapsed" :duration="bigWinDuration(amount,bet)"/>
      <CoinParticles v-if="kind==='bigwin'" :width="width" :tier="tier" :height="height" :speed="speed" :stopped="closing"/>
    </template>
    <button v-if="kind!=='intro'" class="source-tap feature-button" :style="{top:`${height/2+tapOffset}px`}" :disabled="!ready||closing" @click.stop="activate">{{t(kind==='summary'?'collect':'tapContinue')}}</button>
    <div v-if="kind !== 'bigwin'" class="scene-edges" aria-hidden="true"></div>
    <div v-if="!ready" class="source-feature-loading">{{t('loading')}}</div>
  </section>
</template>
<style scoped>
.source-feature {position:absolute;inset:0;z-index:40;overflow:hidden;background:#000b;cursor:pointer;color:#ffe6a6}
.source-feature.intro {background:#04050bf5}
.intro-environment {
  position:absolute;inset:0;pointer-events:none;
  background-size:cover;background-position:center;
}
.intro-environment::after {
  content:'';position:absolute;inset:0;
  background:radial-gradient(ellipse at center,rgba(17,10,9,.73) 32%,rgba(12,9,9,.85) 84%,#050405);
}
.source-feature.free {background:#0009;transition:background 1s}
.source-feature.free.closing {background:transparent}
.source-feature.bigwin {background:#020818ba}
.source-feature.summary {background:#0b162c}
.source-feature-loading {position:absolute;bottom:200px;left:0;right:0;text-align:center;font-size:32px;color:#fff}
.source-tap {
  position:absolute;left:calc(50% - 400px);width:800px;min-height:75px;z-index:4;
  margin:0;padding:15px;background:none;border:0;border-radius:0;box-shadow:none;
  font-size:32px;font-weight:400;text-transform:uppercase;color:#e5d7b8;
}
.source-feature.free>.source-tap {opacity:.01}

/* The position is updated from the live free-intro bone, including after rotation. */
.source-free-copy {position:absolute;left:0;top:0;width:0;height:0;opacity:0;pointer-events:none;text-align:center;filter:drop-shadow(0 3px 3px #132537)}
.source-free-copy h2 {
  position:absolute;left:-350px;top:-309px;width:700px;height:108px;margin:0;
  display:flex;align-items:center;justify-content:center;
  font:50px Rubik,"Microsoft YaHei",sans-serif;text-transform:uppercase;
  color:#4e3833;-webkit-text-stroke:4px #8b6a56;paint-order:stroke fill;
}
[lang=en] .source-free-copy h2 {font-family:Vestovia,Georgia,serif}
[lang=my] .source-free-copy h2 {font-family:Myanmar,Rubik,sans-serif}
.source-free-award {position:absolute;left:-330px;top:-155px;width:660px;height:115px;display:flex;align-items:center;justify-content:center;gap:25px;font-size:32px;color:#ffe498}
.source-free-award>span {width:245px}
.source-free-award>strong {font:90px Vestovia,Georgia,serif;background:linear-gradient(#fffbd7 0%,#ffe678 52%,#d7981f 100%);background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 3px 2px #45300f)}
.source-free-copy>p {position:absolute;left:-287px;top:0;width:584px;height:300px;margin:0;display:flex;align-items:center;justify-content:center;font-size:29px;line-height:1.5;letter-spacing:.5px;color:#ffedbb}
[lang=my] .source-free-copy>p {font-size:25px;line-height:1.65}
.source-free-copy>small {position:absolute;left:-350px;top:300px;width:700px;font-size:24px;color:#d3d7c5}

/* Only the environment extends beyond the authored square. Amounts and titles retain their aspect ratios. */
.source-summary-bg,.source-summary-fg {
  position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);pointer-events:none;
  width:max(100%,2436px);height:max(100%,2436px);object-fit:cover;
}
.source-summary-fg {z-index:1}
.summary>.native-spine-canvas {z-index:2}
.source-summary-title {position:absolute;left:calc(50% - 362px);width:724px;height:113px;z-index:4}
.source-win-number {position:absolute;left:calc(50% - 470px);width:940px;z-index:4;pointer-events:none}
.summary .source-summary-title,.summary .source-win-number {animation:summary-arrive 1s cubic-bezier(.175,.885,.32,1.275) both;transform-origin:center}
.summary .source-win-number.number-finished {animation:summary-final .5s ease-out}
.bigwin .source-win-number.number-finished {animation:bigwin-number-final .5s ease-out}
@keyframes summary-arrive {from{scale:0}to{scale:1}}
@keyframes summary-final {40%{scale:1.3;filter:brightness(1.5)}}
@keyframes bigwin-number-final {40%{scale:1.2;filter:brightness(2)}}
</style>
