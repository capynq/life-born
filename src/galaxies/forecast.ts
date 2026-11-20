import { GAME_SIM } from '../config'
import { nearImage } from '../render/period'
import { pairPass } from './forecastPairs'
import { delta, drag, join, Swarm, Work } from './forecastSwarm'
import { confidenceOf, FORECAST, type Encounter, type ForecastBody, type ForecastFrame, type ForecastGalaxy, type ForecastHalo, type ForecastParams, type GalaxyForecast } from './forecastTypes'

export * from './forecastTypes'

/* Galaxy encounter forecasts, page side only: the centres fall together as softened point masses (the sim's own halo pair law, masses and radii read from the rows at run time) in the expanding periodic box, with an optional friction drag, and meet when closer than `meet` times the sum of their half-member radii and slow enough to stay. The constants come from the forecast backtest (refit.sh) against the tracker's real merges. */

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
