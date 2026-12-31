export type StakeStream = { version: number; asset: number }

export function bindWallet(gameId: string, sessionId: string, asset: number,
  idle: () => boolean, apply: (balance: string, label: string) => void, signal: AbortSignal) {
  const origin = new URLSearchParams(location.search).get('parentOrigin')!
  const channel = '@dongxgames/stake-wallet'
  const send = (type: string, fields = {}) => parent.postMessage(
    { channel, version: 1, gameId, sessionId, type, asset, ...fields }, origin)
  let sequence = 0
  const subscribe = () => send('subscribe')
  const timer = setInterval(subscribe, 500)
  window.addEventListener('message', ({ source, origin: from, data }) => {
    if (source !== parent || from !== origin || data?.channel !== channel ||
        data.version !== 1 || data.gameId !== gameId || data.sessionId !== sessionId) return
    if (data.type === 'prepare' && data.sequence === sequence && data.asset === asset) {
      send('prepared', { sequence, target: data.target, request: data.request, accepted: idle() })
      return
    }
    if (data.type !== 'snapshot' || data.sequence < sequence) return
    if (data.sequence > sequence) {
      clearInterval(timer)
      apply(data.balanceScore, data.label)
      asset = data.asset
      sequence = data.sequence
    }
    send('applied', { sequence, walletVersion: data.walletVersion })
  }, { signal })
  signal.addEventListener('abort', () => {
    clearInterval(timer)
    send('unsubscribe')
  }, { once: true })
  subscribe()
}
