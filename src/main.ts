import { createApp } from 'vue'
import GoldOfOlympus from './game/GoldOfOlympus.vue'
import './app/game.css'
import './reels/playfield.css'
import './app/stage.css'
import './controls/controls.css'
import './panels/panels.css'

const entry = new URL(location.href)
if (entry.pathname.endsWith('/') || entry.pathname.endsWith('/index.html')) {
  entry.pathname = entry.pathname.replace(/[^/]*$/, 'gold-of-olympus.html')
  history.replaceState(history.state, '', entry)
}
createApp(GoldOfOlympus).mount('#app')
