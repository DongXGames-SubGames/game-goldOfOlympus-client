<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Menu, Volume2, VolumeX, Zap, X, Minus, Plus, History as HistoryIcon, Info, Check, Play, Home, Languages, ChevronLeft, RotateCcw, Settings, Music2, Square } from 'lucide-vue-next';
import { asset, art, background, symbolArt, SYMBOL_ART, decodeImage } from '../shared/assets';
import { SceneSpines, loadSpine } from '../shared/spine';
import { GameAudio } from '../audio/audio';
import { locale, t, setLocale, languages, type Key } from '../locales/i18n';
import { BETS, PAYTABLE, type Board, type Round, type Scenario, type Spin, type Pay } from './rules';
import { begin, freshState, loadState, persist, settle, type State, type History } from './ledger';
import { DemoAdapter } from './adapter';
import { AUTO_COUNTS, limitCents, validateAutoLimits, autoplayAmountStop, summaryAutoClose, type LimitMode } from './autoplay';
import { bigWinTier } from './presentation';
import FeatureOverlay from '../shared/FeatureOverlay.vue';
import SpineCanvas from '../shared/SpineCanvas.vue';
import BoardCanvas from '../shared/BoardCanvas.vue';
import MultiplierArt from '../shared/MultiplierArt.vue';
import { copy } from '../locales/source-copy';
import SourceRules from '../shared/SourceRules.vue';
import RollingAmount from '../shared/RollingAmount.vue';

const canvas = ref<HTMLCanvasElement>();
const stageElement = ref<HTMLElement>();
const scale = ref(0.4), logicalHeight = ref(2340);
const shellStyle = computed(() => ({width:`${1080*scale.value}px`,height:`${logicalHeight.value*scale.value}px` }));
const stageStyle = computed(() => ({height:`${logicalHeight.value}px`,transform:`scale(${scale.value})`, '--center':`${logicalHeight.value/2}px`, '--drop-time':`${433/(turbo.value?2:1)/testSpeed}ms`,'--motion-speed':`${testSpeed*(turbo.value?2:1)}`}));
const page = ref<'title'|'game'>('title');
const progress=ref(0), ready=ref(false), loadError=ref(false);
const freeMode=ref(false), freeRemaining=ref(0), multiplier=ref(0), tumble=ref(0), totalWin=ref(0), currentWin=ref(0), captionWin=ref(0);
const busy=ref(false), phase=ref('idle'), rolling=ref([false,false,false,false,false,false]);
// Original published module 44125, config.mesh, row-major 1-based symbols.
const initialSymbols=[5,8,2,6,1,9,3,7,4,2,5,8,1,3,9,4,8,4,9,4,5,7,6,3,3,5,6,4,2,1];
const initialBoard:Board=Array.from({length:6},(_,c)=>Array.from({length:5},(_,r)=>({id:`initial-${c}-${r}`,symbol:initialSymbols[r*6+c]!-1})));
const board=ref<Board>(initialBoard);
const pays=ref<Pay[]>([]), winning=ref<string[]>([]), removed=ref<string[]>([]);
const spineWinIds=ref<string[]>([]);
const droppingIds=ref<string[]>([]);
const concealedMultipliers=ref<string[]>([]);
const anticipating=ref(-1);
const flights=ref<Array<{id:string;n:number;x:number;y:number;toX:number;toY:number;leg:'collect'|'apply'}>>([]);
const appliedMultiplier=ref(0),multipliedWin=ref(0);
const status=ref<Key>('placeBets'), toast=ref(''), selectedSymbol=ref<number|null>(null);
const modal=ref(''), previousFocus: {current:HTMLElement|null}={current:null};
type GateType='intro'|'free'|'summary'|'bigwin';
const gate=ref<{type:GateType; amount:number; count:number;bet:number}|null>(null);
const feature=ref<InstanceType<typeof FeatureOverlay>>();
const spinFlash=ref(false);
const buttonLayers=[{name:'zs_anniu',animation:'hszz_anniu',loop:false}];
const idleHint=ref(false);
let hintTimer:ReturnType<typeof setInterval>|undefined;
let resolveGate: (()=>void)|undefined;
const state=ref<State>(freshState());
const needsRecovery=computed(()=>!!state.value.pending);
const autoRemaining=ref(0), autoCount=ref(10), stopOnFeature=ref(false);
const autoAdvanced=ref(false),autoLoss=ref('0'),autoWin=ref('0'),lossMode=ref<LimitMode>('multiple'),winMode=ref<LimitMode>('multiple'),autoError=ref('');
let autoOpeningBalance=0,autoLossCents=0,autoWinCents=0;
const nativeBoardReady=ref(false),winList=ref<HTMLElement>(),payOffset=ref(0),floatPays=ref<Array<{id:string;amount:number;x:number;y:number}>>([]),collectedIds=ref<string[]>([]);
const quickStopping=ref(false);
const creditedProgress=ref(0),balancePulse=ref(false),formulaFinal=ref(false),sceneTransition=ref(''),addFree=ref(0),hintIndex=ref(0);
const buyEntryBet=ref<number|null>(null),historySpin=ref(0),historyStep=ref(0);
let betHold:ReturnType<typeof setInterval>|undefined,quickStops:number[]=[];
const rushActive=computed(()=>state.value.rush&&!freeMode.value);
const displayBalance=computed(()=>state.value.balance+(state.value.pending?creditedProgress.value:0));
const replaySpin=computed(()=>selectedHistory.value?.round.spins[historySpin.value]);
const replayStep=computed(()=>replaySpin.value?.steps[historyStep.value]);
const historyTotals=computed(()=>state.value.history.reduce((a,h)=>({bet:a.bet+h.round.cost,win:a.win+h.round.totalWin}),{bet:0,win:0}));
const weatherBack=computed(()=>freeMode.value?[{name:'zs_total',animation:'xyx_changjing_yun',loop:true},{name:'zs_total',animation:'xyx_changjing_shandian',loop:true}]:[{name:'jieshao',animation:'yun_loop_hou_jcyx',loop:true}]);
const weatherFront=computed(()=>[{name:freeMode.value?'zs_total':'jieshao',animation:freeMode.value?'total_changjing_qian':'yun_loop_qian_jcyx',loop:true}]);
const turbo=ref(false), muted=ref(false), musicEnabled=ref(true);
const selectedHistory=ref<History|null>(null);
const scenario=ref<Scenario>('random');
const testing=new URLSearchParams(location.search).get('test');
const holdPresentation=new URLSearchParams(location.search).get('hold')==='1';
const testSpeed=testing ? Math.max(1,Math.min(20,Number(new URLSearchParams(location.search).get('speed'))||1)) : 1;
const fixtureSeed=testing==='scenes'?Number(new URLSearchParams(location.search).get('seed')):NaN;
const adapter=new DemoAdapter(Number.isSafeInteger(fixtureSeed)&&fixtureSeed>0?fixtureSeed:undefined), audio=new GameAudio();
let scene:SceneSpines|undefined, disposed=false, skipCurrent=false, autoTimer:ReturnType<typeof setTimeout>|undefined, toastTimer:ReturnType<typeof setTimeout>|undefined;
let generation=0,forecastCount=0;
const cost=computed(()=>Math.round(state.value.bet*(rushActive.value?1.2:1)));
const money=(value:number)=>new Intl.NumberFormat(locale.value==='mm'?'my-MM':locale.value==='id'?'id-ID':locale.value==='zh'?'zh-CN':'en-US',{minimumFractionDigits:2,maximumFractionDigits:2,numberingSystem:'latn'}).format(value/100);
const multiplierArt=(n:number)=>art(`bet_bg_${n>=100?4:n>=20?3:n>=10?2:1}`);
const isWinning=(id:string)=>winning.value.includes(id);
const modalTitle=computed(()=>t(({menu:'menu',bet:'bet',auto:'auto',buy:'buyBonus',buyConfirm:'zeusPower',rushConfirm:'rush',paytable:'paytable',rules:'rules',history:'history',historyDetail:'details',language:'language',about:'demo',reset:'reset',scenes:'scenes',error:'settings'} as Record<string,Key>)[modal.value]??'menu'));
const boardTop=computed(()=>logicalHeight.value/2-355);
function resize() {
  // Keep the full width on portrait recordings down to the observed 466×806
  // aspect ratio. Shorter screens retain a minimum stage height so controls
  // remain separate from the board, with scrolling at narrow phone widths.
  const width=document.documentElement.clientWidth || window.innerWidth;
  const portraitHeight=1850;
  const h=Math.max(window.innerHeight,Math.min(width,320)*portraitHeight/1080);
  scale.value=Math.min(width/1080,h/portraitHeight);
  logicalHeight.value=h/scale.value;
  scene?.resize(logicalHeight.value);
}
function notify(message:string) { clearTimeout(toastTimer);toast.value=message;toastTimer=setTimeout(()=>toast.value='',3200); }
function delay(ms:number) {
  const duration=ms/(turbo.value?2:1)/testSpeed;
  return new Promise<void>((resolve,reject)=>{
    let elapsed=0,last=performance.now();
    const tick=(now:number)=>{
      if(disposed){reject(new Error('disposed'));return;}
      if(!document.hidden)elapsed+=Math.min(now-last,80);
      last=now;
      if(elapsed>=duration || (skipCurrent && phase.value==='spin' && rolling.value.some(Boolean) && elapsed>30)){resolve();return;}
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
async function preload() {
  if(!canvas.value)return;
  loadError.value=false;ready.value=false;progress.value=0;
  try{
    scene??=new SceneSpines(canvas.value);scene.speed=testSpeed;scene.resize(logicalHeight.value);
    const urls=[background('bg_base'),background('bg_game1'),background('frame0'),background('frame1'),background('bg_totalwin'),background('fg_totalwin'),art('logo'),art('spin_base'),art('spin_icon'),art('spin_stop'),art('spin_free'),art('icon_multiple'),art('panel_frame0'),...SYMBOL_ART.map(art),...[1,2,3,4].map(i=>art(`bet_bg_${i}`))];
    const tasks:Array<()=>Promise<unknown>>=urls.map(url=>()=>decodeImage(url));
    tasks.push(()=>loadSpine('zs_zhousi'),()=>scene!.showOpening(),()=>loadSpine('zs_xiaochu'),()=>loadSpine('zs_shandian'),...['high4_huangguan','high3_shalou','high2_jiezhi','high1_beizi','low','scatter','zs_game1_jieshao','zs_win','zs_total','hw_totalwin','zs_eff_totalbj','zs_eff_duobei','zs_eff_buy','hw_eff_anniu','zs_anniu','jieshao_b','jieshao','redbaoshi','smallbaoshi','zs_baoguang','zs_eff_sandianzhuanchang','zs_effect_saoguang','zs_freespine'].map(name=>()=>loadSpine(name)),()=>decodeImage(asset('resources/goldOfOlympus/main/fonts/numWin.png')));
    let index=0,done=0;
    const results=await Promise.allSettled(Array.from({length:3},async()=>{while(index<tasks.length){await tasks[index++]!();progress.value=Math.round(++done/tasks.length*100);}}));
    const failed=results.find(result=>result.status==='rejected');
    if(failed?.status==='rejected')throw failed.reason;
    if(!disposed)ready.value=true;
  }catch(error){console.error('Game resource loading failed',error);loadError.value=true;}
}
async function enter() {
  if(!ready.value)return;
  audio.unlock();audio.play('startpage_enter');
  try{await scene?.showActor(false);}catch(error){console.error(error);notify(t('loadingError'));return;}
  page.value='game';audio.musicTrack(false);await scene?.showHud(0,false);
  if(testing==='presentation'){
    const query=new URLSearchParams(location.search),kind=query.get('scene')??'free';
    if(kind==='summary'||query.get('free')==='1'){freeMode.value=true;await scene?.showActor(true);await scene?.showHud(0,true);audio.musicTrack(true);}
    if(['intro','free','bigwin','summary'].includes(kind))await waitGate(kind as GateType,Number(query.get('amount'))||5880,15,100);
    return;
  }
  await waitGate('intro',0);
  if(needsRecovery.value)modal.value='recover';else if(testing==='scenes')modal.value='scenes';else if(testing==='settings')modal.value='language';
}
function openModal(value:string) {
  if(autoRemaining.value>0)stopAuto();
  if(busy.value && value!=='menu')return;
  if(value==='menu' && busy.value){autoRemaining.value=0;notify(t('stop'));return;}
  previousFocus.current=document.activeElement as HTMLElement;
  selectedSymbol.value=null;modal.value=value;audio.play('General button click');
}
function closeModal(keepBuyBet=false){
  stopBetHold();
  if(buyEntryBet.value!==null&&!keepBuyBet){setBet(buyEntryBet.value);buyEntryBet.value=null;}
  if(keepBuyBet)buyEntryBet.value=null;
  modal.value='';selectedHistory.value=null;previousFocus.current?.focus({preventScroll:true});
}
function backModal(){if(modal.value==='buy')closeModal();else if(modal.value==='historyDetail'){selectedHistory.value=null;modal.value='history';}else if(['buyConfirm','rushConfirm'].includes(modal.value))modal.value='buy';else modal.value='menu';}
function stopBetHold(){clearInterval(betHold);betHold=undefined;}
function holdBet(direction:number,event:PointerEvent){event.preventDefault();(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);stopBetHold();adjustBet(direction);betHold=setInterval(()=>{adjustBet(direction);if(state.value.bet===(direction<0?BETS[0]:BETS[BETS.length-1]))stopBetHold();},150);}
function openBuy(top=false){if(busy.value||needsRecovery.value)return;if(state.value.rush){if(!activateRush(false))return;if(!top)return;}buyEntryBet.value=state.value.bet;openModal('buy');}
function chooseBuy(kind:string){audio.play('Select bonus to buy');modal.value=kind;}
function scrollPays(direction:number){payOffset.value=Math.max(0,Math.min(Math.max(0,pays.value.length-3),payOffset.value+direction));audio.play('click_arrow');}
function openHistory(item:History){selectedHistory.value=item;historySpin.value=0;historyStep.value=0;modal.value='historyDetail';}
function replayNavigate(direction:number){if(!selectedHistory.value)return;const spins=selectedHistory.value.round.spins;let s=historySpin.value,n=historyStep.value+direction;if(n<0){if(s===0)return;s--;n=spins[s]!.steps.length-1;}if(n>=spins[s]!.steps.length){if(s===spins.length-1)return;s++;n=0;}historySpin.value=s;historyStep.value=n;audio.play('click_arrow');}
function setBet(value:number){
  if(busy.value || needsRecovery.value || !BETS.includes(value))return;
  if(autoRemaining.value>0)stopAuto();
  const next={...state.value,bet:value};
  try{persist(next);state.value=next;audio.play('Bet Buttons');}catch{notify(t('savedError'));}
}
function adjustBet(direction:number){const i=BETS.indexOf(state.value.bet);const n=BETS[Math.max(0,Math.min(BETS.length-1,i+direction))];if(n!==undefined)setBet(n);}
function toggleTurbo(){turbo.value=!turbo.value;try{localStorage.setItem('gold-of-olympus.turbo',String(turbo.value));}catch{}audio.play(turbo.value?'Turbo on button':'Turbo off button');}
function toggleSound(){muted.value=!muted.value;audio.toggleMute(muted.value);audio.musicTrack(freeMode.value);try{localStorage.setItem('gold-of-olympus.muted',String(muted.value));}catch{}}
function toggleMusic(){musicEnabled.value=!musicEnabled.value;audio.musicEnabled=musicEnabled.value;audio.musicTrack(freeMode.value);try{localStorage.setItem('gold-of-olympus.music',String(musicEnabled.value));}catch{}}
function waitGate(type:GateType,amount:number,count=0,bet=state.value.bet){return new Promise<void>(resolve=>{audio.featureTrack(type,bigWinTier(amount,bet),amount,bet);gate.value={type,amount,count,bet};resolveGate=resolve;nextTick(()=>stageElement.value?.querySelector<HTMLButtonElement>('.feature-button')?.focus({preventScroll:true}));});}
function continueGate(){feature.value?.activate();}
function finishGate(){gate.value=null;audio.endFeature();audio.musicTrack(freeMode.value);const resolve=resolveGate;resolveGate=undefined;resolve?.();}
function featureSound(name:string){audio.play(name);}
async function transitionFree(entering:boolean){sceneTransition.value=entering?'free-enter':'free-exit';scene?.actorWin(3);if(entering)await scene?.effect('zs_eff_sandianzhuanchang','show4',540,logicalHeight.value/2,1,1500);await delay(800);freeMode.value=entering;await scene?.showActor(entering,multiplier.value);await scene?.showHud(entering?multiplier.value:0,entering);audio.musicTrack(entering);if(entering)audio.play('Zeus_Laugh');await delay(1200);sceneTransition.value='';}
async function revealMultipliers(){
  if(!concealedMultipliers.value.length)return;
  phase.value='reveal';scene?.actorWin(4);
  audio.play(`symbol_appear_multiple_${forecastCount++%2?5:4}`,.45);
  await scene?.effect('zs_effect_saoguang','animation',540,logicalHeight.value/2,1,900);
  await delay(450);
  const appearing=new Set(concealedMultipliers.value);
  for(const [c,column] of board.value.entries()){
    const group=column.map((tile,r)=>({tile,r})).filter(({tile})=>appearing.has(tile.id)&&tile.symbol===10);
    if(!group.length)continue;
    await Promise.all(group.map(({tile,r})=>{
      const n=tile.multiplier!;
      // Spine's lightning tip sits above its origin; align the tip to the ball.
      const info=n>=100?{animation:'1_hong',x:11.88,y:342.72,height:424}:n>=20?{animation:'2_zi',x:0,y:339.65,height:427}:n>=10?{animation:'3_lan',x:-1.96,y:340.28,height:425}:{animation:'4_lv',x:-2.8,y:317.18,height:406};
      const scale=1.35;
      // Scale the calibrated tip offset together with the effect to keep it on the ball.
      return scene?.effect('zs_shandian',info.animation,[162,320,470,624,775,926][c]!-info.x*scale,boardTop.value+71+r*142+(info.y-info.height/2+65/.9)*scale,scale,800);
    }));
    await delay(100);
    const revealed=new Set(group.map(({tile})=>tile.id));
    concealedMultipliers.value=concealedMultipliers.value.filter(id=>!revealed.has(id));
    await delay(180);
  }
  await delay(316);
}
async function showSpin(spin:Spin,index:number,round:Round){
  skipCurrent=false;quickStopping.value=false;phase.value='spin';selectedSymbol.value=null;winning.value=[];spineWinIds.value=[];droppingIds.value=[];concealedMultipliers.value=[];anticipating.value=-1;scene?.clearEffects();removed.value=[];pays.value=[];payOffset.value=0;floatPays.value=[];tumble.value=0;currentWin.value=0;status.value='goodLuck';formulaFinal.value=false;appliedMultiplier.value=0;collectedIds.value=[];
  freeMode.value=spin.free;freeRemaining.value=spin.free?spin.remaining-spin.awarded:0;
  audio.musicTrack(spin.free);await scene?.showActor(spin.free,multiplier.value);await scene?.showHud(multiplier.value,spin.free);
  rolling.value=[true,true,true,true,true,true];audio.play('click_spin');
  await delay(898);
  const first=spin.steps[0]!.board;
  concealedMultipliers.value=first.flat().filter(tile=>tile.symbol===10).map(tile=>tile.id);
  let scattersLanded=0;
  for(let c=0;c<6;c++){
    if(scattersLanded>=3&&!turbo.value&&!skipCurrent){anticipating.value=c;await delay(350);}
    board.value=board.value.map((col,i)=>i===c?first[c]!:col);
    droppingIds.value.push(...first[c]!.map(tile=>tile.id));
    rolling.value=rolling.value.map((v,i)=>i===c?false:v);
    audio.play('reel_fall_single',0.25);
    const scatters=first[c]!.filter(tile=>tile.symbol===9);scattersLanded+=scatters.length;
    if(scatters.length)audio.play('symbol_appear_scatter',.4);
    const balls=first[c]!.filter(tile=>tile.symbol===10);
    if(balls.length)audio.play(`symbol_appear_multiple_${balls.some(b=>b.multiplier!>=20)?2:1}`,.4);
    if(!turbo.value&&!skipCurrent)await delay(33);
  }
  anticipating.value=-1;audio.play('reel_fall_all',0.35);await delay(skipCurrent?365:565);droppingIds.value=[];skipCurrent=false;quickStopping.value=false;
  await revealMultipliers();
  for(let stepIndex=0;stepIndex<spin.steps.length;stepIndex++){
    const step=spin.steps[stepIndex]!;
    if(stepIndex>0){phase.value='drop';const oldIds=new Set(board.value.flat().map(tile=>tile.id));const added=step.board.flat().filter(tile=>!oldIds.has(tile.id));concealedMultipliers.value=added.filter(tile=>tile.symbol===10).map(tile=>tile.id);droppingIds.value=added.map(tile=>tile.id);board.value=step.board;audio.play('reel_fall_all',0.35);await delay(552);droppingIds.value=[];skipCurrent=false;quickStopping.value=false;await revealMultipliers();}
    if(!step.pays.length)break;
    phase.value='win';pays.value.unshift(...step.pays);payOffset.value=0;winning.value=step.pays.flatMap(p=>p.ids);
    tumble.value+=step.rawWin;currentWin.value=tumble.value;
    audio.play(`symbols_win_${Math.min(3,stepIndex+1)}`);audio.play('number_scroll',.25);audio.play(`win_change_${Math.min(2,Math.floor(tumble.value/round.bet/5))}`,.3);
    floatPays.value=step.pays.map((pay,i)=>{const positions=board.value.flatMap((col,c)=>col.flatMap((tile,r)=>pay.ids.includes(tile.id)?[{x:[162,320,470,624,775,926][c]!,y:boardTop.value+71+r*142}]:[]));return{id:`${stepIndex}-${i}`,amount:pay.amount,x:positions.reduce((n,p)=>n+p.x,0)/positions.length,y:positions.reduce((n,p)=>n+p.y,0)/positions.length};});
    await delay(760);floatPays.value=[];
    phase.value='clear-burst';
    await Promise.all(board.value.flatMap((col,c)=>col.filter(tile=>winning.value.includes(tile.id)).map(tile=>{const r=col.findIndex(v=>v.id===tile.id);return scene?.effect('zs_xiaochu','zong',[162,320,470,624,775,926][c]!,boardTop.value+71+r*142,1,1400);}))); 
    await delay(1000);phase.value='clear';removed.value=winning.value;audio.play(`symbol_eliminate_${Math.min(5,stepIndex+1)}`);await delay(260);winning.value=[];removed.value=[];
  }
  if(spin.multiplierAdded>0){
    phase.value='multiplier';multipliedWin.value=0;
    const balls=board.value.flat().filter(tile=>tile.symbol===10);
    const move=async(id:string,n:number,x:number,y:number,toX:number,toY:number,leg:'collect'|'apply')=>{
      flights.value.push({id,n,x,y,toX,toY,leg});audio.play('multiple_fly');await nextTick();await delay(800);
      flights.value=flights.value.filter(f=>f.id!==id);
    };
    const fly=async(id:string,n:number,x:number,y:number)=>{
      collectedIds.value.push(id);await move(id,n,x,y,545,logicalHeight.value/2-461,'apply');
      appliedMultiplier.value+=n;audio.play('multiple_change');
      await scene?.effect('zs_baoguang','zhadan_duobeicheng3',545,logicalHeight.value/2-461,1,700);
    };
    if(spin.free){
      for(const ball of balls){
        const c=board.value.findIndex(col=>col.some(t=>t.id===ball.id)),r=board.value[c]!.findIndex(t=>t.id===ball.id);
        collectedIds.value.push(ball.id);
        await move(ball.id,ball.multiplier!,[162,320,470,624,775,926][c]!,boardTop.value+71+r*142,110,logicalHeight.value/2-480,'collect');
        multiplier.value+=ball.multiplier!;audio.play('multiple_change');await scene?.showHud(multiplier.value,true);await delay(200);
      }
      await delay(300);
      await move('retained',spin.multiplier,110,logicalHeight.value/2-480,545,logicalHeight.value/2-461,'apply');
      appliedMultiplier.value=spin.multiplier;audio.play('multiple_change');
      await scene?.effect('zs_baoguang','zhadan_duobeicheng3',545,logicalHeight.value/2-461,1,700);
    }else{
      const tasks:Promise<void>[]=[];
      for(const [i,ball]of balls.entries()){
        if(i>0)await delay(400);
        const c=board.value.findIndex(col=>col.some(t=>t.id===ball.id)),r=board.value[c]!.findIndex(t=>t.id===ball.id);
        tasks.push(fly(ball.id,ball.multiplier!,[162,320,470,624,775,926][c]!,boardTop.value+71+r*142));
      }
      await Promise.all(tasks);
    }
    await delay(300);formulaFinal.value=true;multipliedWin.value=Math.max(0,spin.totalWin-spin.scatterWin);
    audio.play('multiple_win');await scene?.effect('zs_baoguang','zhadan_duobeicheng2',545,logicalHeight.value/2-461,1,1000);await delay(500);
    multiplier.value=spin.multiplier;await scene?.showHud(multiplier.value,spin.free);await scene?.showActor(spin.free,multiplier.value);await delay(300);
  }else if(!spin.free)multiplier.value=0;
  currentWin.value=spin.totalWin;totalWin.value+=spin.totalWin;captionWin.value=totalWin.value;creditedProgress.value=totalWin.value;balancePulse.value=true;
  if(spin.totalWin>0)status.value=spin.free?'totalWin':'win';else status.value='placeBets';
  if(bigWinTier(spin.totalWin,round.bet))await waitGate('bigwin',spin.totalWin,0,round.bet);
  if(spin.awarded>0){
    audio.play(spin.free?'symbol_winning_scatter_bonus':'symbol_winning_scatter_base');
    const scatterTiles=board.value.flat().filter(tile=>tile.symbol===9);
    await Promise.all(scatterTiles.map(async tile=>{const c=board.value.findIndex(col=>col.some(t=>t.id===tile.id)),r=board.value[c]!.findIndex(t=>t.id===tile.id);await scene?.effect('scatter','win',[162,320,470,624,775,926][c]!,boardTop.value+71+r*142,1,1800);spineWinIds.value.push(tile.id);}));
    await delay(1000);scene?.clearEffects();spineWinIds.value=[];freeRemaining.value=spin.remaining;
    if(!spin.free){multiplier.value=0;scene?.actorWin(3);await scene?.effect('zs_eff_sandianzhuanchang','show4',540,logicalHeight.value/2,1,1600);await waitGate('free',0,spin.awarded);}
    else{addFree.value=spin.awarded;await delay(2900);addFree.value=0;}
  }
  await delay(250);balancePulse.value=false;
}
async function present(round:Round){
  const token=++generation;busy.value=true;totalWin.value=0;creditedProgress.value=0;multiplier.value=0;modal.value='';
  try{
    for(const [index,spin]of round.spins.entries()){if(disposed || token!==generation)return;await showSpin(spin,index,round);}
    // Persist credit exactly once before offering the feature collection screen.
    state.value=settle(state.value,round.id);creditedProgress.value=0;
    phase.value='idle';
    if(round.spins.some(spin=>spin.free)){audio.play('totalwin_enter');await waitGate('summary',round.totalWin);}
    if(round.capped)notify(t('limitReached'));
    if(freeMode.value)await transitionFree(false);freeMode.value=false;freeRemaining.value=0;multiplier.value=0;audio.musicTrack(false);await scene?.showActor(false);await scene?.showHud(0,false);
    busy.value=false;skipCurrent=false;
    if(stopOnFeature.value && round.spins.some(s=>s.free))stopAuto();
    const stopReason=autoRemaining.value>0?autoplayAmountStop(autoOpeningBalance,state.value.balance,round.totalWin,autoLossCents,autoWinCents):null;
    if(stopReason){stopAuto();notify(t(stopReason==='loss'?'lossLimitReached':'winLimitReached'));}
    if(autoRemaining.value>0)autoTimer=setTimeout(()=>{if(autoRemaining.value>0&&!modal.value)void startRound();},600/testSpeed);
  }catch(error){
    if(disposed)return;
    console.error('Round presentation or settlement failed',error);busy.value=false;rolling.value=[false,false,false,false,false,false];concealedMultipliers.value=[];anticipating.value=-1;flights.value=[];spineWinIds.value=[];scene?.clearEffects();phase.value='idle';autoRemaining.value=0;notify(state.value.pending?t('settleError'):t('generationError'));
  }
}
async function startRound(purchased=false){
  if(busy.value || page.value!=='game' || gate.value)return;
  if(state.value.pending){modal.value='recover';return;}
  if(state.value.balance<(purchased?state.value.bet*100:cost.value)){autoRemaining.value=0;notify(t('insufficient'));return;}
  busy.value=true;spinFlash.value=true;audio.unlock();
  let round:Round;
  try{round=await adapter.requestRound({bet:state.value.bet,rush:state.value.rush,purchased,scenario:scenario.value});}
  catch{busy.value=false;autoRemaining.value=0;notify(t('generationError'));return;}
  try{state.value=begin(state.value,round);}catch{busy.value=false;autoRemaining.value=0;notify(t('savedError'));return;}
  if(autoRemaining.value>0)autoRemaining.value--;
  await present(round);
}
function spinAction(){
  if(busy.value){
    stopAuto();if(!['spin','drop'].includes(phase.value))return;
    skipCurrent=true;quickStopping.value=true;const now=Date.now();quickStops=quickStops.filter(t=>now-t<10000);quickStops.push(now);
    if(quickStops.length>=3&&!turbo.value){notify(copy('turboHint'));quickStops=[];}return;
  }
  if(autoRemaining.value>0){stopAuto();return;}void startRound();
}
function stopAuto(){autoRemaining.value=0;clearTimeout(autoTimer);}
function startAuto(){
  const loss=autoAdvanced.value?limitCents(autoLoss.value,lossMode.value,state.value.bet):0;
  const win=autoAdvanced.value?limitCents(autoWin.value,winMode.value,state.value.bet):0;
  const invalid=validateAutoLimits(loss,win,cost.value);
  if(invalid){autoError.value=invalid==='lossTooSmall'?copy('lossTooSmall'):t('invalidValue');return;}
  if(!AUTO_COUNTS.includes(autoCount.value as typeof AUTO_COUNTS[number]))return;
  autoError.value='';modal.value='';autoOpeningBalance=state.value.balance;autoLossCents=loss!;autoWinCents=win!;autoRemaining.value=autoCount.value;void startRound();
}
function activateRush(value=!state.value.rush){try{const next={...state.value,rush:value};persist(next);state.value=next;if(modal.value)closeModal(true);return true;}catch{notify(t('savedError'));return false;}}
function reset(){if(busy.value || state.value.pending)return;try{const next=freshState();persist(next);state.value=next;totalWin.value=0;currentWin.value=0;captionWin.value=0;board.value=initialBoard;closeModal();}catch{notify(t('savedError'));}}
async function returnToTitle(){if(busy.value)return;autoRemaining.value=0;clearTimeout(autoTimer);closeModal();audio.pause();scene?.hideActor();page.value='title';await scene?.showOpening();}
function changeScenario(value:Scenario){scenario.value=value;modal.value='';}
function keydown(event:KeyboardEvent){
  if(event.key==='Escape'){if(gate.value)return;if(modal.value && modal.value!=='recover')closeModal();else selectedSymbol.value=null;return;}
  if(event.key==='Tab' && (modal.value || gate.value)){
    const dialog=stageElement.value?.querySelector<HTMLElement>('[role="dialog"]');
    const nodes=Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,[tabindex="0"]')??[]);
    if(nodes.length){const first=nodes[0]!,last=nodes[nodes.length-1]!;if(event.shiftKey && document.activeElement===first){event.preventDefault();last.focus({preventScroll:true});}else if(!event.shiftKey && document.activeElement===last){event.preventDefault();first.focus({preventScroll:true});}}
  }
  if((event.code==='Space' || event.key==='Enter') && !modal.value && !(event.target instanceof HTMLButtonElement || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement)){
    event.preventDefault();if(gate.value)continueGate();else if(page.value==='title')void enter();else spinAction();
  }
}
function visibility(){if(document.hidden)audio.pause();else if(page.value==='game')audio.musicTrack(freeMode.value);}
watch(modal,async(value)=>{if(value){await nextTick();stageElement.value?.querySelector<HTMLButtonElement>('.dialog button')?.focus({preventScroll:true});}});
onMounted(()=>{
  try{const loaded=loadState(localStorage);state.value=loaded.state;if(loaded.warning)notify(t('savedError'));turbo.value=localStorage.getItem('gold-of-olympus.turbo')==='true';muted.value=localStorage.getItem('gold-of-olympus.muted')==='true';musicEnabled.value=localStorage.getItem('gold-of-olympus.music')!=='false';}catch{notify(t('savedError'));}
  audio.muted=muted.value;audio.musicEnabled=musicEnabled.value;
  resize();window.addEventListener('resize',resize);window.addEventListener('keydown',keydown);document.addEventListener('visibilitychange',visibility);void preload();
  hintTimer=setInterval(()=>{if(!document.hidden){idleHint.value=!idleHint.value;hintIndex.value=(hintIndex.value+1)%4;}},5000);
});
onBeforeUnmount(()=>{disposed=true;generation++;resolveGate?.();clearTimeout(autoTimer);clearTimeout(toastTimer);clearInterval(hintTimer);stopBetHold();scene?.dispose();audio.destroy();window.removeEventListener('resize',resize);window.removeEventListener('keydown',keydown);document.removeEventListener('visibilitychange',visibility);});
</script>

<template>
  <main class="game-page" :class="{'is-free':freeMode}" :lang="locale==='mm'?'my':locale">
    <div class="ambient-background" :style="{backgroundImage:`url(${background(freeMode?'bg_game1':'bg_base')})`}"></div>
    <div class="game-shell" :style="shellStyle">
      <section ref="stageElement" class="game-stage" :class="[page,sceneTransition,{'free':freeMode,'turbo':turbo,'rush-active':rushActive}]" :style="stageStyle" aria-label="Gold Of Olympus">
        <template v-if="page==='game'">
          <img class="scene-background" :src="background(freeMode?'bg_game1':'bg_base')" alt="">
          <SpineCanvas class="weather-back" :height="logicalHeight" :layers="weatherBack"/><img class="temple-frame" :class="{'free-frame':freeMode}" :src="background(freeMode?'frame1':'frame0')" alt="">
          <img class="small-brand" :src="art('logo')" alt="Gold Of Olympus">
          <div class="win-panel"><img :src="art(freeMode?'panel_frame1':'panel_frame0')" alt=""><div ref="winList" class="win-panel-content"><div class="pay-scroll" :style="{transform:`translateY(${Math.max(0,3-pays.length)*60-payOffset*60}px)`}"><div v-for="(pay,i) in pays" :key="i" class="pay-line"><img :src="symbolArt(pay.symbol)" alt=""><b>{{pay.count}}</b><strong>{{money(pay.amount)}}</strong></div></div></div><button v-if="pays.length>3" class="pay-up" @click="scrollPays(-1)" :disabled="payOffset===0" :aria-label="t('back')">⌃</button><button v-if="pays.length>3" class="pay-down" @click="scrollPays(1)" :disabled="payOffset>=pays.length-3" :aria-label="t('continue')">⌄</button></div>
          <button class="buy-feature" :class="{'free-multiplier-control':freeMode}" :disabled="busy||needsRecovery" @click="openBuy(true)" :aria-label="freeMode?`${t('multiplier')} ×${multiplier}`:undefined" data-testid="buy-feature"><span v-if="!freeMode">{{rushActive?t('rushActive'):t('buy')}}</span><b>{{freeMode?`×${multiplier}`:rushActive?'1.2×':t('bonus')}}</b></button>
          <div class="board-heading" :class="{'formula-final':formulaFinal&&phase==='multiplier'}"><template v-if="phase==='multiplier'"><span>{{t('tumbleWin')}}</span><strong v-if="!formulaFinal">{{money(tumble)}}<template v-if="appliedMultiplier>0"> × <RollingAmount :value="appliedMultiplier" :format="value=>String(value)" :speed="testSpeed"/></template></strong><strong v-else>{{money(multipliedWin)}}</strong></template><template v-else-if="tumble>0"><span>{{t('tumbleWin')}}</span><strong>{{money(formulaFinal?multipliedWin:tumble)}}</strong></template><div v-show="phase!=='multiplier'&&tumble===0" class="header-hint"><img v-show="hintIndex===1" :src="art('icon_scatter')" alt=""><img v-show="hintIndex===2" :src="art('icon_multiple')" alt=""><span :key="`${freeMode}-${hintIndex}`" class="header-hint-copy">{{hintIndex===0?t('winAnywhere'):hintIndex===1?copy(freeMode?'hintRetrigger':'hintScatter'):hintIndex===2?copy('hintMulti'):freeMode?copy('hintRetained'):t('maxWin')}}</span></div></div>
          <div class="multiplier-heading" :class="{'has-multiplier':!freeMode&&multiplier>0}" :aria-label="freeMode?`${t('freeLeft')} ${freeRemaining}`:undefined" data-testid="header-counter"><b v-if="freeMode">{{freeRemaining}}</b><b v-else-if="multiplier>0">×{{multiplier}}</b></div>
          <div class="reel-board" data-testid="board" :data-phase="phase" :data-free="freeMode" :class="{'native-ready':nativeBoardReady}" :style="{top:`${boardTop}px`}">
            <BoardCanvas :board="board" :rolling="rolling" :winning="winning" :removed="removed" :speed="testSpeed*(turbo?2:1)" :quick="quickStopping" :has-win="tumble>0" @ready="nativeBoardReady=true" @error="e=>console.error(e)"/>
            <div v-for="(column,c) in board" :key="c" class="reel-column" :class="{'rolling':rolling[c],'anticipating':anticipating===c}" :style="{'--column':c}">
              <button v-for="(tile,r) in column" :key="tile.id" class="tile" :class="{'winner':isWinning(tile.id),'spine-active':spineWinIds.includes(tile.id),'dropping':droppingIds.includes(tile.id),'removed':removed.includes(tile.id),'ball':tile.symbol===10,'collecting':tile.symbol===10&&phase==='multiplier'&&collectedIds.includes(tile.id)}" :style="{'--row':r}" :disabled="busy" @click="selectedSymbol=selectedSymbol===tile.symbol?null:tile.symbol" :aria-label="tile.symbol===10?`×${tile.multiplier}`:SYMBOL_ART[tile.symbol]" :data-symbol="tile.symbol" :data-tile-id="tile.id">
                <img v-if="tile.symbol!==10" :src="symbolArt(tile.symbol)" alt="" draggable="false">
                <template v-else><img :src="multiplierArt(tile.multiplier!)" alt=""><MultiplierArt v-if="!concealedMultipliers.includes(tile.id)" :value="tile.multiplier!"/></template>
                <span v-if="isWinning(tile.id)&&!nativeBoardReady" class="winning-outline"></span>
              </button>
            </div>
            <div v-if="selectedSymbol!==null" class="symbol-tooltip" @click="selectedSymbol=null"><img :src="selectedSymbol===10?art('icon_multiple'):symbolArt(selectedSymbol)" alt=""><div v-if="selectedSymbol<9"><b>{{t('payout')}}</b><span>8–9 <strong>×{{PAYTABLE[selectedSymbol]![0]}}</strong></span><span>10–11 <strong>×{{PAYTABLE[selectedSymbol]![1]}}</strong></span><span>12–30 <strong>×{{PAYTABLE[selectedSymbol]![2]}}</strong></span></div><p v-else>{{selectedSymbol===9?t('ruleFree'):t('ruleMulti')}}</p><X/></div>
          </div>
          <SpineCanvas class="weather-front" :height="logicalHeight" :layers="weatherFront"/>
          <div v-if="addFree" class="add-free" role="status"><SpineCanvas :height="logicalHeight" :layers="[{name:'zs_freespine',animation:'in',next:'idle'}]"/><div><strong>+{{addFree}}</strong><span>{{t('freeSpins')}}</span></div></div>
          <div class="win-caption" aria-live="polite"><template v-if="captionWin>0"><span>{{t(freeMode?'totalWin':'win')}}</span><strong>{{money(captionWin)}}</strong></template><span v-else>{{t(status)}}</span></div>
          <footer class="controls">
            <div class="control-row">
              <button class="round-control bonus-control" :disabled="busy||needsRecovery" @click="openBuy()" :aria-label="t('buyBonus')"><span>{{t('buy')}}<br>{{t('bonus')}}</span></button>
              <button class="round-control menu-control" @click="openModal('menu')" :aria-label="t('menu')"><img :src="asset('sprites/common/images/new_ic_list_normal.png')" alt=""></button>
              <button class="spin-control" @click="spinAction" :disabled="!!gate||!!modal||(busy&&!['spin','drop'].includes(phase)&&autoRemaining===0)" :aria-label="t(busy||autoRemaining>0?'stop':'spin')" data-testid="spin"><SpineCanvas v-if="spinFlash" :layers="buttonLayers" :height="240" :width="240" :speed="testSpeed" @frame="elapsed=>{if(elapsed*testSpeed>=1.3667)spinFlash=false}"/><img v-show="!freeMode" class="spin-base" :src="art('spin_base')" alt=""><img v-show="freeMode" class="spin-base spin-free-base" :src="art('spin_free')" alt=""><template v-if="freeMode"><span class="spin-free-label">{{t('freeSpins')}}</span><b>{{freeRemaining}}</b></template><template v-else-if="autoRemaining>0"><b>{{autoRemaining}}</b></template><img v-show="!freeMode&&autoRemaining===0&&busy" class="spin-stop" :src="art('spin_stop')" alt=""><img v-show="!freeMode&&autoRemaining===0&&!busy" class="spin-arrows" :src="art('spin_icon')" alt=""></button>
              <button class="round-control auto-control" :class="{'active':autoRemaining>0}" :disabled="busy && autoRemaining===0" @click="autoRemaining>0?stopAuto():openModal('auto')" :aria-label="t('auto')"><img :src="asset('sprites/common/images/new_ic_AUTO_normal.png')" alt=""></button>
              <button class="round-control turbo-control" :class="{'active':turbo}" @click="toggleTurbo" :aria-label="t('turbo')" :aria-pressed="turbo"><img :src="asset(`sprites/common/images/new_ic_speed ${turbo?'on':'off'}_normal.png`)" alt=""></button>
            </div>
            <div class="amounts"><button class="amount balance-amount" @click="openModal('about')"><span>{{t('balance')}}</span><b :class="{'balance-pulse':balancePulse}" data-testid="balance"><RollingAmount :value="displayBalance" :format="money" :speed="testSpeed"/></b></button><div class="bet-amount"><button class="bet-step" :disabled="busy||needsRecovery||state.bet===BETS[0]" @click="adjustBet(-1)" :aria-label="`${t('bet')} −`"><Minus/></button><button class="amount" :disabled="busy||needsRecovery" @click="openModal('bet')"><span>{{t('bet')}}</span><b>{{money(cost)}}</b></button><button class="bet-step" :disabled="busy||needsRecovery||state.bet===BETS[BETS.length-1]" @click="adjustBet(1)" :aria-label="`${t('bet')} +`"><Plus/></button></div></div>
          </footer>
          <div v-if="muted" class="muted-indicator"><VolumeX/></div>
        </template>
        <canvas ref="canvas" class="spine-scene" aria-hidden="true"></canvas>
        <div class="pay-floats" aria-hidden="true"><strong v-for="pay in floatPays" :key="pay.id" :style="{left:`${pay.x}px`,top:`${pay.y}px`}">{{money(pay.amount)}}</strong></div>
        <div v-if="flights.length" class="multiplier-flights" aria-hidden="true"><div v-for="ball in flights" :key="ball.id" class="multiplier-flight" :data-leg="ball.leg" :style="{left:`${ball.x}px`,top:`${ball.y}px`,'--dx':`${ball.toX-ball.x}px`,'--dy':`${ball.toY-ball.y}px`,'--flight-time':`${800/(turbo?2:1)/testSpeed}ms`}"><MultiplierArt :value="ball.n"/></div></div>
        <div v-if="page==='title'" class="title-screen">
          <img v-if="loadError" class="fallback-logo" :src="art('logo')" alt="Gold Of Olympus">
          <div class="launch-controls"><button v-if="ready" class="start-button" @click="enter" data-testid="start">{{t('start')}}</button><button v-else-if="loadError" class="start-button" @click="preload">{{t('retry')}}</button><template v-else><div class="loading-bar"><span :style="{width:`${progress}%`}"></span></div><p>{{t('loading')}} {{progress}}%</p></template><p v-if="loadError" class="loading-error">{{t('loadingError')}}</p></div>
          <button class="title-language" @click="openModal('language')"><Languages/>{{languages.find(l=>l.value===locale)?.name}}</button>
        </div>
        <Transition name="toast"><div v-if="toast" class="toast-message" role="status">{{toast}}</div></Transition>
        <FeatureOverlay v-if="gate" ref="feature" :key="gate.type" :kind="gate.type" :amount="gate.amount" :count="gate.count" :bet="gate.bet" :height="logicalHeight" :speed="testSpeed" :hold="!!testing&&holdPresentation" :auto-close="gate.type==='summary'?summaryAutoClose(autoRemaining,stopOnFeature):0" @done="finishGate" @reveal="transitionFree(true)" @sound="featureSound" @error="error=>{console.error(error);notify(t('loadingError'));}"/>
        <div v-if="modal" class="modal-cover" :class="[`${modal}-cover`,{'source-panel-cover':['buy','buyConfirm','rushConfirm','auto','history','historyDetail','paytable','rules','menu'].includes(modal)}]" @click.self="modal!=='recover'&&closeModal()">
          <section class="dialog" role="dialog" aria-modal="true" :aria-label="modal==='recover'?t('recover'):modalTitle" :class="[{'wide-dialog':['paytable','rules','history','historyDetail'].includes(modal)},`${modal}-dialog`]">
            <header class="dialog-header"><button v-if="modal!=='menu'&&modal!=='recover'" class="icon-button" @click="backModal" :aria-label="t('back')"><ChevronLeft/></button><h2>{{modal==='recover'?t('recover'):modal==='menu'?'Gold Of Olympus':modalTitle}}</h2><button v-if="modal!=='recover'" class="icon-button" @click="closeModal()" :aria-label="t('close')"><X/></button></header>
            <div class="dialog-body">
              <template v-if="modal==='menu'">
                <button class="menu-item" @click="toggleSound"><img :src="asset('sprites/common/images/new_ic_sound.png')" alt="">{{t('sound')}}<img class="native-switch" :src="asset(`sprites/common/images/new_ic_${muted?'off':'on'}.png`)" :alt="t(muted?'off':'on')"></button>
                <button class="menu-item" @click="toggleMusic"><img :src="asset('sprites/common/images/new_ic_music.png')" alt="">{{t('music')}}<img class="native-switch" :src="asset(`sprites/common/images/new_ic_${musicEnabled?'on':'off'}.png`)" :alt="t(musicEnabled?'on':'off')"></button>
                <button class="menu-item" @click="modal='paytable'"><img :src="asset('sprites/common/images/new_ic_paytable.png')" alt="">{{t('paytable')}}<span>›</span></button><button class="menu-item" @click="modal='history'"><img :src="asset('sprites/common/images/new_ic_history.png')" alt="">{{t('history')}}<span>›</span></button>
                <button class="more-settings" @click="modal='settings'"><Settings/>{{copy('settings')}}</button>
              </template>
              <template v-else-if="modal==='settings'">
                <button class="menu-item" @click="modal='language'"><Languages/>{{t('language')}}<span>{{locale.toUpperCase()}}</span></button><button class="menu-item" @click="modal='about'"><Info/>{{t('demo')}}</button><button v-if="testing" class="menu-item" @click="modal='scenes'"><Play/>{{t('scenes')}}</button><button class="menu-item" @click="modal='reset'" :disabled="busy||needsRecovery"><RotateCcw/>{{t('reset')}}</button><button class="menu-item" @click="returnToTitle"><Home/>{{t('exit')}}</button>
              </template>
              <template v-else-if="modal==='language'"><button v-for="lang in languages" :key="lang.value" class="language-option" :class="{'selected':locale===lang.value}" @click="setLocale(lang.value)"><span>{{lang.name}}</span><Check v-if="locale===lang.value"/></button></template>
              <template v-else-if="modal==='bet'"><p class="muted-text">{{t('totalBet')}}</p><div class="bet-picker"><button @click="adjustBet(-1)" :disabled="state.bet===BETS[0]" :aria-label="`${t('bet')} −`"><Minus/></button><strong>{{money(state.bet)}}</strong><button @click="adjustBet(1)" :disabled="state.bet===BETS[BETS.length-1]" :aria-label="`${t('bet')} +`"><Plus/></button></div><div class="bet-options"><button v-for="value in BETS" :key="value" :class="{'selected':value===state.bet}" @click="setBet(value)">{{money(value)}}</button></div><button class="gold-button" @click="closeModal()">{{t('confirm')}}</button></template>
              <template v-else-if="modal==='auto'"><div class="auto-tabs"><button :class="{selected:!autoAdvanced}" @click="autoAdvanced=false">{{t('basic')}}</button><button :class="{selected:autoAdvanced}" @click="autoAdvanced=true">{{t('advanced')}}</button></div><p>{{t('rounds')}}</p><div class="auto-options"><button v-for="n in AUTO_COUNTS" :key="n" :class="{'selected':autoCount===n}" @click="autoCount=n">{{n}}</button></div><label v-show="autoAdvanced" class="checkbox-row"><input type="checkbox" v-model="stopOnFeature">{{t('stopFeature')}}</label><template v-if="autoAdvanced"><div v-for="kind in (['loss','win'] as const)" :key="kind" class="source-auto-limit"><h3>{{t(kind==='loss'?'lossLimit':'singleWinLimit')}}</h3><div class="limit-presets"><button v-for="n in [0,20,50,100]" :key="n" :class="{selected:(kind==='loss'?lossMode:winMode)==='multiple'&&String(kind==='loss'?autoLoss:autoWin)===String(n)}" @click="kind==='loss'?(lossMode='multiple',autoLoss=String(n)):(winMode='multiple',autoWin=String(n))">{{n===0?copy('noLimit'):`${n}×`}}</button></div><label class="auto-limit"><select v-if="kind==='loss'" v-model="lossMode" :aria-label="`${t('lossLimit')} ${copy('amount')}`"><option value="multiple">{{copy('multiple')}}</option><option value="amount">{{copy('custom')}}</option></select><select v-else v-model="winMode" :aria-label="`${t('singleWinLimit')} ${copy('amount')}`"><option value="multiple">{{copy('multiple')}}</option><option value="amount">{{copy('custom')}}</option></select><input v-if="kind==='loss'" inputmode="decimal" v-model="autoLoss" :aria-label="t('lossLimit')"><input v-else inputmode="decimal" v-model="autoWin" :aria-label="t('singleWinLimit')"></label></div><p class="limit-note">{{t('zeroNoLimit')}}</p></template><p v-if="autoError" class="auto-error" role="alert">{{autoError}}</p><button class="gold-button auto-start" @click="startAuto" :aria-label="t('startAuto')"><img :src="art('spin_base')" alt=""><Play/></button></template>
              <template v-else-if="modal==='buy'"><div class="purchase-card"><img :src="symbolArt(9)" alt=""><h3>{{t('rush')}}</h3><p>{{copy('rushCard')}}</p><strong>{{money(Math.round(state.bet*1.2))}}</strong><button class="gold-button rush-button" @click="chooseBuy('rushConfirm')">{{t('activate')}}</button></div><div class="purchase-card zeus-card"><img :src="symbolArt(9)" alt=""><h3>{{t('zeusPower')}}</h3><p>{{t('buyDescription')}}</p><strong>{{money(state.bet*100)}}</strong><button class="gold-button" @click="chooseBuy('buyConfirm')">{{t('buy')}}</button></div><div class="buy-inline-bet"><span>{{t('bet')}}</span><button @pointerdown="holdBet(-1,$event)" @pointerup="stopBetHold" @pointercancel="stopBetHold" @lostpointercapture="stopBetHold" @click="e=>{if(e.detail===0)adjustBet(-1)}" :disabled="state.bet===BETS[0]" :aria-label="`${t('bet')} −`">−</button><strong>{{money(state.bet)}}</strong><button @pointerdown="holdBet(1,$event)" @pointerup="stopBetHold" @pointercancel="stopBetHold" @lostpointercapture="stopBetHold" @click="e=>{if(e.detail===0)adjustBet(1)}" :disabled="state.bet===BETS[BETS.length-1]" :aria-label="`${t('bet')} +`">+</button></div></template>
              <template v-else-if="modal==='buyConfirm'||modal==='rushConfirm'"><img class="confirm-symbol" :src="symbolArt(9)" alt=""><h3>{{t(modal==='buyConfirm'?'zeusPower':'rush')}}</h3><strong class="confirm-price">{{money(state.bet*(modal==='buyConfirm'?100:1.2))}}</strong><p>{{t(modal==='buyConfirm'?'deducted':'rushDescription')}}</p><div class="button-pair"><button class="secondary-button" @click="modal='buy'">{{t('cancel')}}</button><button class="gold-button" :class="{'rush-button':modal==='rushConfirm'}" @click="modal==='buyConfirm'?(closeModal(true),audio.play('Select bonus to buy'),startRound(true)):activateRush(true)">{{t('confirm')}}</button></div></template>
              <template v-else-if="modal==='recover'"><p>{{t('recoverInfo')}}</p><button class="gold-button" @click="state.pending&&present(state.pending)">{{t('recover')}}</button></template>
              <template v-else-if="modal==='paytable'||modal==='rules'"><SourceRules :bet="state.bet"/></template>
              <template v-else-if="modal==='history'"><p v-if="!state.history.length" class="empty-history">{{t('noHistory')}}</p><template v-else><div class="history-table"><div class="history-table-head"><span>{{t('time')}}</span><span>{{copy('transaction')}}</span><span>{{t('bet')}}</span><span>{{t('win')}}</span><span>{{copy('replay')}}</span></div><button v-for="item in state.history" :key="item.round.id" @click="openHistory(item)"><span>{{new Date(item.round.created).toLocaleDateString()}}<small>{{new Date(item.round.created).toLocaleTimeString()}}</small></span><span class="history-id">{{item.round.id}}</span><span>{{money(item.round.cost)}}</span><span>{{money(item.round.totalWin)}}</span><img :src="asset('sprites/common/images/new_ic_replay_normal.png')" :alt="copy('replay')"></button></div><div class="history-stats"><span>{{copy('records')}} {{state.history.length}}</span><span>{{t('bet')}} {{money(historyTotals.bet)}}</span><span>{{t('win')}} {{money(historyTotals.win)}}</span></div></template></template>
              <template v-else-if="modal==='historyDetail'&&selectedHistory&&replaySpin&&replayStep"><p class="transaction-id">{{copy('transaction')}} {{selectedHistory.round.id}}</p><div class="detail-totals"><span>{{t('time')}} <b>{{new Date(selectedHistory.round.created).toLocaleString()}}</b></span><span>{{t('cost')}} <b>{{money(selectedHistory.round.cost)}}</b></span><span>{{t('totalWin')}} <b>{{money(selectedHistory.round.totalWin)}}</b></span><span>{{t('balance')}} <b>{{money(selectedHistory.balanceAfter)}}</b></span></div><div class="replay-navigation"><button @click="replayNavigate(-1)" :disabled="historySpin===0&&historyStep===0" :aria-label="t('back')">‹</button><span>{{t(replaySpin.free?'freeSpins':'spin')}} {{historySpin+1}} / {{selectedHistory.round.spins.length}}<small>{{copy('tumble')}} {{historyStep+1}} / {{replaySpin.steps.length}}</small></span><button @click="replayNavigate(1)" :disabled="historySpin===selectedHistory.round.spins.length-1&&historyStep===replaySpin.steps.length-1" :aria-label="t('continue')">›</button></div><div class="mini-board"><div v-for="(col,c) in replayStep.board" :key="c"><div v-for="tile in col" :key="tile.id" :class="{'replay-winning':replayStep.pays.some(pay=>pay.ids.includes(tile.id))}"><img :src="tile.symbol===10?multiplierArt(tile.multiplier!):symbolArt(tile.symbol)" alt=""><MultiplierArt v-if="tile.symbol===10" :value="tile.multiplier!"/></div></div></div><p>{{t('multiplier')}} ×{{replaySpin.multiplier}} · {{t('tumbleWin')}} {{money(replayStep.rawWin)}} · {{t('win')}} {{money(replaySpin.totalWin)}}</p><div class="replay-spin-list"><button v-for="(spin,i) in selectedHistory.round.spins" :key="i" :class="{selected:i===historySpin}" @click="historySpin=i;historyStep=0">{{i+1}}<small>{{money(spin.totalWin)}}</small></button></div></template>
              <template v-else-if="modal==='about'"><img class="rules-logo" :src="art('logo')" alt="Gold Of Olympus"><p>{{t('demoInfo')}}</p><p>{{t('ruleDemo')}}</p><small>Gold Of Olympus · Vue 3 · 0.1.0</small></template>
              <template v-else-if="modal==='reset'"><p>{{t('resetInfo')}}</p><div class="button-pair"><button class="secondary-button" @click="closeModal()">{{t('cancel')}}</button><button class="gold-button" @click="reset">{{t('confirm')}}</button></div></template>
              <template v-else-if="modal==='scenes'"><button v-for="item in ([['random','random'],['no-win','noWin'],['win','sampleWin'],['multiplier','sampleMultiplier'],['free','sampleFree']] as [Scenario,Key][])" :key="item[0]" class="language-option" @click="changeScenario(item[0])"><span>{{t(item[1])}}</span><Check v-if="scenario===item[0]"/></button></template>
            </div>
          </section>
        </div>
      </section>
    </div>
  </main>
</template>
