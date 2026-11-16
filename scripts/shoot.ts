import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

interface Shot { url?: string; waitMs: number; name: string; keys?: string[]; clickCenter?: boolean }

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const outDir = process.argv[2] ?? 'out/shots'
const shots: Shot[] = JSON.parse(process.argv[3] ?? '[]')
mkdirSync(outDir, { recursive: true })

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })).newPage()
const problems: string[] = []
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))

for (const shot of shots) {
  if (shot.url) await page.goto(shot.url, { waitUntil: 'load' })
  if (shot.clickCenter) await page.mouse.click(640, 360)
  for (const key of shot.keys ?? []) await page.keyboard.press(key)
  await page.waitForTimeout(shot.waitMs)
  const path = `${outDir}/${shot.name}.png`
  await page.screenshot({ path })
  const hud = await page.evaluate(() => document.querySelector('#ui')?.textContent ?? '')
  console.log(`${path}  HUD: ${hud.replace(/\s+/g, ' ').trim()}`)
}
console.log('console problems:', problems.length ? `\n${problems.join('\n')}` : 'none')
await browser.close()
