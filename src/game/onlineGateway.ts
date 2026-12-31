import { bindWallet, type StakeStream } from './stake-wallet'
import { ref, shallowRef } from 'vue'
import { OnlineRequestError, createGameClient, createNativeSlotMoneyFormatter, type NativeSlotMoneyPresentation } from '../../vendor/game-client-sdk/src/index.js'
import { freshState, type State } from './ledger'
import { GatewayError, type RoundIntent } from './localGateway'
import { BETS, type Round, type Board } from './rules'

type Quote = { betIndex: number; actionType: 'normal' | 'buy_free'; quoteId: string; costScore: string }
type Scene = NativeSlotMoneyPresentation & {
  stakeStream?: StakeStream
  balanceScore: string; betScores: string[]; currentBetIndex: number; actionQuotes: Quote[]; pendingAction: unknown
}
type Frame = { board: number[]; awardValues: string[]; symbolOdds: string[]; baseOdd: string; counts: number[] }
type Step = {
  frames: Frame[]; freeAdded: number; remainingFree: number; factor: string; extraOdd: string; payoutScore: string
}
type Receipt = {
  code: number
  clientActionId: string; lineBet: string; betScore: string; basisBetScore: string; purchase: boolean
  newBalance: string; steps: Step[]; payoutScore: string
}

function amount(raw: string | bigint) {
  const score = BigInt(raw)
  if (score < 0n || score > BigInt(Number.MAX_SAFE_INTEGER)) throw new GatewayError('generationError')
  return Number(score)
}

export function presentRound(r: Receipt): Round {
  const line = BigInt(r.lineBet)
  const spins = r.steps.map((spin, i) => {
    let kept: Board = []
    const steps = spin.frames.map((f, j) => {
      const board = Array.from({ length: 6 }, (_, x) => Array.from({ length: 5 }, (_, y) => {
        const p = y * 6 + x
        const symbol = f.board[p]!
        const previous = kept[x]?.[y - 5 + kept[x]!.length]
        return previous ?? { id: [i, j, p].join('-'), symbol,
          multiplier: symbol === 10 ? amount(f.awardValues[p]!) : undefined }
      }))
      const pays = f.symbolOdds.flatMap((odd, symbol) => odd === '0' ? [] : [{
        symbol, count: f.counts[symbol]!, amount: amount(BigInt(odd) * line),
        ids: board.flat().filter(t => t.symbol === symbol).map(t => t.id),
      }])
      const removed = new Set(pays.flatMap(p => p.ids))
      kept = board.map(column => column.filter(tile => !removed.has(tile.id)))
      return { board, pays, rawWin: amount(BigInt(f.baseOdd) * line) }
    })
    const last = spin.frames.at(-1)!
    return { free: i > 0, steps, scatterCount: last.counts[9]!, scatterWin: amount(BigInt(last.baseOdd) * line),
      awarded: spin.freeAdded, remaining: spin.remainingFree, multiplier: amount(spin.factor),
      multiplierAdded: amount(spin.extraOdd), tumbleWin: steps.reduce((a, s) => a + s.rawWin, 0),
      totalWin: amount(spin.payoutScore), capped: false }
  })
  return { version: 1, id: r.clientActionId, created: Date.now(), seed: 0, bet: amount(r.basisBetScore),
    purchased: r.purchase, rush: false, cost: amount(r.betScore), totalWin: amount(r.payoutScore), capped: false, spins }
}

export class OnlineGateway {
  private lifetime = new AbortController()
  private label = ref('')
  get displayBalance() {
    return this.label.value ? this.label.value + ' ' + this.format.value!.formatValue(this.balance) : this.money(this.balance)
  }

  constructor(private idle: () => boolean) {}

  private client = createGameClient({ gameId: 'gold-of-olympus', gameVersion: '0.1.0',
    allowedParentOrigin: new URLSearchParams(location.search).get('parentOrigin')!, requiredMode: 'online' })
  private state: State = { ...freshState(), balance: 0 }
  private scene = shallowRef<Scene>()
  private format = shallowRef<ReturnType<typeof createNativeSlotMoneyFormatter>>()
  private wallet = ref('0')
  get balance() { return this.wallet.value }

  get pending() { return this.scene.value?.pendingAction != null }

  async initialize(onError: (error: unknown) => void) {
    window.addEventListener('pagehide', () => this.dispose(), { signal: this.lifetime.signal })
    await this.client.waitForInitialization()
    await this.client.ready()
    await this.refresh()
    const stream = this.scene.value?.stakeStream
    if (stream?.version === 1 && !this.lifetime.signal.aborted) {
      bindWallet('gold-of-olympus', this.client.sessionId!, stream.asset,
        () => this.idle() && !this.pending && !this.state.pending,
        (balance, label) => {
          this.wallet.value = balance
          this.label.value = label
        }, this.lifetime.signal)
    }
    this.client.onNativeSpinDebit(event => {
      this.wallet.value = event.availableBetBalance ?? event.balance
    })
    this.client.onResume(() => this.refresh().catch(onError))
    return { state: this.state, warning: false }
  }

  private async refresh() {
    const scene = await this.client.getScene() as unknown as Scene
    this.format.value = createNativeSlotMoneyFormatter(scene)
    if (!this.label.value) this.wallet.value = scene.balanceScore
    BETS.splice(0, BETS.length, ...scene.betScores.map(amount))
    if (!this.scene.value || !BETS.includes(this.state.bet)) this.state = { ...this.state, bet: BETS[scene.currentBetIndex]! }
    this.scene.value = scene
  }

  private quote(bet: number, action: Quote['actionType']) {
    const index = BETS.indexOf(bet)
    return this.scene.value?.actionQuotes.find(q => q.betIndex === index && q.actionType === action)
  }

  purchasePrice(bet: number) {
    const quote = this.quote(bet, 'buy_free')
    return quote && this.money(quote.costScore)
  }

  money(value: number | string) { return this.format.value?.format(String(value)) ?? '—' }
  snapshot() { return this.state }
  resume() { return this.state.pending }
  exit() {
    this.lifetime.abort()
    this.client.requestExit('user')
  }
  dispose() {
    this.lifetime.abort()
    this.client.destroy()
  }
  reset(): never { throw new GatewayError('savedError') }
  configure({ bet, rush }: { bet: number; rush?: boolean }) {
    if (rush || !BETS.includes(bet)) throw new GatewayError('generationError')
    return this.state = { ...this.state, bet }
  }
  async spin({ purchased }: RoundIntent) {
    const bet = this.state.bet
    const actionType = purchased ? 'buy_free' : 'normal'
    const previous = this.quote(bet, actionType)
    const pending = this.pending
    await this.refresh()
    if (pending || this.pending) throw new GatewayError('pendingAction')
    const quote = this.quote(bet, actionType)
    if (!quote || quote.costScore !== previous?.costScore || this.state.pending) throw new GatewayError('generationError')
    if (BigInt(quote.costScore) > BigInt(this.balance)) throw new GatewayError('insufficient')
    let receipt: Receipt
    try {
      receipt = await this.client.spin({ betIndex: quote.betIndex, clientActionId: crypto.randomUUID(),
        actionType, quoteId: quote.quoteId }) as unknown as Receipt
    } catch (error) {
      await this.refresh().catch(() => {})
      const unknown = error instanceof OnlineRequestError && (error.unknownResult || error.code === 'ACTION_PENDING')
      throw new GatewayError(unknown ? 'pendingAction' : 'generationError')
    }
    if (receipt.code !== 0 || receipt.newBalance == null) {
      await this.refresh().catch(() => {})
      throw new GatewayError(receipt.code === 5 ? 'pendingAction' : 'generationError')
    }
    this.wallet.value = receipt.newBalance
    const round = presentRound(receipt)
    this.state = { ...this.state, pending: round }
    return round
  }
  settle(id: string) {
    if (this.state.pending?.id !== id) throw new GatewayError('otherTab')
    return this.state = { ...this.state, pending: null }
  }
}
