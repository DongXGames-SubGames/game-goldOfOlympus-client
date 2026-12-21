import { onBeforeUnmount, ref } from 'vue'
import { art, asset, background, decodeImage, SYMBOL_ART } from '../shared/assets'
import { loadSpine, type SceneSpines } from '../shared/spine'

// Count only foreground time. A late resource must not jump the bar to 100%.
const BRAND_CYCLE_MS = 2084
const LOADING_MS = 2000

export function useOpening() {
  const ready = ref(false),
    loadError = ref(false),
    progress = ref(0)
  const brand = document.querySelector<HTMLElement>('[data-testid="entry-brand"]')
  const showingBrand = ref(!!brand)
  let stopped = false,
    running = false,
    raf = 0,
    previous = 0,
    shown = 0
  let completed = 0,
    total = 0,
    loaded = false,
    visibleMs = 0
  function schedule() {
    if (!raf && !stopped && !document.hidden && !ready.value && (showingBrand.value || !loadError.value))
      raf = requestAnimationFrame(frame)
  }
  function frame(time: number) {
    raf = 0
    const dt = previous ? Math.max(0, Math.min(time - previous, 80)) : 0
    previous = time
    if (showingBrand.value) {
      const image = brand!.querySelector('img')!
      if (image.complete || visibleMs > 6000) shown += dt
      visibleMs += dt
      if (shown >= BRAND_CYCLE_MS) {
        brand!.style.opacity = String(1 - Math.min(1, (shown - BRAND_CYCLE_MS) / 220))
        if (shown >= BRAND_CYCLE_MS + 220) {
          brand!.remove()
          showingBrand.value = false
          previous = 0
        }
      }
    } else if (total && !loadError.value) {
      const ceiling = loaded ? 1 : Math.min(0.99, completed / total)
      value = Math.min(ceiling, value + dt / LOADING_MS)
      progress.value = Math.floor(value * 100)
      if (loaded && value === 1) {
        ready.value = true
        running = false
      }
    }
    schedule()
  }
  let value = 0
  function visibility() {
    previous = 0
    if (document.hidden) {
      cancelAnimationFrame(raf)
      raf = 0
    } else schedule()
  }
  document.addEventListener('visibilitychange', visibility)
  onBeforeUnmount(() => {
    stopped = true
    cancelAnimationFrame(raf)
    brand?.remove()
    document.removeEventListener('visibilitychange', visibility)
  })

  async function preload(makeScene: () => SceneSpines) {
    if (running || stopped) return
    running = true
    loadError.value = false
    ready.value = false
    loaded = false
    value = completed = total = previous = progress.value = 0
    schedule()
    try {
      const scene = makeScene()
      const images = [
        asset('sprites/common/images/trans_.png'),
        ...[
          'loading',
          'loadingBg',
          'loadingFrame',
          'logo_game',
          'bg_base',
          'bg_game1',
          'frame0',
          'frame1',
          'bg_totalwin',
          'fg_totalwin',
        ].map(background),
        ...[
          'logo',
          'spin_base',
          'spin_icon',
          'spin_stop',
          'spin_free',
          'icon_multiple',
          'panel_frame0',
          'panel_frame1',
          'change_icon0',
          'arrow0',
          'arrow1',
          'panel_bg0',
          'panel_bg1',
          'item_bg0',
          'item_bg1',
          'icon_bg',
          'icon_500x',
          'icon_frame',
          'icon_mask',
          'title_frame',
          'pointOn',
          'pointOff',
          'arrowOn',
          ...SYMBOL_ART,
        ].map(art),
        ...[1, 2, 3, 4].map((i) => art('bet_bg_' + i)),
        ...[
          'new_btn_buybonus',
          'new_btn_buybonus_high',
          'new_pc_spin_bg',
          'new_win_bg',
          'new_ic_list_normal',
          'new_ic_AUTO_normal',
          'new_ic_add_normal',
          'new_ic_subtract_normal',
          'new_ic_speed off_normal',
          'new_ic_speed on_normal',
        ].map((name) => asset('sprites/common/images/' + name + '.png')),
        asset('resources/goldOfOlympus/main/bg/mobile/loading_start.png'),
        asset('resources/goldOfOlympus/main/fonts/numWin.png'),
      ]
      const spines = [
        'zs_zhousi',
        'zs_xiaochu',
        'zs_shandian',
        'high4_huangguan',
        'high3_shalou',
        'high2_jiezhi',
        'high1_beizi',
        'low',
        'scatter',
        'zs_game1_jieshao',
        'zs_win',
        'zs_total',
        'hw_totalwin',
        'zs_eff_totalbj',
        'zs_eff_duobei',
        'zs_eff_buy',
        'hw_eff_anniu',
        'zs_anniu',
        'jieshao_b',
        'jieshao',
        'redbaoshi',
        'smallbaoshi',
        'zs_baoguang',
        'zs_eff_sandianzhuanchang',
        'zs_effect_saoguang',
        'zs_freespine',
      ]
      const tasks: Array<() => Promise<unknown>> = [
        () => scene.showOpening(),
        ...images.map((url) => () => decodeImage(url)),
        ...spines.map((name) => () => loadSpine(name)),
      ]
      total = tasks.length
      let index = 0
      const results = await Promise.allSettled(
        Array.from({ length: 3 }, async () => {
          while (!stopped && index < tasks.length) {
            await tasks[index++]!()
            completed++
          }
        }),
      )
      const failure = results.find((r) => r.status === 'rejected')
      if (failure) throw failure.reason
      loaded = true
    } catch (error) {
      console.error('Game resource loading failed', error)
      running = false
      loadError.value = true
    }
  }
  return { ready, loadError, progress, showingBrand, preload }
}
