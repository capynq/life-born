import { GAME_SIM } from '../config'
import { enclosedFraction, frictionKick, frictionRate } from '../features/halos/model'
import { nearImage } from '../render/period'
import { wrapDelta } from '../sim/period'

/* Galaxy encounter forecasts, page side only: the centres fall together as softened point masses (the sim's own halo pair law, masses and radii read from the rows at run time) in the expanding periodic box, with an optional friction drag, and meet when closer than `meet` times the sum of their half-member radii and slow enough to stay. The constants come from the forecast backtest (refit.sh) against the tracker's real merges. */

export interface ForecastParams {
  /* how far ahead to integrate, sim s; the UI shows nothing past HORIZON_S */
  horizon: number
  step: number
  /* multiplier on the halos' Chandrasekhar rate (model.frictionRate) for a pair inside the heavier one's r_t */
  drag: number
  /* the pair meets when its centres are closer than meet (r50a + r50b) while slow enough to stay: v^2 < capture G (Ma + Mb) / (r50a + r50b), physical v (Infinity: any speed) */
  meet: number
  capture: number
  maxBodies: number
}

export const FORECAST: ForecastParams = {
  horizon: 600,
  step: 8,
  drag: 0,
  meet: 0.5,
  capture: 2,
  maxBodies: 24,
}

/* The UI shows only encounters within HORIZON_S: the longest of 1, 2, 5 and 10 sim-min whose forecasts came true at least 70% of the time on every fresh seed. None passed (10 min: 63%, 73% and 100% on seeds 4-6, 84% pooled), so it is 0 until the owner chooses otherwise. */
export const HORIZON_S = 0

/* P(the pair really meets within 600 s | forecast lead up to this many sim s), fresh seeds 4-6. */
export const CONFIDENCE: readonly (readonly [number, number])[] = [
  [60, 0.99],
  [120, 0.89],
  [300, 0.84],
  [600, 0.5],
]

export interface ForecastGalaxy {
  uid: number
  cx: number
  cy: number
  vx: number
  vy: number
  stellarMass: number
  radius: number
}

export interface ForecastHalo {
  uid: number
  x: number
  y: number
  mass: number
  rt: number
}

export interface ForecastBody {
  uid: number
  x: number
  y: number
  vx: number
  vy: number
  mass: number
  rt: number
  r50: number
}

export interface ForecastFrame {
  /* epoch time (s since the bang), as the fate's a(t) and H(t) take it */
  time: number
  /* box side L at `time`, 0 when the box is off */
  period: number
  /* a(time), 1 when the box is off */
  scale: number
  scaleAt?: (t: number) => number
  hubbleAt?: (t: number) => number
  G?: number
  softening?: number
}

export interface Encounter {
  a: number
  b: number
  /* sim seconds from the frame's time; yearsOf(seconds) gives years */
  seconds: number
  /* the pair already overlaps at the frame (seconds 0): say they are meeting, not when */
  already: boolean
  confidence: number
}

export interface GalaxyForecast {
  time: number
  scale: number
  period: number
  horizon: number
  encounters: Encounter[]
  pathUid: number
  /* x0, y0, x1, y1, ... at the frame's scale, one vertex per step from now to the galaxy's first meeting or the horizon: resolve with resolvePath */
  path: Float64Array
}

export function confidenceOf(seconds: number, table: readonly (readonly [number, number])[] = CONFIDENCE): number {
  for (const [upTo, share] of table) {
    if (seconds <= upTo) {
      return share
    }
  }
  return table.length > 0 ? table[table.length - 1][1] : 0
}

function byMass(a: ForecastBody, b: ForecastBody): number {
  return b.mass - a.mass || a.uid - b.uid
}

/* Each halo row joins the galaxy nearest its anchor when that galaxy's centre lies within the halo's r_t plus the galaxy's r50 (galaxy centres sit 30-500 off their anchors, so the tracker's covering halo, within r_s, is too strict). A body weighs its stars and its halos and sits at their mass centre, moving with its stars; the heaviest maxBodies are kept, and the selected galaxy always. */
export function forecastBodies(
  galaxies: readonly ForecastGalaxy[],
  halos: readonly ForecastHalo[],
  period: number,
  selected = -1,
  max = FORECAST.maxBodies,
): ForecastBody[] {
  const bodies = galaxies.map((g): ForecastBody => ({ uid: g.uid, x: g.cx, y: g.cy, vx: g.vx, vy: g.vy, mass: Math.max(g.stellarMass, 0), rt: 0, r50: g.radius }))
  const shiftX = new Float64Array(bodies.length)
  const shiftY = new Float64Array(bodies.length)
  for (const h of halos) {
    if (!(h.mass > 0)) {
      continue
    }
    let best = -1
    let bestD = Infinity
    galaxies.forEach((g, i) => {
      const d = Math.hypot(delta(h.x - g.cx, period), delta(h.y - g.cy, period))
      if (d < h.rt + g.radius && (d < bestD || (d === bestD && g.uid < galaxies[best].uid))) {
        best = i
        bestD = d
      }
    })
    if (best < 0) {
      continue
    }
    const b = bodies[best]
    shiftX[best] += h.mass * delta(h.x - b.x, period)
    shiftY[best] += h.mass * delta(h.y - b.y, period)
    b.mass += h.mass
    b.rt = Math.hypot(b.rt, h.rt)
  }
  bodies.forEach((b, i) => {
    if (b.mass > 0) {
      b.x += shiftX[i] / b.mass
      b.y += shiftY[i] / b.mass
    }
  })
  bodies.sort(byMass)
  const kept = bodies.slice(0, max)
  if (selected >= 0 && !kept.some((b) => b.uid === selected)) {
    const extra = bodies.find((b) => b.uid === selected)
    if (extra !== undefined && kept.length > 0) {
      kept[kept.length - 1] = extra
    }
  }
  return kept.sort((a, b) => a.uid - b.uid)
}

/* Comoving at the frame's scale: q = x a0 / a(t), so q' = u a0 / a and the box keeps the frame's period; u' = -H u + g, as the integrator kicks peculiar velocities. */
class Swarm {
  readonly qx: Float64Array
  readonly qy: Float64Array
  readonly ux: Float64Array
  readonly uy: Float64Array
  readonly ax: Float64Array
  readonly ay: Float64Array
  readonly m: Float64Array
  readonly rt: Float64Array
  readonly r50: Float64Array
  readonly alive: Uint8Array
  readonly groups: number[][]

  constructor(bodies: readonly ForecastBody[]) {
    const n = bodies.length
    this.qx = new Float64Array(n)
    this.qy = new Float64Array(n)
    this.ux = new Float64Array(n)
    this.uy = new Float64Array(n)
    this.ax = new Float64Array(n)
    this.ay = new Float64Array(n)
    this.m = new Float64Array(n)
    this.rt = new Float64Array(n)
    this.r50 = new Float64Array(n)
    this.alive = new Uint8Array(n).fill(1)
    this.groups = []
    bodies.forEach((b, i) => {
      this.qx[i] = b.x
      this.qy[i] = b.y
      this.ux[i] = b.vx
      this.uy[i] = b.vy
      this.m[i] = Math.max(b.mass, 0)
      this.rt[i] = Math.max(b.rt, 0)
      this.r50[i] = Math.max(b.r50, 0)
      this.groups.push([i])
    })
  }
}

function delta(d: number, period: number): number {
  return period > 0 ? wrapDelta(d, period) : d
}

/* One pass over the pairs at the end of a step: accelerations (the sim's halo pair law, softened, with the pair's NFW enclosed fraction), meetings along the step's chord, and the pairs close enough for drag. Offsets are comoving at the frame's scale; stretch = a(t) / a0 turns them physical. */
function pairPass(s: Swarm, w: Work, stretch: number, hubble: number, period: number, G: number, soft2: number, meet: number, capture: number): void {
  const { qx, qy, ux, uy, ax, ay, m, rt, r50, alive } = s
  const { startX, startY } = w
  const n = m.length
  const half = 0.49 * period
  ax.fill(0)
  ay.fill(0)
  w.near = 0
  w.meetings = 0
  for (let i = 0; i < n; i++) {
    if (alive[i] === 0) {
      continue
    }
    const xi = qx[i]
    const yi = qy[i]
    const sxi = xi - startX[i]
    const syi = yi - startY[i]
    const mi = m[i]
    let axi = 0
    let ayi = 0
    for (let j = i + 1; j < n; j++) {
      if (alive[j] === 0) {
        continue
      }
      let dx = qx[j] - xi
      let dy = qy[j] - yi
      if (period > 0) {
        if (dx > half || dx < -half) {
          dx -= period * Math.round(dx / period)
        }
        if (dy > half || dy < -half) {
          dy -= period * Math.round(dy / period)
        }
      }
      const px = dx * stretch
      const py = dy * stretch
      const d2 = px * px + py * py
      const d = Math.sqrt(d2)
      const denom = d2 + soft2
      const reach = rt[i] + rt[j]
      const inside = reach > 0 && d < reach ? enclosedFraction(d / reach) : 1
      const f = denom > 0 ? (G * inside) / (denom * Math.sqrt(denom)) : 0
      const mj = m[j]
      axi += f * mj * px
      ayi += f * mj * py
      ax[j] -= f * mi * px
      ay[j] -= f * mi * py
      if (d < Math.max(rt[i], rt[j])) {
        w.nearI[w.near] = i
        w.nearJ[w.near] = j
        w.near++
      }
      const ex = qx[j] - startX[j] - sxi
      const ey = qy[j] - startY[j] - syi
      const x0 = dx - ex
      const y0 = dy - ey
      const r = (meet * (r50[i] + r50[j])) / stretch
      const r2 = r * r
      const e2 = ex * ex + ey * ey
      const along = x0 * ex + y0 * ey
      const t = e2 > 0 ? Math.min(1, Math.max(0, -along / e2)) : 0
      const cx = x0 + t * ex
      const cy = y0 + t * ey
      const vx = ux[j] - ux[i] + hubble * px
      const vy = uy[j] - uy[i] + hubble * py
      if (cx * cx + cy * cy < r2 && !(vx * vx + vy * vy > (capture * G * (mi + mj)) / (r50[i] + r50[j]))) {
        const outside = x0 * x0 + y0 * y0 - r2
        const enter = outside > 0 && e2 > 0 ? (-along - Math.sqrt(Math.max(0, along * along - e2 * outside))) / e2 : 0
        w.meetI[w.meetings] = i
        w.meetJ[w.meetings] = j
        w.meetF[w.meetings] = Math.min(t, Math.max(0, enter))
        w.meetings++
      }
    }
    ax[i] += axi
    ay[i] += ayi
  }
}

class Work {
  readonly startX: Float64Array
  readonly startY: Float64Array
  readonly nearI: Int32Array
  readonly nearJ: Int32Array
  readonly meetI: Int32Array
  readonly meetJ: Int32Array
  readonly meetF: Float64Array
  near = 0
  meetings = 0

  constructor(n: number) {
    const pairs = Math.max(1, (n * (n - 1)) / 2)
    this.startX = new Float64Array(n)
    this.startY = new Float64Array(n)
    this.nearI = new Int32Array(pairs)
    this.nearJ = new Int32Array(pairs)
    this.meetI = new Int32Array(pairs)
    this.meetJ = new Int32Array(pairs)
    this.meetF = new Float64Array(pairs)
  }
}

const kick = new Float64Array(2)

function drag(s: Swarm, w: Work, knob: number, stretch: number, period: number, G: number, dt: number): void {
  if (!(knob > 0)) {
    return
  }
  for (let k = 0; k < w.near; k++) {
    const i = w.nearI[k]
    const j = w.nearJ[k]
    const heavy = s.m[i] > s.m[j] || (s.m[i] === s.m[j] && i < j) ? i : j
    const light = heavy === i ? j : i
    const rt = s.rt[heavy]
    if (!(rt > 0) || !(s.m[light] > 0)) {
      continue
    }
    const dx = delta(s.qx[light] - s.qx[heavy], period) * stretch
    const dy = delta(s.qy[light] - s.qy[heavy], period) * stretch
    const d = Math.sqrt(dx * dx + dy * dy)
    if (!(d < rt)) {
      continue
    }
    const vx = s.ux[light] - s.ux[heavy]
    const vy = s.uy[light] - s.uy[heavy]
    const rate = frictionRate(knob, s.m[light], s.m[heavy], rt, d, vx * vx + vy * vy, G)
    if (!(rate > 0)) {
      continue
    }
    frictionKick(kick, vx, vy, rate, dt)
    const share = s.m[light] / s.m[heavy]
    s.ux[light] += kick[0]
    s.uy[light] += kick[1]
    s.ux[heavy] -= share * kick[0]
    s.uy[heavy] -= share * kick[1]
  }
}

function join(s: Swarm, i: number, j: number, period: number): void {
  const mi = s.m[i]
  const mj = s.m[j]
  const total = mi + mj
  const wj = total > 0 ? mj / total : 0.5
  s.qx[i] += wj * delta(s.qx[j] - s.qx[i], period)
  s.qy[i] += wj * delta(s.qy[j] - s.qy[i], period)
  s.ux[i] += wj * (s.ux[j] - s.ux[i])
  s.uy[i] += wj * (s.uy[j] - s.uy[i])
  s.m[i] = total
  s.rt[i] = Math.hypot(s.rt[i], s.rt[j])
  s.r50[i] = Math.hypot(s.r50[i], s.r50[j])
  s.alive[j] = 0
  for (const k of s.groups[j]) {
    s.groups[i].push(k)
  }
  s.groups[j] = []
}

/* Kick-drift-kick with the Hubble decay of peculiar velocities; pairs that meet merge (mass, momentum and mass centre) and every pair across the two groups meets then. Each step keeps its start offsets, so a pair that passes through its meet radius inside one step is caught where the straight chord first enters it. */
export function forecastEncounters(
  bodies: readonly ForecastBody[],
  frame: ForecastFrame,
  selected = -1,
  params: ForecastParams = FORECAST,
): GalaxyForecast {
  const n = bodies.length
  const s = new Swarm(bodies)
  const w = new Work(n)
  const period = frame.period > 0 ? frame.period : 0
  const a0 = frame.scale > 0 ? frame.scale : 1
  const scaleAt = frame.scaleAt ?? ((): number => a0)
  const hubbleAt = frame.hubbleAt ?? ((): number => 0)
  const G = frame.G ?? GAME_SIM.G
  const soft = frame.softening ?? GAME_SIM.softening
  const soft2 = soft * soft
  const dt = Math.max(params.step, 1e-3)
  const steps = Math.max(0, Math.ceil(params.horizon / dt - 1e-9))
  const met = new Float64Array(n * n).fill(Infinity)
  const sel = bodies.findIndex((b) => b.uid === selected)
  const path = new Float64Array(sel >= 0 ? 2 * (steps + 2) : 0)
  let pathLength = 0
  let pathOpen = sel >= 0
  if (sel >= 0) {
    path[0] = s.qx[sel]
    path[1] = s.qy[sel]
    pathLength = 1
  }
  const order: number[] = []
  let alive = n
  w.startX.set(s.qx)
  w.startY.set(s.qy)
  pairPass(s, w, scaleAt(frame.time) / a0, 0, period, G, soft2, 0, 0)
  for (let k = 0; k < steps && (alive > 1 || pathOpen); k++) {
    const tA = frame.time + k * dt
    const tB = tA + dt
    const keepA = Math.exp(-hubbleAt(tA) * 0.5 * dt)
    const carry = (a0 / scaleAt(tA + 0.5 * dt)) * dt
    for (let i = 0; i < n; i++) {
      s.ux[i] = s.ux[i] * keepA + s.ax[i] * 0.5 * dt
      s.uy[i] = s.uy[i] * keepA + s.ay[i] * 0.5 * dt
      w.startX[i] = s.qx[i]
      w.startY[i] = s.qy[i]
      s.qx[i] += s.ux[i] * carry
      s.qy[i] += s.uy[i] * carry
    }
    const stretchB = scaleAt(tB) / a0
    pairPass(s, w, stretchB, hubbleAt(tB), period, G, soft2, params.meet, params.capture)
    const keepB = Math.exp(-hubbleAt(tB) * 0.5 * dt)
    for (let i = 0; i < n; i++) {
      s.ux[i] = s.ux[i] * keepB + s.ax[i] * 0.5 * dt
      s.uy[i] = s.uy[i] * keepB + s.ay[i] * 0.5 * dt
    }
    drag(s, w, params.drag, stretchB, period, G, dt)
    if (w.meetings > 0) {
      order.length = 0
      for (let k2 = 0; k2 < w.meetings; k2++) {
        order.push(k2)
      }
      order.sort((p, q) => w.meetF[p] - w.meetF[q] || w.meetI[p] - w.meetI[q] || w.meetJ[p] - w.meetJ[q])
      for (const p of order) {
        const i = w.meetI[p]
        const j = w.meetJ[p]
        if (s.alive[i] === 0 || s.alive[j] === 0) {
          continue
        }
        const f = w.meetF[p]
        const lead = tA + f * dt - frame.time
        for (const u of s.groups[i]) {
          for (const v of s.groups[j]) {
            met[u * n + v] = Math.min(met[u * n + v], lead)
            met[v * n + u] = Math.min(met[v * n + u], lead)
          }
        }
        if (pathOpen && (s.groups[i].includes(sel) || s.groups[j].includes(sel))) {
          const own = s.groups[i].includes(sel) ? i : j
          path[2 * pathLength] = w.startX[own] + f * (s.qx[own] - w.startX[own])
          path[2 * pathLength + 1] = w.startY[own] + f * (s.qy[own] - w.startY[own])
          pathLength++
          pathOpen = false
        }
        join(s, i, j, period)
        alive--
      }
      w.startX.set(s.qx)
      w.startY.set(s.qy)
      pairPass(s, w, stretchB, 0, period, G, soft2, 0, 0)
    }
    if (pathOpen) {
      path[2 * pathLength] = s.qx[sel]
      path[2 * pathLength + 1] = s.qy[sel]
      pathLength++
    }
  }
  const encounters: Encounter[] = []
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const lead = met[i * n + j]
      if (lead <= params.horizon) {
        const a = Math.min(bodies[i].uid, bodies[j].uid)
        const b = Math.max(bodies[i].uid, bodies[j].uid)
        encounters.push({ a, b, seconds: lead, already: lead <= 0, confidence: confidenceOf(lead) })
      }
    }
  }
  encounters.sort((p, q) => p.seconds - q.seconds || p.a - q.a || p.b - q.b)
  return {
    time: frame.time,
    scale: a0,
    period,
    horizon: params.horizon,
    encounters,
    pathUid: sel >= 0 ? selected : -1,
    path: path.slice(0, 2 * pathLength),
  }
}

/* Stored points come back like every stored position in the game: x a(now) / a(then), then the nearest image of the first vertex to (refX, refY), and the same whole-period shift for the rest so the line never breaks at a seam. */
export function resolvePath(
  path: ArrayLike<number>,
  scaleThen: number,
  scaleNow: number,
  periodNow: number,
  refX: number,
  refY: number,
  out: Float64Array = new Float64Array(path.length),
): Float64Array {
  const k = scaleThen > 0 ? scaleNow / scaleThen : 1
  if (path.length < 2) {
    return out.subarray(0, 0)
  }
  const x0 = path[0] * k
  const y0 = path[1] * k
  const sx = nearImage(x0, refX, periodNow) - x0
  const sy = nearImage(y0, refY, periodNow) - y0
  for (let i = 0; i + 1 < path.length; i += 2) {
    out[i] = path[i] * k + sx
    out[i + 1] = path[i + 1] * k + sy
  }
  return out.subarray(0, path.length - (path.length % 2))
}

export function encounterOf(forecast: GalaxyForecast, uid: number): Encounter | undefined {
  return forecast.encounters.find((e) => e.a === uid || e.b === uid)
}
