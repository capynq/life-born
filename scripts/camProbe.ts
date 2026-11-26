import { writeFileSync } from 'node:fs'
import { chromium, type Page } from 'playwright-core'
import { Kind } from '../src/sim/bodies'
import { frames, TIMEOUT } from './traceLib'

/* The camera probe (LB-122): the owner's path with real clicks and wheel ticks, read through the dev hooks on every drawn frame.
   bun scripts/camProbe.ts --url http://127.0.0.1:<port> [--seed 7] [--years <yr/s>] [--out <file.json>] */

type Body = { starId: number; planetIndex: number | null; moonIndex: number | null }
type Drawn = { x: number; y: number; r: number | null; src: string; layer: number | null }
type Entry = { t: number; zoom: number; maxZoom: number; sel: Body | null; subject: Body | null; flight: string | null; glide: boolean; scene: string | null; bodies: Drawn[] }
type Planet = { index: number; composition: string; radiusEarth: number; moons: number; present: boolean }
type Hooks = {
  frame(): { epoch: string } | null
  simTime(): number
  setSpeed(rate: number): number
  setYears(years: number): number
  bodies(): { id: number; kind: number }[]
  selectBody(id: number, follow: boolean): boolean
  selectionState(): { star: number | null; following: boolean; planet: number | null; moon: number | null; zoom: number }
  cameraState(): { flight: string | null; zoom: number; maxZoom: number; lock: boolean }
  planetScreenPos(hostId: number, index: number): { x: number; y: number } | null
  pickAt(x: number, y: number): unknown
  closeActors(): { x: number; y: number; r: number; planet: number; moon: number | null; layer: number }[]
  camWatch(bodies: Body[]): void
  camLogStart(limit?: number): void
  camLogTake(): Entry[]
  camDrawn(b: Body): Drawn
  camBusy(): boolean
  camReset(starId: number): boolean
  camSuns(): { x: number; y: number; r: number; id: number; alpha: number }[]
  camSystem(starId: number): Planet[]
}
type Win = Window & { __lifeborn: Hooks }

const argv = process.argv
const flag = (name: string, fallback?: string): string => {
  const at = argv.indexOf(`--${name}`)
  if (at < 0 || at + 1 >= argv.length) {
    if (fallback === undefined) throw new Error(`missing --${name}`)
    return fallback
  }
  return argv[at + 1]
}
const base = flag('url').replace(/\/$/, '')
const seed = Number(flag('seed', '7'))
const years = flag('years', '')
const outFile = flag('out', '')
const only = flag('only', '').split(',').filter((x) => x !== '')
const want = (name: string): boolean => only.length === 0 || only.includes(name)
const report: Record<string, unknown> = { seed, years: years === '' ? 'default' : Number(years) }

const hook = <T>(page: Page, fn: (h: Hooks, arg: never) => T, arg?: unknown): Promise<T> =>
  page.evaluate(({ src, a }) => new Function('h', 'a', `return (${src})(h, a)`)((window as unknown as Win).__lifeborn, a) as T, { src: fn.toString(), a: arg as never })

const settle = async (page: Page): Promise<void> => {
  await page.waitForFunction(() => !(window as unknown as Win).__lifeborn.camBusy(), undefined, { timeout: TIMEOUT })
  await frames(page, 2)
}
const round = (v: number, d = 2): number => Math.round(v * 10 ** d) / 10 ** d
const raw: Record<string, unknown> = {}
const keep = (name: string, log: Entry[], from: number): void => {
  raw[name] = log.map((e) => [round(e.t - from, 1), round(e.zoom, 1), e.flight ?? (e.glide ? 'glide' : '-'), e.scene, e.subject === null ? null : `${e.subject.planetIndex}:${e.subject.moonIndex}`, e.sel === null ? null : `${e.sel.planetIndex}:${e.sel.moonIndex}`, ...e.bodies.map((b) => [round(b.x, 1), round(b.y, 1), b.r === null ? null : round(b.r, 1), b.src, b.layer])])
}

async function logDuring(page: Page, watch: Body[], act: () => Promise<void>): Promise<Entry[]> {
  await hook(page, (h, w: Body[]) => {
    h.camWatch(w)
    h.camLogStart(6000)
  }, watch)
  await act()
  return hook(page, (h) => h.camLogTake())
}

async function wheelRun(page: Page, at: { x: number; y: number }, dir: 1 | -1, gapFrames: number, stopZoom: (z: number) => boolean, maxTicks: number): Promise<number> {
  await page.mouse.move(at.x, at.y)
  let last = Number.NaN
  let still = 0
  let ticks = 0
  for (; ticks < maxTicks; ticks++) {
    await page.mouse.wheel(0, dir > 0 ? -100 : 100)
    await frames(page, gapFrames)
    const zoom = (await hook(page, (h) => h.cameraState())).zoom
    still = Math.abs(zoom - last) < 1e-9 * zoom ? still + 1 : 0
    last = zoom
    if (still >= 3 || stopZoom(zoom)) break
  }
  await frames(page, 6)
  return ticks
}

/* How far the watched body wanders from where it was drawn on the first frame of the wheel run; frames where it is not drawn are skipped. */
function drift(log: Entry[], k = 0): { max: number; atZoom: number; src: string; frames: number; selChanged: boolean; zoomFrom: number; zoomTo: number } {
  const drawn = log.filter((e) => e.bodies[k] !== undefined && Number.isFinite(e.bodies[k].x))
  if (drawn.length === 0) return { max: Number.NaN, atZoom: Number.NaN, src: 'none', frames: 0, selChanged: false, zoomFrom: Number.NaN, zoomTo: Number.NaN }
  const moved = drawn.findIndex((e) => e.zoom !== drawn[0].zoom)
  const ref = drawn[Math.max(0, moved - 1)]
  const x0 = ref.bodies[k].x
  const y0 = ref.bodies[k].y
  let max = 0
  let atZoom = drawn[0].zoom
  let src = drawn[0].bodies[k].src
  for (const e of drawn) {
    const d = Math.hypot(e.bodies[k].x - x0, e.bodies[k].y - y0)
    if (d > max) {
      max = d
      atZoom = e.zoom
      src = e.bodies[k].src
    }
  }
  const key = (b: Body | null): string => (b === null ? '-' : `${b.starId}:${b.planetIndex}:${b.moonIndex}`)
  return { max: round(max), atZoom: round(atZoom), src, frames: drawn.length, selChanged: log.some((e) => key(e.sel) !== key(log[0].sel)), zoomFrom: round(log[0].zoom), zoomTo: round(log[log.length - 1].zoom) }
}

/* drift: measured from the last frame before the first wheel tick lands, so a body's own motion before the wheel does not count. */
/* The jump of one body across the frames around a click: the largest per-frame step of its drawn place and size in the four frames after the click, against the largest step in the ten frames before it. */
function jumpAround(log: Entry[], clickAt: number, k: number): { before: { pos: number; r: number }; after: { pos: number; r: number }; srcBefore: string; srcAfter: string } {
  const steps = (from: number, to: number): { pos: number; r: number } => {
    let pos = 0
    let r = 0
    for (let i = Math.max(1, from); i < Math.min(log.length, to); i++) {
      const a = log[i - 1].bodies[k]
      const b = log[i].bodies[k]
      if (!Number.isFinite(a.x) || !Number.isFinite(b.x)) continue
      pos = Math.max(pos, Math.hypot(b.x - a.x, b.y - a.y))
      r = Math.max(r, Math.abs((b.r ?? 0) - (a.r ?? 0)))
    }
    return { pos: round(pos), r: round(r) }
  }
  const at = log.findIndex((e) => e.t >= clickAt)
  const i = at < 0 ? log.length - 1 : at
  return { before: steps(i - 10, i), after: steps(i, i + 4), srcBefore: log[Math.max(0, i - 1)]?.bodies[k]?.src ?? '', srcAfter: log[Math.min(log.length - 1, i + 2)]?.bodies[k]?.src ?? '' }
}

/* Whether two bodies keep one layout through a flight: the per-frame change of their separation and of each radius, in world units scaled back to the frame's zoom (px). One scene moved by the camera keeps these at the bodies' own orbital motion. Also the longest frame. */
function layoutJump(log: Entry[], i: number, j: number): { sep: number; ri: number; rj: number; atT: number; maxDtMs: number } {
  let sep = 0
  let ri = 0
  let rj = 0
  let atT = 0
  let maxDt = 0
  for (let k = 1; k < log.length; k++) {
    const a = log[k - 1]
    const b = log[k]
    maxDt = Math.max(maxDt, b.t - a.t)
    const [pa, qa, pb, qb] = [a.bodies[i], a.bodies[j], b.bodies[i], b.bodies[j]]
    if (![pa, qa, pb, qb].every((d) => d !== undefined && Number.isFinite(d.x))) continue
    const s = Math.hypot((pb.x - qb.x) / b.zoom - (pa.x - qa.x) / a.zoom, (pb.y - qb.y) / b.zoom - (pa.y - qa.y) / a.zoom) * b.zoom
    if (s > sep) {
      sep = s
      atT = b.t
    }
    ri = Math.max(ri, Math.abs((pb.r ?? 0) / b.zoom - (pa.r ?? 0) / a.zoom) * b.zoom)
    rj = Math.max(rj, Math.abs((qb.r ?? 0) / b.zoom - (qa.r ?? 0) / a.zoom) * b.zoom)
  }
  return { sep: round(sep), ri: round(ri), rj: round(rj), atT: round(atT - (log[0]?.t ?? 0)), maxDtMs: round(maxDt) }
}

/* The zoom curve of a flight: per-frame log-zoom steps, the largest one, the median during the flight and the steps before the flight took over. */
function zoomCurve(log: Entry[], clickAt: number): { maxStep: number; medianStep: number; reversals: number; preFlightSteps: number[]; firstSteps: number[]; frames: number; from: number; to: number } {
  const i0 = Math.max(1, log.findIndex((e) => e.t >= clickAt))
  const steps: number[] = []
  const pre: number[] = []
  for (let i = i0; i < log.length; i++) {
    const s = Math.log(log[i].zoom / log[i - 1].zoom)
    steps.push(s)
    if (log[i].flight === null && !log[i].glide && steps.length < 8) pre.push(round(s, 3))
  }
  const moving = steps.filter((s) => Math.abs(s) > 1e-6)
  const sorted = [...moving].map(Math.abs).sort((a, b) => a - b)
  let reversals = 0
  for (let i = 1; i < moving.length; i++) {
    if (Math.sign(moving[i]) !== Math.sign(moving[i - 1]) && Math.abs(moving[i]) > 1e-3 && Math.abs(moving[i - 1]) > 1e-3) reversals++
  }
  return { maxStep: round(sorted[sorted.length - 1] ?? 0, 3), medianStep: round(sorted[Math.floor(sorted.length / 2)] ?? 0, 3), reversals, preFlightSteps: pre, firstSteps: steps.slice(0, 8).map((s) => round(s, 3)), frames: steps.length, from: round(log[i0 - 1]?.zoom ?? 0), to: round(log[log.length - 1].zoom) }
}

async function systemView(page: Page, starId: number): Promise<void> {
  if (!(await hook(page, (h, id: number) => h.camReset(id), starId))) throw new Error('reset failed')
  await frames(page, 3)
  await settle(page)
  await page.waitForFunction((id) => {
    const d = (window as unknown as Win).__lifeborn.camDrawn({ starId: id, planetIndex: null, moonIndex: null })
    return Math.hypot(d.x - 640, d.y - 400) < 4
  }, starId, { timeout: 8000 })
  await frames(page, 10)
}

async function clickPlanet(page: Page, starId: number, index: number): Promise<{ x: number; y: number }> {
  const at = await hook(page, (h, a: [number, number]) => h.camDrawn({ starId: a[0], planetIndex: a[1], moonIndex: null }), [starId, index])
  if (!Number.isFinite(at.x)) throw new Error('planet not drawn')
  await page.mouse.click(at.x, at.y)
  await frames(page, 4)
  const sel = await hook(page, (h) => h.selectionState())
  if (sel.planet !== index) {
    const why = await hook(page, (h, a: [number, number, number, number]) => ({ pick: h.pickAt(a[2], a[3]), pos: h.planetScreenPos(a[0], a[1]), cam: h.cameraState() }), [starId, index, at.x, at.y])
    throw new Error(`click on planet ${index} at ${round(at.x)},${round(at.y)} selected ${JSON.stringify(sel)} ${JSON.stringify(why)}`)
  }
  return { x: at.x, y: at.y }
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${base}/?seed=${seed}&resume=0&director=0&threads=2`, { waitUntil: 'load' })
  await page.addStyleTag({ content: '.toast { display: none !important; }' })
  await page.waitForFunction(() => Boolean((window as unknown as Win).__lifeborn) && (window as unknown as Win).__lifeborn.frame() !== null, undefined, { timeout: TIMEOUT })
  await page.keyboard.press('Space')
  await page.waitForFunction(() => (window as unknown as Win).__lifeborn.frame()?.epoch !== 'singularity', undefined, { timeout: TIMEOUT })
  await hook(page, (h) => h.setSpeed(16))
  await page.waitForFunction(() => (window as unknown as Win).__lifeborn.simTime() >= 150, undefined, { timeout: TIMEOUT })
  await hook(page, (h) => h.setSpeed(1))
  if (years !== '') await hook(page, (h, y: number) => h.setYears(y), Number(years))

  const stars = (await hook(page, (h) => h.bodies())).filter((b) => b.kind === Kind.Star)
  let pick: { starId: number; rocky: number; giant: number; moonHost: number } | null = null
  for (const s of stars) {
    const planets = (await hook(page, (h, id: number) => h.camSystem(id), s.id)).filter((p) => p.present)
    const rocky = planets.find((p) => p.composition === 'rocky')
    const giant = planets.find((p) => p.composition === 'gasGiant' || p.composition === 'iceGiant' || p.composition === 'hotJupiter')
    const moonHost = planets.find((p) => p.moons > 0 && p.composition === 'rocky') ?? planets.find((p) => p.moons > 0)
    if (rocky && giant && moonHost) {
      pick = { starId: s.id, rocky: rocky.index, giant: giant.index, moonHost: moonHost.index }
      break
    }
  }
  if (pick === null) throw new Error('no star with a rocky planet, a giant and a moon')
  const sys = pick
  report.system = sys
  const { starId } = sys
  const deepEnough = (z: number): boolean => z <= 0

  const wheelBoth = async (label: string, body: Body, select: () => Promise<{ x: number; y: number }>): Promise<void> => {
    try {
      await wheelOnce(label, body, select)
    } catch (e) {
      report[label] = { error: String(e) }
    }
  }
  const wheelOnce = async (label: string, body: Body, select: () => Promise<{ x: number; y: number }>): Promise<void> => {
    await systemView(page, starId)
    const sysZoom = (await hook(page, (h) => h.cameraState())).zoom
    const at = await select()
    const into = await logDuring(page, [body], async () => {
      await wheelRun(page, at, 1, 2, deepEnough, 90)
    })
    const deepest = (await hook(page, (h) => h.cameraState())).zoom
    report[`${label}Under`] = await page.evaluate((p) => {
      const el = document.elementFromPoint(p.x, p.y)
      return el === null ? null : `${el.tagName}#${el.id}.${el.className}`
    }, at)
    const backAt = await hook(page, (h, b: Body) => h.camDrawn(b), body)
    const out = await logDuring(page, [body], async () => {
      await wheelRun(page, Number.isFinite(backAt.x) ? backAt : at, -1, 2, (z) => z < sysZoom / 400, 140)
    })
    keep(`${label}In`, into, into[0]?.t ?? 0)
    report[label] = { sysZoom: round(sysZoom), deepest: round(deepest), wheelIn: drift(into), wheelOut: drift(out) }
  }

  if (want('rocky')) await wheelBoth('rocky', { starId, planetIndex: sys.rocky, moonIndex: null }, () => clickPlanet(page, starId, sys.rocky))
  if (want('giant')) await wheelBoth('giant', { starId, planetIndex: sys.giant, moonIndex: null }, () => clickPlanet(page, starId, sys.giant))
  if (want('star')) await wheelBoth('star', { starId, planetIndex: null, moonIndex: null }, async () => {
    const d = await hook(page, (h, b: Body) => h.camDrawn(b), { starId, planetIndex: null, moonIndex: null })
    return { x: d.x, y: d.y }
  })

  const moonOf = async (planetIndex: number): Promise<{ x: number; y: number; moon: number } | null> => {
    const actors = await hook(page, (h) => h.closeActors())
    const m = actors.filter((a) => a.planet === planetIndex && a.moon !== null).sort((a, b) => b.r - a.r)[0]
    return m === undefined ? null : { x: m.x, y: m.y, moon: m.moon as number }
  }
  const framePlanet = async (): Promise<void> => {
    await systemView(page, starId)
    await clickPlanet(page, starId, sys.moonHost)
    await page.keyboard.press('Enter')
    await settle(page)
    await frames(page, 20)
  }

  if (want('moon') || want('moonClick')) await framePlanet()
  const firstMoon = await moonOf(sys.moonHost)
  if (firstMoon === null && (want('moon') || want('moonClick'))) throw new Error('no moon drawn at the family stop')
  const moonBody: Body = { starId, planetIndex: sys.moonHost, moonIndex: firstMoon?.moon ?? 0 }
  if (want('moon')) await wheelBoth('moon', moonBody, async () => {
    await clickPlanet(page, starId, sys.moonHost)
    await page.keyboard.press('Enter')
    await settle(page)
    await frames(page, 20)
    const m = await moonOf(sys.moonHost)
    if (m === null) throw new Error('moon gone')
    await page.mouse.click(m.x, m.y)
    await settle(page)
    await frames(page, 10)
    const d = await hook(page, (h, b: Body) => h.camDrawn(b), moonBody)
    return { x: d.x, y: d.y }
  })

  const planetBody: Body = { starId, planetIndex: sys.moonHost, moonIndex: null }
  let clickAt = 0
  if (want('moonClick')) {
  await framePlanet()
  const toMoon = await logDuring(page, [planetBody, moonBody], async () => {
    await frames(page, 12)
    const m = await moonOf(sys.moonHost)
    if (m === null) throw new Error('moon gone')
    report.moonPick = await hook(page, (h, a: [number, number, number, number]) => ({ pick: h.pickAt(a[0], a[1]), now: h.camDrawn({ starId: a[2], planetIndex: a[3], moonIndex: 0 }) }), [m.x, m.y, starId, sys.moonHost] as [number, number, number, number])
    clickAt = await page.evaluate(() => performance.now())
    await page.mouse.click(m.x, m.y)
    await frames(page, 2)
    report.moonSel = await hook(page, (h) => h.selectionState())
    await settle(page)
    await frames(page, 12)
  })
  const toMoonAt = clickAt
  const back = await logDuring(page, [planetBody, moonBody], async () => {
    await frames(page, 12)
    const p = await hook(page, (h, b: Body) => h.camDrawn(b), planetBody)
    clickAt = await page.evaluate(() => performance.now())
    await page.mouse.click(p.x, p.y)
    await settle(page)
    await frames(page, 12)
  })
  keep('toMoon', toMoon, toMoonAt)
  keep('back', back, clickAt)
  report.moonClick = { layout: layoutJump(toMoon, 0, 1), planet: jumpAround(toMoon, toMoonAt, 0), moon: jumpAround(toMoon, toMoonAt, 1), zoom: zoomCurve(toMoon, toMoonAt) }
  report.planetBack = { layout: layoutJump(back, 0, 1), planet: jumpAround(back, clickAt, 0), moon: jumpAround(back, clickAt, 1), zoom: zoomCurve(back, clickAt) }

  }
  if (want('planetToStar')) {
  await framePlanet()
  const toStar = await logDuring(page, [planetBody, { starId, planetIndex: null, moonIndex: null }], async () => {
    await frames(page, 12)
    const sun = (await hook(page, (h) => h.camSuns())).find((s) => s.id === starId)
    clickAt = await page.evaluate(() => performance.now())
    if (sun !== undefined && sun.x > 0 && sun.y > 0 && sun.x < 1280 && sun.y < 800) {
      await page.mouse.click(sun.x, sun.y)
      report.starBy = 'sun'
    } else {
      await page.locator('.crumb').first().click()
      report.starBy = 'crumb'
    }
    await frames(page, 4)
    await settle(page)
    await frames(page, 12)
  })
  keep('toStar', toStar, clickAt)
  report.planetToStar = { zoom: zoomCurve(toStar, clickAt), planet: jumpAround(toStar, clickAt, 0) }
  }
  const starBody: Body = { starId, planetIndex: null, moonIndex: null }
  const starPath = async (label: string, reach: () => Promise<void>, how: 'sun' | 'crumb' | 'map' | 'dbl' | 'sunWheel', watchPlanet = planetBody): Promise<void> => {
    try {
      await reach()
      const log = await logDuring(page, [watchPlanet, starBody], async () => {
        await frames(page, 12)
        clickAt = await page.evaluate(() => performance.now())
        if (how === 'crumb') {
          const crumbs = page.locator('.crumb')
          await crumbs.nth((await crumbs.count()) - 2).click()
        } else {
          const sun = how === 'map' ? await hook(page, (h, b: Body) => h.camDrawn(b), starBody) : (await hook(page, (h) => h.camSuns())).find((x) => x.id === starId)
          if (sun === undefined || !(sun.x > 0 && sun.y > 0 && sun.x < 1280 && sun.y < 800)) throw new Error(`no ${how} star on screen ${JSON.stringify(await hook(page, (h) => h.camSuns()))}`)
          if (how === 'dbl') {
            await page.mouse.dblclick(sun.x, sun.y)
          } else {
            await page.mouse.click(sun.x, sun.y)
          }
          if (how === 'sunWheel') {
            await frames(page, 3)
            await page.mouse.wheel(0, 100)
          }
        }
        await frames(page, 4)
        await settle(page)
        await frames(page, 12)
      })
      keep(label, log, clickAt)
      report[label] = { zoom: zoomCurve(log, clickAt), layout: layoutJump(log, 0, 1), planet: jumpAround(log, clickAt, 0), sel: await hook(page, (h) => h.selectionState()) }
    } catch (e) {
      report[label] = { error: String(e) }
    }
  }
  const wheelDeep = async (): Promise<void> => {
    await systemView(page, starId)
    const at = await clickPlanet(page, starId, sys.rocky)
    await wheelRun(page, at, 1, 2, deepEnough, 90)
  }
  if (want('deepToSun')) await starPath('deepToSun', wheelDeep, 'sun')
  const frameGiant = async (): Promise<void> => {
    await systemView(page, starId)
    await clickPlanet(page, starId, sys.giant)
    await page.keyboard.press('Enter')
    await settle(page)
    await frames(page, 20)
  }
  if (want('dblSun')) await starPath('dblSun', framePlanet, 'dbl')
  if (want('sunWheel')) await starPath('sunWheel', framePlanet, 'sunWheel')
  if (want('giantToSun')) await starPath('giantToSun', frameGiant, 'sun', { starId, planetIndex: sys.giant, moonIndex: null })
  if (want('frameToCrumb')) await starPath('frameToCrumb', framePlanet, 'crumb')
  if (want('heldToSun')) await starPath('heldToSun', async () => {
    await systemView(page, starId)
    const at = await hook(page, (h, b: Body) => h.camDrawn(b), { starId, planetIndex: sys.rocky, moonIndex: null })
    await wheelRun(page, at, 1, 2, (z) => z > 3000, 90)
  }, 'sun')
  if (want('systemToStar')) await starPath('systemToStar', async () => {
    await systemView(page, starId)
    await clickPlanet(page, starId, sys.rocky)
  }, 'map')

  const outOnly = async (label: string, offPointer: boolean): Promise<void> => {
    try {
      await systemView(page, starId)
      const at = await clickPlanet(page, starId, sys.rocky)
      const sysZoom = (await hook(page, (h) => h.cameraState())).zoom
      const log = await logDuring(page, [{ starId, planetIndex: sys.rocky, moonIndex: null }], async () => {
        await wheelRun(page, offPointer ? { x: 300, y: 200 } : at, -1, 2, (z) => z < sysZoom / 400, 140)
      })
      const inLog = await logDuring(page, [{ starId, planetIndex: sys.rocky, moonIndex: null }], async () => {
        const back = await hook(page, (h, b: Body) => h.camDrawn(b), { starId, planetIndex: sys.rocky, moonIndex: null })
        await wheelRun(page, offPointer ? { x: 300, y: 200 } : { x: back.x, y: back.y }, 1, 2, (z) => z > sysZoom, 140)
      })
      report[label] = { wheelOut: drift(log), wheelBackIn: drift(inLog) }
    } catch (e) {
      report[label] = { error: String(e) }
    }
  }
  if (want('heldOut')) {
    try {
      await systemView(page, starId)
      const sysZoom = (await hook(page, (h) => h.cameraState())).zoom
      const rockyBody: Body = { starId, planetIndex: sys.rocky, moonIndex: null }
      const at = await hook(page, (h, b: Body) => h.camDrawn(b), rockyBody)
      const into = await logDuring(page, [rockyBody], async () => {
        await wheelRun(page, at, 1, 2, (z) => z > 4000, 90)
      })
      const back = await hook(page, (h, b: Body) => h.camDrawn(b), rockyBody)
      const out = await logDuring(page, [rockyBody], async () => {
        await wheelRun(page, back, -1, 2, (z) => z < sysZoom / 400, 140)
      })
      keep('heldIn', into, into[0]?.t ?? 0)
      keep('heldOutLog', out, out[0]?.t ?? 0)
      report.heldOut = { wheelIn: drift(into), wheelOut: drift(out), held: into.some((e) => e.subject !== null && e.sel?.planetIndex === null) }
    } catch (e) {
      report.heldOut = { error: String(e) }
    }
  }
  if (want('rockyTicks')) {
    try {
      await systemView(page, starId)
      const sysZoom = (await hook(page, (h) => h.cameraState())).zoom
      const rockyBody: Body = { starId, planetIndex: sys.rocky, moonIndex: null }
      const at = await clickPlanet(page, starId, sys.rocky)
      const into = await logDuring(page, [rockyBody], async () => {
        await wheelRun(page, at, 1, 0, deepEnough, 90)
      })
      const back = await hook(page, (h, b: Body) => h.camDrawn(b), rockyBody)
      const out = await logDuring(page, [rockyBody], async () => {
        await wheelRun(page, { x: 200, y: 600 }, -1, 0, (z) => z < sysZoom / 400, 140)
      })
      keep('ticksIn', into, into[0]?.t ?? 0)
      keep('ticksOut', out, out[0]?.t ?? 0)
      report.rockyTicks = { wheelIn: drift(into), wheelOut: drift(out), backAt: [round(back.x), round(back.y)] }
    } catch (e) {
      report.rockyTicks = { error: String(e) }
    }
  }
  if (want('rockyOutFirst')) await outOnly('rockyOutFirst', false)
  if (want('rockyOutPointerOff')) await outOnly('rockyOutPointerOff', true)
  report.errors = errors
} finally {
  await browser.close()
}
const text = JSON.stringify(report, null, 1)
if (outFile !== '') {
  writeFileSync(outFile, text)
  writeFileSync(outFile.replace(/\.json$/, '.raw.json'), JSON.stringify(raw))
}
console.log(text)
