import { chromium } from 'playwright-core'
import { formatProfile, runProfile } from '../src/bench/profileRun'

const args = process.argv.slice(2)
const useBun = args.includes('--bun')
const positional = args.filter((arg) => !arg.startsWith('--'))
const seed = Number(positional[0] ?? 2)
const duration = Number(positional[1] ?? 600)
const DONE_TITLE = 'profile-done'
const FAILED_TITLE = 'profile-failed'
const WAIT_MS = 15 * 60 * 1000

if (useBun) {
  const run = runProfile({ seed, duration, runtime: `bun ${Bun.version}` })
  console.log(formatProfile(run))
} else {
  const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  const url = `http://localhost:5173/?lab=profile&seed=${seed}&duration=${duration}`
  const browser = await chromium.launch({ executablePath: CHROME, headless: true })
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })).newPage()
  const problems: string[] = []
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`[${m.type()}] ${m.text()}`) })
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))

  await page.goto(url, { waitUntil: 'load' })
  await page.waitForFunction(
    ([done, failed]) => document.title === done || document.title === failed,
    [DONE_TITLE, FAILED_TITLE],
    { timeout: WAIT_MS, polling: 1000 },
  )
  const title = await page.title()
  const table = await page.evaluate(() => document.querySelector('#bench')?.textContent ?? '')
  console.log(table)
  console.log(`title: ${title}`)
  console.log('console problems:', problems.length ? `\n${problems.join('\n')}` : 'none')
  await browser.close()
  if (title !== DONE_TITLE) {
    process.exitCode = 1
  }
}
