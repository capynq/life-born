import { spawn, type ChildProcess } from 'node:child_process'
import { mkdirSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, type Page } from 'playwright-core'
import { GUIDES, GUIDE_IDS, type GuideId } from '../src/ui/guides'
import { MANIFEST_FILE, type GuideManifest, type GuideShot } from '../src/ui/guideManifest'
import { sceneNotes } from './guidePage'
import { hook, SCENES, sleep, viewOff, type Box, type Scene } from './guideScenes'
import { indexedPng } from './guidePng'

/* The [?] guide pictures (LB-124 guides): boots the game, brings each window into a scene's state and writes its cropped screenshot at 1x and 2x (indexed PNG) into public/guide/, with manifest.json holding each picture's size and each step's highlight box, measured from the live element the step names in src/ui/guides.ts.
   bun run guide-shots [--url http://127.0.0.1:5291]
   A loaded universe stays paused until a scene waits for something to happen. The home picture wants a save with a home world at war (shot alone, ONLY=home, before the clock has run) and the timeline one whose star birth is about to peak.
   Env: SAVE=<file.lifeborn> resumes a universe file; otherwise SEED (2) is run at the fastest clock until CIVS (4) civilisations live. The committed set was shot from saves with many civilisations (the home picture and the timeline from two others); a young seed may lack a civilisation with neighbours, an edge banner or a waiting question, and the run then names each step left without a picture and exits 1. A picture not taken keeps its last shot: the manifest is carried over, then steps no guide has and files no step uses are dropped. PORT (5291) for the Vite it starts when no --url is given. GUIDE_LOCK=<dir> is taken (mkdir) before the browser starts and removed after. ONLY=img,img shoots some pictures. ASK_MS (240000) bounds the wait for a civilisation's question. CHROME_PATH as in shoot.ts. */

const ROOT = resolve(import.meta.dirname, '..')
const OUT = join(ROOT, 'public', 'guide')
const VIEW = { width: 1280, height: 800 }
const PAD = 10
const TALL = 1400
const MARK_PAD = 3
const env = process.env
const argUrl = process.argv.indexOf('--url') >= 0 ? process.argv[process.argv.indexOf('--url') + 1] : undefined
const only = env.ONLY === undefined ? null : new Set(env.ONLY.split(','))
/* Steps or scenes that kept an old picture or got no highlight: the run exits 1. */
const failed: string[] = []

const HIDE = `.toasts, .hint, .title-card, .speed-pill, .tooltip, .breadcrumb { visibility: hidden !important; }
#ui * { transition: none !important; animation: none !important; caret-color: transparent; }`
const NO_CANVAS = '#view, .civ-banners, .galaxy-label, .system-label { visibility: hidden !important; }'

async function takeLock(dir: string | undefined): Promise<void> {
  if (dir === undefined) {
    return
  }
  for (let k = 0; k < 40; k++) {
    try {
      mkdirSync(dir)
      return
    } catch {
      await sleep(30000)
    }
  }
  throw new Error(`lock ${dir} still held`)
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
  await hook(page, 'setYears', 2.8e6)
}

async function pause(page: Page, on: boolean): Promise<void> {
  const label = await page.locator('[data-action="pause"]').getAttribute('aria-label')
  if ((label === 'Pause') === on) {
    await page.keyboard.press('Space')
    await sleep(300)
  }
}

/* Saves each civilisation's capital world, so their questions come to you, and runs until one asks. */
async function awaitAsk(page: Page): Promise<boolean> {
  await pause(page, false)
  const count = (await hook<{ civs: unknown[] } | null>(page, 'civs'))?.civs.length ?? 0
  for (let k = 0; k < Math.min(count, 8); k++) {
    await page.keyboard.press('j')
    await sleep(2500)
    const saved = await page.evaluate(() => [...document.querySelectorAll('.card-bookmark')].find((n) => n.getClientRects().length > 0)?.getAttribute('aria-pressed') ?? null)
    if (saved === 'false') {
      await page.keyboard.press('b')
      await sleep(300)
    }
  }
  await hook(page, 'setYears', 11e6)
  try {
    await waitFor(page, "[...document.querySelectorAll('.ask-panel')].some((n) => n.getClientRects().length > 0)", Number(env.ASK_MS ?? 240000))
    return true
  } catch {
    return false
  }
}

function boxOf(r: { left: number; top: number; width: number; height: number }): Box {
  return { x: r.left, y: r.top, w: r.width, h: r.height }
}

async function hostBox(page: Page, selector: string): Promise<Box | null> {
  const r = await page.evaluate((s) => {
    const node = [...document.querySelectorAll(s)].find((n) => n.getClientRects().length > 0)
    const b = node?.getBoundingClientRect()
    return b === undefined ? null : { left: b.left, top: b.top, width: b.width, height: b.height }
  }, selector)
  return r === null ? null : boxOf(r)
}

function clampBox(b: Box, height: number): Box {
  const x = Math.max(0, Math.floor(b.x))
  const y = Math.max(0, Math.floor(b.y))
  return { x, y, w: Math.min(VIEW.width, Math.ceil(b.x + b.w)) - x, h: Math.min(height, Math.ceil(b.y + b.h)) - y }
}

async function partBox(page: Page, root: string | null, part: string, all: boolean, crop: Box): Promise<Box | null> {
  const r = await page.evaluate(([hostSel, sel, every, c]) => {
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
    return { left, top, width: Math.max(...boxes.map((b) => b.right)) - left, height: Math.max(...boxes.map((b) => b.bottom)) - top }
  }, [root, part, all, crop] as const)
  return r === null ? null : boxOf(r)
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

async function shoot(page: Page, scene: Scene, manifest: { images: Record<string, { w: number; h: number }>; steps: Record<string, GuideShot> }, report: string[]): Promise<number> {
  const spec = GUIDES[scene.guide]
  const height = scene.tall === true ? TALL : VIEW.height
  await page.setViewportSize({ width: VIEW.width, height })
  await scene.setup(page)
  await pause(page, true)
  const style = await page.addStyleTag({ content: `${scene.canvas === true ? '' : NO_CANVAS} ${scene.hide === undefined ? '' : `${scene.hide} { visibility: hidden !important; }`}` })
  await sleep(400)
  const host = await hostBox(page, spec.host)
  const raw = scene.crop !== undefined ? await scene.crop(page) : host === null ? null : { x: host.x - PAD, y: host.y - PAD, w: host.w + 2 * PAD, h: host.h + 2 * PAD }
  if (raw === null) {
    throw new Error(`${scene.img}: ${spec.host} not shown`)
  }
  const crop = clampBox(raw, height)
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
  await pause(page, false)
  await page.setViewportSize(VIEW)
  return bytes
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true })
  const previous = (await Bun.file(join(OUT, MANIFEST_FILE)).json().catch(() => null)) as GuideManifest | null
  const manifest = { version: 1 as const, images: { ...(previous?.images ?? {}) }, steps: { ...(previous?.steps ?? {}) } }
  const vite = argUrl === undefined ? await startVite(Number(env.PORT ?? 5291)) : null
  const base = argUrl ?? `http://127.0.0.1:${env.PORT ?? 5291}`
  const report: string[] = []
  let total = 0
  await takeLock(env.GUIDE_LOCK)
  try {
    const browser = await chromium.launch(env.CHROME_PATH === undefined ? { channel: 'chrome', headless: true } : { executablePath: env.CHROME_PATH, headless: true })
    try {
      const page = await (await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2 })).newPage()
      page.on('pageerror', (e) => report.push(`page error: ${e.message}`))
      await boot(page, base)
      const wanted = SCENES.filter((s) => only === null || only.has(s.img))
      const run = async (scene: Scene): Promise<void> => {
        try {
          total += await shoot(page, scene, manifest, report)
          console.log(`${scene.img}: ${manifest.images[scene.img].w}x${manifest.images[scene.img].h}`)
        } catch (error) {
          report.push(`${scene.img}: ${(error as Error).message.split('\n')[0]}; its picture is unchanged`)
          failed.push(scene.img)
        }
      }
      /* The map's pictures first, while the loaded universe is as saved; the clock runs on through the rest. */
      for (const scene of wanted.filter((s) => s.canvas === true)) {
        await run(scene)
      }
      await viewOff(page)
      const ask = wanted.find((s) => s.guide === 'ask')
      if (ask !== undefined) {
        if (await awaitAsk(page)) {
          total += await shoot(page, ask, manifest, report)
          await page.keyboard.press(String(await page.locator('.ask-answers .ask-answer').count()))
        } else {
          report.push('ask: no question came; its picture is unchanged')
          failed.push('ask')
        }
        await hook(page, 'setYears', 2.8e6)
      }
      for (const scene of wanted.filter((s) => s !== ask && s.canvas !== true)) {
        await run(scene)
      }
    } finally {
      await browser.close()
    }
  } finally {
    if (env.GUIDE_LOCK !== undefined) {
      rmdirSync(env.GUIDE_LOCK)
    }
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
