<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import type { Spine } from '@pixi-spine/runtime-3.8';
import SpineCanvas from './SpineCanvas.vue';
import MoneyArt from './MoneyArt.vue';
import { art, background } from './assets';
import { t } from '../locales/i18n';
import { copy } from '../locales/source-copy';
import CoinParticles from './CoinParticles.vue';
import GemBurst from './GemBurst.vue';
import { bigWinTier, bigWinDuration, type SpineLayer } from '../game/presentation';
const props=withDefaults(defineProps<{kind:'intro'|'free'|'summary'|'bigwin';amount:number;count:number;bet:number;height:number;speed?:number;hold?:boolean;autoClose?:number}>(),{speed:1,hold:false,autoClose:0});
const emit=defineEmits<{done:[];reveal:[];sound:[name:string];error:[error:unknown]}>();
const content=ref<HTMLElement>(), ready=ref(false), failed=ref(false), closing=ref(false), finished=ref(false), displayed=ref(0), elapsed=ref(0), page=ref(0);
const element=ref<HTMLElement>();
let closeAt=-1, finishAt=-1, completed=false,revealed=false,lastSlide=3.5;
const tier=computed(()=>bigWinTier(props.amount,props.bet)||1);
const tierLabel=computed(()=>['','BIG WIN','SUPER WIN','MEGA WIN','EPIC WIN'][tier.value]);
const layers=computed<SpineLayer[]>(()=>{
  if(props.kind==='free')return [
    {name:'zs_game1_jieshao',animation:'game1_jiemian_in_sandian',next:'game1_jiemian_loop_sandian'},
    {name:'zs_game1_jieshao',animation:'game1_jiemian_in_kuang',next:'game1_jiemian_loop_kuang'},
    {name:'zs_game1_jieshao',animation:'game1_jiemian_in',next:'game1_jiemian_loop'},
  ];
  if(props.kind==='intro')return [
    {name:'jieshao_b',animation:'yun_loop_back',loop:true},
    {name:'jieshao_b',animation:'jieshao_in',next:'jieshao_loop'},
    {name:'zs_loading',animation:'logo_png',loop:false},
    ...Array.from({length:4},()=>({name:'hw_totalwin',animation:'huoju',loop:true})),
    {name:'jieshao_b',animation:'yun_loop_front',loop:true},
  ];
  if(props.kind==='bigwin')return [{name:'zs_win',animation:`in${tier.value}`,next:`loop${tier.value}`,y:-150},{name:'zs_win',animation:`dingping${tier.value}`,loop:false,y:-150}];
  return [
    {name:'zs_total',animation:'total_changjing_hou',loop:true},
    ...[-1130.5,-657,646,1134.5].map((x,i)=>({name:'hw_totalwin',animation:'huoju',loop:true,x:540+x,y:[38,102,104,40.5][i]})),
    {name:'zs_total',animation:'total_changjing_qian',loop:true},
    {name:'zs_eff_totalbj',animation:'epicwin',next:'loop'},
  ];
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
    if(spines[2]){const logoSpine=spines[2];const fraction=Math.min(1,time/(25/30));logoSpine.scale.set(1-(1-.46)*fraction);if(time<.9)logoSpine.position.set(542.5,props.height/2-450);else if(logo)logoSpine.position.set(board.x+logo.worldX,board.y+logo.worldY);}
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
function changeSlide(){if(elapsed.value<3.5)return;page.value=1-page.value;lastSlide=elapsed.value;emit('sound','click_arrow');}
function error(error:unknown){failed.value=true;ready.value=true;emit('error',error);}
async function onReady(){ready.value=true;await nextTick();element.value?.querySelector<HTMLButtonElement>('.feature-button')?.focus({preventScroll:true});}
defineExpose({activate});
</script>
<template>
  <section ref="element" class="source-feature" :class="[kind,{closing,ready,'counter-complete':finished}]" role="dialog" aria-modal="true" :aria-label="kind==='bigwin'?tierLabel:t(kind==='intro'?'rules':kind==='free'?'freeSpins':'totalWin')" :data-kind="kind" :data-tier="kind==='bigwin'?tier:undefined" :data-final="finished" @click="activate">
    <img v-if="kind==='summary'" class="source-summary-bg" :src="background('bg_totalwin')" alt="">
    <SpineCanvas :height="height" :speed="speed" :layers="layers" @ready="onReady" @frame="onFrame" @error="error"/>
    <img v-if="kind==='summary'" class="source-summary-fg" :src="background('fg_totalwin')" alt="">
    <div v-if="kind==='free'" ref="content" class="source-free-copy">
      <h2>{{t('zeusPower')}}</h2><div class="source-free-award"><span>{{t('youWon')}}</span><strong>{{count}}</strong><span>{{t('freeSpins')}}</span></div>
      <p>{{copy('freeCopy')}}</p><small>{{t('tapContinue')}}</small>
    </div>
    <div v-else-if="kind==='intro'" class="source-intro-copy" :style="{top:`${height/2-130}px`}" @click.stop>
      <div class="source-intro-stats"><span>{{t('maxWin')}}</span><span>{{t('volatility')}}</span></div>
      <div class="intro-slide-wrap"><Transition name="intro-slide" mode="out-in"><div :key="page" class="source-intro-rule"><img :src="art(page===0?'icon_scatter':'icon_multiple')" alt=""><h2>{{t(page===0?'zeusPower':'multiplier')}}</h2><p>{{t(page===0?'ruleFree':'ruleBonus')}}</p></div></Transition></div>
      <nav><button class="intro-arrow intro-arrow-left" @click="changeSlide" :disabled="elapsed<3.5" :aria-label="t('back')"><img :src="art('arrowOn')" alt=""></button><button @click="page=0;lastSlide=elapsed" :disabled="elapsed<3.5" :class="{active:page===0}" :aria-label="t('freeSpins')"></button><button @click="page=1;lastSlide=elapsed" :disabled="elapsed<3.5" :class="{active:page===1}" :aria-label="t('multiplier')"></button><button class="intro-arrow intro-arrow-right" @click="changeSlide" :disabled="elapsed<3.5" :aria-label="t('continue')"><img :src="art('arrowOn')" alt=""></button></nav>
      <button class="source-continue feature-button" :disabled="elapsed<3.5" @click="activate">{{t('tapContinue')}}</button>
    </div>
    <template v-else>
      <img v-if="kind==='summary'" class="source-summary-title" :style="{top:`${height/2-265}px`}" :src="art('totalwin')" :alt="t('totalWin')">
      <div class="source-win-number" :class="{'number-finished':finished}" :style="{top:`${height/2+(kind==='bigwin'?125:-106)}px`}"><MoneyArt :value="displayed"/></div>
      <GemBurst :kind="kind as 'bigwin'|'summary'" :tier="tier" :height="height" :elapsed="elapsed" :duration="bigWinDuration(amount,bet)"/>
      <CoinParticles v-if="kind==='bigwin'" :tier="tier" :height="height" :speed="speed" :stopped="closing"/>
    </template>
    <button v-if="kind!=='intro'" class="source-tap feature-button" :style="{top:`${height/2+(kind==='summary'?450:kind==='free'?530:620)}px`}" :disabled="!ready||closing" @click.stop="activate">{{t(kind==='summary'?'collect':'tapContinue')}}</button>
    <div v-if="!ready" class="source-feature-loading">{{t('loading')}}</div>
  </section>
</template>
<style scoped>
.source-feature{position:absolute;inset:0;z-index:40;overflow:hidden;background:#000b;cursor:pointer;color:#ffe6a6}.source-feature.intro{background:#04050bf5}.source-feature.free{background:#0009;transition:background 1s}.source-feature.free.closing{background:transparent}.source-feature.bigwin{background:#020818ba}.source-feature.summary{background:#0b162c}.source-summary-bg,.source-summary-fg{position:absolute;width:2436px;height:2436px;left:-678px;top:calc(var(--center) - 1218px);pointer-events:none}.source-summary-fg{z-index:1}.summary>.native-spine-canvas{z-index:2}.source-free-copy{position:absolute;left:0;top:0;width:0;height:0;opacity:0;pointer-events:none;text-align:center;filter:drop-shadow(0 3px 3px #132537)}.source-free-copy h2{position:absolute;left:-350px;top:-309px;width:700px;height:108px;margin:0;display:flex;align-items:center;justify-content:center;font:50px Vestovia,Georgia,serif;color:#755a27;text-transform:uppercase}.source-free-award{position:absolute;left:-330px;top:-155px;width:660px;height:115px;display:flex;align-items:center;justify-content:center;gap:25px;font-size:32px;color:#ffe498}.source-free-award>span{width:245px}.source-free-award>strong{font:90px Vestovia,Georgia,serif;text-shadow:0 4px #685108}.source-free-copy>p{position:absolute;left:-287px;top:0;width:584px;height:300px;margin:0;display:flex;align-items:center;justify-content:center;font-size:29px;line-height:1.5;color:#ffedbb}.source-free-copy>small{position:absolute;left:-350px;top:300px;width:700px;font-size:24px;color:#d3d7c5}.source-tap{position:absolute;left:140px;width:800px;min-height:75px;background:none;border:0;box-shadow:none;padding:15px;color:#e5d7b8;font-size:32px;text-transform:uppercase;font-weight:400;margin:0;border-radius:0;z-index:4}.source-feature.free>.source-tap{opacity:.01}.source-win-number{position:absolute;left:70px;width:940px;z-index:3;pointer-events:none}.source-summary-title{position:absolute;left:178px;width:724px;height:113px;z-index:3}.source-coins{position:absolute;inset:0;z-index:4;pointer-events:none}.source-coins img{position:absolute;left:var(--x);top:-180px;width:var(--size);height:var(--size);object-fit:contain;animation:gold-rain var(--duration) var(--delay) linear infinite}.source-feature-loading{position:absolute;bottom:200px;left:0;right:0;text-align:center;font-size:32px;color:#fff}.source-intro-copy{position:absolute;left:175px;width:730px;text-align:center;z-index:4;animation:intro-copy 1s 1s both}.source-intro-stats{display:flex;justify-content:space-around;gap:40px;font-size:31px;color:#ffe8ad}.source-intro-stats>span{max-width:310px}.source-intro-rule{height:470px;position:relative;padding:15px 45px}.source-intro-rule img{display:block;width:220px;height:170px;object-fit:contain;margin:0 auto}.source-intro-rule h2{font:52px Vestovia,Georgia,serif;color:#ffe8b9;margin:0 0 18px}.source-intro-rule p{font-size:29px;line-height:1.5;margin:0}.source-intro-copy nav{display:flex;justify-content:center;gap:20px}.source-intro-copy nav button{width:20px;height:20px;border-radius:50%;border:2px solid #e4c57f;background:#261c34}.source-intro-copy nav button.active{background:#e9cd85}.source-continue{width:100%;font-size:28px;line-height:1.5;background:none;border:0;margin:35px 0 0;color:#ffe6b3;padding:15px;min-height:75px;box-shadow:none}.source-feature.closing .source-intro-copy{opacity:0;animation:none;transition:opacity .4s}.source-feature.closing .source-win-number{opacity:0;transition:opacity .5s}@keyframes gold-rain{to{transform:translate(var(--drift),2600px) rotate(500deg)}}@keyframes intro-copy{from{opacity:0}to{opacity:1}}@media(prefers-reduced-motion:reduce){.source-coins img{animation:none;display:none}}
</style>

<style scoped>
.source-intro-copy{animation-delay:2s}.intro-slide-wrap{height:470px;overflow:hidden}.intro-slide-enter-active,.intro-slide-leave-active{transition:transform .4s,opacity .4s}.intro-slide-enter-from{transform:translateX(100%);opacity:0}.intro-slide-leave-to{transform:translateX(-100%);opacity:0}.source-intro-copy nav{align-items:center}.source-intro-copy nav .intro-arrow{background:none;border:0;border-radius:0;width:75px;height:65px;font-size:55px;line-height:1;color:#eed59e;margin:0 40px}.summary .source-summary-title,.summary .source-win-number{animation:summary-arrive 1s cubic-bezier(.175,.885,.32,1.275) both;transform-origin:center}.summary .source-win-number.number-finished{animation:summary-final .5s ease-out}.bigwin .source-win-number.number-finished{animation:bigwin-number-final .5s ease-out}.source-win-number{z-index:4}.source-summary-title{z-index:4}.source-feature.closing .source-win-number{opacity:1;transition:none}.source-free-copy h2{font-family:Rubik,"Microsoft YaHei",sans-serif;color:#4e3833;-webkit-text-stroke:4px #8b6a56;paint-order:stroke fill}[lang=en] .source-free-copy h2{font-family:Vestovia,Georgia,serif}[lang=my] .source-free-copy h2{font-family:Myanmar,Rubik,sans-serif}.source-free-copy>p{font-size:29px;line-height:1.5;letter-spacing:.5px}.source-free-award strong{background:linear-gradient(#fffbd7 0%,#ffe678 52%,#d7981f 100%);background-clip:text;-webkit-text-fill-color:transparent;text-shadow:none;filter:drop-shadow(0 3px 2px #45300f)}
@keyframes summary-arrive{from{scale:0}to{scale:1}}@keyframes summary-final{40%{scale:1.3;filter:brightness(1.5)}}@keyframes bigwin-number-final{40%{scale:1.2;filter:brightness(2)}}
.source-intro-copy nav .intro-arrow{position:absolute;top:70px;width:120px;height:120px;margin:0;padding:0;z-index:5}
.intro-arrow-left{left:-155px}.intro-arrow-right{right:-155px}
.intro-arrow img{display:block;width:100%;height:100%;object-fit:contain}.intro-arrow-right img{transform:scaleX(-1)}
</style>
