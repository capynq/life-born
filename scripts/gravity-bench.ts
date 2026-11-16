import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import {
  GRAVITY_CASE_NAMES,
  defaultTargets,
  formatGravityRows,
  runGravityBench,
  type GravityCase,
  type SnapshotData,
} from '../src/bench/gravityBench'

const args = process.argv.slice(2)
const useChrome = args.includes('--chrome')
const DONE_TITLE = 'gravity-done'
const FAILED_TITLE = 'gravity-failed'
const WAIT_MS = 15 * 60 * 1000
const SNAPSHOT_DIR = 'out/bench'

if (!useChrome) {
  const cases: GravityCase[] = GRAVITY_CASE_NAMES.map((name) => ({
    name,
    snapshot: JSON.parse(readFileSync(`${SNAPSHOT_DIR}/${name}.json`, 'utf8')) as SnapshotData,
  }))
  console.log(`runtime: bun ${Bun.version}`)
  console.log(formatGravityRows(runGravityBench(cases, defaultTargets())))
} else {
  const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  const browser = await chromium.launch({ executablePath: CHROME, headless: true })
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })).newPage()
  const problems: string[] = []
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`[${m.type()}] ${m.text()}`) })
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))

  await page.goto('http://localhost:5173/?lab=gravity', { waitUntil: 'load' })
  await page.waitForFunction(
    ([done, failed]) => document.title === done || document.title === failed,
    [DONE_TITLE, FAILED_TITLE],
    { timeout: WAIT_MS, polling: 1000 },
  )
  const title = await page.title()
  const table = await page.evaluate(() => document.querySelector('#bench')?.textContent ?? '')
  console.log(`runtime: chrome`)
  console.log(table)
  console.log('console problems:', problems.length ? `\n${problems.join('\n')}` : 'none')
  await browser.close()
  if (title !== DONE_TITLE) {
    process.exitCode = 1
  }
}
