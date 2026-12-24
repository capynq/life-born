/* What the page throws away a frame, by scene, against your own Vite:
   bun run alloc-probe --url http://127.0.0.1:<port> --saves <dir> --out <dir> [--scene map,civ,system,close] [--frames 1800] [--sites] [--tag <name>]
   Without --sites: frame work and interval, JS heap grown a frame, collector pauses. With it: the places that make the garbage. Takes the browser lock itself (--lock). */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, type Browser, type Page } from 'playwright-core'
import { takeLock } from '../shots/lock'
import { watchFrames, watchStores } from './inPage'
import type { MeteredPerformance, ProbeWindow } from './pageWindow'
import { heapSites, pausesOf, quantile, sourceLines, storeSites, type SampleNode } from './report'
import { SCENES, type Scene } from './scenes'

const SETTINGS = { uiScale: 1, motion: 'off', nebulae: 'normal', clouds: true, quiet: false, autosave: false, director: false }
const OPEN_MS = 45000
const SETTLE_MS = 12000
const LOCK_WAIT_MS = 600000
const FRAME_LIMIT = 20000
const HEAP_INTERVAL = 8192
const STORE_INTERVAL = 65536
const OWNER_PORTS = ['5173', '5174']

const argv = process.argv.slice(2)
const flag = (name: string, fallback?: string): string => {
  const at = argv.indexOf(`--${name}`)
  const value = at < 0 ? fallback : argv[at + 1]
  if (value === undefined) {
    throw new Error(`--${name} is needed`)
  }
  return value
}
const url = flag('url').replace(/\/$/, '')
if (OWNER_PORTS.includes(new URL(url).port)) {
  throw new Error(`ports ${OWNER_PORTS.join(' and ')} are the owner's: start your own Vite in 52xx`)
}
const saves = flag('saves')
const out = flag('out')
const names = flag('scene', Object.keys(SCENES).join(',')).split(',')
const frames = Number(flag('frames', '1800'))
const sites = argv.includes('--sites')
const tag = flag('tag', 'run')
const lock = flag('lock', 'out/browser.lock')

async function open(browser: Browser, scene: Scene): Promise<{ page: Page; errors: string[] }> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
  await context.addInitScript((value) => localStorage.setItem('lifeborn.settings', value), JSON.stringify(SETTINGS))
  await context.addInitScript(watchFrames, FRAME_LIMIT)
  const page = await context.newPage()
  page.setDefaultTimeout(OPEN_MS)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' || /\[vite\] (hot updated|server connection lost)/.test(message.text())) {
      errors.push(message.text())
    }
  })
  await page.goto(`${url}/?threads=2&resume=0&director=0`, { waitUntil: 'load', timeout: OPEN_MS })
  await page.waitForFunction('window.__lifeborn?.frame() != null')
  await page.keyboard.press(',')
  await page.waitForTimeout(500)
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: /Open…/ }).first().click()])
  await chooser.setFiles({ name: 'probe.lifeborn', mimeType: 'application/octet-stream', buffer: readFileSync(join(saves, scene.save)) })
  await page.getByRole('button', { name: 'Continue' }).first().click()
  await page.waitForFunction('window.__lifeborn?.bodies().length > 100')
  await page.waitForTimeout(2000)
  /* Saves open paused; the game is measured running, at its plain speed. */
  if ((await page.evaluate(() => document.querySelector('[data-action="pause"]')?.getAttribute('aria-label'))) === 'Play') {
    await page.keyboard.press('Space')
  }
  await page.evaluate(() => (window as ProbeWindow).__lifeborn.setSpeed(1))
  await scene.stand(page)
  await page.waitForTimeout(SETTLE_MS)
  return { page, errors }
}

/* Lets the page draw `count` frames with the meter on and hands back what it read. */
async function measure(page: Page, count: number) {
  await page.evaluate(() => {
    const meter = (window as ProbeWindow).__alloc
    meter.frames = 0
    meter.grown = 0
    meter.stamp = -1
    meter.used = (performance as MeteredPerformance).memory.usedJSHeapSize
    meter.on = true
  })
  await page.waitForFunction((n) => (window as ProbeWindow).__alloc.frames >= n, count, { timeout: 90000, polling: 500 })
  return page.evaluate(() => {
    const meter = (window as ProbeWindow).__alloc
    meter.on = false
    return { frames: meter.frames, grown: meter.grown, work: Array.from(meter.work.subarray(0, meter.frames)), gap: Array.from(meter.gap.subarray(0, meter.frames)) }
  })
}

const facts = (page: Page) =>
  page.evaluate(() => {
    const lb = (window as ProbeWindow).__lifeborn
    const camera = lb.cameraState()
    return { bodies: lb.bodies().length, zoom: Math.round(camera.zoom * 100) / 100, lock: camera.lock, mode: camera.mode, rate: lb.paceInfo()?.rate }
  })

async function timed(browser: Browser, page: Page) {
  await browser.startTracing(page, { categories: ['devtools.timeline', '__metadata'] })
  const read = await measure(page, frames)
  const pauses = pausesOf(await browser.stopTracing())
  return {
    frames: read.frames,
    heapPerFrame: Math.round(read.grown / read.frames),
    work: { median: quantile(read.work, 0.5), p95: quantile(read.work, 0.95), max: quantile(read.work, 1) },
    gap: { median: quantile(read.gap, 0.5), p95: quantile(read.gap, 0.95), max: quantile(read.gap, 1) },
    pauses,
  }
}

async function attributed(page: Page) {
  const where = sourceLines()
  const session = await page.context().newCDPSession(page)
  await session.send('HeapProfiler.enable')
  await session.send('HeapProfiler.startSampling', { samplingInterval: HEAP_INTERVAL, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true } as never)
  const heapRead = await measure(page, frames)
  const { profile }: { profile: { head: SampleNode } } = await session.send('HeapProfiler.stopSampling')
  await page.evaluate(watchStores, STORE_INTERVAL)
  const storeRead = await measure(page, frames)
  const stores = await page.evaluate(() => {
    const made = (window as ProbeWindow).__stores
    return { bytes: made.bytes, sites: [...made.sites] }
  })
  const perFrame = (list: { place: string; bytes: number }[], count: number) => list.slice(0, 60).map((s) => ({ place: s.place, perFrame: Math.round(s.bytes / count) }))
  const heap = await heapSites(profile.head, where)
  return {
    sampledHeapPerFrame: Math.round(heap.reduce((sum, s) => sum + s.bytes, 0) / heapRead.frames),
    storesPerFrame: Math.round(stores.bytes / storeRead.frames),
    heap: perFrame(heap, heapRead.frames),
    stores: perFrame(await storeSites(stores.sites, where), storeRead.frames),
  }
}

mkdirSync(out, { recursive: true })
for (const name of names) {
  const scene = SCENES[name]
  const held = await takeLock(lock, LOCK_WAIT_MS)
  if (held === null) {
    throw new Error(`could not take the browser lock ${lock}`)
  }
  let browser: Browser | null = null
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-precise-memory-info'] })
    const { page, errors } = await open(browser, scene)
    const before = await facts(page)
    const read = sites ? await attributed(page) : await timed(browser, page)
    await page.screenshot({ path: join(out, `${name}-${tag}.png`) })
    const result = { scene: name, tag, stood: before, ...read, errors }
    writeFileSync(join(out, `${name}-${tag}${sites ? '-sites' : ''}.json`), `${JSON.stringify(result, null, 2)}\n`)
    console.log(JSON.stringify(sites ? { scene: name, tag, stood: before, errors } : result))
  } finally {
    await browser?.close()
    held.free()
  }
}
