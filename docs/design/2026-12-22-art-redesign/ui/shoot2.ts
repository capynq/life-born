import { mkdirSync, rmdirSync, writeFileSync } from 'node:fs'
import { chromium, type Page } from '/Users/capynq/github/life-born/node_modules/playwright-core'
const base = 'http://127.0.0.1:5274', OUT = `${import.meta.dir}/shots`
const LOCK = '/private/tmp/claude-501/s/162941065142/scratchpad/browser.lock'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const hook = (p: Page, n: string, ...a: unknown[]): Promise<any> => p.evaluate(({ n, a }) => (window as any).__lifeborn[n](...a), { n, a })
const key = async (p: Page, k: string, ms = 600) => { await p.keyboard.press(k); await sleep(ms) }
const esc = async (p: Page) => { for (let k = 0; k < 4; k++) { await p.keyboard.press('Escape'); await sleep(100) } await sleep(300) }
const shot = async (p: Page, n: string) => { await p.screenshot({ path: `${OUT}/city-${n}.png` }); console.log('shot', n) }
const step = async (n: string, f: () => Promise<void>) => { try { await f() } catch (e) { console.log('FAIL', n, (e as Error).message.split('\n')[0]) } }
for (;;) { try { mkdirSync(LOCK); break } catch { await sleep(10000) } }
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })).newPage()
  await p.goto(`${base}/?threads=2&resume=0&director=0`, { waitUntil: 'load', timeout: 120000 })
  await p.waitForFunction('window.__lifeborn?.frame() != null', undefined, { timeout: 90000 })
  const real = await p.evaluate(async () => {
    const dump = async (url: string) => { const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d')!; x.drawImage(im, 0, 0); return { w: c.width, h: c.height, d: [...x.getImageData(0, 0, c.width, c.height).data] } }
    const m = await import('/src/ui/civIcons.ts' as string)
    const out: any = {}
    for (const [s, l] of [[7, false], [7, true]] as const) for (const civ of [3, 11]) out[`e-${s}-${civ}-${l}`] = await dump(m.emblemUrl(s, civ, '#2fb351', civ % 4, l))
    out.stars = await dump(m.iconUrl('stars')); return out
  })
  writeFileSync(`${import.meta.dir}/real.json`, JSON.stringify(real))
  await key(p, ',', 600)
  const [ch] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), p.getByRole('button', { name: /Open…/ }).first().click()])
  await ch.setFiles(process.env.SAVE!)
  await sleep(4000)
  await p.getByRole('button', { name: 'Continue' }).first().click({ timeout: 30000 })
  await p.waitForFunction('window.__lifeborn?.bodies().length > 100', undefined, { timeout: 90000 })
  await sleep(2500)
  await step('world', async () => { await esc(p); for (let k = 0; k < 20; k++) { await key(p, 'j', 2500); const w = await p.evaluate(() => document.querySelector('#card-tab-main')?.textContent ?? ''); if (w === 'World' && await p.locator('#card-tab-civ').isVisible().catch(() => false)) break } await p.locator('#card-tab-main').click(); await sleep(1500); await shot(p, 'world') })
  await step('civ', async () => { await p.locator('#card-tab-civ').click(); await sleep(800); await shot(p, 'civ') })
  await step('watch', async () => { await key(p, 'w', 9000); await shot(p, 'watch') })
  await step('guide', async () => { await key(p, 'w', 500); await p.locator('.guide-button, [data-guide]').first().click(); await sleep(1500); await shot(p, 'guide') })
  await step('star', async () => { await esc(p); const id = await p.evaluate(() => { const L = (window as any).__lifeborn; const pr = new Set(L.pairs().flatMap((q: any) => [q.id, q.other ?? q.b ?? -1])); return L.bodies().filter((b: any) => b.kind === 2 && !pr.has(b.id))[40]?.id }); await hook(p, 'selectBody', id, false); await sleep(1800); await shot(p, 'star') })
  await step('neutron', async () => { await esc(p); const id = await p.evaluate(() => (window as any).__lifeborn.bodies().find((b: any) => b.kind === 8)?.id); console.log('ns', id); if (id === undefined) throw new Error('none'); await hook(p, 'selectBody', id, false); await sleep(1800); await shot(p, 'neutron') })
  await step('moon', async () => { await esc(p); console.log('moon', await hook(p, 'selectPlanet', true)); await sleep(2500); await shot(p, 'moon') })
  await step('hover', async () => { await esc(p); await p.locator('[data-action="planetOverlay"]').hover(); await sleep(1200); await shot(p, 'hover') })
  await step('legend', async () => { await key(p, 'h', 900); await p.evaluate(() => { for (const b of document.querySelectorAll('[aria-expanded="false"]')) (b as HTMLElement).click(); for (const d of document.querySelectorAll('details')) d.open = true }); await sleep(600); await shot(p, 'legend-top'); await p.evaluate(() => { for (const n of document.querySelectorAll('#ui *')) if (n.scrollHeight > n.clientHeight + 200 && getComputedStyle(n).overflowY !== 'visible') n.scrollTop = n.scrollHeight }); await sleep(500); await shot(p, 'legend') })
} finally { await browser.close(); rmdirSync(LOCK) }
