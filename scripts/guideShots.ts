import { spawn, type ChildProcess } from 'node:child_process'
import { mkdirSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, type Page } from 'playwright-core'
import { GUIDES, GUIDE_IDS, type GuideId } from '../src/ui/guides'
import { MANIFEST_FILE, type GuideManifest, type GuideShot } from '../src/ui/guideManifest'
import { askNow, stageAsks } from './artProbeAsk'
import { hook, MARK_PAD, sceneNotes, settle, sleep, stopClock, unionCrop } from './guidePage'
import { viewOff } from './guideMapScenes'
import { indexedPng } from './guidePng'
import { SCENES } from './guideScenes'
import type { Box, Scene } from './guideScene.types'

/* The [?] guide pictures (LB-124 guides): boots the game, brings each window into a scene's state and writes its cropped screenshot at 1x and 2x (indexed PNG) into public/guide/, with manifest.json holding each picture's size and each step's highlight box, measured from the live element the step names in src/ui/guides.ts.
   bun run guide-shots [--url http://127.0.0.1:5291]
   A loaded universe stays paused; a scene that needs the clock runs it. A set is shot in parts, each from the save that shows it best: the home world from one at war, the rail and the look back from one whose peoples have countries, the map, the galaxy and watching from one with many starfaring peoples, the question from one whose people face the leap, the timeline from one whose star birth has peaked.
   Env: SAVE=<file.lifeborn> resumes a universe file; otherwise SEED (2) is run at the fastest clock until CIVS (4) civilisations live. The run names each step left without a picture and exits 1. A picture not taken keeps its last shot: the manifest is carried over, then steps no guide has and files no step uses are dropped. PORT (5291) for the Vite it starts when no --url is given. GUIDE_LOCK=<dir> is taken (mkdir) before the browser starts and removed after; a run that finds it held stops at once. TURN_MS (110000) is the longest a run with a lock keeps the browser. ONLY=img,img shoots some pictures. CHROME_PATH as in shoot.ts. */

const ROOT = resolve(import.meta.dirname, '..')
const OUT = join(ROOT, 'public', 'guide')
const VIEW = { width: 1280, height: 800 }
const env = process.env
const argUrl = process.argv.indexOf('--url') >= 0 ? process.argv[process.argv.indexOf('--url') + 1] : undefined
const only = env.ONLY === undefined ? null : new Set(env.ONLY.split(','))
/* Steps or scenes that kept an old picture or got no highlight: the run exits 1. */
const failed: string[] = []

/* The 1x picture is the ratio 2 page at half size, so text boxes round to whole CSS pixels here, not to the page's half ones: the picture after a text (the growth line) then stays sharp in both. */
const HIDE = `#ui { --dp: 1px !important; }
.toasts, .hint, .dark-skip, .title-card, .speed-pill, .tooltip, .breadcrumb, .guide-btn.is-corner { visibility: hidden !important; }
#ui * { transition: none !important; animation: none !important; caret-color: transparent; }`
const NO_CANVAS = '#view { visibility: hidden !important; }'

function takeLock(dir: string | undefined): void {
  if (dir === undefined) {
    return
  }
  try {
    mkdirSync(dir)
  } catch {
    throw new Error(`lock ${dir} is held; try again later`)
  }
}

async function startVite(port: number): Promise<ChildProcess> {
  const child = spawn(join(ROOT, 'node_modules', '.bin', 'vite'), ['--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] })
  await new Promise<void>((ready, fail) => {
    const timer = setTimeout(() => fail(new Error('vite did not start')), 60000)
    child.stdout?.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes('Local:')) {
        clearTimeout(timer)
        ready()
      }
    })
  })
  return child
}

async function waitFor(page: Page, test: string, ms: number): Promise<void> {
  await page.waitForFunction(test, undefined, { timeout: ms })
}

async function boot(page: Page, base: string): Promise<void> {
  await stageAsks(page)
  if (env.SAVE !== undefined) {
    await page.goto(`${base}/?threads=2&resume=0&director=0`, { waitUntil: 'load', timeout: 120000 })
    await waitFor(page, 'window.__lifeborn?.frame() != null', 90000)
    await page.keyboard.press(',')
    await sleep(600)
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10000 }), page.getByRole('button', { name: /Open…/ }).first().click()])
    await chooser.setFiles(env.SAVE)
    await sleep(4000)
    await page.getByRole('button', { name: 'Continue' }).first().click({ timeout: 30000 })
    await waitFor(page, 'window.__lifeborn?.bodies().length > 100', 90000)
  } else {
    await page.goto(`${base}/?seed=${env.SEED ?? '2'}&autobang=1&threads=2&resume=0&director=0`, { waitUntil: 'load', timeout: 120000 })
    await waitFor(page, 'window.__lifeborn?.frame() != null', 90000)
    await hook(page, 'setYears', 180e6)
    await waitFor(page, `(window.__lifeborn.civs()?.civs.length ?? 0) >= ${Number(env.CIVS ?? 4)}`, 1500000)
  }
  await page.addStyleTag({ content: HIDE })
  await stopClock(page)
  await settle(page, 1200)
}

function rectBox(r: { left: number; top: number; width: number; height: number }): Box {
  return { x: r.left, y: r.top, w: r.width, h: r.height }
}

/* A window's frame and the highlight's own padding. */
const EDGE_INSET = 10

function clampBox(b: Box): Box {
  const x = Math.max(0, Math.floor(b.x))
  const y = Math.max(0, Math.floor(b.y))
  return { x, y, w: Math.min(VIEW.width, Math.ceil(b.x + b.w)) - x, h: Math.min(VIEW.height, Math.ceil(b.y + b.h)) - y }
}

async function partBox(page: Page, root: string | null, part: string, all: boolean, crop: Box): Promise<Box | null> {
  const r = await page.evaluate(([hostSel, sel, every, c, inset]) => {
    const scope = hostSel === null ? document : [...document.querySelectorAll(hostSel)].find((n) => n.getClientRects().length > 0)
    const inside = (n: Element): boolean => {
      const b = n.getBoundingClientRect()
      return b.width > 0 && b.right > c.x && b.left < c.x + c.w && b.bottom > c.y && b.top < c.y + c.h
    }
    const nodes = scope === undefined ? [] : [...scope.querySelectorAll(sel)].filter(inside)
    const boxes = (every ? nodes : nodes.slice(0, 1)).map((n) => n.getBoundingClientRect())
    if (boxes.length === 0) {
      return null
    }
    const left = Math.min(...boxes.map((b) => b.left))
    const top = Math.min(...boxes.map((b) => b.top))
    const bottom = Math.max(...boxes.map((b) => b.bottom))
    /* A list longer than its window scrolls: the highlight ends inside the window's edge. */
    const floor = scope instanceof Element ? scope.getBoundingClientRect().bottom : bottom
    return { left, top, width: Math.max(...boxes.map((b) => b.right)) - left, height: (bottom > floor ? floor - inset : bottom) - top }
  }, [root, part, all, crop, EDGE_INSET] as const)
  return r === null ? null : rectBox(r)
}

function relative(b: Box, crop: Box): Box | null {
  const x0 = Math.max(0, b.x - MARK_PAD - crop.x)
  const y0 = Math.max(0, b.y - MARK_PAD - crop.y)
  const x1 = Math.min(crop.w, b.x + b.w + MARK_PAD - crop.x)
  const y1 = Math.min(crop.h, b.y + b.h + MARK_PAD - crop.y)
  return x1 - x0 < 4 || y1 - y0 < 4 ? null : { x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0) }
}

function stepsOf(scene: Scene): string[] {
  if (scene.steps !== undefined) {
    return [...scene.steps]
  }
  const taken = new Set(SCENES.filter((s) => s.guide === scene.guide && s.steps !== undefined).flatMap((s) => s.steps ?? []))
  return GUIDES[scene.guide].steps.map((s) => s.key.split('.')[1]).filter((name) => !taken.has(name))
}

/* Every window but the picture's own is out of sight, so none stands in its edge. */
function onlyWindows(list: readonly string[]): string {
  const own = list.join(', ')
  return `#ui > :not(:is(${own}), :has(${own})) { visibility: hidden !important; }`
}

async function shoot(page: Page, scene: Scene, manifest: { images: Record<string, { w: number; h: number }>; steps: Record<string, GuideShot> }, report: string[]): Promise<number> {
  const spec = GUIDES[scene.guide]
  await scene.setup(page)
  if (scene.running !== true) {
    await stopClock(page)
  }
  const style = await page.addStyleTag({ content: `${scene.canvas === true ? '' : NO_CANVAS} ${onlyWindows(scene.windows ?? [spec.host])}` })
  await sleep(400)
  const crop = clampBox(scene.crop !== undefined ? await scene.crop(page) : await unionCrop(page, [spec.host]))
  const blurred = await page.evaluate((c) => [...document.querySelectorAll('#ui canvas')].flatMap((n) => {
    const b = n.getBoundingClientRect()
    const off = b.width > 0 && b.right > c.x && b.left < c.x + c.w && b.bottom > c.y && b.top < c.y + c.h && (b.left % 1 !== 0 || b.top % 1 !== 0)
    return off ? [`${n.className || n.parentElement?.className || 'canvas'} at ${b.left},${b.top}`] : []
  }), crop)
  if (blurred.length > 0) {
    report.push(`${scene.img}: off whole pixels, so the 1x shot blurs them: ${blurred.join('; ')}`)
  }
  const extra = scene.marks === undefined ? {} : await scene.marks(page, crop)
  let bytes = 0
  for (const [scale, name] of [['css', `${scene.img}.png`], ['device', `${scene.img}@2x.png`]] as const) {
    const png = await page.screenshot({ clip: { x: crop.x, y: crop.y, width: crop.w, height: crop.h }, scale, animations: 'disabled' })
    const small = indexedPng(png)
    writeFileSync(join(OUT, name), small)
    bytes += small.length
  }
  manifest.images[scene.img] = { w: crop.w, h: crop.h }
  for (const name of stepsOf(scene)) {
    const step = spec.steps.find((s) => s.key === `${scene.guide}.${name}`)
    if (step === undefined) {
      throw new Error(`${scene.img}: no step ${name} in ${scene.guide}`)
    }
    let mark: Box | null = null
    if (Object.hasOwn(extra, name)) {
      mark = extra[name] ?? null
      if (mark === null) {
        report.push(`${step.key}: nothing to highlight in ${scene.img}`)
        failed.push(step.key)
      }
    } else if (step.part !== '') {
      const part = await partBox(page, step.page === true ? null : spec.host, step.part, step.all === true, crop)
      mark = part === null ? null : relative(part, crop)
      if (mark === null && step.maybe === true) {
        report.push(`${step.key}: ${step.part} not in this universe, so its picture has no highlight`)
      } else if (mark === null) {
        report.push(`${step.key}: ${step.part} not shown in ${scene.img}`)
        failed.push(step.key)
      }
    }
    manifest.steps[step.key] = { img: scene.img, mark: mark === null ? null : [mark.x, mark.y, mark.w, mark.h] }
  }
  await style.evaluate((node) => (node as HTMLElement).remove())
  return bytes
}

/* The map's pictures first, while the loaded universe is as saved, then those of a standing clock, then those that run it. */
async function shootAll(base: string, manifest: Parameters<typeof shoot>[2], report: string[]): Promise<number> {
  let total = 0
  const browser = await chromium.launch(env.CHROME_PATH === undefined ? { channel: 'chrome', headless: true } : { executablePath: env.CHROME_PATH, headless: true })
  const turn = env.GUIDE_LOCK === undefined ? undefined : setTimeout(() => {
    report.push('out of time: the browser was closed')
    void browser.close()
  }, Number(env.TURN_MS ?? 110000))
  try {
    const page = await (await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2 })).newPage()
    page.on('pageerror', (e) => report.push(`page error: ${e.message}`))
    await boot(page, base)
    const wanted = SCENES.filter((s) => only === null || only.has(s.img))
    const turnOf = (s: Scene): number => (s.canvas === true ? 0 : s.running === true ? 2 : 1)
    for (const scene of wanted.sort((a, b) => turnOf(a) - turnOf(b))) {
      try {
        if (scene.canvas !== true) {
          await viewOff(page)
        }
        total += await shoot(page, scene, manifest, report)
        console.log(`${scene.img}: ${manifest.images[scene.img].w}x${manifest.images[scene.img].h}`)
      } catch (error) {
        report.push(`${scene.img}: ${(error as Error).message.split('\n')[0]}; its picture is unchanged`)
        failed.push(scene.img)
      }
      if (scene.guide === 'ask' && !page.isClosed()) {
        await askNow(page, [])
      }
    }
  } finally {
    clearTimeout(turn)
    await browser.close()
  }
  return total
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true })
  const previous = (await Bun.file(join(OUT, MANIFEST_FILE)).json().catch(() => null)) as GuideManifest | null
  const manifest = { version: 1 as const, images: { ...(previous?.images ?? {}) }, steps: { ...(previous?.steps ?? {}) } }
  const vite = argUrl === undefined ? await startVite(Number(env.PORT ?? 5291)) : null
  const base = argUrl ?? `http://127.0.0.1:${env.PORT ?? 5291}`
  const report: string[] = []
  let total = 0
  try {
    takeLock(env.GUIDE_LOCK)
    try {
      total = await shootAll(base, manifest, report)
    } finally {
      if (env.GUIDE_LOCK !== undefined) {
        rmdirSync(env.GUIDE_LOCK)
      }
    }
  } finally {
    vite?.kill()
  }
  const keys = new Set(GUIDE_IDS.flatMap((id: GuideId) => GUIDES[id].steps.map((s) => s.key)))
  for (const key of Object.keys(manifest.steps).filter((k) => !keys.has(k))) {
    delete manifest.steps[key]
  }
  const used = new Set(Object.values(manifest.steps).map((s) => s.img))
  for (const img of Object.keys(manifest.images).filter((k) => !used.has(k))) {
    delete manifest.images[img]
  }
  const named = new Set([MANIFEST_FILE, ...[...used].flatMap((img) => [`${img}.png`, `${img}@2x.png`])])
  for (const file of readdirSync(OUT).filter((f) => !named.has(f))) {
    unlinkSync(join(OUT, file))
  }
  const missing = [...keys].filter((key) => manifest.steps[key] === undefined)
  writeFileSync(join(OUT, MANIFEST_FILE), `${JSON.stringify(manifest, null, 1)}\n`)
  if (missing.length > 0 || failed.length > 0) {
    process.exitCode = 1
  }
  console.log(`wrote ${Object.keys(manifest.images).length} pictures, ${total} bytes this run`)
  for (const line of [...report, ...sceneNotes, ...missing.map((key) => `no picture for ${key}`)]) {
    console.log(`  ${line}`)
  }
}

await main()
