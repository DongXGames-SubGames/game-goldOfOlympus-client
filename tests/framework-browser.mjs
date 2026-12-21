// Run with the Vite production preview bound to 127.0.0.1:4186.
// Each group uses an isolated browser context and only the standalone demo.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const entry = 'http://127.0.0.1:4186/gold-of-olympus.html'
const ledger = 'gold-of-olympus.demo.v1'
const language = 'gold-of-olympus.locale'
const out = '.cache/framework-qa/' + Date.now()
await mkdir(out, { recursive: true })
const expected = JSON.parse(await readFile('.cache/olympus-build.json', 'utf8'))
const report = {
  entry,
  inputs: expected.inputs.tree,
  build: expected.outputs.tree,
  resources: {},
  steps: [],
  errors: [],
}
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args:
    process.env.SOFTWARE_ANGLE !== '1'
      ? ['--mute-audio', '--enable-unsafe-swiftshader']
      : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
})
const desktop = { width: 1280, height: 720 },
  phone = { width: 401, height: 685 }
let page
const reads = []
function checkResponse(r) {
  const url = new URL(r.url())
  if (url.protocol === 'blob:' || url.protocol === 'data:') return
  if (url.origin !== new URL(entry).origin || r.status() >= 400) {
    report.errors.push(r.status() + ' ' + url.pathname)
    return
  }
  const file = decodeURIComponent(url.pathname).slice(1)
  if (report.resources[file] || r.status() === 304 || r.status() === 206) return
  reads.push(
    r
      .body()
      .then((body) => {
        const actual = createHash('sha256').update(body).digest('hex')
        assert.equal(actual, expected.outputs.hashes['build/' + file], file)
        report.resources[file] = actual
      })
      .catch((e) => report.errors.push(file + ' ' + e.message)),
  )
}
const screenshot = async (name) => {
  await page.screenshot({ path: out + '/' + name + '.png' })
  report.steps.push(name)
  console.log(name)
}
async function open(viewport, query) {
  if (page) await page.close()
  page = await browser.newPage({ viewport })
  page.setDefaultTimeout(120000)
  page.on('response', checkResponse)
  page.on('pageerror', (e) => report.errors.push(e.message))
  await page.goto(entry + query, { waitUntil: 'domcontentloaded' })
  await enter()
}
async function enter() {
  await page.getByTestId('start').click()
  await page.locator('.source-continue:not([disabled])').click()
  await page.locator('.source-feature.intro').waitFor({ state: 'detached' })
  await page.getByTestId('board').waitFor()
}
const raw = () => page.evaluate((key) => localStorage.getItem(key), ledger)
const saved = async () => JSON.parse(await raw())
const click = (selector) => page.locator(selector).click()
const close = () => click('.panel-close')
try {
  console.log(out)
  await open(phone, '?lang=zh')
  assert.equal(await page.locator('.debug-launch,.scenes-dialog').count(), 0)
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), language), null)
  await screenshot('normal')
  await click('.bet-amount .amount')
  const slider = page.getByRole('slider')
  await slider.hover()
  await page.mouse.wheel(0, 100)
  await page.waitForFunction(
    () => document.querySelector('[role=slider]').getAttribute('aria-valuenow') === '2.5',
  )
  const box = await slider.boundingBox()
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y - 45, { steps: 5 })
  await page.mouse.up()
  assert(Number(await slider.getAttribute('aria-valuenow')) > 2.5)
  await screenshot('bet-drag')
  await click('.bet-dialog .secondary-button')
  assert.equal(await raw(), null)
  await click('.bet-amount .amount')
  await page.locator('.bet-options button').nth(9).click()
  await click('.bet-dialog .gold-button')
  assert.equal((await saved()).bet, 180)
  const before = await raw()
  await page.getByTestId('buy-feature').click()
  const increase = page.locator('.buy-inline-bet button').last()
  await increase.hover()
  await page.mouse.down()
  await page.waitForTimeout(540)
  await page.mouse.move(5, 15)
  await page.mouse.up()
  const price = await page.locator('.buy-inline-bet strong').innerText()
  assert(Number(price) > 2)
  await page.waitForTimeout(240)
  assert.equal(await page.locator('.buy-inline-bet strong').innerText(), price)
  await close()
  assert.equal(await raw(), before)
  await click('.menu-control')
  await page.locator('.menu-dialog .menu-item').nth(2).click()
  await page.locator('.source-rules').waitFor()
  await screenshot('rules')
  await page.locator('.source-rules').evaluate((el) => el.lastElementChild.scrollIntoView({ block: 'end' }))
  await screenshot('rules-end')
  await close()
  await Promise.all(reads)
  assert.deepEqual(report.errors, [])
  for (const path of Object.keys(expected.outputs.hashes).filter(
    (p) => p.endsWith('.js') || p.endsWith('.css'),
  )) {
    assert(report.resources[path.slice(6)], 'Not loaded ' + path)
  }
  for (const path of [
    'gold-of-olympus.html',
    'game/resources/shared/loading.webp',
    'game/sprites/goldOfOlympus/main/images/panel_bg0.png',
    'game/sprites/goldOfOlympus/main/images/change_icon0.png',
  ])
    assert(report.resources[path], path)
  await open(phone, '?debug=0&language=my-MM')
  assert.equal(await page.locator('html').getAttribute('lang'), 'my')
  assert.equal(await page.locator('.debug-launch,.scenes-dialog').count(), 0)
  await screenshot('debug-off')
  await open(phone, '?debug=1&lang=zh#qa')
  const picker = page.getByTestId('debug-locale')
  await picker.waitFor()
  const untouched = await raw()
  for (const [layout, viewport] of Object.entries({ phone, desktop })) {
    await page.setViewportSize(viewport)
    for (const code of ['zh', 'mm', 'id', 'en']) {
      await picker.selectOption(code)
      assert.equal(await page.locator('html').getAttribute('lang'), code === 'mm' ? 'my' : code)
      assert.equal(await page.evaluate((key) => localStorage.getItem(key), language), code)
      const url = new URL(page.url())
      assert.equal(url.searchParams.get('lang'), code)
      assert.equal(url.searchParams.get('debug'), '1')
      assert.equal(url.hash, '#qa')
      await screenshot(layout + '-' + code)
      await close()
      await page.getByTestId('debug-open').click()
    }
  }
  await page.getByTestId('preview-super').click()
  await page.locator('.source-feature.bigwin[data-tier="2"].ready').waitFor()
  await page.waitForFunction(
    () => document.querySelector('.source-feature.bigwin')?.getAttribute('data-final') === 'true',
  )
  await screenshot('preview-super')
  await picker.waitFor()
  assert.equal(await raw(), untouched)
  await page.setViewportSize(phone)
  await page.getByTestId('preview-free').click()
  await page.locator('.source-feature.free.ready').waitFor()
  await picker.waitFor()
  assert.equal(await page.getByTestId('board').getAttribute('data-free'), 'false')
  assert.equal(await raw(), untouched)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await enter()
  assert.equal(await picker.inputValue(), 'en')
  await page.getByTestId('scenario-win').click()
  await page.getByTestId('spin').click()
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key))?.pending, ledger)
  const pending = await saved()
  assert.equal(pending.balance, 999800)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await enter()
  await page.locator('.recover-dialog').waitFor()
  assert.equal(await picker.count(), 0)
  assert.equal((await saved()).pending.id, pending.pending.id)
  await screenshot('recovery')
  await click('.recover-dialog .gold-button')
  await picker.waitFor()
  const result = await saved()
  assert.equal(result.history.length, 1)
  assert.equal(result.history[0].round.id, pending.pending.id)
  assert.equal(result.balance, pending.balance + pending.pending.totalWin)
  assert.equal(result.pending, null)
  await close()
  await click('.menu-control')
  await page.locator('.menu-item').last().click()
  await click('.history-table button')
  await page.locator('.mini-board').waitFor()
  assert.equal(await page.locator('.mini-board>div>div').count(), 30)
  await screenshot('history-detail')
  await page.locator('.replay-navigation button').last().click()
  await screenshot('history-tumble')
  assert.deepEqual(await saved(), result)
  await close()
  await page.getByTestId('debug-open').click()
  await page.getByTestId('scenario-no-win').click()
  await page.getByTestId('spin').click()
  await page.getByTestId('debug-open').click()
  assert(await page.getByTestId('scenario-random').evaluate((el) => el.classList.contains('selected')))
  const second = await saved()
  assert.equal(second.history.length, 2)
  assert.equal(second.balance, result.balance - 200)
  await screenshot('scenario-consumed')
  await Promise.all(reads)
  assert.deepEqual(report.errors, [])
  report.recovered = { win: pending.pending.totalWin, balance: result.balance }
  report.pass = true
} catch (e) {
  report.failure = String(e.stack)
  await screenshot('failure').catch(() => {})
  throw e
} finally {
  await writeFile(out + '/report.json', JSON.stringify(report, null, 2))
  console.log(
    out,
    report.pass ? 'PASS' : 'FAIL',
    Object.keys(report.resources).length,
    report.errors.slice(0, 3),
  )
  await browser.close()
}
