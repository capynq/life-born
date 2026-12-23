import { writeFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { Kind } from '../src/sim/bodies'
import { type Body, type Entry, bootProbe, clickPlanet, followedStar, hook, pickSystem, round, settle, systemView } from './camProbeLib'
import { frames } from './traceLib'

/* The wheel drift probe (LB-130): how far the wheel's target moves on screen across each notch, with time running at the default stop, at a fast stop and paused. The pointer is put once on the target and never moved; 12 notches in, then 12 out, 350 ms apart.
   The middle is the middle of what the low card leaves free; --no-card hides the card, to measure with nothing covered.
   bun scripts/wheelDriftProbe.ts --url http://127.0.0.1:<port> [--seed 2] [--only star,planet] [--clocks default,fast,paused] [--no-card] [--out f.json] */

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
const seed = Number(flag('seed', '2'))
const only = flag('only', '').split(',').filter((x) => x !== '')
const clocks = flag('clocks', 'default,fast,paused').split(',')
const outFile = flag('out', '')
const noCard = argv.includes('--no-card')
const NOTCHES = 12
const GAP_MS = 350
const NOTCH_DELTA = 240
const VIEW = { w: 1280, h: 800 }
const YEARS: Record<string, number> = { default: 2.8e6, fast: 180e6 }

type Pt = { x: number; y: number }
type CamEntry = Entry & { x: number; y: number }
type Setup = { body: Body | null; galaxy: number | null; at: Pt }
type Notch = { jump: number; gap: number; carry: number; zoom: number; on: boolean }
type Leg = { maxJump: number; worst: number; maxGap: number; maxCarry: number; offAt: number | null; end: number; zoomFrom: number; zoomTo: number; follow: string }

const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y)
const onScreen = (p: Pt): boolean => Number.isFinite(p.x) && p.x >= 0 && p.y >= 0 && p.x <= VIEW.w && p.y <= VIEW.h

/* Half the art view: the page sizes the art buffer to ceil(css / ART_SCALE). */
const HALF: Pt = { x: Math.ceil(VIEW.w / 3) / 2, y: Math.ceil(VIEW.h / 3) / 2 }
let period = 0
const wrap = (d: number): number => (period > 0 ? d - period * Math.round(d / period) : d)

/* Where the target was drawn on a logged frame: a body from the cam log, the world point first under the pointer for an empty selection. */
function targetOf(e: CamEntry, s: Setup, anchorWorld: Pt | null): Pt {
  if (s.body !== null) {
    return { x: e.bodies[0]?.x ?? Number.NaN, y: e.bodies[0]?.y ?? Number.NaN }
  }
  if (anchorWorld === null) return { x: Number.NaN, y: Number.NaN }
  return { x: (wrap(anchorWorld.x - e.x) * e.zoom + HALF.x) * 3, y: (wrap(anchorWorld.y - e.y) * e.zoom + HALF.y) * 3 }
}

async function galaxyAt(page: Page, uid: number): Promise<Pt> {
  const rows = await page.evaluate(() => (window as unknown as { __lifeborn: { galaxies(): { id?: number; uid?: number; x?: number; y?: number; screenX?: number; screenY?: number }[] } }).__lifeborn.galaxies())
  const g = rows.find((r) => (r.uid ?? r.id) === uid)
  return g === undefined ? { x: Number.NaN, y: Number.NaN } : { x: g.x ?? g.screenX ?? Number.NaN, y: g.y ?? g.screenY ?? Number.NaN }
}

async function leg(page: Page, s: Setup, dir: 1 | -1): Promise<{ leg: Leg; notches: Notch[] }> {
  await page.evaluate(() => {
    const w = window as unknown as { __wheelAt: number[]; __wheelHooked?: boolean }
    w.__wheelAt = []
    if (w.__wheelHooked !== true) {
      w.__wheelHooked = true
      window.addEventListener('wheel', () => w.__wheelAt.push(performance.now()), { capture: true })
    }
  })
  const watch = s.body === null ? [{ starId: -1, planetIndex: null, moonIndex: null }] : [s.body]
  await hook(page, (h, w: Body[]) => {
    h.camWatch(w)
    h.camLogStart(6000)
  }, watch)
  await frames(page, 1)
  const galaxy: Pt[] = []
  for (let k = 0; k < NOTCHES; k++) {
    if (s.galaxy !== null) galaxy.push(await galaxyAt(page, s.galaxy))
    await page.mouse.wheel(0, dir > 0 ? -NOTCH_DELTA : NOTCH_DELTA)
    if (s.galaxy !== null) {
      await frames(page, 2)
      galaxy.push(await galaxyAt(page, s.galaxy))
    }
    await page.waitForTimeout(GAP_MS)
  }
  await frames(page, 4)
  const log = (await hook(page, (h) => h.camLogTake())) as CamEntry[]
  const times = await page.evaluate(() => (window as unknown as { __wheelAt: number[] }).__wheelAt)
  const notches: Notch[] = []
  let anchorWorld: Pt | null = null
  if (s.body === null && s.galaxy === null && times.length > 0) {
    const e0 = [...log].reverse().find((e) => e.t < times[0]) ?? log[0]
    anchorWorld = { x: (s.at.x / 3 - HALF.x) / e0.zoom + e0.x, y: (s.at.y / 3 - HALF.y) / e0.zoom + e0.y }
  }
  let prevAfter: Pt | null = null
  let prevEntry: CamEntry | null = null
  let start: Pt | null = null
  let offAt: number | null = null
  let last: Pt = { x: Number.NaN, y: Number.NaN }
  for (let k = 0; k < times.length; k++) {
    let before: Pt
    let after: Pt
    const eb = [...log].reverse().find((e) => e.t < times[k])
    const ea = log.find((e) => e.t > times[k])
    if (eb === undefined || ea === undefined) continue
    let jump: number
    if (s.galaxy !== null) {
      before = galaxy[2 * k]
      after = galaxy[2 * k + 1]
      const f = ea.zoom / eb.zoom
      jump = dist(after, { x: s.at.x + (before.x - s.at.x) * f, y: s.at.y + (before.y - s.at.y) * f })
    } else {
      before = targetOf(eb, s, anchorWorld)
      after = targetOf(ea, s, anchorWorld)
      jump = dist(before, after)
    }
    start ??= before
    const on = onScreen(after)
    if (Number.isFinite(after.x) && !on && offAt === null) offAt = k + 1
    const carry = prevEntry === null ? 0 : Math.hypot(wrap(eb.x - prevEntry.x), wrap(eb.y - prevEntry.y)) * eb.zoom * 3
    notches.push({ jump: round(on && onScreen(before) ? jump : Number.NaN, 1), gap: round(prevAfter === null || !onScreen(before) ? 0 : dist(prevAfter, before), 1), carry: round(carry, 1), zoom: round(ea.zoom, 2), on })
    prevAfter = after
    prevEntry = ea
    last = after
  }
  const finite = notches.filter((n) => Number.isFinite(n.jump))
  const worst = finite.reduce((w, n, i) => (n.jump > (finite[w]?.jump ?? -1) ? i : w), 0)
  const tail = log[log.length - 1]
  return {
    notches,
    leg: {
      maxJump: round(Math.max(0, ...finite.map((n) => n.jump)), 1),
      worst: notches.indexOf(finite[worst]) + 1,
      maxGap: round(Math.max(0, ...notches.map((n) => n.gap)), 1),
      maxCarry: round(Math.max(0, ...notches.map((n) => n.carry)), 1),
      offAt,
      end: start === null ? Number.NaN : round(dist(start, last), 1),
      zoomFrom: round(log[0]?.zoom ?? Number.NaN, 2),
      zoomTo: round(tail?.zoom ?? Number.NaN, 2),
      follow: tail?.follow ?? '-',
    },
  }
}

async function setClock(page: Page, clock: string): Promise<void> {
  const paused = async (): Promise<boolean> => (await page.evaluate(() => document.querySelector('[data-action="pause"]')?.getAttribute('aria-label'))) !== 'Pause'
  if (clock === 'paused') {
    if (!(await paused())) await page.keyboard.press('Space')
    return
  }
  if (await paused()) await page.keyboard.press('Space')
  await hook(page, (h, y: number) => h.setYears(y), YEARS[clock])
}

const report: Record<string, unknown> = { seed }
const booted = await bootProbe(base, seed, '')
const { browser, page, errors } = booted
await page.setViewportSize({ width: VIEW.w, height: VIEW.h })
if (noCard) {
  await page.addStyleTag({ content: '.card { display: none !important; }' })
}
const holeId = async (): Promise<number | null> => {
  const bodies = await hook(page, (h) => h.bodies())
  return bodies.find((b) => b.kind === Kind.BlackHole)?.id ?? null
}
if ((await holeId()) === null) {
  await hook(page, (h) => h.setSpeed(16))
  await page.waitForFunction((k) => (window as unknown as { __lifeborn: { bodies(): { kind: number }[] } }).__lifeborn.bodies().some((b) => b.kind === k), Kind.BlackHole, { timeout: 120_000 }).catch(() => undefined)
  await hook(page, (h) => h.setSpeed(1))
}
const sys = (await holeId()) === null ? booted.sys : await pickSystem(page)
const sid = sys.starId
const quiet = (await hook(page, (h, id: number) => h.camSystem(id), sid)).find((p) => p.present && p.moons === 0)?.index ?? sys.rocky
period = (await page.evaluate(() => (window as unknown as { __lifeborn: { frame(): { period?: number } | null } }).__lifeborn.frame()?.period)) ?? 0
report.system = { ...sys, quiet }
const want = (name: string): boolean => only.length === 0 || only.includes(name)
const star = (id: number): Body => ({ starId: id, planetIndex: null, moonIndex: null })
const drawnAt = async (b: Body): Promise<Pt> => {
  const d = await hook(page, (h, x: Body) => h.camDrawn(x), b)
  return { x: d.x, y: d.y }
}

const SETUPS: Record<string, () => Promise<Setup>> = {
  star: async () => {
    await hook(page, (h, id: number) => h.camView(id, 1, -40, -25), sid)
    await page.evaluate((id) => (window as unknown as { __lifeborn: { selectBody(i: number, f: boolean): boolean } }).__lifeborn.selectBody(id, false), sid)
    await frames(page, 6)
    return { body: star(sid), galaxy: null, at: await drawnAt(star(sid)) }
  },
  followedStar: async () => {
    await hook(page, (h, id: number) => h.camView(id, 1, -40, -25), sid)
    await page.evaluate((id) => (window as unknown as { __lifeborn: { selectBody(i: number, f: boolean): boolean } }).__lifeborn.selectBody(id, true), sid)
    await settle(page)
    await followedStar(page, sid).catch(() => undefined)
    return { body: star(sid), galaxy: null, at: await drawnAt(star(sid)) }
  },
  planet: async () => {
    await systemView(page, sid)
    const at = await clickPlanet(page, sid, quiet)
    return { body: { starId: sid, planetIndex: quiet, moonIndex: null }, galaxy: null, at }
  },
  moon: async () => {
    await systemView(page, sid)
    await clickPlanet(page, sid, sys.moonHost)
    await page.keyboard.press('Enter')
    await settle(page)
    await frames(page, 20)
    const actors = await hook(page, (h) => h.closeActors())
    const m = actors.filter((a) => a.planet === sys.moonHost && a.moon !== null).sort((a, b) => b.r - a.r)[0]
    if (m === undefined) throw new Error('no moon drawn')
    await page.mouse.click(m.x, m.y)
    await settle(page)
    await frames(page, 10)
    const body: Body = { starId: sid, planetIndex: sys.moonHost, moonIndex: m.moon }
    return { body, galaxy: null, at: await drawnAt(body) }
  },
  hole: async () => {
    const id = await holeId()
    if (id === null) throw new Error('no hole')
    await hook(page, (h, i: number) => h.camView(i, 1, -40, -25), id)
    await page.evaluate((i) => (window as unknown as { __lifeborn: { selectBody(i: number, f: boolean): boolean } }).__lifeborn.selectBody(i, false), id)
    await frames(page, 6)
    return { body: star(id), galaxy: null, at: await drawnAt(star(id)) }
  },
  galaxy: async () => {
    const rows = await page.evaluate(() => (window as unknown as { __lifeborn: { galaxies(): { id?: number; uid?: number; stars?: number }[] } }).__lifeborn.galaxies())
    const g = [...rows].sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0))[0]
    const uid = g.uid ?? g.id ?? -1
    await hook(page, (h, u: number) => h.camFlyGalaxy(u), uid)
    await settle(page)
    await frames(page, 40)
    const c = await galaxyAt(page, uid)
    return { body: null, galaxy: uid, at: { x: Math.min(VIEW.w - 40, c.x + 90), y: Math.min(VIEW.h - 40, c.y + 50) } }
  },
  none: async () => {
    await hook(page, (h, id: number) => h.camView(id, 1, 0, 0), sid)
    /* The card closes with the selection: the view's centre eases back before the anchor is read. */
    await page.waitForTimeout(500)
    await frames(page, 6)
    return { body: null, galaxy: null, at: { x: 500, y: 300 } }
  },
}

const table: string[] = ['case\tclock\tleg\tmaxJump\tworst\tmaxGap\tmaxCarry\toffAt\tend\tzoom\tfollow']
for (const clock of clocks) {
  for (const name of Object.keys(SETUPS)) {
    if (!want(name)) continue
    const key = `${name}/${clock}`
    try {
      await setClock(page, 'default')
      const s = await SETUPS[name]()
      /* With --no-card the cover planned for the hidden card lapses first: the centre stands still when the notches start. */
      await page.waitForTimeout(900)
      await setClock(page, clock)
      await frames(page, 2)
      if (s.body !== null) {
        const now = await drawnAt(s.body)
        if (Number.isFinite(now.x)) s.at = now
      } else if (s.galaxy !== null) {
        const c = await galaxyAt(page, s.galaxy)
        s.at = { x: Math.min(VIEW.w - 40, c.x + 90), y: Math.min(VIEW.h - 40, c.y + 50) }
      }
      await page.mouse.move(s.at.x, s.at.y)
      const into = await leg(page, s, 1)
      const out = await leg(page, s, -1)
      report[key] = { at: { x: round(s.at.x, 1), y: round(s.at.y, 1) }, in: into, out }
      for (const [label, l] of [['in', into.leg], ['out', out.leg]] as const) {
        table.push(`${name}\t${clock}\t${label}\t${l.maxJump}\t${l.worst}\t${l.maxGap}\t${l.maxCarry}\t${l.offAt ?? '-'}\t${l.end}\t${l.zoomFrom}->${l.zoomTo}\t${l.follow}`)
      }
    } catch (e) {
      report[key] = { error: String(e) }
      table.push(`${name}\t${clock}\terror\t${String(e).slice(0, 80)}`)
    }
  }
}
await setClock(page, 'default')
report.errors = errors
console.log(table.join('\n'))
if (outFile !== '') writeFileSync(outFile, JSON.stringify(report, null, 1))
await browser.close()
process.exit(0)
