<script setup lang="ts">
import { Languages } from 'lucide-vue-next'
import { art, background } from '../shared/assets'
import { languages, locale, t } from '../locales/i18n'
defineProps<{progress:number; ready:boolean; failed:boolean}>()
defineEmits<{enter:[];retry:[];language:[]}>()
</script>
<template>
  <div class="title-screen">
    <img v-if="failed" class="fallback-logo" :src="art('logo')" alt="Gold Of Olympus">
    <div class="launch-controls">
      <button v-if="ready" class="start-button" data-testid="start" @click="$emit('enter')">{{ t('start') }}</button>
      <template v-else-if="failed">
        <button class="start-button" @click="$emit('retry')">{{ t('retry') }}</button>
        <p class="loading-error" role="alert">{{ t('loadingError') }}</p>
      </template>
      <template v-else>
        <div class="loading-bar" :data-progress="progress" role="progressbar" :aria-label="t('loading')" :aria-valuenow="progress" aria-valuemin="0" aria-valuemax="100">
          <img class="track" :src="background('loadingBg')" alt="">
          <img class="fill" :src="background('loading')" :style="{clipPath:'inset(0 '+(100-progress)+'% 0 0)'}" alt="">
          <img :src="background('loadingFrame')" alt="">
        </div>
        <p>{{ t('loading') }} {{ progress }}%</p>
      </template>
    </div>
    <button class="title-language" @click="$emit('language')"><Languages/>{{languages.find(l=>l.value===locale)?.name}}</button>
  </div>
</template>
<style scoped>
.title-screen{position:absolute;inset:0;z-index:8;pointer-events:none}
.launch-controls{position:absolute;top:calc(50% + 290px);left:50%;translate:-50%;width:740px;text-align:center;pointer-events:auto}
.landscape .launch-controls{top:calc(50% + 195px)}
.start-button{display:inline-flex;align-items:center;justify-content:center;background:url('/game/resources/goldOfOlympus/main/bg/mobile/loading_start.png') center/100% 100% no-repeat;height:96px;min-width:370px;padding:0 52px;color:#fff6a2;text-shadow:0 2px 2px #004b87;font:44px Vestovia,Rubik,sans-serif;font-weight:bold;letter-spacing:2px}
.landscape .start-button{height:76px;min-width:290px;font-size:36px}
[lang=my] .start-button{font:32px Myanmar,sans-serif;letter-spacing:0}
.start-button:hover{filter:brightness(1.15)}
.start-button:active{scale:.96}
.loading-bar{position:relative;width:711px;height:45px;margin:18px auto 0}
.loading-bar img{position:absolute;top:50%;left:50%;translate:-50% -50%}
.launch-controls p{font-size:28px;color:#fff0cb;margin:15px auto}
.launch-controls .loading-error{color:#ffd4ad}
.title-language{position:absolute;bottom:60px;left:50%;translate:-50%;display:flex;align-items:center;gap:20px;background:#0006;padding:16px 30px;border:2px solid #8e784c88;border-radius:50px;color:#d4c5a6;font-size:30px;pointer-events:auto}
.title-language svg{width:40px;height:40px}
.landscape .title-language{bottom:32px;left:auto;right:36px;translate:none;font-size:24px}
.fallback-logo{width:500px;position:absolute;left:50%;top:40%;translate:-50% -50%}
</style>
