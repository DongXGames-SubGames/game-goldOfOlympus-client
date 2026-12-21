// Two real pages share a single disposable demo ledger.
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { chromium } from '@playwright/test'
const out='.cache/session-qa'
await mkdir(out,{recursive:true})
const url='http://127.0.0.1:4186/gold-of-olympus.html?lang=en&test=scenes&seed=1&speed=4&hold=1'
const key='gold-of-olympus.demo.v1'
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--mute-audio','--enable-unsafe-swiftshader']})
const context=await browser.newContext({viewport:{width:401,height:685}})
const report={errors:[],entry:url}
const page=await context.newPage()
const get=async()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
async function enter(p) {
  p.setDefaultTimeout(60000)
  p.on('pageerror',e=>report.errors.push(e.message))
  const html=await (await p.goto(url)).text()
  assert.equal(html,await readFile('build/gold-of-olympus.html','utf8'))
  report.script=html.match(/main-[\w-]+\.js/)[0]
  await p.getByTestId('start').click()
  await p.locator('.source-continue:not([disabled])').click()
  await p.locator('.source-feature.intro').waitFor({state:'detached'})
}
const click=selector=>page.locator(selector).click()
try{
  await enter(page)
  await page.getByTestId('scenario-no-win').click()
  await page.getByTestId('buy-feature').click()
  await click('.purchase-card .rush-button')
  await click('.rushConfirm-dialog .gold-button')
  assert.equal((await get()).rush,true)
  await click('.auto-control')
  await click('.auto-start')
  await click('.auto-control.active')
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.history.length===1,key)
  await page.waitForTimeout(850)
  const first=await get()
  assert.equal(first.pending,null)
  assert.equal(first.history.length,1)
  assert.equal(first.balance,999760)
  report.rushCost=first.history[0].round.cost
  await click('.bonus-control')
  assert.equal((await get()).rush,false)
  await page.getByTestId('buy-feature').click()
  await click('.zeus-card .gold-button')
  await click('.buyConfirm-dialog .gold-button')
  await page.locator('.source-feature.free.ready').waitFor()
  const held=await get()
  assert.equal(held.pending.purchased,true)
  assert.equal(held.pending.cost,20000)
  assert.equal(held.balance,first.balance-20000)
  report.purchaseCost=held.pending.cost
  const other=await context.newPage()
  await enter(other)
  await other.locator('.recover-dialog .gold-button').click()
  await other.locator('.toast-message').filter({hasText:'another tab'}).waitFor()
  await other.screenshot({path:out+'/locked.png'})
  assert.deepEqual(await get(),held)
  await page.close()
  await other.locator('.recover-dialog .gold-button').click()
  await other.locator('.source-feature.free.ready').waitFor()
  const resumed=await other.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
  assert.deepEqual(resumed,held)
  await other.screenshot({path:out+'/resumed.png'})
  report.recoveredSameId=resumed.pending.id===held.pending.id
  assert.deepEqual(report.errors,[])
  report.pass=true
} catch(e){
  await context.pages().at(-1)?.screenshot({path:out+'/failed.png'}).catch(()=>{})
  report.failure=String(e.stack)
  throw e
} finally{
  console.log(report)
  await writeFile(out+'/results.json',JSON.stringify(report,null,2))
  await browser.close()
}
