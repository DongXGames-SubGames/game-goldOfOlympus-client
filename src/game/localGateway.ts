import { begin, freshState, loadState, persist, settle, STORAGE_KEY, type State } from './ledger'
import { BETS, type Scenario } from './rules'
import type { GameResultAdapter } from './adapter'

type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>
export type RoundIntent = { scenario: Scenario; purchased: boolean }

export class GatewayError extends Error {
  constructor(readonly reason: 'savedError' | 'generationError' | 'insufficient' | 'otherTab' | 'pendingAction' | 'invalidSave') {
    super(reason)
  }
}

// The displayed snapshot only changes after a successful write. Compare the saved
// bytes again after awaiting a result so an old tab cannot replace a pending spin.
export class LocalOlympusGateway {
  private current = freshState()
  private revision: string | null = null
  private requesting = false
  private invalidSave = false

  constructor(
    private adapter: GameResultAdapter,
    private storage: () => StorageAccess,
  ) {}

  initialize() {
    const raw = this.storage().getItem(STORAGE_KEY)
    const loaded = loadState({ getItem: () => raw })
    this.revision = raw
    this.invalidSave = loaded.warning
    this.current = loaded.state
    return loaded
  }

  get pendingRoundId() {
    return this.current.pending?.id
  }
  snapshot() {
    return this.current
  }
  resume() {
    this.checkRevision()
    return this.current.pending
  }

  private checkRevision() {
    if (this.revision !== this.storage().getItem(STORAGE_KEY)) {
      this.initialize()
      throw new GatewayError('otherTab')
    }
  }

  private write(change: (storage: Pick<Storage, 'setItem'>) => State) {
    this.checkRevision()
    this.current = change({
      setItem: (key, bytes) => {
        this.storage().setItem(key, bytes)
        this.revision = bytes
      },
    })
    return this.current
  }

  async spin(intent: RoundIntent) {
    this.checkRevision()
    if (this.invalidSave) throw new GatewayError('invalidSave')
    const { pending, bet, rush, balance } = this.current
    if (pending || this.requesting) throw new GatewayError('otherTab')
    if (balance < Math.round(bet * (intent.purchased ? 100 : rush ? 1.2 : 1)))
      throw new GatewayError('insufficient')
    this.requesting = true
    try {
      const round = await this.adapter.requestRound({ ...intent, bet, rush }).catch(() => {
        throw new GatewayError('generationError')
      })
      if (round.bet !== bet || round.purchased !== intent.purchased || round.rush !== rush)
        throw new GatewayError('generationError')
      this.write((storage) => begin(this.current, round, storage))
      return round
    } finally {
      this.requesting = false
    }
  }

  settle(id: string) {
    return this.write((storage) => settle(this.current, id, storage))
  }

  configure(values: Partial<Pick<State, 'bet' | 'rush'>>) {
    if (this.invalidSave) throw new GatewayError('invalidSave')
    return this.save({ ...this.current, ...values })
  }

  reset() {
    const state = this.save(freshState())
    this.invalidSave = false
    return state
  }

  private save(next: State) {
    if (this.requesting || this.pendingRoundId || !BETS.includes(next.bet))
      throw new GatewayError('savedError')
    return this.write((storage) => {
      persist(next, storage)
      return next
    })
  }
}
