import { Framebuffer } from '/Users/capynq/github/life-born/src/render/framebuffer'
import { Bloom } from '/Users/capynq/github/life-born/src/render/bloom'
import { composeRGBA } from '/Users/capynq/github/life-born/src/render/compose'
import { C, RAMP } from '/Users/capynq/github/life-born/src/render/palette'
import { starTone, twinkleWave } from '/Users/capynq/github/life-born/src/render/stars'
import { SceneRenderer } from '/Users/capynq/github/life-born/src/render/scene'
import { Camera } from '/Users/capynq/github/life-born/src/render/camera'
import { Starfield } from '/Users/capynq/github/life-born/src/render/background'
import { CloseStar } from '/Users/capynq/github/life-born/src/render/closeStar'
import { starSurfaceLook } from '/Users/capynq/github/life-born/src/render/closeStarLook'
import { drawDarkSphere, drawTransits, drawVeil, isDarkSphere, swarmSurface } from '/Users/capynq/github/life-born/src/render/swarmDisc'
import { edgeInk, fillInk, washInk } from '/Users/capynq/github/life-born/src/render/civInk'
import { emptyScene, growStamps, type CivScene } from '/Users/capynq/github/life-born/src/render/territoryScene'
import { bodyRadiusPx } from '/Users/capynq/github/life-born/src/render/closeup'
import { Kind } from '/Users/capynq/github/life-born/src/sim/bodies'
import { drawnOrbitRadius, systemOfStar } from '/Users/capynq/github/life-born/src/systems'
import { fillCircle } from '/Users/capynq/github/life-born/src/render/raster'
import { drawSwarm, type Kind as LookKind } from './swarm'

export type Which = 'today' | 'none' | LookKind
export interface People { mass: number; hue: number; sys: number; home: number }
export const SUN: People = { mass: 14, hue: 5, sys: 848, home: 2 }
export const DWARF: People = { mass: 3, hue: 2, sys: 575, home: 2 }
export interface Panel { rgba: Uint8Array; w: number; h: number; labels?: { text: string; x: number; y: number }[] }
const SEED = 5

function finish(fb: Framebuffer, k: number): Panel {
  const b = new Bloom(4)
  b.process(fb)
  return { rgba: composeRGBA(fb, b, k), w: fb.width * k, h: fb.height * k }
}
const steadyTime = (id: number): number => { for (let t = 3; t < 60; t += 0.1) if (twinkleWave(id, t) < 0.3) return t; return 3 }

/* How the new looks are sized: inside the innermost orbit, so no world can pass behind or in front of them. */
export function cageRadius(p: People, zoom: number): number {
  const spec = systemOfStar(SEED, p.sys, p.mass as never)
  const inner = Math.min(...spec.planets.map((q) => drawnOrbitRadius(q.x * (1 - q.e)))) * zoom
  return Math.max(11, Math.min(26, inner - 7))
}

export interface SysOpts { which: Which; swarm: number; p: People; w: number; h: number; k: number; zoom: number; derelict?: boolean; spin?: number; craft?: boolean; ring?: boolean; labels?: boolean; time?: number; radius?: number }
export function systemPanel(o: SysOpts): Panel {
  const { p } = o
  const id = p.sys
  const view = { count: 1, kind: new Uint8Array([Kind.Star]), x: new Float64Array([0]), y: new Float64Array([0]), radius: new Float64Array([0.4]), mass: new Float64Array([p.mass]), id: new Float64Array([id]), flags: new Uint8Array([0]), sysId: new Float64Array([p.sys]) }
  const scene = new SceneRenderer(o.w, o.h, SEED)
  scene.cloudLevel = 'off'
  const cam = new Camera()
  cam.setView(o.w, o.h)
  cam.zoom = o.zoom
  const civ: CivScene = emptyScene()
  const today = o.which === 'today'
  if (today) { civ.swarms = new Map([[id, { swarm: o.swarm, civ: o.derelict ? -1 : 4 }]]); civ.swarmHue = new Map([[4, p.hue]]) }
  if (o.ring) civ.homeRings = new Map([[id, [{ slot: p.home, ring: 1, hue: p.hue }]]])
  civ.swarmSpin = o.spin ?? 0
  if (o.craft) {
    civ.craft = new Map([[id, { sysId: p.sys, civ: 4, hue: p.hue, seat: p.home, hops: 2, busy: 7, habitats: 0, ring: 0, builders: 0, builderHue: p.hue, builderSeat: -1, swarm: o.swarm }]])
    civ.craftAlpha = 1
    civ.craftYears = 3.3
    civ.craftPace = 5
  }
  scene.draw(view, cam, { epoch: 'cosmos', time: 100, realTime: steadyTime(id), systemTime: o.time ?? 40, showDarkMatter: false, labelStarId: id, focusStarId: id, civ })
  const fb = scene.fb
  const cx = o.w / 2, cy = o.h / 2
  if (!today && o.which !== 'none') {
    const R = o.radius ?? cageRadius(p, o.zoom)
    const core = 5
    const tone = starTone(p.mass)
    /* what the shell catches never reaches the sky round it */
    const cut = 1 - (o.derelict ? 0.5 : 0.9) * o.swarm
    for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy)
      if (d < 24) for (let c = 0; c < 3; c++) fb.emissive[(y * o.w + x) * 3 + c] *= cut
      if (d < R) fb.pixels[y * o.w + x] = C.void
    }
    const ink = RAMP.star[Math.round(tone * 6)]
    drawSwarm(fb, cx, cy, R, core, { kind: o.which, swarm: o.swarm, hue: o.derelict ? -1 : p.hue, seed: 7, spin: o.spin ?? 0.3, tone }, () => fillCircle(fb, cx, cy, core, ink))
  }
  const panel = finish(fb, o.k)
  if (o.labels) panel.labels = scene.systemLabels.map((l) => ({ text: l.text, x: l.x * o.k, y: l.y * o.k }))
  return panel
}

const star = new CloseStar()
export function closePanel(which: Which, swarm: number, p: People, size: number, k: number, spin = 0.3, derelict = false): Panel {
  const fb = new Framebuffer(size, size)
  fb.clear(C.void)
  const cam = new Camera()
  cam.setView(size, size)
  cam.zoom = 9000
  new Starfield(SEED).draw(fb, cam, 3)
  const cx = size / 2, cy = size / 2
  const look = starSurfaceLook({ id: p.sys, mass: p.mass, giant: false, omega: 3e-6 })
  if (which === 'today') {
    const r = Math.round(size * 0.42)
    const s = { swarm, seed: p.sys, spin }
    if (isDarkSphere(swarm)) drawDarkSphere(fb, cx, cy, r, s)
    else { star.draw(fb, cx, cy, r, swarmSurface(look, swarm), 0.6); drawVeil(fb, cx, cy, r, s); drawTransits(fb, cx, cy, r, s) }
  } else if (which !== 'none') {
    const R = size * 0.455, r = Math.round(R * 0.44)
    drawSwarm(fb, cx, cy, R, r, { kind: which, swarm, hue: derelict ? -1 : p.hue, seed: 7, spin, tone: starTone(p.mass) }, () => star.draw(fb, cx, cy, r, look, 0.6, 0.5 * (1 - 0.6 * swarm)))
  }
  return finish(fb, k)
}

export interface Dot { x: number; y: number; mass: number; swarm: number; hue: number; marked: boolean }
/* The galaxy view: stars on the map, some under their people's marker, by the game's own scene; the new looks set a small swarm in place of the star. */
export function galaxyPanel(which: Which, dots: Dot[], w: number, h: number, k: number): Panel {
  const zoom = 13
  const n = dots.length
  const view = { count: n, kind: new Uint8Array(n).fill(Kind.Star), x: new Float64Array(dots.map((d) => (d.x - w / 2) / zoom)), y: new Float64Array(dots.map((d) => (d.y - h / 2) / zoom)), radius: new Float64Array(n).fill(0.4), mass: new Float64Array(dots.map((d) => d.mass)), id: new Float64Array(dots.map((_, i) => 1201 + i)), flags: new Uint8Array(n), sysId: new Float64Array(dots.map((_, i) => 1201 + i)) }
  const scene = new SceneRenderer(w, h, SEED)
  scene.cloudLevel = 'off'
  const cam = new Camera()
  cam.setView(w, h)
  cam.zoom = zoom
  const civ = emptyScene()
  const marked = dots.map((d, i) => ({ d, i })).filter((m) => m.d.marked)
  const s = growStamps(civ.stamps, marked.length)
  marked.forEach(({ d, i }, q) => {
    s.x[q] = d.x; s.y[q] = d.y; s.r[q] = 22; s.group[q] = i; s.team[q] = i
    s.fill[q] = fillInk(d.hue); s.wash[q] = washInk(d.hue); s.edge[q] = edgeInk(d.hue); s.alpha[q] = 1; s.pattern[q] = 1
    if (which === 'today' || d.swarm === 0) civ.pips.push(d.x, d.y, fillInk(d.hue), 1, 1)
  })
  s.n = marked.length
  civ.stamps = s
  civ.density = 0.5
  if (which === 'today') civ.swarms = new Map(dots.map((d, i) => [1201 + i, { swarm: d.swarm, civ: i }] as const).filter(([, l]) => l.swarm > 0))
  scene.draw(view, cam, { epoch: 'cosmos', time: 100, realTime: 7.3, showDarkMatter: false, civ })
  const fb = scene.fb
  if (which !== 'today' && which !== 'none') for (const d of dots) if (d.swarm > 0) {
    const R = 7.6
    const tone = starTone(d.mass)
    for (let y = -20; y <= 20; y++) for (let x = -20; x <= 20; x++) {
      const X = d.x + x, Y = d.y + y
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue
      const r = Math.hypot(x + 0.5, y + 0.5)
      if (r < 20) for (let c = 0; c < 3; c++) fb.emissive[(Y * w + X) * 3 + c] *= 1 - 0.9 * d.swarm
      if (r < R + 1) fb.pixels[Y * w + X] = C.void
    }
    drawSwarm(fb, d.x, d.y, R, 2.6, { kind: which, swarm: d.swarm, hue: d.hue, seed: 7, spin: 0.3, tone }, () => fillCircle(fb, d.x, d.y, 2.6, RAMP.star[Math.round(tone * 6)]))
  }
  return finish(fb, k)
}
