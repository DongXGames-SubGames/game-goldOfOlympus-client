<script setup lang="ts">
import PanelShell from '../panels/PanelShell.vue'
import MenuPanel from '../panels/MenuPanel.vue'
import PurchasePanel from '../panels/PurchasePanel.vue'
import AutoPanel from '../panels/AutoPanel.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { Info, Check, Play, Home, Languages, RotateCcw } from 'lucide-vue-next'
import { art, background, symbolArt } from '../shared/assets'
import DebugPanel from '../fixtures/DebugPanel.vue'
import type { Preview } from '../fixtures/previews'
import FreeSpinsAdded from '../free-games/FreeSpinsAdded.vue'
import BetPanel from '../panels/bet/BetPanel.vue'
import HistoryPanel from '../panels/history/HistoryPanel.vue'
import { SceneSpines } from '../shared/spine'
import { GameAudio } from '../audio/audio'
import { locale, t, setLocale, languages, money as localMoney, type Key } from '../locales/i18n'
import { BETS, type Board, type Round, type Scenario, type Spin, type Pay } from './rules'
import { type History } from './ledger'
import { GatewayError } from './localGateway'
import { OnlineGateway } from './onlineGateway'
import { createRuntimeGateway, readLaunchOptions, runExclusive } from './runtimeGateway'
import {
  AUTO_COUNTS,
  limitCents,
  validateAutoLimits,
  autoplayAmountStop,
  summaryAutoClose,
  type LimitMode,
} from './autoplay'
import { bigWinTier } from './presentation'
import FeatureOverlay from '../awards/FeatureOverlay.vue'
import SpineCanvas from '../shared/SpineCanvas.vue'
import { useViewport } from '../app/viewport'
import { useOpening } from '../opening/useOpening'
import StartupScene from '../opening/StartupScene.vue'
import Controls from '../controls/Controls.vue'
import ReelBoard from '../reels/ReelBoard.vue'
import WinList from '../awards/WinList.vue'
import MultiplierArt from '../symbols/MultiplierArt.vue'
import { copy } from '../locales/source-copy'
import SourceRules from '../panels/rules/SourceRules.vue'
import RollingAmount from '../shared/RollingAmount.vue'

const canvas = ref<HTMLCanvasElement>()
const stageElement = ref<HTMLElement>()
const { layout, logicalHeight, logicalWidth, landscape, stageStyle } = useViewport()
const { ready, loadError, progress, showingBrand, preload: loadOpening } = useOpening()
const page = ref<'title' | 'game'>('title')

const freeMode = ref(false),
  freeRemaining = ref(0),
  multiplier = ref(0),
  tumble = ref(0),
  totalWin = ref(0),
  currentWin = ref(0),
  captionWin = ref(0)
const busy = ref(false),
  phase = ref('idle'),
  rolling = ref([false, false, false, false, false, false])
// Original published module 44125, config.mesh, row-major 1-based symbols.
const initialSymbols = [
  5, 8, 2, 6, 1, 9, 3, 7, 4, 2, 5, 8, 1, 3, 9, 4, 8, 4, 9, 4, 5, 7, 6, 3, 3, 5, 6, 4, 2, 1,
]
const initialBoard: Board = Array.from({ length: 6 }, (_, c) =>
  Array.from({ length: 5 }, (_, r) => ({ id: `initial-${c}-${r}`, symbol: initialSymbols[r * 6 + c]! - 1 })),
)
const board = ref<Board>(initialBoard)
const pays = ref<Pay[]>([]),
  winning = ref<string[]>([]),
  removed = ref<string[]>([])
const spineWinIds = ref<string[]>([])
const droppingIds = ref<string[]>([])
const concealedMultipliers = ref<string[]>([])
const anticipating = ref(-1)
const flights = ref<
  Array<{ id: string; n: number; x: number; y: number; toX: number; toY: number; leg: 'collect' | 'apply' }>
>([])
const appliedMultiplier = ref(0),
  multipliedWin = ref(0)
const status = ref<Key>('placeBets'),
  toast = ref(''),
  selectedSymbol = ref<number | null>(null)
const modal = ref(''),
  previousFocus: { current: HTMLElement | null } = { current: null }
type GateType = 'intro' | 'free' | 'summary' | 'bigwin'
const gate = ref<{ type: GateType; amount: number; count: number; bet: number } | null>(null)
const feature = ref<InstanceType<typeof FeatureOverlay>>()
const spinSequence = ref(0)
let hintTimer: ReturnType<typeof setInterval> | undefined
let resolveGate: (() => void) | undefined
const params = new URLSearchParams(location.search)
const online = params.get('mode') === 'online' ? new OnlineGateway(() => !busy.value) : null
const runtime = online
  ? { gateway: online, launch: readLaunchOptions(new URLSearchParams()) }
  : createRuntimeGateway(params)
const { gateway, launch } = runtime
const money = (amount: number) => online ? online.money(amount) : localMoney(amount)
const state = shallowRef(gateway.snapshot())
const testSpeed = launch.speed
const canDebug = launch.scenes || launch.debug
const previewing = ref(false)
let showDebugOnEntry = canDebug
const audio = new GameAudio()
function openEntryPanel() {
  if (needsRecovery.value) modal.value = 'recover'
  else if (showDebugOnEntry && !busy.value && !gate.value) {
    showDebugOnEntry = false
    modal.value = 'scenes'
  }
}
function reportGatewayError(error: unknown) {
  state.value = gateway.snapshot()
  notify(t(error instanceof GatewayError ? error.reason : 'savedError'))
  if (needsRecovery.value) modal.value = 'recover'
  else if (modal.value === 'recover') modal.value = ''
}
const needsRecovery = computed(() => !!state.value.pending)
const autoRemaining = ref(0),
  autoCount = ref(10),
  stopOnFeature = ref(false)
const autoAdvanced = ref(false),
  autoLoss = ref('0'),
  autoWin = ref('0'),
  lossMode = ref<LimitMode>('multiple'),
  winMode = ref<LimitMode>('multiple'),
  autoError = ref('')
let autoOpeningBalance = 0,
  autoLossCents = 0,
  autoWinCents = 0
const payOffset = ref(0),
  floatPays = ref<Array<{ id: string; amount: number; x: number; y: number }>>([]),
  collectedIds = ref<string[]>([])
const quickStopping = ref(false)
const creditedProgress = ref(0),
  balancePulse = ref(false),
  formulaFinal = ref(false),
  sceneTransition = ref(''),
  addFree = ref(0),
  hintIndex = ref(0)
const buyDraft = ref<number | null>(null)
const canBuy = computed(() => !online || !!online.purchasePrice(state.value.bet))
const buyPrice = computed(() => {
  const bet = buyDraft.value ?? state.value.bet
  return online ? online.purchasePrice(bet) : money(bet * 100)
})
let betHold: ReturnType<typeof setInterval> | undefined,
  quickStops: number[] = []
const rushActive = computed(() => state.value.rush && !freeMode.value)
const displayBalance = computed(
  () => state.value.balance + (state.value.pending ? creditedProgress.value : 0),
)
const weatherBack = computed(() =>
  freeMode.value
    ? [
        { name: 'zs_total', animation: 'xyx_changjing_yun', loop: true },
        { name: 'zs_total', animation: 'xyx_changjing_shandian', loop: true },
      ]
    : [{ name: 'jieshao', animation: 'yun_loop_hou_jcyx', loop: true }],
)
const weatherFront = computed(() => [
  {
    name: freeMode.value ? 'zs_total' : 'jieshao',
    animation: freeMode.value ? 'total_changjing_qian' : 'yun_loop_qian_jcyx',
    loop: true,
  },
])
const turbo = ref(false),
  muted = ref(false),
  musicEnabled = ref(true)
const selectedHistory = shallowRef<History | null>(null)
const scenario = ref<Scenario>('random')
let scene: SceneSpines | undefined,
  disposed = false,
  skipCurrent = false,
  autoTimer: ReturnType<typeof setTimeout> | undefined,
  toastTimer: ReturnType<typeof setTimeout> | undefined
let generation = 0,
  forecastCount = 0
const cost = computed(() => Math.round(state.value.bet * (rushActive.value ? 1.2 : 1)))
const modalTitle = computed(() =>
  t(
    (
      {
        menu: 'menu',
        bet: 'bet',
        auto: 'auto',
        buy: 'buyBonus',
        buyConfirm: 'zeusPower',
        rushConfirm: 'rush',
        paytable: 'paytable',
        rules: 'rules',
        history: 'history',
        historyDetail: 'details',
        language: 'language',
        about: 'demo',
        reset: 'reset',
        scenes: 'scenes',
        error: 'settings',
      } as Record<string, Key>
    )[modal.value] ?? 'menu',
  ),
)
// Coordinates inside the temple never change, including during a rotation.
const boardTop = -355
watch(layout, (value) => scene?.resize(value))
function notify(message: string) {
  clearTimeout(toastTimer)
  toast.value = message
  toastTimer = setTimeout(() => (toast.value = ''), 3200)
}
function delay(ms: number) {
  const duration = ms / (turbo.value ? 2 : 1) / testSpeed
  return new Promise<void>((resolve, reject) => {
    let elapsed = 0,
      last = performance.now()
    const tick = (now: number) => {
      if (disposed) {
        reject(new Error('disposed'))
        return
      }
      if (!document.hidden) elapsed += Math.min(now - last, 80)
      last = now
      if (
        elapsed >= duration ||
        (skipCurrent && phase.value === 'spin' && rolling.value.some(Boolean) && elapsed > 30)
      ) {
        resolve()
        return
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}
function preload() {
  void loadOpening(() => {
    scene ??= new SceneSpines(canvas.value!)
    scene.speed = testSpeed
    scene.resize(layout.value)
    return scene
  })
}
let entering = false
async function enter() {
  if (!ready.value || entering || page.value !== 'title' || modal.value) return
  entering = true
  try {
    await enterGame()
  } finally {
    entering = false
  }
}
async function enterGame() {
  if (!ready.value) return
  audio.unlock()
  audio.play('startpage_enter')
  try {
    await scene?.showActor(false)
  } catch (error) {
    console.error(error)
    notify(t('loadingError'))
    return
  }
  page.value = 'game'
  audio.musicTrack(false)
  await scene?.showHud(0, false)
  if (launch.presentation && !needsRecovery.value) {
    const query = new URLSearchParams(location.search)
    const kind = launch.scene
    previewing.value = true
    if (kind === 'summary' || query.get('free') === '1') {
      freeMode.value = true
      await scene?.showActor(true)
      await scene?.showHud(0, true)
      audio.musicTrack(true)
    }
    // The legacy free-board screenshot fixture intentionally stays read-only.
    if (kind === 'none') return
    try {
      await waitGate(kind as GateType, Number(query.get('amount')) || 5880, 15, 100)
    } finally {
      previewing.value = false
      if (freeMode.value) {
        freeMode.value = false
        await scene?.showActor(false)
        await scene?.showHud(0, false)
        audio.musicTrack(false)
      }
    }
    return
  }
  await waitGate('intro', 0)
  openEntryPanel()
  if (!modal.value && launch.settings) modal.value = 'language'
}
async function preview(sample: Preview) {
  if (!launch.debug || busy.value || needsRecovery.value || gate.value || modal.value !== 'scenes') return
  previewing.value = true
  modal.value = ''
  audio.unlock()
  try {
    await waitGate(sample.kind, sample.amount, 15, 100)
  } finally {
    previewing.value = false
    if (!disposed) modal.value = 'scenes'
  }
}
function openModal(value: string) {
  if (previewing.value || gate.value || page.value !== 'game') return
  if (!busy.value && needsRecovery.value) {
    modal.value = 'recover'
    return
  }
  if (autoRemaining.value > 0) stopAuto()
  if (busy.value && value !== 'menu') return
  if (value === 'menu' && busy.value) {
    autoRemaining.value = 0
    notify(t('stop'))
    return
  }
  previousFocus.current = document.activeElement as HTMLElement
  selectedSymbol.value = null
  modal.value = value
  audio.play('General button click')
}
function closeModal() {
  stopBetHold()
  buyDraft.value = null
  modal.value = ''
  selectedHistory.value = null
  previousFocus.current?.focus({ preventScroll: true })
}
function backModal() {
  if (['buy', 'bet', 'scenes'].includes(modal.value)) closeModal()
  else if (modal.value === 'historyDetail') {
    selectedHistory.value = null
    modal.value = 'history'
  } else if (['buyConfirm', 'rushConfirm'].includes(modal.value)) modal.value = 'buy'
  else modal.value = 'menu'
}
function stopBetHold() {
  clearInterval(betHold)
  betHold = undefined
}
function adjustDraft(direction: number) {
  if (buyDraft.value === null) return
  const i = BETS.indexOf(buyDraft.value)
  if (i < 0) return
  const next = BETS[i + direction]
  if (next === undefined) {
    stopBetHold()
    return
  }
  buyDraft.value = next
  audio.play('Bet Buttons')
}
function holdBet(direction: number, event: PointerEvent) {
  event.preventDefault()
  const target = event.currentTarget as HTMLElement
  target.setPointerCapture(event.pointerId)
  stopBetHold()
  adjustDraft(direction)
  betHold = setInterval(() => adjustDraft(direction), 150)
}
function openBuy(top = false) {
  if (busy.value || needsRecovery.value || gate.value || previewing.value) return
  if (state.value.rush) {
    if (!activateRush(false)) return
    if (!top) return
  }
  buyDraft.value = state.value.bet
  openModal('buy')
}
function confirmBuy() {
  const bet = buyDraft.value
  if (bet === null || needsRecovery.value || busy.value) return
  if (modal.value === 'rushConfirm') {
    activateRush(true, bet)
    return
  }
  if (!online && state.value.balance < bet * 100) {
    notify(t('insufficient'))
    return
  }
  if (!setBet(bet)) return
  closeModal()
  audio.play('Select bonus to buy')
  void startRound(true)
}
function chooseBuy(kind: string) {
  audio.play('Select bonus to buy')
  modal.value = kind
}
function scrollPays(direction: number) {
  payOffset.value = Math.max(0, Math.min(Math.max(0, pays.value.length - 3), payOffset.value + direction))
  audio.play('click_arrow')
}
function openHistory(item: History) {
  selectedHistory.value = item
  modal.value = 'historyDetail'
}
function setBet(value: number) {
  if (busy.value || needsRecovery.value || !BETS.includes(value)) return false
  if (autoRemaining.value > 0) stopAuto()
  try {
    state.value = gateway.configure({ bet: value })
    audio.play('Bet Buttons')
    return true
  } catch (error) {
    reportGatewayError(error)
    return false
  }
}
function adjustBet(direction: number) {
  const i = BETS.indexOf(state.value.bet)
  if (i < 0) return
  const n = BETS[Math.max(0, Math.min(BETS.length - 1, i + direction))]
  if (n !== undefined) setBet(n)
}
function toggleTurbo() {
  turbo.value = !turbo.value
  try {
    localStorage.setItem('gold-of-olympus.turbo', String(turbo.value))
  } catch {}
  audio.play(turbo.value ? 'Turbo on button' : 'Turbo off button')
}
function toggleSound() {
  muted.value = !muted.value
  audio.toggleMute(muted.value)
  audio.musicTrack(freeMode.value)
  try {
    localStorage.setItem('gold-of-olympus.muted', String(muted.value))
  } catch {}
}
function toggleMusic() {
  musicEnabled.value = !musicEnabled.value
  audio.musicEnabled = musicEnabled.value
  audio.musicTrack(freeMode.value)
  try {
    localStorage.setItem('gold-of-olympus.music', String(musicEnabled.value))
  } catch {}
}
function waitGate(type: GateType, amount: number, count = 0, bet = state.value.bet) {
  return new Promise<void>((resolve) => {
    audio.featureTrack(type, bigWinTier(amount, bet), amount, bet)
    gate.value = { type, amount, count, bet }
    resolveGate = resolve
    nextTick(() =>
      stageElement.value?.querySelector<HTMLButtonElement>('.feature-button')?.focus({ preventScroll: true }),
    )
  })
}
function continueGate() {
  feature.value?.activate()
}
function finishGate() {
  gate.value = null
  audio.endFeature()
  audio.musicTrack(freeMode.value)
  const resolve = resolveGate
  resolveGate = undefined
  resolve?.()
}
function featureSound(name: string) {
  audio.play(name)
}
async function transitionFree(entering: boolean) {
  sceneTransition.value = entering ? 'free-enter' : 'free-exit'
  scene?.actorWin(3)
  if (entering) await scene?.effect('zs_eff_sandianzhuanchang', 'show4', 540, 0, 1, 1500)
  await delay(800)
  freeMode.value = entering
  await scene?.showActor(entering, multiplier.value)
  await scene?.showHud(entering ? multiplier.value : 0, entering)
  audio.musicTrack(entering)
  if (entering) audio.play('Zeus_Laugh')
  await delay(1200)
  sceneTransition.value = ''
}
async function revealMultipliers() {
  if (!concealedMultipliers.value.length) return
  phase.value = 'reveal'
  scene?.actorWin(4)
  audio.play(`symbol_appear_multiple_${forecastCount++ % 2 ? 5 : 4}`, 0.45)
  await scene?.effect('zs_effect_saoguang', 'animation', 540, 0, 1, 900)
  await delay(450)
  const appearing = new Set(concealedMultipliers.value)
  for (const [c, column] of board.value.entries()) {
    const group = column
      .map((tile, r) => ({ tile, r }))
      .filter(({ tile }) => appearing.has(tile.id) && tile.symbol === 10)
    if (!group.length) continue
    await Promise.all(
      group.map(({ tile, r }) => {
        const n = tile.multiplier!
        // Spine's lightning tip sits above its origin; align the tip to the ball.
        const info =
          n >= 100
            ? { animation: '1_hong', x: 11.88, y: 342.72, height: 424 }
            : n >= 20
              ? { animation: '2_zi', x: 0, y: 339.65, height: 427 }
              : n >= 10
                ? { animation: '3_lan', x: -1.96, y: 340.28, height: 425 }
                : { animation: '4_lv', x: -2.8, y: 317.18, height: 406 }
        const scale = 1.35
        // Scale the calibrated tip offset together with the effect to keep it on the ball.
        return scene?.effect(
          'zs_shandian',
          info.animation,
          [162, 320, 470, 624, 775, 926][c]! - info.x * scale,
          boardTop + 71 + r * 142 + (info.y - info.height / 2 + 65 / 0.9) * scale,
          scale,
          800,
        )
      }),
    )
    await delay(100)
    const revealed = new Set(group.map(({ tile }) => tile.id))
    concealedMultipliers.value = concealedMultipliers.value.filter((id) => !revealed.has(id))
    await delay(180)
  }
  await delay(316)
}
async function showSpin(spin: Spin, index: number, round: Round) {
  skipCurrent = false
  quickStopping.value = false
  phase.value = 'spin'
  selectedSymbol.value = null
  winning.value = []
  spineWinIds.value = []
  droppingIds.value = []
  concealedMultipliers.value = []
  anticipating.value = -1
  scene?.clearEffects()
  removed.value = []
  pays.value = []
  payOffset.value = 0
  floatPays.value = []
  tumble.value = 0
  currentWin.value = 0
  status.value = 'goodLuck'
  formulaFinal.value = false
  appliedMultiplier.value = 0
  collectedIds.value = []
  freeMode.value = spin.free
  freeRemaining.value = spin.free ? spin.remaining - spin.awarded : 0
  audio.musicTrack(spin.free)
  await scene?.showActor(spin.free, multiplier.value)
  await scene?.showHud(multiplier.value, spin.free)
  rolling.value = [true, true, true, true, true, true]
  audio.play('click_spin')
  await delay(898)
  const first = spin.steps[0]!.board
  concealedMultipliers.value = first
    .flat()
    .filter((tile) => tile.symbol === 10)
    .map((tile) => tile.id)
  let scattersLanded = 0
  for (let c = 0; c < 6; c++) {
    if (scattersLanded >= 3 && !turbo.value && !skipCurrent) {
      anticipating.value = c
      await delay(350)
    }
    board.value = board.value.map((col, i) => (i === c ? first[c]! : col))
    droppingIds.value.push(...first[c]!.map((tile) => tile.id))
    rolling.value = rolling.value.map((v, i) => (i === c ? false : v))
    audio.play('reel_fall_single', 0.25)
    const scatters = first[c]!.filter((tile) => tile.symbol === 9)
    scattersLanded += scatters.length
    if (scatters.length) audio.play('symbol_appear_scatter', 0.4)
    const balls = first[c]!.filter((tile) => tile.symbol === 10)
    if (balls.length)
      audio.play(`symbol_appear_multiple_${balls.some((b) => b.multiplier! >= 20) ? 2 : 1}`, 0.4)
    if (!turbo.value && !skipCurrent) await delay(33)
  }
  anticipating.value = -1
  audio.play('reel_fall_all', 0.35)
  await delay(skipCurrent ? 365 : 565)
  droppingIds.value = []
  skipCurrent = false
  quickStopping.value = false
  await revealMultipliers()
  for (let stepIndex = 0; stepIndex < spin.steps.length; stepIndex++) {
    const step = spin.steps[stepIndex]!
    if (stepIndex > 0) {
      phase.value = 'drop'
      const oldIds = new Set(board.value.flat().map((tile) => tile.id))
      const added = step.board.flat().filter((tile) => !oldIds.has(tile.id))
      concealedMultipliers.value = added.filter((tile) => tile.symbol === 10).map((tile) => tile.id)
      droppingIds.value = added.map((tile) => tile.id)
      board.value = step.board
      audio.play('reel_fall_all', 0.35)
      await delay(552)
      droppingIds.value = []
      skipCurrent = false
      quickStopping.value = false
      await revealMultipliers()
    }
    if (!step.pays.length) break
    phase.value = 'win'
    pays.value.unshift(...step.pays)
    payOffset.value = 0
    winning.value = step.pays.flatMap((p) => p.ids)
    tumble.value += step.rawWin
    currentWin.value = tumble.value
    audio.play(`symbols_win_${Math.min(3, stepIndex + 1)}`)
    audio.play('number_scroll', 0.25)
    audio.play(`win_change_${Math.min(2, Math.floor(tumble.value / round.bet / 5))}`, 0.3)
    floatPays.value = step.pays.map((pay, i) => {
      const positions = board.value.flatMap((col, c) =>
        col.flatMap((tile, r) =>
          pay.ids.includes(tile.id)
            ? [{ x: [162, 320, 470, 624, 775, 926][c]!, y: boardTop + 71 + r * 142 }]
            : [],
        ),
      )
      return {
        id: `${stepIndex}-${i}`,
        amount: pay.amount,
        x: positions.reduce((n, p) => n + p.x, 0) / positions.length,
        y: positions.reduce((n, p) => n + p.y, 0) / positions.length,
      }
    })
    await delay(760)
    floatPays.value = []
    phase.value = 'clear-burst'
    await Promise.all(
      board.value.flatMap((col, c) =>
        col
          .filter((tile) => winning.value.includes(tile.id))
          .map((tile) => {
            const r = col.findIndex((v) => v.id === tile.id)
            return scene?.effect(
              'zs_xiaochu',
              'zong',
              [162, 320, 470, 624, 775, 926][c]!,
              boardTop + 71 + r * 142,
              1,
              1400,
            )
          }),
      ),
    )
    await delay(1000)
    phase.value = 'clear'
    removed.value = winning.value
    audio.play(`symbol_eliminate_${Math.min(5, stepIndex + 1)}`)
    await delay(260)
    winning.value = []
    removed.value = []
  }
  if (spin.multiplierAdded > 0) {
    phase.value = 'multiplier'
    multipliedWin.value = 0
    const balls = board.value.flat().filter((tile) => tile.symbol === 10)
    const move = async (
      id: string,
      n: number,
      x: number,
      y: number,
      toX: number,
      toY: number,
      leg: 'collect' | 'apply',
    ) => {
      flights.value.push({ id, n, x, y, toX, toY, leg })
      audio.play('multiple_fly')
      await nextTick()
      await delay(800)
      flights.value = flights.value.filter((f) => f.id !== id)
    }
    const fly = async (id: string, n: number, x: number, y: number) => {
      collectedIds.value.push(id)
      await move(id, n, x, y, 545, -461, 'apply')
      appliedMultiplier.value += n
      audio.play('multiple_change')
      await scene?.effect('zs_baoguang', 'zhadan_duobeicheng3', 545, -461, 1, 700)
    }
    if (spin.free) {
      for (const ball of balls) {
        const c = board.value.findIndex((col) => col.some((t) => t.id === ball.id)),
          r = board.value[c]!.findIndex((t) => t.id === ball.id)
        collectedIds.value.push(ball.id)
        await move(
          ball.id,
          ball.multiplier!,
          [162, 320, 470, 624, 775, 926][c]!,
          boardTop + 71 + r * 142,
          110,
          -480,
          'collect',
        )
        multiplier.value += ball.multiplier!
        audio.play('multiple_change')
        await scene?.showHud(multiplier.value, true)
        await delay(200)
      }
      await delay(300)
      await move('retained', spin.multiplier, 110, -480, 545, -461, 'apply')
      appliedMultiplier.value = spin.multiplier
      audio.play('multiple_change')
      await scene?.effect('zs_baoguang', 'zhadan_duobeicheng3', 545, -461, 1, 700)
    } else {
      const tasks: Promise<void>[] = []
      for (const [i, ball] of balls.entries()) {
        if (i > 0) await delay(400)
        const c = board.value.findIndex((col) => col.some((t) => t.id === ball.id)),
          r = board.value[c]!.findIndex((t) => t.id === ball.id)
        tasks.push(
          fly(ball.id, ball.multiplier!, [162, 320, 470, 624, 775, 926][c]!, boardTop + 71 + r * 142),
        )
      }
      await Promise.all(tasks)
    }
    await delay(300)
    formulaFinal.value = true
    multipliedWin.value = Math.max(0, spin.totalWin - spin.scatterWin)
    audio.play('multiple_win')
    await scene?.effect('zs_baoguang', 'zhadan_duobeicheng2', 545, -461, 1, 1000)
    await delay(500)
    multiplier.value = spin.multiplier
    await scene?.showHud(multiplier.value, spin.free)
    await scene?.showActor(spin.free, multiplier.value)
    await delay(300)
  } else if (!spin.free) multiplier.value = 0
  currentWin.value = spin.totalWin
  totalWin.value += spin.totalWin
  captionWin.value = totalWin.value
  creditedProgress.value = totalWin.value
  balancePulse.value = true
  if (spin.totalWin > 0) status.value = spin.free ? 'totalWin' : 'win'
  else status.value = 'placeBets'
  if (bigWinTier(spin.totalWin, round.bet)) await waitGate('bigwin', spin.totalWin, 0, round.bet)
  if (spin.awarded > 0) {
    audio.play(spin.free ? 'symbol_winning_scatter_bonus' : 'symbol_winning_scatter_base')
    const scatterTiles = board.value.flat().filter((tile) => tile.symbol === 9)
    await Promise.all(
      scatterTiles.map(async (tile) => {
        const c = board.value.findIndex((col) => col.some((t) => t.id === tile.id)),
          r = board.value[c]!.findIndex((t) => t.id === tile.id)
        await scene?.effect(
          'scatter',
          'win',
          [162, 320, 470, 624, 775, 926][c]!,
          boardTop + 71 + r * 142,
          1,
          1800,
        )
        spineWinIds.value.push(tile.id)
      }),
    )
    await delay(1000)
    scene?.clearEffects()
    spineWinIds.value = []
    freeRemaining.value = spin.remaining
    if (!spin.free) {
      multiplier.value = 0
      scene?.actorWin(3)
      await scene?.effect('zs_eff_sandianzhuanchang', 'show4', 540, 0, 1, 1600)
      await waitGate('free', 0, spin.awarded)
    } else {
      addFree.value = spin.awarded
      await delay(2900)
      addFree.value = 0
    }
  }
  await delay(250)
  balancePulse.value = false
}
async function present(round: Round) {
  const token = ++generation
  busy.value = true
  totalWin.value = 0
  creditedProgress.value = 0
  multiplier.value = 0
  modal.value = ''
  try {
    for (const [index, spin] of round.spins.entries()) {
      if (disposed || token !== generation) return
      await showSpin(spin, index, round)
    }
    // Persist credit exactly once before offering the feature collection screen.
    state.value = gateway.settle(round.id)
    creditedProgress.value = 0
    phase.value = 'idle'
    if (round.spins.some((spin) => spin.free)) {
      audio.play('totalwin_enter')
      await waitGate('summary', round.totalWin)
    }
    if (round.capped) notify(t('limitReached'))
    if (freeMode.value) await transitionFree(false)
    freeMode.value = false
    freeRemaining.value = 0
    multiplier.value = 0
    audio.musicTrack(false)
    await scene?.showActor(false)
    await scene?.showHud(0, false)
    busy.value = false
    skipCurrent = false
    openEntryPanel()
    if (stopOnFeature.value && round.spins.some((s) => s.free)) stopAuto()
    const stopReason =
      autoRemaining.value > 0
        ? autoplayAmountStop(
            autoOpeningBalance,
            state.value.balance,
            round.totalWin,
            autoLossCents,
            autoWinCents,
          )
        : null
    if (stopReason) {
      stopAuto()
      notify(t(stopReason === 'loss' ? 'lossLimitReached' : 'winLimitReached'))
    }
    if (autoRemaining.value > 0)
      autoTimer = setTimeout(() => {
        if (autoRemaining.value > 0 && !modal.value) void startRound()
      }, 600 / testSpeed)
  } catch (error) {
    if (disposed) return
    state.value = gateway.snapshot()
    if (needsRecovery.value) modal.value = 'recover'
    console.error('Round presentation or settlement failed', error)
    busy.value = false
    rolling.value = [false, false, false, false, false, false]
    concealedMultipliers.value = []
    anticipating.value = -1
    flights.value = []
    spineWinIds.value = []
    scene?.clearEffects()
    phase.value = 'idle'
    autoRemaining.value = 0
    notify(state.value.pending ? t('settleError') : t('generationError'))
  }
}
async function startRound(purchased = false, resumeOnly = false) {
  if (
    busy.value ||
    entering ||
    page.value !== 'game' ||
    gate.value ||
    previewing.value ||
    (modal.value && !resumeOnly)
  )
    return
  if (needsRecovery.value && !resumeOnly) {
    modal.value = 'recover'
    return
  }
  const pendingId = state.value.pending?.id
  busy.value = true
  audio.unlock()
  try {
    await runExclusive(async () => {
      if (disposed) return
      const round = resumeOnly
        ? gateway.resume()
        : await gateway.spin({ purchased, scenario: scenario.value })
      if (!round || (resumeOnly && round.id !== pendingId)) throw new GatewayError('otherTab')
      state.value = gateway.snapshot()
      if (launch.debug && !resumeOnly && !purchased) scenario.value = 'random'
      if (!resumeOnly && autoRemaining.value > 0) autoRemaining.value--
      spinSequence.value++
      await present(round)
    })
  } catch (error) {
    busy.value = false
    stopAuto()
    reportGatewayError(error)
  }
}
function spinAction() {
  if (busy.value) {
    stopAuto()
    if (!['spin', 'drop'].includes(phase.value)) return
    skipCurrent = true
    quickStopping.value = true
    const now = Date.now()
    quickStops = quickStops.filter((t) => now - t < 10000)
    quickStops.push(now)
    if (quickStops.length >= 3 && !turbo.value) {
      notify(copy('turboHint'))
      quickStops = []
    }
    return
  }
  if (autoRemaining.value > 0) {
    stopAuto()
    return
  }
  void startRound()
}
function stopAuto() {
  autoRemaining.value = 0
  clearTimeout(autoTimer)
}
function startAuto() {
  const loss = autoAdvanced.value ? limitCents(autoLoss.value, lossMode.value, state.value.bet) : 0
  const win = autoAdvanced.value ? limitCents(autoWin.value, winMode.value, state.value.bet) : 0
  const invalid = validateAutoLimits(loss, win, cost.value)
  if (invalid) {
    autoError.value = invalid === 'lossTooSmall' ? copy('lossTooSmall') : t('invalidValue')
    return
  }
  if (!AUTO_COUNTS.includes(autoCount.value as (typeof AUTO_COUNTS)[number])) return
  autoError.value = ''
  modal.value = ''
  autoOpeningBalance = state.value.balance
  autoLossCents = loss!
  autoWinCents = win!
  autoRemaining.value = autoCount.value
  void startRound()
}
function activateRush(rush = !state.value.rush, bet = state.value.bet) {
  if (busy.value || needsRecovery.value) return false
  try {
    state.value = gateway.configure({ bet, rush })
    if (modal.value) closeModal()
    return true
  } catch (error) {
    reportGatewayError(error)
    return false
  }
}
function reset() {
  if (busy.value || needsRecovery.value) return
  try {
    state.value = gateway.reset()
    totalWin.value = currentWin.value = captionWin.value = tumble.value = 0
    pays.value = []
    board.value = initialBoard
    closeModal()
  } catch (error) {
    reportGatewayError(error)
  }
}
async function returnToTitle() {
  if (online) return online.exit()
  if (busy.value) return
  autoRemaining.value = 0
  clearTimeout(autoTimer)
  closeModal()
  audio.pause()
  scene?.hideActor()
  page.value = 'title'
  await scene?.showOpening()
}
function changeScenario(value: Scenario) {
  if (canDebug && !needsRecovery.value) {
    scenario.value = value
    closeModal()
  }
}
function protectScene(event: Event) {
  if (
    event.target instanceof Element &&
    !event.target.closest('input,textarea,[contenteditable],.history-id,.transaction-id')
  )
    event.preventDefault()
}
function keydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    if (gate.value) return
    if (modal.value && modal.value !== 'recover') closeModal()
    else selectedSymbol.value = null
    return
  }
  if (event.key === 'Tab' && (modal.value || gate.value)) {
    const dialog = stageElement.value?.querySelector<HTMLElement>('[role="dialog"]')
    const nodes = Array.from(
      dialog?.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,[tabindex="0"]') ?? [],
    )
    if (nodes.length) {
      const first = nodes[0]!,
        last = nodes[nodes.length - 1]!
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus({ preventScroll: true })
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus({ preventScroll: true })
      }
    }
  }
  if (
    (event.code === 'Space' || event.key === 'Enter') &&
    !modal.value &&
    !(
      event.target instanceof HTMLButtonElement ||
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLSelectElement
    )
  ) {
    event.preventDefault()
    if (gate.value) continueGate()
    else if (page.value === 'title') void enter()
    else spinAction()
  }
}
function visibility() {
  if (document.hidden) audio.pause()
  else if (page.value === 'game') audio.musicTrack(freeMode.value)
}
watch(modal, async (value) => {
  if (value) {
    await nextTick()
    stageElement.value?.querySelector<HTMLButtonElement>('.dialog button')?.focus({ preventScroll: true })
  }
})
onMounted(async () => {
  try {
    const loaded = await gateway.initialize(reportGatewayError)
    state.value = loaded.state
    if (online?.pending) notify(t('pendingAction'))
    if (loaded.warning) notify(t('invalidSave'))
    turbo.value = localStorage.getItem('gold-of-olympus.turbo') === 'true'
    muted.value = localStorage.getItem('gold-of-olympus.muted') === 'true'
    musicEnabled.value = localStorage.getItem('gold-of-olympus.music') !== 'false'
  } catch {
    notify(t('savedError'))
    if (online) return online.exit()
  }
  audio.muted = muted.value
  audio.musicEnabled = musicEnabled.value
  window.addEventListener('keydown', keydown)
  document.addEventListener('visibilitychange', visibility)
  void preload()
  hintTimer = setInterval(() => {
    if (!document.hidden) {
      hintIndex.value = (hintIndex.value + 1) % 4
    }
  }, 5000)
})
onBeforeUnmount(() => {
  online?.dispose()
  disposed = true
  generation++
  resolveGate?.()
  clearTimeout(autoTimer)
  clearTimeout(toastTimer)
  clearInterval(hintTimer)
  stopBetHold()
  scene?.dispose()
  audio.destroy()
  window.removeEventListener('keydown', keydown)
  document.removeEventListener('visibilitychange', visibility)
})
</script>

<template>
  <main
    class="game-page"
    @contextmenu="protectScene"
    @dragstart="protectScene"
    :class="{ 'is-free': freeMode }"
    :lang="locale === 'mm' ? 'my' : locale"
  >
    <div class="game-shell">
      <section
        ref="stageElement"
        class="game-stage"
        :class="[
          page,
          sceneTransition,
          { landscape, free: freeMode, turbo: turbo, 'rush-active': rushActive },
        ]"
        :style="[
          stageStyle,
          {
            '--drop-time': 433 / ((turbo ? 2 : 1) * testSpeed) + 'ms',
            '--motion-speed': testSpeed * (turbo ? 2 : 1),
          },
        ]"
        aria-label="Gold Of Olympus"
      >
        <img class="small-brand" :src="background('logo_game')" alt="Gold Of Olympus" />
        <template v-if="page === 'game'">
          <button
            v-if="launch.debug && !modal && !gate && !previewing && !busy && !needsRecovery && !autoRemaining"
            class="debug-launch"
            data-testid="debug-open"
            @click="openModal('scenes')"
          >
            {{ t('debug') }}
          </button>
          <img class="scene-background" :src="background(freeMode ? 'bg_game1' : 'bg_base')" alt="" />
          <SpineCanvas
            class="weather-back"
            :width="logicalWidth"
            :height="logicalHeight"
            :layers="weatherBack"
          /><img
            class="temple-frame"
            :class="{ 'free-frame': freeMode }"
            :src="background(freeMode ? 'frame1' : 'frame0')"
            alt=""
          />
          <WinList
            :pays="pays"
            :free-mode="freeMode"
            :pay-offset="payOffset"
            :money="money"
            @scroll="scrollPays"
          />
          <button
            v-if="freeMode || canBuy"
            class="buy-feature"
            :class="{ 'free-multiplier-control': freeMode }"
            :disabled="busy || needsRecovery"
            @click="openBuy(true)"
            :aria-label="freeMode ? `${t('multiplier')} ×${multiplier}` : undefined"
            data-testid="buy-feature"
          >
            <span v-if="!freeMode">{{ rushActive ? t('rushActive') : t('buy') }}</span
            ><b>{{ freeMode ? `×${multiplier}` : rushActive ? '1.2×' : t('bonus') }}</b>
          </button>
          <div class="board-heading" :class="{ 'formula-final': formulaFinal && phase === 'multiplier' }">
            <template v-if="phase === 'multiplier'"
              ><span>{{ t('tumbleWin') }}</span
              ><strong v-if="!formulaFinal"
                >{{ money(tumble)
                }}<template v-if="appliedMultiplier > 0">
                  ×
                  <RollingAmount
                    :value="appliedMultiplier"
                    :format="(value) => String(value)"
                    :speed="testSpeed" /></template></strong
              ><strong v-else>{{ money(multipliedWin) }}</strong></template
            ><template v-else-if="tumble > 0"
              ><span>{{ t('tumbleWin') }}</span
              ><strong>{{ money(formulaFinal ? multipliedWin : tumble) }}</strong></template
            >
            <div v-show="phase !== 'multiplier' && tumble === 0" class="header-hint">
              <img v-show="hintIndex === 1" :src="art('icon_scatter')" alt="" /><img
                v-show="hintIndex === 2"
                :src="art('icon_multiple')"
                alt=""
              /><span :key="`${freeMode}-${hintIndex}`" class="header-hint-copy">{{
                hintIndex === 0
                  ? t('winAnywhere')
                  : hintIndex === 1
                    ? copy(freeMode ? 'hintRetrigger' : 'hintScatter')
                    : hintIndex === 2
                      ? copy('hintMulti')
                      : freeMode
                        ? copy('hintRetained')
                        : t('maxWin')
              }}</span>
            </div>
          </div>
          <div
            class="multiplier-heading"
            :class="{ 'has-multiplier': !freeMode && multiplier > 0 }"
            :aria-label="freeMode ? `${t('freeLeft')} ${freeRemaining}` : undefined"
            data-testid="header-counter"
          >
            <b v-if="freeMode">{{ freeRemaining }}</b
            ><b v-else-if="multiplier > 0">×{{ multiplier }}</b>
          </div>
          <ReelBoard
            v-model:selected="selectedSymbol"
            :board="board"
            :phase="phase"
            :free-mode="freeMode"
            :rolling="rolling"
            :winning="winning"
            :removed="removed"
            :speed="testSpeed * (turbo ? 2 : 1)"
            :quick="quickStopping"
            :has-win="tumble > 0"
            :anticipating="anticipating"
            :spine-win-ids="spineWinIds"
            :dropping-ids="droppingIds"
            :collected-ids="collectedIds"
            :concealed-multipliers="concealedMultipliers"
            :busy="busy"
          />
          <SpineCanvas
            class="weather-front"
            :width="logicalWidth"
            :height="logicalHeight"
            :layers="weatherFront"
          />
          <FreeSpinsAdded
            v-if="addFree"
            :count="addFree"
            :width="logicalWidth"
            :height="logicalHeight"
            :speed="testSpeed"
          />
          <Controls
            :busy="busy"
            :needs-recovery="needsRecovery"
            :free-mode="freeMode"
            :free-remaining="freeRemaining"
            :auto-remaining="autoRemaining"
            :turbo="turbo"
            :muted="muted"
            :balance-pulse="balancePulse"
            :display-balance="displayBalance"
            :can-buy="canBuy"
            :wallet="online?.displayBalance"
            :cost="cost"
            :bet="state.bet"
            :money="money"
            :caption-win="captionWin"
            :status="status"
            :phase="phase"
            :blocked="!!gate || !!modal || previewing"
            :hide-spin="landscape && ['buy', 'rushConfirm', 'buyConfirm'].includes(modal)"
            :test-speed="testSpeed"
            :spin-sequence="spinSequence"
            @buy="openBuy()"
            @panel="openModal"
            @spin="spinAction"
            @stop="stopAuto"
            @turbo="toggleTurbo"
            @adjust="adjustBet"
          />
        </template>
        <canvas ref="canvas" class="spine-scene" aria-hidden="true"></canvas>
        <div v-if="page === 'game' && (!gate || gate.type === 'bigwin')" class="scene-edges" aria-hidden="true"></div>
        <div class="pay-floats" aria-hidden="true">
          <strong v-for="pay in floatPays" :key="pay.id" :style="{ left: `${pay.x}px`, top: `${pay.y}px` }">{{
            money(pay.amount)
          }}</strong>
        </div>
        <div v-if="flights.length" class="multiplier-flights" aria-hidden="true">
          <div
            v-for="ball in flights"
            :key="ball.id"
            class="multiplier-flight"
            :data-leg="ball.leg"
            :style="{
              left: `${ball.x}px`,
              top: `${ball.y}px`,
              '--dx': `${ball.toX - ball.x}px`,
              '--dy': `${ball.toY - ball.y}px`,
              '--flight-time': `${800 / (turbo ? 2 : 1) / testSpeed}ms`,
            }"
          >
            <MultiplierArt :value="ball.n" />
          </div>
        </div>
        <StartupScene
          v-if="page === 'title' && !showingBrand"
          :ready="ready"
          :progress="progress"
          :failed="loadError"
          @enter="enter"
          @retry="preload"
        />
        <Transition name="toast"
          ><div v-if="toast" class="toast-message" role="status">{{ toast }}</div></Transition
        >
        <FeatureOverlay
          v-if="gate"
          ref="feature"
          :key="gate.type"
          :kind="gate.type"
          :amount="gate.amount"
          :count="gate.count"
          :bet="gate.bet"
          :landscape="landscape"
          :width="logicalWidth"
          :height="logicalHeight"
          :speed="testSpeed"
          :hold="launch.hold"
          :auto-close="gate.type === 'summary' ? summaryAutoClose(autoRemaining, stopOnFeature) : 0"
          @done="finishGate"
          @reveal="!previewing && transitionFree(true)"
          @sound="featureSound"
          @error="
            (error) => {
              console.error(error)
              notify(t('loadingError'))
            }
          "
        />
        <PanelShell
          v-if="modal"
          :kind="modal"
          :title="modalTitle"
          @back="backModal"
          @close="closeModal()"
          @settings="modal = 'settings'"
        >
          <MenuPanel
            v-if="modal === 'menu'"
            :muted="muted"
            :music-enabled="musicEnabled"
            @sound="toggleSound"
            @music="toggleMusic"
            @open="(value) => (modal = value)"
          />
          <template v-else-if="modal === 'settings'">
            <button class="menu-item" @click="modal = 'language'">
              <Languages />{{ t('language') }}<span>{{ locale.toUpperCase() }}</span></button
            ><button class="menu-item" @click="modal = 'about'"><Info />{{ t('demo') }}</button
            ><button v-if="canDebug" class="menu-item" @click="modal = 'scenes'">
              <Play />{{ t('scenes') }}</button
            ><button v-if="!online" class="menu-item" @click="modal = 'reset'" :disabled="busy || needsRecovery">
              <RotateCcw />{{ t('reset') }}</button
            ><button class="menu-item" @click="returnToTitle"><Home />{{ t('exit') }}</button>
          </template>
          <template v-else-if="modal === 'language'"
            ><button
              v-for="lang in languages"
              :key="lang.value"
              class="language-option"
              :class="{ selected: locale === lang.value }"
              @click="setLocale(lang.value)"
            >
              <span>{{ lang.name }}</span
              ><Check v-if="locale === lang.value" /></button
          ></template>
          <BetPanel
            v-else-if="modal === 'bet'"
            :bet="state.bet"
            @confirm="(value) => setBet(value) && closeModal()"
            @cancel="closeModal()"
          />
          <AutoPanel
            v-else-if="modal === 'auto'"
            v-model:advanced="autoAdvanced"
            v-model:count="autoCount"
            v-model:stop-on-feature="stopOnFeature"
            v-model:loss="autoLoss"
            v-model:loss-mode="lossMode"
            v-model:win="autoWin"
            v-model:win-mode="winMode"
            v-model:error="autoError"
            @start="startAuto"
          />
          <PurchasePanel
            v-else-if="modal === 'buy'"
            :bet="buyDraft ?? state.bet"
            :online="!!online"
            :buy-price="buyPrice"
            :money="money"
            @choose="chooseBuy"
            @hold="holdBet"
            @release="stopBetHold"
            @adjust="adjustDraft"
          />
          <template v-else-if="modal === 'buyConfirm' || modal === 'rushConfirm'"
            ><img class="confirm-symbol" :src="symbolArt(9)" alt="" />
            <h3>{{ t(modal === 'buyConfirm' ? 'zeusPower' : 'rush') }}</h3>
            <strong class="confirm-price">{{
              modal === 'buyConfirm' ? buyPrice : money(Math.round((buyDraft ?? state.bet) * 1.2))
            }}</strong>
            <p>{{ t(modal === 'buyConfirm' ? 'deducted' : 'rushDescription') }}</p>
            <div class="button-pair">
              <button class="secondary-button" @click="modal = 'buy'">{{ t('cancel') }}</button
              ><button
                class="gold-button"
                :class="{ 'rush-button': modal === 'rushConfirm' }"
                v-if="modal === 'rushConfirm' || buyPrice"
                @click="confirmBuy"
              >
                {{ t('confirm') }}
              </button>
            </div></template
          >
          <template v-else-if="modal === 'recover'"
            ><p>{{ t('recoverInfo') }}</p>
            <button class="gold-button" :disabled="busy" @click="startRound(false, true)">
              {{ t('recover') }}
            </button></template
          >
          <template v-else-if="modal === 'paytable' || modal === 'rules'"
            ><SourceRules :bet="state.bet"
          /></template>
          <HistoryPanel
            v-else-if="modal === 'history' || modal === 'historyDetail'"
            :items="state.history"
            :selected-history="selectedHistory"
            @open="openHistory"
            @navigate="audio.play('click_arrow')"
          />
          <template v-else-if="modal === 'about'"
            ><img class="rules-logo" :src="art('logo')" alt="Gold Of Olympus" />
            <p>{{ t('demoInfo') }}</p>
            <p>{{ t('ruleDemo') }}</p>
            <small>Gold Of Olympus · Vue 3 · 0.1.0</small></template
          >
          <template v-else-if="modal === 'reset'"
            ><p>{{ t('resetInfo') }}</p>
            <div class="button-pair">
              <button class="secondary-button" @click="closeModal()">{{ t('cancel') }}</button
              ><button class="gold-button" @click="reset">{{ t('confirm') }}</button>
            </div></template
          >
          <DebugPanel
            v-else-if="modal === 'scenes' && canDebug"
            :scenario="scenario"
            :expanded="launch.debug"
            @choose="changeScenario"
            @preview="preview"
          />
        </PanelShell>
      </section>
    </div>
  </main>
</template>
