import { createApp } from 'vue';
import Game from './game/Game.vue';
import './app/game.css';
import './app/source-presentation.css';
import './app/source-optimization.css';
import './app/video-refinements.css';
const entry = new URL(location.href);
if (entry.pathname.endsWith('/') || entry.pathname.endsWith('/index.html')) {
  entry.pathname=entry.pathname.replace(/[^/]*$/,'gold-of-olympus.html');
  history.replaceState(history.state,'',entry);
}
createApp(Game).mount('#app');
