// Run against the production preview. Each mode gets its own temporary Chrome session.
// node tests/responsive-browser.mjs [all|layout|startup|rounds] [evidence-folder-name]
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const [mode = 'all', folder = mode + '-' + Date.now()] = process.argv.slice(2)
assert(['all', 'layout', 'startup', 'rounds'].includes(mode), 'Unknown QA mode')
assert(/^[a-zA-Z0-9_-]+$/.test(folder), 'Use a single folder name under .cache/responsive-qa')
const out = join('.cache', 'responsive-qa', folder)
await mkdir(out, { recursive: true })
const entry = 'http://127.0.0.1:4186/gold-of-olympus.html'
const ledger = 'gold-of-olympus.demo.v1'
const report = { entry, mode, screens: [], errors: [], builds: [], progress: [], complete: false }
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args:process.env.SOFTWARE_ANGLE!=='1' ? ['--mute-audio','--enable-unsafe-swiftshader'] :
    ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'],
})
const wide = { width: 1920, height: 930 }
const desktop = { width: 1280, height: 720 }
const phone = { width: 401, height: 685 }
const short = { width: 320, height: 568 }
const rect = async locator => {
  const box = await locator.boundingBox()
  assert(box && box.width > 0 && box.height > 0, 'Missing ' + locator)
  return box
}
const inside = async (p, locator) => {
  const box = await rect(locator)
  const { width, height } = p.viewportSize()
  assert(box.x >= -1 && box.y >= -1 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1,
    locator + ' clipped ' + JSON.stringify(box))
  return box
}
async function capture(p, name) {
  await p.screenshot({ path: join(out, name + '.png') })
  report.screens.push({ name, ...p.viewportSize(), lang: await p.locator('html').getAttribute('lang') })
  console.log('Captured', name)
}
async function open(p, query, reload = false) {
  const response = reload ? await p.reload({ waitUntil: 'domcontentloaded' }) :
    await p.goto(entry + '?' + query, { waitUntil: 'domcontentloaded' })
  assert.equal(response.status(), 200)
  const html = await response.text()
  assert.equal(html, await readFile('build/gold-of-olympus.html', 'utf8'), 'Preview is not the current build')
  report.builds.push(html.match(/src="([^"]+\.js)"/)?.[1])
}
async function enter(p, screenshot) {
  await p.getByTestId('start').click()
  const next = p.locator('.source-continue:not([disabled])')
  await next.waitFor()
  await inside(p, next)
  if (screenshot) await capture(p, screenshot)
  await next.click()
  await p.locator('.source-feature.intro').waitFor({ state: 'detached' })
  await p.locator('.reel-board[data-phase=idle]').waitFor()
}

// Sample before navigation so fast cache hits cannot hide a premature Start button.
function sampleLoading() {
  const samples = window.loadingSamples = []
  let previousFrame = 0
  function tick(time) {
    const bar = document.querySelector('.loading-bar')
    const value = document.querySelector('[data-testid="start"]') ? 'start' :
      bar ? Number(bar.dataset.progress) :
      document.querySelector('[data-testid="entry-brand"]') ? 'brand' : null
    if (value !== null && value !== samples.at(-1)?.value) samples.push({ time, previousFrame, value })
    previousFrame = time
    if (value !== 'start') requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
async function startup(p) {
  await p.addInitScript(sampleLoading)
  for (const pass of ['cold', 'warm']) {
    await open(p, 'lang=zh', pass === 'warm')
    await p.getByTestId('entry-brand').waitFor()
    await capture(p, pass + '-brand')
    await p.locator('.loading-bar').waitFor()
    await capture(p, pass + '-loading')
    await p.waitForFunction(() => window.loadingSamples.at(-1)?.value === 'start')
    const samples = await p.evaluate(() => window.loadingSamples)
    report.progress.push({ pass, samples })
    const bars = samples.filter(s => typeof s.value === 'number')
    assert.equal(samples[0].value, 'brand')
    assert(bars.length > 1 && bars[0].value <= 5, 'Missing start of progress')
    // The observer may run before the game's own rAF. Allow the preceding frame
    // for scheduling and one percentage point for rounding.
    assert(bars[0].time - samples[0].time >= 2000, 'Brand ended too early')
    assert(samples.at(-1).time - bars[0].previousFrame >= 1980, 'Loading bar finished too early')
    for (let i = 1; i < bars.length; i++) {
      const change = bars[i].value - bars[i - 1].value
      assert(change > 0 && change <= (bars[i].time - bars[i - 1].previousFrame) / 20 + 1.1,
        'Progress did not advance smoothly')
    }
    await capture(p, pass + '-ready')
    await p.setViewportSize(phone)
  }
  let failedOnce = false
  await p.route('**/zs_zhousi.json', route => {
    failedOnce = true
    return route.fulfill({ status: 503, body: 'QA simulated failure' })
  }, { times: 1 })
  await open(p, 'lang=en')
  const retry = p.getByRole('button', { name: 'TRY AGAIN', exact: true })
  await retry.waitFor()
  assert(failedOnce && !(await p.getByTestId('start').isVisible()))
  await capture(p, 'failed-asset')
  await retry.click()
  await p.locator('.loading-bar').waitFor()
  await p.getByTestId('start').waitFor()
  await capture(p, 'retry-ready')
  report.retry = true
}

async function geometry(p, viewport) {
  const { width, height } = viewport
  await p.setViewportSize(viewport)
  const landscape = width > height
  await p.waitForFunction(wide => document.querySelector('.game-stage')?.classList.contains('landscape') === wide, landscape)
  await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  const stage = await inside(p, p.locator('.game-stage'))
  assert(Math.abs(stage.width - width) < 2 && Math.abs(stage.height - height) < 2, 'Stage does not fill viewport')
  const edges = await rect(p.locator('.scene-edges'))
  const scale = edges.width / 2438
  const strip = await p.locator('.scene-edges').evaluate(el => {
    const edge = getComputedStyle(el,'::after')
    return [edge.width,edge.transform,edge.backgroundImage,getComputedStyle(el).pointerEvents]
  })
  assert.equal(strip[0], '219px')
  assert.equal(strip[1], 'matrix(-1, 0, 0, 1, 0, 0)')
  assert.match(strip[2], /common\/images\/trans_\.png/)
  assert.equal(strip[3], 'none')
  assert(Math.abs(edges.x + 1219 * scale - width / 2) < 1)
  if(!landscape) assert(edges.x + 219 * scale <= 0)
  const board = await inside(p, p.getByTestId('board'))
  const spin = await inside(p, p.getByTestId('spin'))
  assert(Math.abs(board.x + board.width / 2 - width / 2) < 3, 'Board not centered')
  assert(landscape ? spin.x + spin.width / 2 > board.x + board.width : spin.y > board.y + board.height,
    'Spin button overlaps board')
  assert.equal(await p.locator('.reel-board [data-symbol]').count(), 30)
  for (const selector of ['.menu-control', '.auto-control', '.turbo-control', '[data-testid=balance]'])
    await inside(p, p.locator(selector))
  return { stage, board, spin }
}
async function panel(p, name, control, prefix) {
  await p.locator(control).click()
  const dialog = p.locator('.' + name + '-dialog')
  await dialog.waitFor()
  const close = dialog.locator('.panel-close')
  await close.click({ trial: true })
  await inside(p, close)
  if (name === 'buy') {
    const cards = dialog.locator('.purchase-card')
    const a = await rect(cards.first()), b = await rect(cards.last())
    const { width, height } = p.viewportSize()
    assert(width > height ? b.x >= a.x + a.width - 1 : b.y >= a.y + a.height - 1, 'Wrong purchase layout')
  } else if (name === 'auto') {
    const counts = await dialog.locator('.auto-options button').allTextContents()
    assert.deepEqual(counts.map(t => t.trim()), ['10', '25', '50', '75', '100', '500', '1000'])
    assert.equal(await dialog.locator('.auto-options .selected').innerText(), '10')
  } else {
    const more = await inside(p, dialog.locator('.more-settings'))
    const bet = await rect(p.locator('.bet-amount .amount'))
    assert(more.x + more.width <= bet.x || more.x >= bet.x + bet.width ||
      more.y + more.height <= bet.y || more.y >= bet.y + bet.height, 'Settings covers bet')
  }
  await capture(p, prefix + '-' + name)
  await close.click()
  await dialog.waitFor({ state: 'detached' })
}
async function layout(p) {
  await open(p, 'lang=zh')
  await enter(p, 'wide-intro')
  const balance = await p.getByTestId('balance').innerText()
  for (const [prefix, viewport] of Object.entries({ wide, phone, desktop })) {
    const before = await geometry(p, viewport)
    await capture(p, prefix + '-board')
    report.screens.at(-1).geometry = before
    for (const [name, control] of [['buy', '[data-testid=buy-feature]'], ['auto', '.auto-control'], ['menu', '.menu-control']]) {
      await panel(p, name, control, prefix)
      assert.equal(await p.getByTestId('balance').innerText(), balance)
      assert.deepEqual(await rect(p.getByTestId('board')), before.board)
    }
  }
  const before = await geometry(p, short)
  for (const [name, code] of [['English', 'en'], ['Bahasa Indonesia', 'id'], ['မြန်မာ', 'my'], ['简体中文', 'zh']]) {
    await p.locator('.menu-control').click()
    await p.locator('.more-settings').click()
    await p.locator('.settings-dialog .menu-item').first().click()
    await p.locator('.language-dialog').getByText(name, { exact: true }).click()
    await p.keyboard.press('Escape')
    await p.locator('.dialog').waitFor({ state: 'detached' })
    assert.equal(await p.locator('html').getAttribute('lang'), code)
    assert.deepEqual((await geometry(p, short)).board, before.board)
    await capture(p, 'short-' + code)
    await panel(p, 'buy', '[data-testid=buy-feature]', 'short-' + code)
  }
  assert.equal(await p.getByTestId('balance').innerText(), balance)
}

async function rounds(p) {
  await open(p, 'lang=en&test=scenes&seed=1&speed=12&hold=1')
  await enter(p)
  const select = name => p.locator('.scenes-dialog').getByRole('button', { name, exact: true }).click()
  const saved = () => p.evaluate(key => JSON.parse(localStorage.getItem(key)), ledger)
  await select('TUMBLE WIN')
  await p.getByTestId('spin').click()
  await p.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.history.length === 1, ledger)
  const first = await saved()
  assert.equal(first.history[0].round.totalWin, 140)
  assert.equal(first.balance, 999940)
  await capture(p, 'wide-tumble')
  await p.locator('.menu-control').click()
  await p.locator('.more-settings').click()
  await p.locator('.settings-dialog .menu-item').filter({ hasText: 'SCENE PREVIEW' }).click()
  await select('FREE SPINS')
  await p.getByTestId('spin').click()
  await p.waitForFunction(() => Number(document.querySelector('.source-free-copy')?.style.opacity) === 1)
  const pending = await saved()
  assert.equal(pending.balance, first.balance - 200)
  assert.equal(await p.locator('.source-free-award strong').innerText(), '15')
  await capture(p, 'wide-free-intro')
  await p.locator('.source-feature.free .source-tap').click()
  await p.locator('.source-feature.free').waitFor({ state: 'detached' })
  await p.locator('.reel-board[data-free=true]').waitFor()
  await capture(p, 'wide-free')
  await geometry(p, phone)
  assert.equal((await saved()).pending.id, pending.pending.id)
  await capture(p, 'phone-free')
  const summary = p.locator('.source-feature.summary[data-final=true]')
  await summary.waitFor({ timeout: 300000 })
  await capture(p, 'phone-summary')
  await p.setViewportSize(desktop)
  await p.locator('.game-stage.landscape').waitFor()
  await inside(p, summary.locator('.source-tap'))
  await capture(p, 'desktop-summary')
  await summary.locator('.source-tap').click()
  await p.locator('.reel-board[data-free=false][data-phase=idle]').waitFor()
  await p.locator('[data-testid=spin]:enabled').waitFor()
  const result = await saved()
  assert.equal(result.pending, null)
  assert.equal(result.history.length, 2)
  assert.equal(result.history[0].round.id, pending.pending.id)
  assert.equal(result.history[0].round.totalWin, 2380)
  assert.equal(result.balance, pending.balance + 2380)
  await capture(p, 'desktop-settled')
  report.rounds = { count: result.history.length, freeWin: result.history[0].round.totalWin, balance: result.balance }
}

try {
  for (const [name, run] of Object.entries({ layout, startup, rounds })) {
    if (mode !== 'all' && mode !== name) continue
    const page = await browser.newPage({ viewport: wide })
    page.setDefaultTimeout(90000)
    page.on('pageerror', e => report.errors.push(e.message))
    page.on('response', r => {
      const path = new URL(r.url()).pathname
      if (name === 'startup' && path.endsWith('/zs_zhousi.json') && r.status() === 503) return
      if (r.status() >= 400) report.errors.push(r.status() + ' ' + path)
    })
    try {
      await run(page)
      assert.deepEqual(report.errors, [])
    } catch (e) {
      report.failure = String(e.stack)
      await capture(page, 'failed-' + name).catch(() => {})
      throw e
    } finally {
      await page.close()
    }
  }
  assert(report.builds[0] && new Set(report.builds).size === 1, 'Mixed builds')
  report.complete = true
} finally {
  await writeFile(join(out, 'results.json'), JSON.stringify(report, null, 2))
  console.log(out, report.complete ? 'PASS' : 'FAIL')
  await browser.close()
}
