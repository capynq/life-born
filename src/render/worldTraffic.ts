import { hash32 } from '../sim/rng'
import type { Framebuffer } from './framebuffer'
import { PALETTE_RGB } from './palette'
import { projectGlobeDir, type Dir3, type GlobeOverlay } from './worldGlobe'
import { ERA_INK, WORLD_MARK } from './worldInk'
import type { Projected } from './worldMarks'
import type { WorldView } from './worldPaint'
import { NO_TRAFFIC, type TrafficLink, type TrafficPlan } from './worldTrafficPlan'
import { AIR_ALT, AIR_NIGHT_GLOW, AIR_SPEED_PX, AIR_TRAIL, ERA_SPEED_PX, INSET_PX, LANE_SPEED, MAX_MARKS, MAX_STEP_S, MIN_GAP_PX, NIGHT_GLOW, ORBIT_ALT, ORBIT_FADE_T, ORBIT_SPEED_PX, ORBIT_SWEEP, QUIET_MAX, TRAFFIC_R } from './worldTraffic.constants'

/* The traffic of the watched home world drawn over its globe each frame (LB-133 step 4), after the globe's sprite is blitted, so the cached sprite is never repainted for it. Motion is one carried angle: each frame adds the flow clock's step (still while the game is paused) over the globe's radius, so a mark moves a fixed number of pixels a second at the surface whatever the zoom, and a mark's place along its link is that angle over the link's own arc plus a phase of its seed and its rung on the ladder: the same (world, link, mark) at the same angle is always in the same place, and a globe that turns or zooms carries every mark with it. Marks ride the straight line the Cities view draws between two towns, bright and outlined over the quiet road, stand clear of the towns and never paint over a town, a crown, a ruin or a war's marks; on the night side they are moving lights. The Countries view has the same marks, fewer to a link, with no road drawn under them, and no flights or stream to orbit. */
export interface TrafficCost {
  draws: number
  ms: number
  max: number
  marks: number
}

type Shade = Parameters<GlobeOverlay['draw']>[1]

const UNIT = 1 / 4294967296
const KEEP = new Uint8Array(256)
for (const ink of [WORLD_MARK.outline, WORLD_MARK.crown, WORLD_MARK.crownDark, WORLD_MARK.front, WORLD_MARK.frontHot, WORLD_MARK.battle, WORLD_MARK.battleHot, WORLD_MARK.ruin, WORLD_MARK.town, WORLD_MARK.night, WORLD_MARK.nightLate, ...ERA_INK]) {
  KEEP[ink] = 1
}
const pa: Projected = { x: 0, y: 0, front: false, lit: 0 }
const pb: Projected = { x: 0, y: 0, front: false, lit: 0 }
const pm: Projected = { x: 0, y: 0, front: false, lit: 0 }
const dm: Dir3 = { x: 0, y: 0, z: 0 }

/* The k-th mark of a ladder of n (a power of two) sits at this share of the link: each step of the ladder keeps the marks of the one below and adds marks between them. */
export function rungOffset(k: number, n: number): number {
  let r = 0
  for (let bit = 1, m = n >> 1; m > 0; bit <<= 1, m >>= 1) {
    r = (r << 1) | (k & bit ? 1 : 0)
  }
  return n > 1 ? r / n : 0
}

function frac(v: number): number {
  return v - Math.floor(v)
}

export class WorldTraffic implements GlobeOverlay {
  plan: TrafficPlan = NO_TRAFFIC
  readonly cost: TrafficCost = { draws: 0, ms: 0, max: 0, marks: 0 }
  /* The carried angle (radians a pixel-a-second of speed) and the flow clock at the last draw. */
  angle = 0
  private last = Number.NaN
  private marks = 0
  private shown = new Uint8Array(0)
  private ends = new Float32Array(0)

  constructor(private readonly clock: () => number) {}

  /* The flow clock's step since the last draw, over the radius: a stall, a load or a clock that went back moves nothing. */
  advance(R: number): void {
    const flow = this.clock()
    const d = flow - this.last
    if (d > 0 && d <= MAX_STEP_S && R >= 1) {
      this.angle += d / R
    }
    this.last = flow
  }

  draw(fb: Framebuffer, s: Shade, ox: number, oy: number, view: WorldView): void {
    this.advance(s.R)
    const plan = this.plan
    if (view === 'natural' || plan.total === 0 || s.R < TRAFFIC_R) {
      this.cost.marks = 0
      return
    }
    const t0 = performance.now()
    this.marks = 0
    const quiet = view !== 'cities'
    const speed = ERA_SPEED_PX[plan.era]
    const kept = this.place(s, quiet)
    for (let i = 0; i < plan.links.length; i++) {
      if (this.shown[i] > 0) {
        this.link(fb, ox, oy, plan.links[i], i, speed, kept)
      }
    }
    if (!quiet) {
      for (const l of plan.air) {
        this.flight(fb, s, ox, oy, l)
      }
      this.orbit(fb, s, ox, oy)
    }
    const ms = performance.now() - t0
    this.cost.draws++
    this.cost.ms += ms
    this.cost.max = Math.max(this.cost.max, ms)
    this.cost.marks = this.marks
  }

  /* Every link's two ends on screen and the marks it shows there (none when an end faces away or it is too short; fewer where its marks would crowd), and the share of marks kept so the globe stays within MAX_MARKS: each mark has its own keyed draw, so a mark kept at a smaller share is kept at every larger one. */
  private place(s: Shade, quiet: boolean): number {
    const links = this.plan.links
    if (this.shown.length < links.length) {
      this.shown = new Uint8Array(links.length)
      this.ends = new Float32Array(links.length * 6)
    }
    let sum = 0
    for (let i = 0; i < links.length; i++) {
      const l = links[i]
      this.shown[i] = 0
      const marks = quiet ? Math.min(QUIET_MAX, l.marks) : l.marks
      if (marks === 0 || !projectGlobeDir(s, l.da, 0, 0, pa).front || !projectGlobeDir(s, l.db, 0, 0, pb).front) {
        continue
      }
      const run = Math.hypot(pb.x - pa.x, pb.y - pa.y) - 2 * INSET_PX
      if (run < 1) {
        continue
      }
      let n = marks
      while (n > 1 && run / n < MIN_GAP_PX) {
        n >>= 1
      }
      this.shown[i] = n
      const o = i * 6
      this.ends[o] = pa.x
      this.ends[o + 1] = pa.y
      this.ends[o + 2] = pb.x
      this.ends[o + 3] = pb.y
      this.ends[o + 4] = pa.lit
      this.ends[o + 5] = pb.lit
      sum += n
    }
    return sum <= MAX_MARKS ? 1 : MAX_MARKS / sum
  }

  private link(fb: Framebuffer, ox: number, oy: number, l: TrafficLink, i: number, speed: number, kept: number): void {
    const e = this.ends
    const o = i * 6
    const ax = e[o]
    const ay = e[o + 1]
    const dx = e[o + 2] - ax
    const dy = e[o + 3] - ay
    const L = Math.hypot(dx, dy)
    const run = L - 2 * INSET_PX
    const n = this.shown[i]
    const base = l.seed * UNIT + (this.angle * speed * (l.lane ? LANE_SPEED : 1)) / l.arc
    const wide = Math.abs(dx) >= Math.abs(dy)
    for (let k = 0; k < n; k++) {
      if (kept < 1 && hash32(l.seed, k) * UNIT >= kept) {
        continue
      }
      const p = frac(base + rungOffset(k, n))
      const back = (k & 1) === 1
      const t = back ? 1 - p : p
      const sx = dx < 0 === back ? 1 : -1
      const sy = dy < 0 === back ? 1 : -1
      const f = (INSET_PX + t * run) / L
      const night = e[o + 4] + (e[o + 5] - e[o + 4]) * f <= 0
      const x = Math.round(ox + ax + dx * f)
      const y = Math.round(oy + ay + dy * f)
      const ink = night ? (l.lane ? WORLD_MARK.trafficAir : WORLD_MARK.trafficNight) : l.lane ? WORLD_MARK.trafficSea : WORLD_MARK.traffic
      this.craft(fb, x, y, wide ? sx : 0, wide ? 0 : sy, ink, l.lane ? WORLD_MARK.trafficWake : WORLD_MARK.trafficDust, night ? NIGHT_GLOW : 0)
    }
  }

  /* A cart or a boat heading (ux, uy): two bright pixels in a dark outline, with a short coloured trail of dust or wake behind, so it stands clear of the road and of a country's colour alike and shows which way it goes. */
  private craft(fb: Framebuffer, x: number, y: number, ux: number, uy: number, ink: number, trail: number, glow: number): void {
    const below = ux !== 0 ? 1 : 0
    const beside = 1 - below
    this.put(fb, x + ux, y + uy, WORLD_MARK.trafficTail, 0, false)
    for (let k = 0; k <= 3; k++) {
      const px = x - ux * k
      const py = y - uy * k
      if (k < 2) {
        this.put(fb, px + beside, py + below, WORLD_MARK.trafficTail, 0, false)
        this.put(fb, px - beside, py - below, WORLD_MARK.trafficTail, 0, false)
      }
      this.put(fb, px, py, k < 2 ? ink : trail, k < 2 ? glow : 0, k === 0)
    }
  }

  /* An air route: marks along the great circle between two big towns, lifted a little in the middle, each a pale steel head and two pixels of dark trail. */
  private flight(fb: Framebuffer, s: Shade, ox: number, oy: number, l: TrafficLink): void {
    const base = l.seed * UNIT + (this.angle * AIR_SPEED_PX) / l.arc
    const tail = 1.2 / Math.max(1, l.arc * s.R)
    for (let k = 0; k < l.marks; k++) {
      const p = frac(base + rungOffset(k, l.marks))
      const back = (k & 1) === 1
      const t = back ? 1 - p : p
      for (let j = AIR_TRAIL; j >= 0; j--) {
        const u = Math.min(1, Math.max(0, t + (back ? tail : -tail) * j))
        const sinArc = Math.sin(l.arc)
        const wa = Math.sin((1 - u) * l.arc) / sinArc
        const wb = Math.sin(u * l.arc) / sinArc
        dm.x = l.da.x * wa + l.db.x * wb
        dm.y = l.da.y * wa + l.db.y * wb
        dm.z = l.da.z * wa + l.db.z * wb
        if (!projectGlobeDir(s, dm, AIR_ALT * Math.sin(Math.PI * u) * Math.min(1, l.arc), 0, pm).front) {
          continue
        }
        const night = pm.lit <= 0
        this.put(fb, Math.round(ox + pm.x), Math.round(oy + pm.y), j === 0 ? WORLD_MARK.trafficAir : WORLD_MARK.trafficTail, night && j === 0 ? AIR_NIGHT_GLOW : 0, j === 0)
      }
    }
  }

  /* The stream to orbit: marks rise eastward from the capital and fade out high above it, each a steel head over a pale pixel of trail. */
  private orbit(fb: Framebuffer, s: Shade, ox: number, oy: number): void {
    const o = this.plan.orbit
    if (o === null) {
      return
    }
    const d = o.dir
    const len = Math.hypot(ORBIT_SWEEP * Math.hypot(d.x, d.z), ORBIT_ALT)
    const base = o.seed * UNIT + (this.angle * ORBIT_SPEED_PX) / len
    const step = 1.2 / Math.max(1, len * s.R)
    for (let k = 0; k < o.marks * 2; k++) {
      const j = k & 1
      const t = frac(base + rungOffset(k >> 1, o.marks) + hash32(o.seed, k >> 1) * UNIT * 0.1) - j * step
      if (t > ORBIT_FADE_T || t < 0) {
        continue
      }
      const a = ORBIT_SWEEP * t
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      dm.x = d.x * ca - d.z * sa
      dm.y = d.y
      dm.z = d.x * sa + d.z * ca
      if (!projectGlobeDir(s, dm, ORBIT_ALT * Math.pow(t, 1.5), 0, pm).front) {
        continue
      }
      this.put(fb, Math.round(ox + pm.x), Math.round(oy + pm.y), j === 0 ? WORLD_MARK.trafficAir : WORLD_MARK.traffic, j === 0 && pm.lit <= 0 ? AIR_NIGHT_GLOW : 0, j === 0)
    }
  }

  private put(fb: Framebuffer, x: number, y: number, ink: number, glow: number, head = true): void {
    if (x < 0 || y < 0 || x >= fb.width || y >= fb.height) {
      return
    }
    const k = y * fb.width + x
    if (KEEP[fb.pixels[k]] === 1) {
      return
    }
    fb.pixels[k] = ink
    this.marks += head ? 1 : 0
    if (glow > 0) {
      const e = k * 3
      fb.emissive[e] += (PALETTE_RGB[ink * 3] / 255) * glow
      fb.emissive[e + 1] += (PALETTE_RGB[ink * 3 + 1] / 255) * glow
      fb.emissive[e + 2] += (PALETTE_RGB[ink * 3 + 2] / 255) * glow
    }
  }
}
