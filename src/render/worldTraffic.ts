import { hash32 } from '../sim/rng'
import type { Framebuffer } from './framebuffer'
import { PALETTE_RGB } from './palette'
import { projectGlobeDir, type Dir3, type GlobeOverlay } from './worldGlobe'
import { ERA_INK, WORLD_MARK } from './worldInk'
import type { Projected } from './worldMarks'
import type { WorldView } from './worldPaint'
import { NO_TRAFFIC, type TrafficPlan } from './worldTrafficPlan'
import { TrafficWay, type LiveLink } from './way/trafficWay'
import { AIR_ALT, AIR_NIGHT_GLOW, AIR_TRAIL, INSET_PX, LADDER, MAX_MARKS, MAX_STEP_S, MIN_GAP_PX, NIGHT_GLOW, QUIET_MAX, TRAFFIC_R } from './worldTraffic.constants'

/* The traffic of the watched home world drawn over its globe each frame (LB-133 step 4), after the globe's sprite is blitted, so the cached sprite is never repainted for it. Motion is one carried angle: each frame adds the flow clock's step (still while the game is paused) over the globe's radius, so a mark moves a fixed number of pixels a second at the surface whatever the zoom, and a mark's place along its link is that angle over the link's own arc plus a phase of its seed and its rung on the ladder: the same (world, link, mark) at the same angle is always in the same place, and a globe that turns or zooms carries every mark with it. Marks ride the straight line the Cities view draws between two towns, bright and outlined over the quiet road, stand clear of the towns and never paint over a town, a crown, a ruin or a war's marks; on the night side they are moving lights. From one plan to the next they keep their ways (way/trafficWay.ts). The Countries view has the same marks, fewer to a link, with no road drawn under them, and no flights. */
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

/* The step of the ladder a way draws: the lowest that holds every mark still seen on it. */
function marksOf({ want, there }: LiveLink): number {
  return LADDER.find((n) => n >= want && !there.some((v, k) => k >= n && v > 0)) ?? LADDER[LADDER.length - 1]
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
  private readonly way = new TrafficWay()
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
    this.cost.marks = 0
    if (view === 'natural' || s.R < TRAFFIC_R) {
      return
    }
    const { way } = this
    way.follow(this.plan, this.angle)
    if (way.roads.length + way.air.length === 0) {
      return
    }
    const t0 = performance.now()
    this.marks = 0
    const quiet = view !== 'cities'
    const kept = this.place(s, way.roads, quiet)
    for (let i = 0; i < way.roads.length; i++) {
      if (this.shown[i] > 0) {
        this.link(fb, ox, oy, way.roads[i], i, kept)
      }
    }
    if (!quiet) {
      for (const live of way.air) {
        this.flight(fb, s, ox, oy, live)
      }
    }
    const ms = performance.now() - t0
    this.cost.draws++
    this.cost.ms += ms
    this.cost.max = Math.max(this.cost.max, ms)
    this.cost.marks = this.marks
  }

  /* Every link's two ends on screen and the marks it shows there (none when an end faces away or it is too short; fewer where its marks would crowd), and the share of marks kept so the globe stays within MAX_MARKS: each mark has its own keyed draw, so a mark kept at a smaller share is kept at every larger one. */
  private place(s: Shade, links: readonly LiveLink[], quiet: boolean): number {
    if (this.shown.length < links.length) {
      this.shown = new Uint8Array(links.length)
      this.ends = new Float32Array(links.length * 6)
    }
    let sum = 0
    for (let i = 0; i < links.length; i++) {
      const l = links[i].link
      this.shown[i] = 0
      const most = marksOf(links[i])
      const marks = quiet ? Math.min(QUIET_MAX, most) : most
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

  private link(fb: Framebuffer, ox: number, oy: number, { link: l, base, rate, there }: LiveLink, i: number, kept: number): void {
    const e = this.ends
    const o = i * 6
    const ax = e[o]
    const ay = e[o + 1]
    const dx = e[o + 2] - ax
    const dy = e[o + 3] - ay
    const L = Math.hypot(dx, dy)
    const run = L - 2 * INSET_PX
    const n = this.shown[i]
    const come = l.seed * UNIT + base + this.angle * rate
    const wide = Math.abs(dx) >= Math.abs(dy)
    for (let k = 0; k < n; k++) {
      if (there[k] <= 0 || (kept < 1 && hash32(l.seed, k) * UNIT >= kept)) {
        continue
      }
      const p = frac(come + rungOffset(k, n))
      const back = (k & 1) === 1
      const t = back ? 1 - p : p
      const sx = dx < 0 === back ? 1 : -1
      const sy = dy < 0 === back ? 1 : -1
      const f = (INSET_PX + t * run) / L
      const night = e[o + 4] + (e[o + 5] - e[o + 4]) * f <= 0
      const x = Math.round(ox + ax + dx * f)
      const y = Math.round(oy + ay + dy * f)
      const ink = night ? (l.lane ? WORLD_MARK.trafficAir : WORLD_MARK.trafficNight) : l.lane ? WORLD_MARK.trafficSea : WORLD_MARK.traffic
      this.craft(fb, x, y, wide ? sx : 0, wide ? 0 : sy, ink, l.lane ? WORLD_MARK.trafficWake : WORLD_MARK.trafficDust, night ? NIGHT_GLOW : 0, there[k])
    }
  }

  /* A cart or a boat heading (ux, uy): two bright pixels in a dark outline, with a short coloured trail of dust or wake behind, so it stands clear of the road and of a country's colour alike and shows which way it goes. One that is not all there (`part`) is a bare pair, then a speck of its trail. */
  private craft(fb: Framebuffer, x: number, y: number, ux: number, uy: number, bright: number, trail: number, light: number, part: number): void {
    const below = ux !== 0 ? 1 : 0
    const beside = 1 - below
    const last = Math.ceil(part * 4) - 1
    const ink = last > 0 ? bright : trail
    const glow = light * part
    if (last > 1) {
      this.put(fb, x + ux, y + uy, WORLD_MARK.trafficTail, 0, false)
    }
    for (let k = 0; k <= last; k++) {
      const px = x - ux * k
      const py = y - uy * k
      if (k < 2 && last > 1) {
        this.put(fb, px + beside, py + below, WORLD_MARK.trafficTail, 0, false)
        this.put(fb, px - beside, py - below, WORLD_MARK.trafficTail, 0, false)
      }
      this.put(fb, px, py, k < 2 ? ink : trail, k < 2 ? glow : 0, k === 0)
    }
  }

  /* An air route: marks along the great circle between two big towns, lifted a little in the middle, each a pale steel head and two pixels of dark trail. */
  private flight(fb: Framebuffer, s: Shade, ox: number, oy: number, live: LiveLink): void {
    const { link: l, there } = live
    const come = l.seed * UNIT + live.base + this.angle * live.rate
    const tail = 1.2 / Math.max(1, l.arc * s.R)
    const marks = marksOf(live)
    for (let k = 0; k < marks; k++) {
      const part = there[k]
      if (part <= 0) {
        continue
      }
      const p = frac(come + rungOffset(k, marks))
      const back = (k & 1) === 1
      const t = back ? 1 - p : p
      for (let j = Math.ceil(part * (AIR_TRAIL + 1)) - 1; j >= 0; j--) {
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
        this.put(fb, Math.round(ox + pm.x), Math.round(oy + pm.y), j === 0 ? WORLD_MARK.trafficAir : WORLD_MARK.trafficTail, night && j === 0 ? AIR_NIGHT_GLOW * part : 0, j === 0)
      }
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
