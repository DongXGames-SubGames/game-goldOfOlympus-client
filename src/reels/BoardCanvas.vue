<script setup lang="ts">
import { onMounted,onBeforeUnmount,ref,watch } from 'vue';
import { Container,type Renderer } from 'pixi.js';
import { Spine } from '@pixi-spine/runtime-3.8';
import { createLightRenderer,loadSpine } from '../shared/spine';
import type { Board,Tile } from '../game/rules';
const props=defineProps<{board:Board;rolling:boolean[];winning:string[];removed:string[];speed:number;quick:boolean;hasWin:boolean}>();
const emit=defineEmits<{ready:[];error:[error:unknown]}>();
const canvas=ref<HTMLCanvasElement>();
type Piece={spine:Spine;tile:Tile;c:number;r:number;from:number;to:number;start:number;duration:number;delay:number;out:boolean;win:boolean;wave?:{x:number;y:number;start:number}};
const pieces=new Map<string,Piece>(),root=new Container();
let renderer:Renderer|undefined,raf=0,last=0,clock=0,disposed=false,ready=false,revision=0;
const names=['high4_huangguan','high3_shalou','high2_jiezhi','high1_beizi','low','scatter','smallbaoshi','redbaoshi'];
// Match the timing function used by the multiplier digits overlay.
function dropEase(t:number){let lo=0,hi=1;for(let i=0;i<16;i++){const u=(lo+hi)/2,x=3*(1-u)*(1-u)*u*.12+3*(1-u)*u*u*.35+u*u*u;if(x<t)lo=u;else hi=u;}const u=(lo+hi)/2;return 3*(1-u)*(1-u)*u*.55+3*(1-u)*u*u+u*u*u;}
function model(tile:Tile){return tile.symbol<4?names[tile.symbol]!:tile.symbol<9?'low':tile.symbol===9?'scatter':tile.multiplier!>=100?'redbaoshi':'smallbaoshi';}
function skin(tile:Tile){return tile.symbol>=4&&tile.symbol<9?['red','yellow','zi','blue','green'][tile.symbol-4]:tile.symbol===10&&tile.multiplier!<100?(tile.multiplier!<10?'green':tile.multiplier!<20?'blue':'zi'):undefined;}
function play(piece:Piece,landing=false){
  const s=piece.spine,t=piece.tile;
  if(props.winning.includes(t.id)){if(!piece.win){s.state.setAnimation(0,'win',true);piece.win=true;}return;}
  piece.win=false;
  const idle=t.symbol===10?(props.hasWin?'idle':'idle_ruo'):t.symbol===9?'idle':'png';
  const target=s.skeleton.data.findAnimation(idle)?idle:'idle';
  if(landing&&t.symbol!==4&&t.symbol!==5&&t.symbol!==6&&t.symbol!==7&&t.symbol!==8){s.state.setAnimation(0,'in',false);s.state.addAnimation(0,target,true,0);}
  else s.state.setAnimation(0,target,true);
}
async function reconcile(){
  const token=++revision;
  await Promise.all(names.map(loadSpine));if(disposed||token!==revision)return;
  const ids=new Set(props.board.flat().map(t=>t.id));
  for(const [id,p]of pieces)if(!ids.has(id)){root.removeChild(p.spine);p.spine.destroy({children:true,texture:false,baseTexture:false});pieces.delete(id);}
  for(const [c,col]of props.board.entries())for(const [r,tile]of col.entries()){
    let p=pieces.get(tile.id);
    // Tile IDs are scoped to a result board, not globally unique across rounds.
    // A refreshed column must rebuild even if a repeated seed reuses an old ID.
    if(p&&((p.out&&!props.rolling[c])||p.tile.symbol!==tile.symbol||p.tile.multiplier!==tile.multiplier)){
      root.removeChild(p.spine);p.spine.destroy({children:true,texture:false,baseTexture:false});pieces.delete(tile.id);p=undefined;
    }
    const isNew=!p;
    if(!p){const s=new Spine(await loadSpine(model(tile)));if(disposed)return;s.autoUpdate=false;const sk=skin(tile);if(sk){s.skeleton.setSkinByName(sk);s.skeleton.setSlotsToSetupPose();}root.addChild(s);p={spine:s,tile,c,r,from:ready?r*142+71-781:r*142+71,to:r*142+71,start:clock,duration:.433,delay:0,out:false,win:false};pieces.set(tile.id,p);}
    else if(p.r!==r){p.from=p.spine.y;p.start=clock;p.delay=0;p.duration=.3;p.to=r*142+71;p.r=r;}
    p.tile=tile;p.c=c;p.spine.x=[162,320,470,624,775,926][c]!;play(p,isNew&&ready);
  }
  if(!ready){ready=true;emit('ready');}
}
watch(()=>props.board,()=>void reconcile());
watch(()=>props.rolling.slice(),(values,old)=>{for(const p of pieces.values())if(values[p.c]&&!old?.[p.c]){p.out=true;p.from=p.spine.y;p.to=p.r*142+71+710;p.start=clock;p.delay=p.c*.033;p.duration=.466;}});
watch(()=>props.winning.slice(),()=>{for(const p of pieces.values())play(p);});
watch(()=>props.removed.slice(),ids=>{if(!ids.length)return;const removed=[...pieces.values()].filter(p=>ids.includes(p.tile.id));for(const p of pieces.values()){if(ids.includes(p.tile.id))continue;const near=removed.filter(q=>Math.abs(q.c-p.c)<=1&&Math.abs(q.r-p.r)<=1);const sx=new Set(near.filter(q=>q.c!==p.c).map(q=>Math.sign(p.c-q.c))),sy=new Set(near.filter(q=>q.r!==p.r).map(q=>Math.sign(p.r-q.r)));p.wave={x:sx.size===1?[...sx][0]!*10:0,y:sy.size===1?[...sy][0]!*10:0,start:clock};}});
function tick(now:number){
  raf=0;if(disposed||document.hidden)return;
  const dt=last?Math.min((now-last)/1000,.07):0;last=now;clock+=dt*props.speed;
  for(const p of pieces.values()){
    if(props.quick)p.duration=Math.min(p.duration,.2);
    const duration=p.duration;
    const t=Math.max(0,Math.min(1,(clock-p.start-p.delay)/duration));
    const ease=p.out?t*t:dropEase(t);
    p.spine.y=p.from+(p.to-p.from)*ease;
    p.spine.x=[162,320,470,624,775,926][p.c]!;
    if(p.wave){const age=clock-p.wave.start,f=age<.2?1-Math.pow(1-age/.2,3):age<.6?Math.pow(1-(age-.2)/.4,2):0;p.spine.x+=p.wave.x*f;p.spine.y+=p.wave.y*f;if(age>=.6)p.wave=undefined;}
    p.spine.visible=!props.removed.includes(p.tile.id)&&!(p.out&&t===1);
    p.spine.alpha=props.winning.length&&!props.winning.includes(p.tile.id)?.32:1;
    p.spine.update(dt*props.speed);
  }
  // Keep the DOM digits on the same frame and trajectory as their Spine ball.
  const balls=canvas.value?.parentElement?.querySelectorAll<HTMLElement>('.tile.ball') ?? [];
  for(const tile of balls){const piece=pieces.get(tile.dataset.tileId ?? '');const digits=tile.querySelector<HTMLElement>('.native-multiplier');if(piece&&digits)digits.style.translate=`0 ${piece.spine.y-(piece.r*142+71)}px`;}
  renderer?.render(root);raf=requestAnimationFrame(tick);
}
function visibility(){last=0;if(document.hidden){cancelAnimationFrame(raf);raf=0;}else if(!raf)raf=requestAnimationFrame(tick);}
onMounted(()=>{renderer=createLightRenderer({view:canvas.value,width:1080,height:710,backgroundAlpha:0,antialias:true,powerPreference:'low-power'});document.addEventListener('visibilitychange',visibility);void reconcile().catch(e=>emit('error',e));raf=requestAnimationFrame(tick);});
onBeforeUnmount(()=>{disposed=true;revision++;cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',visibility);root.destroy({children:true,texture:false,baseTexture:false});renderer?.destroy(false);});
</script>
<template><canvas ref="canvas" class="native-board" aria-hidden="true"></canvas></template>
<style scoped>.native-board{position:absolute;inset:0;width:1080px;height:710px;pointer-events:none;z-index:1}</style>
