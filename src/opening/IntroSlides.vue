<script setup lang="ts">
import { art } from '../shared/assets';
import { t } from '../locales/i18n';

defineProps<{ page: number; locked: boolean; closing: boolean; landscape: boolean; speed: number }>();
defineEmits<{ select: [page: number]; continue: [] }>();
</script>

<template>
  <div class="source-intro-copy" :class="{ landscape, closing }" :style="{ '--intro-second': 1 / speed + 's' }">
    <div class="source-intro-stats">
      <span>{{ t('maxWin') }}</span>
      <span>{{ t('volatility') }}</span>
    </div>
    <div class="intro-slide-wrap">
      <Transition name="intro-slide" mode="out-in">
        <article :key="page" class="source-intro-rule">
          <div v-if="landscape" class="intro-icon">
            <img class="icon-plate" :src="art('icon_bg')" alt="">
            <div class="icon-mask" :style="{ maskImage: 'url(' + art('icon_mask') + ')' }">
              <img :src="art(page ? 'icon_500x' : 'change_icon0')" :class="{ portrait: !page }" alt="">
            </div>
            <img class="icon-wings" :src="art('icon_frame')" alt="">
          </div>
          <img v-else class="intro-symbol" :src="art(page ? 'icon_multiple' : 'icon_scatter')" alt="">
          <h2>
            <img v-if="landscape" :src="art('title_frame')" alt="">
            {{ t(page ? 'multiplier' : 'zeusPower') }}
            <img v-if="landscape" :src="art('title_frame')" alt="">
          </h2>
          <p>{{ t(page ? 'ruleBonus' : 'ruleFree') }}</p>
        </article>
      </Transition>
    </div>
    <nav>
      <button class="intro-arrow intro-arrow-left" :disabled="locked" :aria-label="t('back')" @click.stop="$emit('select', 1 - page)">
        <img :src="art('arrowOn')" alt="">
      </button>
      <button v-for="n in [0,1]" :key="n" class="intro-dot" :disabled="locked" :class="{ active: page===n }"
        :aria-label="t(n ? 'multiplier' : 'freeSpins')" :aria-pressed="page===n" @click.stop="$emit('select', n)">
        <img :src="art(page===n ? 'pointOn' : 'pointOff')" alt="">
      </button>
      <button class="intro-arrow intro-arrow-right" :disabled="locked" :aria-label="t('continue')" @click.stop="$emit('select', 1 - page)">
        <img :src="art('arrowOn')" alt="">
      </button>
    </nav>
    <button class="source-continue feature-button" :disabled="locked" @click.stop="$emit('continue')">{{ t('tapContinue') }}</button>
  </div>
</template>

<style scoped>
.source-intro-copy {
  position: absolute;
  top: calc(50% - 130px);
  left: calc(50% - 365px);
  width: 730px;
  z-index: 4;
  text-align: center;
  animation: intro-copy var(--intro-second) calc(var(--intro-second) * 2) both;
}
.source-intro-copy.closing {opacity:0;animation:none;transition:opacity .4s}
.source-intro-stats {display:flex;justify-content:space-around;gap:40px;font-size:31px;color:#ffe8ad}
.source-intro-stats span {max-width:320px;text-wrap:balance}
.intro-slide-wrap {height:470px;overflow:hidden}
.source-intro-rule {height:470px;position:relative;padding:15px 45px}
.intro-symbol {display:block;width:220px;height:170px;object-fit:contain;margin:0 auto}
.source-intro-rule h2 {font:52px Vestovia,Georgia,serif;color:#ffe8b9;margin:0 0 18px}
.source-intro-rule p {font-size:29px;line-height:1.5;margin:0;text-wrap:balance}
nav {display:flex;justify-content:center;align-items:center}
nav button {padding:0;margin:0;border:none;background:none}
.intro-dot {display:grid;place-items:center;width:40px;height:24px}
.intro-dot img {width:20px;height:20px}
.intro-arrow {position:absolute;top:70px;width:120px;height:120px;z-index:5}
.intro-arrow-left {left:-155px}
.intro-arrow-right {right:-155px}
.intro-arrow img {display:block;width:100%;height:100%;object-fit:contain}
.intro-arrow-right img {transform:scaleX(-1)}
.source-continue {display:block;width:100%;font-size:28px;line-height:1.5;background:none;border:0;margin:35px 0 0;color:#ffe6b3;padding:15px;min-height:75px;box-shadow:none}

/* The wide temple is centred on the stage, with its text inside the pillars. */
.landscape {top:50%;text-shadow:0 3px 5px #321e13}
.landscape .source-intro-stats {position:absolute;inset:-305px 0 auto;height:106px;align-items:center;justify-content:space-between;color:#ffe087}
.landscape .source-intro-stats span {width:276px;font-size:29px;line-height:1.22}
.landscape .intro-slide-wrap {position:absolute;inset:-218px 0 auto;height:478px}
.landscape .source-intro-rule {padding:0}
.intro-icon {position:relative;margin:auto;width:188px;height:188px;pointer-events:none}
.icon-plate {display:block;width:100%;height:100%}
.icon-wings {position:absolute;left:50%;bottom:-24px;transform:translateX(-50%);width:337px;height:auto}
.icon-mask {position:absolute;inset:11px;overflow:hidden;border-radius:50%;mask-size:100% 100%}
.icon-mask img {position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:228px}
.icon-mask .portrait {width:183px;top:52%}
.landscape h2 {display:flex;align-items:center;justify-content:center;gap:12px;margin:14px 0 0;min-height:98px;font-size:46px;line-height:1.16}
.landscape h2 img {width:78px;height:88px;object-fit:contain}
.landscape h2 img:last-child {transform:scaleX(-1)}
.landscape p {display:grid;place-items:center;height:171px;padding:0 20px;font-size:27px;line-height:1.34;color:#fff1e9}
.landscape .intro-arrow {top:-36px}
.landscape nav {position:absolute;inset:0 0 auto;height:0}
.landscape .intro-dot {transform:translateY(288px);width:32px;height:38px}
.landscape .intro-dot img {width:16px;height:16px}
.landscape .source-continue {position:absolute;top:308px;margin:0;min-height:64px;padding:6px 0;font-size:27px}
[lang=my] .source-intro-rule h2 {font-family:Myanmar,Rubik,sans-serif;font-size:41px}
[lang=my] .source-intro-rule p {font-size:24px;line-height:1.56}
[lang=my] .source-intro-stats span {font-size:25px;line-height:1.6}
.intro-slide-enter-active,.intro-slide-leave-active {transition:transform .4s,opacity .4s}
.intro-slide-enter-from {transform:translateX(100%);opacity:0}
.intro-slide-leave-to {transform:translateX(-100%);opacity:0}
@keyframes intro-copy {from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce) {
  .intro-slide-enter-active,.intro-slide-leave-active {transition:none}
}
</style>
