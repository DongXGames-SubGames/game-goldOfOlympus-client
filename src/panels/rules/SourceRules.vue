<script setup lang="ts">
import { computed } from 'vue'
import rules from '../../game/source-rules.json'
import { asset, art, symbolArt } from '../../shared/assets'
import { locale, money, t } from '../../locales/i18n'
import { copy } from '../../locales/source-copy'
import { PAYTABLE } from '../../game/rules'
const props = defineProps<{ bet: number }>()
type Node = {
  h2?: string
  p?: string
  img?: { src: string; width: number }
  payout?: (string | number)[][][]
}
const nodes = computed(() => rules[locale.value === 'mm' ? 'en' : locale.value] as Node[])
</script>
<template>
  <div class="source-rules">
    <template v-if="locale !== 'mm'"
      ><template v-for="(node, i) in nodes" :key="i"
        ><h3 v-if="node.h2">{{ node.h2 }}</h3>
        <p v-else-if="node.p">{{ node.p }}</p>
        <img
          v-else-if="node.img"
          :src="asset(node.img.src)"
          :style="{ width: `${node.img.width}px` }"
          alt=""
        /><template v-else-if="node.payout"
          ><table v-for="(table, j) in node.payout" :key="j">
            <tbody>
              <tr v-for="(row, r) in table" :key="r">
                <td v-for="(cell, c) in row" :key="c">
                  <img
                    v-if="typeof cell === 'string' && cell.endsWith('.png')"
                    :src="asset(cell)"
                    alt=""
                  /><template v-else>{{
                    typeof cell === 'number' ? money(Math.round(cell * props.bet)) : cell
                  }}</template>
                </td>
              </tr>
            </tbody>
          </table></template
        ></template
      ></template
    >
    <template v-else
      ><h3>{{ copy('gameInfo') }}</h3>
      <p>{{ copy('gameInfoBody') }}</p>
      <h3>{{ t('paytable') }}</h3>
      <div class="payout-grid">
        <div v-for="(pay, i) in PAYTABLE" :key="i" class="payout-item">
          <img :src="symbolArt(i)" alt="" />
          <p>
            8–9 <b>×{{ pay[0] }}</b>
          </p>
          <p>
            10–11 <b>×{{ pay[1] }}</b>
          </p>
          <p>
            12–30 <b>×{{ pay[2] }}</b>
          </p>
        </div>
        <div class="payout-item">
          <img :src="symbolArt(9)" alt="" />
          <p>4 <b>×3</b></p>
          <p>5 <b>×5</b></p>
          <p>6 <b>×100</b></p>
        </div>
      </div>
      <h3>{{ copy('howWin') }}</h3>
      <p>{{ t('ruleAny') }}</p>
      <h3>{{ t('multiplier') }}</h3>
      <img :src="art('icon_multiple')" alt="" />
      <p>{{ t('ruleMulti') }}</p>
      <p>×2 · ×3 · ×4 · ×5 · ×6 · ×8 · ×10 · ×12 · ×15 · ×20 · ×25 · ×50 · ×100 · ×250 · ×500</p>
      <h3>{{ t('zeusPower') }}</h3>
      <p>{{ t('ruleFree') }}</p>
      <p>{{ t('ruleBonus') }}</p>
      <h3>{{ t('buyBonus') }}</h3>
      <p>{{ copy('rushRule') }}</p>
      <p>{{ copy('buyRule') }}</p>
      <p>{{ t('ruleMax') }}</p></template
    >
    <p class="source-rules-demo">{{ t('ruleDemo') }}</p>
  </div>
</template>
<style scoped>
.source-rules {
  color: #eee;
  font-size: 29px;
  line-height: 1.6;
}
.source-rules h3 {
  font-size: 36px;
  font-weight: 600;
  color: #fff;
  text-transform: uppercase;
  margin: 45px 0 20px;
}
.source-rules p {
  margin: 20px 0 30px;
}
.source-rules > img {
  display: block;
  max-width: 90%;
  height: auto;
  margin: 25px auto;
}
.source-rules table {
  border-collapse: collapse;
  width: 100%;
  margin: 30px 0;
  font-size: 29px;
  text-align: center;
}
.source-rules td {
  padding: 4px;
  min-width: 65px;
}
.source-rules td img {
  width: 135px;
  height: 150px;
  object-fit: contain;
}
.source-rules tr:first-child td {
  height: 150px;
}
.source-rules-demo {
  color: #bbb;
  font-size: 25px;
}
</style>
