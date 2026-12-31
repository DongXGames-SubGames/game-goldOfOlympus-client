import { DemoAdapter } from './adapter'
import { LocalOlympusGateway, GatewayError } from './localGateway'
import { STORAGE_KEY } from './ledger'

export function readLaunchOptions(params: URLSearchParams) {
  const test = params.get('test')
  const debug = params.get('debug') === '1'
  const scenes = test === 'scenes'
  const scene = params.get('scene') ?? 'free'
  const presentation =
    test === 'presentation' && !debug && ['intro', 'free', 'summary', 'bigwin', 'none'].includes(scene)
  const testing = scenes || presentation || test === 'settings'
  const seed = Number(params.get('seed'))
  return {
    debug,
    scenes,
    presentation,
    scene,
    settings: test === 'settings',
    seed: scenes && Number.isSafeInteger(seed) && seed > 0 ? seed : undefined,
    hold: testing && params.get('hold') === '1',
    speed: testing ? Math.max(1, Math.min(20, Number(params.get('speed')) || 1)) : 1,
  }
}

// The standalone build only has the local adapter. Query strings never select
// a wallet, an online endpoint or credentials.
export function createRuntimeGateway(params: URLSearchParams) {
  const launch = readLaunchOptions(params)
  const gateway = new LocalOlympusGateway(new DemoAdapter(launch.seed), () => window.localStorage)
  return { launch, gateway, runExclusive }
}

let running = false
export async function runExclusive(work: () => Promise<void>) {
  if (running) throw new GatewayError('otherTab')
  running = true
  try {
    if (!navigator.locks) return await work()
    return await navigator.locks.request(STORAGE_KEY, { ifAvailable: true }, (lock) => {
      if (!lock) throw new GatewayError('otherTab')
      return work()
    })
  } finally {
    running = false
  }
}
