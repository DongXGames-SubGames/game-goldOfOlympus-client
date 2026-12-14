import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
export default defineConfig({
  plugins: [vue()],
  base: './',
  cacheDir: '.cache/vite',
  server: { port: 5186, strictPort: true, watch: { ignored: ['**/work/**', '**/test-results/**'] } },
  preview: { port: 4186, strictPort: true },
  build: { outDir: 'build', target: ['chrome100', 'safari15.4'], rollupOptions: { input: { index: 'index.html', game: 'gold-of-olympus.html' } } },
});
