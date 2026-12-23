import { type Browser, chromium, type Page } from 'playwright-core'
import { Kind } from '../src/sim/bodies'
import { frames, TIMEOUT } from './traceLib'

/* Shared by the camera probes (LB-122, LB-126): the hook types, waits, the logged wheel run and the boot that picks a system with a rocky planet, a giant and a moon. */

export type Body = { starId: number; planetIndex: number | null; moonIndex: number | null }
export type Drawn = { x: number; y: number; r: number | null; src: string; layer: number | null }
export type Entry = { t: number; zoom: number; maxZoom: number; sel: Body | null; subject: Body | null; flight: string | null; glide: boolean; scene: string | null; bodies: Drawn[]; follow: 'none' | 'star' | 'body'; target: { x: number; y: number } | null; jobStart: number | null; spanMs: number }
export type Planet = { index: number; composition: string; radiusEarth: number; moons: number; present: boolean }
export type Hooks = {
  frame(): { epoch: string } | null
  simTime(): number
  setSpeed(rate: number): number
  setYears(years: number): number
  bodies(): { id: number; kind: number }[]
  habitableReadings(): { id: number; pair: boolean }[]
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
  camSystem(starId: number): Planet[]
  camView(starId: number, zoom: number, dx: number, dy: number): boolean
  camFlyGalaxy(uid: number): boolean
  camTarget(): { x: number; y: number } | null
  camFlight(): { busy: boolean; arrive: string | null; elapsedMs: number | null; spanMs: number; planned: boolean; glide: boolean }
  galaxies(): { id: number; stars?: number; count?: number }[]
}
export type Win = Window & { __lifeborn: Hooks }

export const hook = <T>(page: Page, fn: (h: Hooks, arg: never) => T, arg?: unknown): Promise<T> =>
  page.evaluate(({ src, a }) => new Function('h', 'a', `return (${src})(h, a)`)((window as unknown as Win).__lifeborn, a) as T, { src: fn.toString(), a: arg as never })

export const settle = async (page: Page): Promise<void> => {
  await page.waitForFunction(() => !(window as unknown as Win).__lifeborn.camBusy(), undefined, { timeout: TIMEOUT })
  await frames(page, 2)
}
export const round = (v: number, d = 2): number => Math.round(v * 10 ** d) / 10 ** d

export async function logDuring(page: Page, watch: Body[], act: () => Promise<void>): Promise<Entry[]> {
  await hook(page, (h, w: Body[]) => {
    h.camWatch(w)
    h.camLogStart(6000)
  }, watch)
  await act()
  return hook(page, (h) => h.camLogTake())
}

export async function wheelRun(page: Page, at: { x: number; y: number }, dir: 1 | -1, gapFrames: number, stopZoom: (z: number) => boolean, maxTicks: number): Promise<number> {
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


/* The middle of what the low card leaves free, in css px: the card covers from its top down to the bottom bar. Serialised into the page. */
const offFreeCentre = (id: number): number => {
  const d = (window as unknown as Win).__lifeborn.camDrawn({ starId: id, planetIndex: null, moonIndex: null })
  const card = document.querySelector('.card')
  const bar = document.querySelector('.controls')
  const cover = card === null || bar === null || card.getClientRects().length === 0 ? 0 : Math.max(0, bar.getBoundingClientRect().top - card.getBoundingClientRect().top)
  return Math.hypot(d.x - innerWidth / 2, d.y - (Math.ceil(innerHeight / 3) * 3 - cover) / 2)
}

export async function followedStar(page: Page, starId: number): Promise<void> {
  await page.waitForFunction(`(${offFreeCentre.toString()})(${starId}) < 4`, undefined, { timeout: 8000 })
}

export async function systemView(page: Page, starId: number): Promise<void> {
  if (!(await hook(page, (h, id: number) => h.camReset(id), starId))) throw new Error('reset failed')
  await frames(page, 3)
  await settle(page)
  await followedStar(page, starId)
  await frames(page, 10)
}

export async function clickPlanet(page: Page, starId: number, index: number): Promise<{ x: number; y: number }> {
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

export interface ProbeSystem {
  starId: number
  rocky: number
  giant: number
  moonHost: number
}

export async function bootProbe(base: string, seed: number, years: string): Promise<{ browser: Browser; page: Page; errors: string[]; sys: ProbeSystem }> {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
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

  return { browser, page, errors, sys: await pickSystem(page) }
}

/* The first live star with a rocky planet, a giant and a planet with moons; a fast clock can end a star, so a probe may pick again. */
export async function pickSystem(page: Page, skip: readonly number[] = []): Promise<ProbeSystem> {
  /* A lone star: the view of a pair as a whole is on the middle of the two, not on a star (LB-137). */
  const pairs = new Set((await hook(page, (h) => h.habitableReadings())).filter((r) => r.pair).map((r) => r.id))
  const stars = (await hook(page, (h) => h.bodies())).filter((b) => b.kind === Kind.Star && !pairs.has(b.id) && !skip.includes(b.id))
  let pick: ProbeSystem | null = null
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
  return pick
}
