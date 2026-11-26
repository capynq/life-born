import { writeFileSync } from 'node:fs'
import { frames } from './traceLib'
import { type Body, type Entry, bootProbe, clickPlanet, hook, logDuring, pickSystem, round, settle, systemView } from './camProbeLib'

/* The wheel during a camera flight (LB-126): each flight kind is started on the owner's path, the wheel turns at a share of the flight, with the pointer on the target or off it, and every drawn frame logs where the target is on screen, the zoom, the flight, the follow and the close scene.
   bun scripts/camFlightProbe.ts --url http://127.0.0.1:<port> [--years <yr/s>] [--only kind,kind] [--out <file.json>] */

const argv = process.argv
const flag = (name: string, fallback: string): string => {
  const at = argv.indexOf(`--${name}`)
  return at < 0 || at + 1 >= argv.length ? fallback : argv[at + 1]
}
const base = flag('url', '').replace(/\/$/, '')
const years = flag('years', '')
const outFile = flag('out', '')
const only = flag('only', '').split(',').filter((x) => x !== '')
const want = (name: string): boolean => only.length === 0 || only.includes(name)
const W = 1280
const H = 800
const TICKS = 3
const WATCH_FRAMES = 240
const OFF = { x: 200, y: 150 }

type Kind = 'mapStar' | 'sysPlanet' | 'pivotMoon' | 'moonBack' | 'planetToStar' | 'galaxy' | 'enter'
type Case = { kind: Kind; share: number; pointer: 'on' | 'off'; dir: 1 | -1 }
type Point = { x: number; y: number }

const report: Record<string, unknown> = { years: years === '' ? 'default' : Number(years) }
const raw: Record<string, unknown> = {}
const boot = await bootProbe(base, 7, years)
const { browser, page, errors } = boot
let sys = boot.sys
const dead: number[] = []

const targetOf = (e: Entry): Point | null => {
  const t = e.target ?? e.bodies[0]
  return t !== undefined && t !== null && Number.isFinite(t.x) ? { x: t.x, y: t.y } : null
}
const inView = (p: Point | null): boolean => p !== null && p.x >= 0 && p.y >= 0 && p.x <= W && p.y <= H

/* After the first tick: how long the target is off screen or not drawn, the largest per-frame move of its screen place, the last time it still moved more than 4 px in a frame, frames past Z0 with no close scene, and where it ends. */
function judge(log: Entry[], tickAt: number): Record<string, unknown> {
  const after = log.filter((e) => e.t >= tickAt)
  let offMs = 0
  let maxStep = 0
  let lateMs = 0
  let empty = 0
  for (let i = 1; i < after.length; i++) {
    const a = targetOf(after[i - 1])
    const b = targetOf(after[i])
    if (!inView(b)) offMs += after[i].t - after[i - 1].t
    if (after[i].zoom > 400 && after[i].scene === null && !inView(b)) empty++
    if (a !== null && b !== null) {
      const step = Math.hypot(b.x - a.x, b.y - a.y)
      maxStep = Math.max(maxStep, step)
      if (step > 4) lateMs = after[i].t - tickAt
    }
  }
  const end = after.length > 0 ? targetOf(after[after.length - 1]) : null
  const last = after[after.length - 1]
  return {
    offMs: round(offMs, 0),
    maxStep: round(maxStep, 1),
    lateMs: round(lateMs, 0),
    emptyFrames: empty,
    end: end === null ? null : [round(end.x, 0), round(end.y, 0)],
    endZoom: last === undefined ? null : round(last.zoom, 1),
    endFollow: last?.follow ?? null,
    endSel: last?.sel === null || last?.sel === undefined ? null : `${last.sel.planetIndex}:${last.sel.moonIndex}`,
  }
}


const moonOf = async (): Promise<{ x: number; y: number; moon: number } | null> => {
  const actors = await hook(page, (h) => h.closeActors())
  const m = actors.filter((a) => a.planet === sys.moonHost && a.moon !== null).sort((a, b) => b.r - a.r)[0]
  return m === undefined ? null : { x: m.x, y: m.y, moon: m.moon as number }
}
const framePlanet = async (): Promise<void> => {
  await systemView(page, sys.starId)
  await clickPlanet(page, sys.starId, sys.moonHost)
  await page.keyboard.press('Enter')
  await settle(page)
  await frames(page, 20)
}

/* Puts the camera where the flight starts and returns the body to watch and the action that starts the flight. */
async function setup(kind: Kind, moonBody: Body): Promise<{ watch: Body[]; go: () => Promise<void> }> {
  const starBody: Body = { starId: sys.starId, planetIndex: null, moonIndex: null }
  const planetBody: Body = { starId: sys.starId, planetIndex: sys.moonHost, moonIndex: null }
  if (kind === 'mapStar') {
    const sysZoom = (await (async () => {
      await systemView(page, sys.starId)
      return hook(page, (h) => h.cameraState())
    })()).zoom
    const zoom = sysZoom / 30
    await hook(page, (h, a: [number, number, number]) => h.camView(a[0], a[1], a[2], 0), [sys.starId, zoom, 120 / zoom])
    await frames(page, 10)
    return {
      watch: [starBody],
      go: async () => {
        const d = await hook(page, (h, b: Body) => h.camDrawn(b), starBody)
        await page.mouse.dblclick(d.x, d.y)
      },
    }
  }
  if (kind === 'sysPlanet' || kind === 'enter') {
    await systemView(page, sys.starId)
    const body: Body = { starId: sys.starId, planetIndex: sys.rocky, moonIndex: null }
    return {
      watch: [body],
      go: async () => {
        if (kind === 'enter') {
          await clickPlanet(page, sys.starId, sys.rocky)
          await page.keyboard.press('Enter')
          return
        }
        const d = await hook(page, (h, b: Body) => h.camDrawn(b), body)
        await page.mouse.dblclick(d.x, d.y)
      },
    }
  }
  if (kind === 'pivotMoon' || kind === 'moonBack') {
    await framePlanet()
    if (kind === 'moonBack') {
      const m = await moonOf()
      if (m === null) throw new Error('no moon drawn')
      await page.mouse.click(m.x, m.y)
      await settle(page)
      await frames(page, 10)
    }
    const target = kind === 'pivotMoon' ? moonBody : planetBody
    return {
      watch: [target],
      go: async () => {
        const d = await hook(page, (h, b: Body) => h.camDrawn(b), target)
        await page.mouse.click(d.x, d.y)
      },
    }
  }
  if (kind === 'planetToStar') {
    await framePlanet()
    return {
      watch: [starBody],
      go: async () => {
        const sun = (await hook(page, (h) => h.camSuns())).find((s) => s.id === sys.starId)
        if (sun === undefined || !inView(sun)) {
          const crumbs = page.locator('.crumb')
          await crumbs.nth((await crumbs.count()) - 2).click()
          return
        }
        await page.mouse.click(sun.x, sun.y)
      },
    }
  }
  await systemView(page, sys.starId)
  const far = (await hook(page, (h) => h.cameraState())).zoom / 3000
  await hook(page, (h, a: [number, number]) => h.camView(a[0], a[1], 0, 0), [sys.starId, far])
  await frames(page, 150)
  const galaxy = (await hook(page, (h) => h.galaxies())).sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0))[0]
  if (galaxy === undefined) throw new Error('no galaxy')
  return {
    watch: [starBody],
    go: async () => {
      await hook(page, (h, uid: number) => h.camFlyGalaxy(uid), galaxy.id)
    },
  }
}

async function runCase(c: Case, moonBody: Body): Promise<Record<string, unknown>> {
  const { watch, go } = await setup(c.kind, moonBody)
  let tickAt = 0
  let reached = 0
  const log = await logDuring(page, watch, async () => {
    await frames(page, 6)
    await go()
    try {
      await page.waitForFunction(() => (window as unknown as { __lifeborn: { camFlight(): { busy: boolean } } }).__lifeborn.camFlight().busy, undefined, { timeout: 3000 })
    } catch {
      reached = -2
    }
    try {
      await page.waitForFunction((share) => {
        const f = (window as unknown as { __lifeborn: { camFlight(): { busy: boolean; planned: boolean; elapsedMs: number | null; spanMs: number } } }).__lifeborn.camFlight()
        return !f.busy || (f.planned && f.elapsedMs !== null && f.elapsedMs >= share * f.spanMs)
      }, c.share, { timeout: 8000 })
    } catch {
      reached = -1
    }
    const f = await hook(page, (h) => h.camFlight())
    reached = f.busy && f.elapsedMs !== null ? f.elapsedMs / Math.max(1, f.spanMs) : reached < 0 ? reached : 1
    tickAt = await page.evaluate(() => performance.now())
    for (let i = 0; i < (c.share < 0 ? 0 : TICKS); i++) {
      const now = await hook(page, (h) => h.camTarget())
      const at = c.pointer === 'off' || now === null ? OFF : now
      await page.mouse.move(Math.min(W - 1, Math.max(1, at.x)), Math.min(H - 1, Math.max(1, at.y)))
      await page.mouse.wheel(0, c.dir > 0 ? -100 : 100)
      await frames(page, 2)
    }
    await frames(page, WATCH_FRAMES)
  })
  const all = log
  raw[`${c.kind}-${c.share}-${c.pointer}-${c.dir}`] = all.map((e) => [round(e.t - tickAt, 1), round(e.zoom, 1), e.flight ?? (e.glide ? 'glide' : '-'), e.follow, e.scene, targetOf(e)?.x ?? null, targetOf(e)?.y ?? null])
  return { reachedShare: round(reached, 2), ...judge(all, tickAt) }
}

try {
  report.system = sys
  const moonFor = async (): Promise<Body> => {
    await framePlanet()
    const m = await moonOf()
    return { starId: sys.starId, planetIndex: sys.moonHost, moonIndex: m?.moon ?? 0 }
  }
  let moonBody = await moonFor()
  const picks: number[] = [sys.starId]
  if (want('toast')) {
    await systemView(page, sys.starId)
    const under = await page.evaluate(() => {
      const root = document.querySelector('.toasts')
      const node = document.createElement('div')
      node.className = 'toast'
      node.textContent = 'probe toast'
      node.style.cssText = 'position:fixed;left:540px;top:350px;width:200px;height:100px;display:block !important;pointer-events:auto'
      root?.append(node)
      const el = document.elementFromPoint(640, 400)
      return el === null ? null : el.className
    })
    const before = (await hook(page, (h) => h.cameraState())).zoom
    await page.mouse.move(640, 400)
    for (let i = 0; i < 3; i++) {
      await page.mouse.wheel(0, -100)
      await frames(page, 3)
    }
    await frames(page, 10)
    const after = (await hook(page, (h) => h.cameraState())).zoom
    await page.evaluate(() => document.querySelectorAll('.toast').forEach((n) => n.remove()))
    report.toast = { under, zoomBefore: round(before, 1), zoomAfter: round(after, 1) }
  }
  const kinds: Kind[] = ['mapStar', 'sysPlanet', 'enter', 'pivotMoon', 'moonBack', 'planetToStar', 'galaxy']
  for (const kind of kinds.filter(want)) {
    const cases: Case[] = []
    for (const share of [0.2, 0.5, 0.8]) {
      for (const pointer of ['on', 'off'] as const) cases.push({ kind, share, pointer, dir: 1 })
    }
    cases.push({ kind, share: 0.5, pointer: 'on', dir: -1 })
    cases.push({ kind, share: -1, pointer: 'on', dir: 1 })
    const rows: Record<string, unknown> = {}
    for (const c of cases) {
      const key = c.share < 0 ? 'no wheel' : `${c.dir > 0 ? 'in' : 'out'}@${c.share}/${c.pointer}`
      try {
        rows[key] = await runCase(c, moonBody)
      } catch (e) {
        try {
          dead.push(sys.starId)
          sys = await pickSystem(page, dead)
          picks.push(sys.starId)
          moonBody = await moonFor()
          rows[key] = { ...(await runCase(c, moonBody)), repicked: sys.starId }
        } catch (again) {
          rows[key] = { error: `${String(e).slice(0, 120)} / ${String(again).slice(0, 120)}` }
        }
      }
    }
    report[kind] = rows
  }
  report.picks = picks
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
