/* driver: opens each window/card at dpr 2 and saves full-page + #ui crops */
import { mkdirSync, rmdirSync } from 'node:fs'
import { chromium, type Page } from '/Users/capynq/github/life-born/node_modules/playwright-core'
const base = 'http://127.0.0.1:5274', OUT = `${import.meta.dir}/shots`
const LOCK = '/private/tmp/claude-501/s/162941065142/scratchpad/browser.lock'
mkdirSync(OUT, { recursive: true })
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const hook = (p: Page, n: string, ...a: unknown[]): Promise<any> => p.evaluate(({ n, a }) => (window as any).__lifeborn[n](...a), { n, a })
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null
const SAVE = process.env.SAVE!
const TAG = process.env.TAG ?? ''
async function key(p: Page, k: string, ms = 600) { await p.keyboard.press(k); await sleep(ms) }
async function esc(p: Page) { for (let k = 0; k < 4; k++) { await p.keyboard.press('Escape'); await sleep(100) } await sleep(300) }
async function shot(p: Page, n: string) { await p.screenshot({ path: `${OUT}/${TAG}${n}.png` }); console.log('shot', n) }
const kindSel = (kind: number) => async (p: Page) => { await esc(p); const id = await p.evaluate((k) => (window as any).__lifeborn.bodies().find((b: any) => b.kind === k)?.id, kind); if (id === undefined) throw new Error('none'); await hook(p, 'selectBody', id, false); await sleep(1500) }
const STATES: [string, (p: Page) => Promise<void>][] = [
  ['base', async (p) => { await esc(p) }],
  ['world', async (p) => { await esc(p); for (let k = 0; k < 20; k++) { await key(p, 'j', 2500); const w = await p.evaluate(() => document.querySelector('#card-tab-main')?.textContent ?? ''); const c = await p.locator('#card-tab-civ').isVisible().catch(() => false); if (c && w === 'World') break } await p.locator('#card-tab-main').click(); await p.mouse.move(640, 790); await sleep(900) }],
  ['world-hand', async (p) => { await hook(p, 'handGrant', 12); await sleep(1500); const w = await hook(p, 'handWorld'); await hook(p, 'handPreview', ['comet', 'warmer', 'cooler', 'shield'].find((k) => w?.verdicts[k]?.refusal === 0) ?? 'shield'); await sleep(1200) }],
  ['civ', async (p) => { await hook(p, 'handCancel'); await p.locator('#card-tab-civ').click(); await p.mouse.move(640, 790); await sleep(900) }],
  ['watch', async (p) => { await key(p, 'w', 5000) }],
  ['planet', async (p) => { await esc(p); await hook(p, 'selectPlanet', false); await sleep(1800) }],
  ['moon', async (p) => { await esc(p); await hook(p, 'selectPlanet', true); await sleep(1800) }],
  ['star', kindSel(1)], ['k2', kindSel(2)], ['hole', kindSel(3)], ['k4', kindSel(4)], ['k5', kindSel(5)], ['k6', kindSel(6)], ['k7', kindSel(7)],
  ['binary', async (p) => { await esc(p); const pr = await hook(p, 'pairs'); if (!pr[0]) throw new Error('none'); await hook(p, 'selectBody', pr[0].id, false); await sleep(1500) }],
  ['galaxy', async (p) => { await esc(p); await hook(p, 'selectGalaxy'); await sleep(2500) }],
  ['story', async (p) => { await esc(p); await key(p, 'l', 1500) }],
  ['timeline', async (p) => { await esc(p); await key(p, 't', 1500) }],
  ['saved', async (p) => { await esc(p); await key(p, 'y', 1200) }],
  ['finder', async (p) => { await esc(p); await key(p, 'g', 900) }],
  ['settings', async (p) => { await esc(p); await key(p, ',', 900) }],
  ['codex', async (p) => { await esc(p); await key(p, 'x', 900) }],
  ['help', async (p) => { await esc(p); await key(p, 'h', 900) }],
  ['civ-map', async (p) => { await esc(p); await key(p, 'v', 2500) }],
]
for (;;) { try { mkdirSync(LOCK); break } catch { await sleep(10000) } }
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })).newPage()
  p.on('pageerror', (e) => console.log('ERR', e.message))
  await p.goto(`${base}/?threads=2&resume=0&director=0`, { waitUntil: 'load', timeout: 120000 })
  await p.waitForFunction('window.__lifeborn?.frame() != null', undefined, { timeout: 90000 })
  await sleep(1500)
  if (!only || only.has('opening')) await shot(p, 'opening')
  await key(p, ',', 600)
  const [ch] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), p.getByRole('button', { name: /Open…/ }).first().click()])
  await ch.setFiles(SAVE)
  await sleep(4000)
  if (!only || only.has('welcome')) await shot(p, 'welcome')
  await p.getByRole('button', { name: 'Continue' }).first().click({ timeout: 30000 })
  await p.waitForFunction('window.__lifeborn?.bodies().length > 100', undefined, { timeout: 90000 })
  await sleep(3000)
  if (!only || only.has('running')) await shot(p, 'running')
  await key(p, 'Space', 300)
  for (const [n, run] of STATES) {
    if (only && !only.has(n)) continue
    try { await run(p); await shot(p, n) } catch (e) { console.log('FAIL', n, (e as Error).message.split('\n')[0]) }
  }
  console.log(await p.evaluate(() => JSON.stringify([...new Set((window as any).__lifeborn.bodies().map((b: any) => b.kind))])))
} finally { await browser.close(); rmdirSync(LOCK) }
