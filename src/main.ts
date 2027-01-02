import { createGameClient } from '../vendor/game-client-sdk/src/index.js'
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
// The local ledger is only valid in a demo session.
const client = createGameClient({
  gameId: 'gold-of-olympus', gameVersion: '0.1.0', requiredMode: 'demo',
  allowedParentOrigin: entry.searchParams.get('parentOrigin') ?? location.origin,
})
async function start() {
  await client.waitForInitialization()
  const app = createApp(GoldOfOlympus, { onPlaying: client.setPlaying })
  app.mount('#app')
  client.onPause(() => { document.body.inert = true })
  client.onResume(() => { document.body.inert = false })
  window.addEventListener('pagehide', event => {
    if (!event.persisted) {
      client.destroy()
      app.unmount()
    }
  })
  await client.ready()
}

start().catch(error => {
  client.destroy()
  console.error(error)
})
