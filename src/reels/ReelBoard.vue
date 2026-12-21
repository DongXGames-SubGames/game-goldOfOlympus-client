<script setup lang="ts">
import { ref } from 'vue'
import { X } from 'lucide-vue-next'
import { art, symbolArt, SYMBOL_ART } from '../shared/assets'
import { PAYTABLE, type Board } from '../game/rules'
import { t } from '../locales/i18n'
import BoardCanvas from './BoardCanvas.vue'
import MultiplierArt from '../symbols/MultiplierArt.vue'
const selectedSymbol=defineModel<number|null>('selected',{required:true})
defineProps<{board:Board;phase:string;freeMode:boolean;rolling:boolean[];winning:string[];removed:string[];speed:number;quick:boolean;hasWin:boolean;anticipating:number;spineWinIds:string[];droppingIds:string[];collectedIds:string[];concealedMultipliers:string[];busy:boolean}>()
const nativeBoardReady=ref(false)
const multiplierArt=(n:number)=>art('bet_bg_'+(n>=100?4:n>=20?3:n>=10?2:1))
</script>
<template>
          <div class="reel-board" data-testid="board" :data-phase="phase" :data-free="freeMode" :class="{'native-ready':nativeBoardReady}">
            <BoardCanvas :board="board" :rolling="rolling" :winning="winning" :removed="removed" :speed="speed" :quick="quick" :has-win="hasWin" @ready="nativeBoardReady=true" @error="e=>console.error(e)"/>
            <div v-for="(column,c) in board" :key="c" class="reel-column" :class="{'rolling':rolling[c],'anticipating':anticipating===c}" :style="{'--column':c}">
              <button v-for="(tile,r) in column" :key="tile.id" class="tile" :class="{'winner':winning.includes(tile.id),'spine-active':spineWinIds.includes(tile.id),'dropping':droppingIds.includes(tile.id),'removed':removed.includes(tile.id),'ball':tile.symbol===10,'collecting':tile.symbol===10&&phase==='multiplier'&&collectedIds.includes(tile.id)}" :style="{'--row':r}" :disabled="busy" @click="selectedSymbol=selectedSymbol===tile.symbol?null:tile.symbol" :aria-label="tile.symbol===10?`×${tile.multiplier}`:SYMBOL_ART[tile.symbol]" :data-symbol="tile.symbol" :data-tile-id="tile.id">
                <img v-if="tile.symbol!==10" :src="symbolArt(tile.symbol)" alt="" draggable="false">
                <template v-else><img :src="multiplierArt(tile.multiplier!)" alt=""><MultiplierArt v-if="!concealedMultipliers.includes(tile.id)" :value="tile.multiplier!"/></template>
                <span v-if="winning.includes(tile.id)&&!nativeBoardReady" class="winning-outline"></span>
              </button>
            </div>
            <div v-if="selectedSymbol!==null" class="symbol-tooltip" @click="selectedSymbol=null"><img :src="selectedSymbol===10?art('icon_multiple'):symbolArt(selectedSymbol)" alt=""><div v-if="selectedSymbol<9"><b>{{t('payout')}}</b><span>8–9 <strong>×{{PAYTABLE[selectedSymbol]![0]}}</strong></span><span>10–11 <strong>×{{PAYTABLE[selectedSymbol]![1]}}</strong></span><span>12–30 <strong>×{{PAYTABLE[selectedSymbol]![2]}}</strong></span></div><p v-else>{{selectedSymbol===9?t('ruleFree'):t('ruleMulti')}}</p><X/></div>
          </div>

</template>
