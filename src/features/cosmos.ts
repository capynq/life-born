import { COSMIC, COSMOS, DISCS, GAME_SIM, LIMITS } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { CosmicFrame, Region } from '../engine/region'
import type { System } from '../engine/systems'
import { AutoGravity } from '../sim/autoGravity'
import { BarnesHutGravity, type PeriodicBox } from '../sim/barnesHut'
import { Kind } from '../sim/bodies'
import { wrapDelta, type Period } from '../sim/period'
import type { Rng } from '../sim/rng'
import { createBangFeature } from './bang'
import { cosmicHubble, cosmicScale, fateEndOf, fateHubble, fateScale, fateState, fateSystem, type Fate } from './fate'
import type { BangPlan } from './bang/plan'
import { headroom } from './dustCap'
import { haloRecords } from './halos/model'

export const COSMOS_ID = 'cosmos'
export const FEED_ID = 'cosmos.feed'

export { cosmicHubble, cosmicScale }

interface CosmosState {
  cx: number
  cy: number
  lastSeam: number
  seamMoves: number
  box: Period
}

/* Gas owed to each halo: `owed` is accreted hot gas still cooling, `due` has cooled and waits for a whole grain. pool + owed + due + released is constant. */
export interface FeedState {
  pool: number
  released: number
  growth: number
  ring: number
  lastT: number
  last: Record<number, { M: number; merged: number }>
  owed: Record<number, number>
  due: Record<number, number>
}

const TWO_PI = 2 * Math.PI

export function cosmosState(region: Region): CosmosState {
  return region.state<CosmosState>(COSMOS_ID, () => ({
    cx: 0,
    cy: 0,
    lastSeam: 0,
    seamMoves: 0,
    box: { size: COSMOS.size, lowX: -0.5 * COSMOS.size, lowY: -0.5 * COSMOS.size },
  }))
}

export function feedState(region: Region): FeedState {
  return region.state<FeedState>(FEED_ID, () => ({ pool: 0, released: 0, growth: 0, ring: 0, lastT: 0, last: {}, owed: {}, due: {} }))
}

export function feedHeld(region: Region): number {
  const feed = feedState(region)
  let total = feed.pool
  for (const mass of Object.values(feed.owed)) {
    total += mass
  }
  for (const mass of Object.values(feed.due)) {
    total += mass
  }
  return total
}

function boxOf(region: Region): PeriodicBox {
  const solver = region.solver
  if (solver instanceof AutoGravity || solver instanceof BarnesHutGravity) {
    return solver.periodic
  }
  throw new Error('the expanding box needs a Barnes-Hut solver')
}

export function boxSoftening(softening: number): Float64Array {
  const table = new Float64Array(256).fill(softening * softening)
  const heavy = Math.max(softening, DISCS.softening)
  for (const kind of [Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar, Kind.BlackHole]) {
    table[kind] = heavy * heavy
  }
  return table
}

function wrapInto(v: number, centre: number, size: number): number {
  return v - size * Math.floor((v - centre) / size + 0.5)
}

/* The box's frame for one fate. Lambda keeps the module functions themselves; a crunch or a rip halts the region once its end has fired. */
function frameFor(fate: Fate): CosmicFrame {
  const scale = fate === 'lambda' ? cosmicScale : (t: number): number => fateScale(fate, t)
  const hubble = fate === 'lambda' ? cosmicHubble : (t: number): number => fateHubble(fate, t)
  const frame: CosmicFrame = {
    hubble,
    scale,
    settle(region: Region, t: number): void {
      settleBox(region, scale(t))
    },
    period(region: Region): Period {
      return cosmosState(region).box
    },
  }
  if (fate === 'crunch' || fate === 'rip') {
    frame.halted = (region: Region): boolean => fateEndOf(region) !== null
  }
  return frame
}

function settleBox(region: Region, a: number): void {
  const size = COSMOS.size * a
  const st = cosmosState(region)
  const cx = st.cx * a
  const cy = st.cy * a
  const lowX = cx - 0.5 * size
  const lowY = cy - 0.5 * size
  const { bodies } = region
  for (let i = 0; i < bodies.count; i++) {
    const x = bodies.x[i]
    const y = bodies.y[i]
    if (x < lowX || x >= lowX + size) {
      bodies.x[i] = wrapInto(x, cx, size)
    }
    if (y < lowY || y >= lowY + size) {
      bodies.y[i] = wrapInto(y, cy, size)
    }
  }
  st.box.size = size
  st.box.lowX = lowX
  st.box.lowY = lowY
  const box = boxOf(region)
  box.on = true
  box.size = size
  box.cx = cx
  box.cy = cy
}

function since(now: number, last: number): number {
  return now >= last ? now - last : Infinity
}

/* Each seam line runs through the emptiest strip of projected mass (halo masses included at their anchors), so group finders and other galaxy-scale rules, which average raw positions, see whole galaxies. Moving the window only relabels positions by whole periods. */
function seamAxis(region: Region, a: number, centre: number, axis: 'x' | 'y'): number {
  const { bodies } = region
  const bins = COSMOS.seamBins
  const size = COSMOS.size
  const hist = new Float64Array(bins)
  const low = centre - 0.5 * size
  const coord = axis === 'x' ? bodies.x : bodies.y
  const add = (v: number, m: number): void => {
    const q = wrapInto(v / a, centre, size)
    const k = Math.min(bins - 1, Math.max(0, Math.floor(((q - low) / size) * bins)))
    hist[k] += m
  }
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.mass[i] > 0) {
      add(coord[i], bodies.mass[i])
    }
  }
  for (const rec of haloRecords(region)) {
    const index = bodies.indexOf(rec.anchorId)
    if (index >= 0 && rec.M > 0) {
      add(coord[index], rec.M)
    }
  }
  let best = 0
  let bestMass = Infinity
  for (let k = 0; k < bins; k++) {
    const m = hist[(k + bins - 1) % bins] + 2 * hist[k] + hist[(k + 1) % bins]
    if (m < bestMass) {
      bestMass = m
      best = k
    }
  }
  const seam = low + ((best + 0.5) / bins) * size
  return wrapInto(seam + 0.5 * size, 0, size)
}

const seamSystem: System = {
  id: 'cosmos.seam',
  phase: 'post',
  order: 50,
  update(region: Region): void {
    const st = cosmosState(region)
    const t = region.epochTime()
    if (region.bodies.count === 0 || since(t, st.lastSeam) < COSMOS.seamSeconds) {
      return
    }
    st.lastSeam = t
    const a = region.cosmic === null ? 1 : region.cosmic.scale(t)
    const nx = seamAxis(region, a, st.cx, 'x')
    const ny = seamAxis(region, a, st.cy, 'y')
    if (nx !== st.cx || ny !== st.cy) {
      st.seamMoves++
    }
    st.cx = nx
    st.cy = ny
  },
}

function mergedMass(rec: { mergedFrom: { mass: number }[] }): number {
  let total = 0
  for (const m of rec.mergedFrom) {
    total += m.mass
  }
  return total
}

/* Each census halo accretes feedGain times the dark mass it gained since the last pass, net of halo mergers, from the pool. A halo that merged hands its owed gas to the survivor; one that dissolved returns it to the pool. */
function accrete(region: Region, feed: FeedState): void {
  const records = haloRecords(region)
  const alive = new Set<number>()
  const heir = new Map<number, number>()
  for (const rec of records) {
    alive.add(rec.uid)
    for (const m of rec.mergedFrom) {
      heir.set(m.uid, rec.uid)
    }
  }
  for (const key of Object.keys(feed.last)) {
    const uid = Number(key)
    if (alive.has(uid)) {
      continue
    }
    const owed = feed.owed[uid] ?? 0
    const due = feed.due[uid] ?? 0
    const to = heir.get(uid)
    if (to !== undefined && alive.has(to)) {
      feed.owed[to] = (feed.owed[to] ?? 0) + owed
      feed.due[to] = (feed.due[to] ?? 0) + due
    } else {
      feed.pool += owed + due
    }
    delete feed.last[uid]
    delete feed.owed[uid]
    delete feed.due[uid]
  }
  const asks: [number, number][] = []
  let total = 0
  for (const rec of records) {
    const merged = mergedMass(rec)
    const prev = feed.last[rec.uid] ?? { M: 0, merged: 0 }
    const grown = Math.max(0, rec.M - prev.M - (merged - prev.merged))
    feed.last[rec.uid] = { M: rec.M, merged }
    feed.growth += grown
    if (grown > 0) {
      asks.push([rec.uid, COSMOS.feedGain * grown])
      total += COSMOS.feedGain * grown
    }
  }
  const give = Math.min(feed.pool, total)
  if (!(give > 0)) {
    return
  }
  feed.pool -= give
  for (const [uid, ask] of asks) {
    feed.owed[uid] = (feed.owed[uid] ?? 0) + (ask * give) / total
  }
}

/* The most mass the whole box may cool in `elapsed` seconds at scale a: coolRate a^-coolSlope per second, since hot halo gas thins as the box grows (0: no limit). */
export function coolLimit(elapsed: number, a: number): number {
  return COSMOS.coolRate > 0 ? COSMOS.coolRate * Math.pow(a, -COSMOS.coolSlope) * elapsed : Infinity
}

/* Hot gas cools at 1 - e^(-dt / coolTime), and the box as a whole cools no faster than coolLimit, shared in proportion. */
function cool(feed: FeedState, elapsed: number, a: number): void {
  const share = COSMOS.coolTime > 0 ? 1 - Math.exp(-elapsed / COSMOS.coolTime) : 1
  let total = 0
  for (const owed of Object.values(feed.owed)) {
    total += owed * share
  }
  const limit = coolLimit(elapsed, a)
  const scale = total > limit ? limit / total : 1
  for (const key of Object.keys(feed.owed)) {
    const uid = Number(key)
    const owed = feed.owed[uid]
    const cooled = owed * share * scale
    feed.owed[uid] = owed - cooled
    feed.due[uid] = (feed.due[uid] ?? 0) + cooled
  }
}

/* Cooled gas lands on free dark grains within 2 r_t of the halo (infalling matter, with its velocity), else on a ring at r_t falling in at 0.6 v_c. */
function spawn(region: Region, feed: FeedState): void {
  const { bodies } = region
  const G = region.config.G ?? GAME_SIM.G
  const size = cosmosState(region).box.size
  const gasMass = COSMIC.gasMass
  let room = Math.min(headroom(region), LIMITS.maxBodies - bodies.count)
  for (const rec of haloRecords(region)) {
    if (room <= 0) {
      return
    }
    if ((feed.due[rec.uid] ?? 0) < gasMass) {
      continue
    }
    const h = bodies.indexOf(rec.anchorId)
    if (h < 0) {
      continue
    }
    const hx = bodies.x[h]
    const hy = bodies.y[h]
    const reach2 = 4 * rec.r_t * rec.r_t
    const near: number[] = []
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] !== Kind.DarkMatter) {
        continue
      }
      const dx = wrapDelta(bodies.x[i] - hx, size)
      const dy = wrapDelta(bodies.y[i] - hy, size)
      if (dx * dx + dy * dy < reach2) {
        near.push(i)
      }
    }
    while (feed.due[rec.uid] >= gasMass && room > 0) {
      if (near.length > 0) {
        const i = near[Math.floor(region.rng.next() * near.length)]
        region.addBody({
          kind: Kind.Dust,
          x: bodies.x[i] + COSMOS.feedJitter * region.rng.gaussian(),
          y: bodies.y[i] + COSMOS.feedJitter * region.rng.gaussian(),
          vx: bodies.vx[i],
          vy: bodies.vy[i],
          mass: gasMass,
        })
      } else {
        const angle = TWO_PI * region.rng.next()
        const c = Math.cos(angle)
        const s = Math.sin(angle)
        const fall = 0.6 * Math.sqrt((G * Math.max(rec.M, 1)) / rec.r_t)
        region.addBody({ kind: Kind.Dust, x: hx + rec.r_t * c, y: hy + rec.r_t * s, vx: bodies.vx[h] - fall * c, vy: bodies.vy[h] - fall * s, mass: gasMass })
        feed.ring++
      }
      feed.due[rec.uid] -= gasMass
      feed.released += gasMass
      room--
    }
  }
}

const feedSystem: System = {
  id: 'cosmos.feed',
  phase: 'post',
  order: 60,
  update(region: Region): void {
    if (!region.installed.includes('halos')) {
      return
    }
    const feed = feedState(region)
    const t = region.epochTime()
    const elapsed = since(t, feed.lastT)
    if (elapsed < COSMOS.feedSeconds) {
      return
    }
    feed.lastT = t
    accrete(region, feed)
    cool(feed, Number.isFinite(elapsed) ? elapsed : COSMOS.feedSeconds, region.cosmic === null ? 1 : region.cosmic.scale(t))
    spawn(region, feed)
  },
}

export function createCosmosFeature(fate: Fate): Feature {
  const ends = fate === 'crunch' || fate === 'rip'
  return defineFeature({
    id: COSMOS_ID,
    systems: ends ? [seamSystem, feedSystem, fateSystem(fate)] : [seamSystem, feedSystem],
    init(region: Region): void {
      cosmosState(region)
      feedState(region)
      if (ends) {
        fateState(region)
      }
      region.cosmic = frameFor(fate)
      region.solver.useKindSoftening?.(boxSoftening(region.config.softening))
    },
  })
}

export const cosmosFeature: Feature = createCosmosFeature('lambda')

export interface Mode {
  kx: number
  ky: number
  k: number
  amp: number
  phase: number
  growth: number
}

function latticePoints(rng: Rng, count: number, size: number): { x: Float64Array; y: Float64Array } {
  const nx = Math.max(1, Math.round(Math.sqrt(count)))
  const ny = Math.ceil(count / nx)
  const cells = nx * ny
  const order = new Int32Array(cells)
  for (let c = 0; c < cells; c++) {
    order[c] = c
  }
  for (let c = cells - 1; c > 0; c--) {
    const j = Math.floor(rng.next() * (c + 1))
    const swap = order[c]
    order[c] = order[j]
    order[j] = swap
  }
  const dx = size / nx
  const dy = size / ny
  const x = new Float64Array(count)
  const y = new Float64Array(count)
  for (let k = 0; k < count; k++) {
    const c = order[k]
    const px = -0.5 * size + dx * ((c % nx) + 0.5) + rng.gaussian() * COSMOS.jitter * dx
    const py = -0.5 * size + dy * (Math.floor(c / nx) + 0.5) + rng.gaussian() * COSMOS.jitter * dy
    x[k] = wrapInto(px, 0, size)
    y[k] = wrapInto(py, 0, size)
  }
  return { x, y }
}

/* Zel'dovich modes that fit the box: wavevectors on the integer lattice with wavelengths in [minWave, maxWave], Rayleigh amplitudes, power per ln k as k^tilt (0: flat), rms contrast `delta`. Each mode moves with the growing mode of the thin sheet, d'' + 2 H d' = 2 pi G Sigma k d. */
export function drawModes(rng: Rng, G: number, surfaceDensity: number): Mode[] {
  const size = COSMOS.size
  const nMax = Math.ceil(size / COSMOS.minWave)
  const h0 = cosmicHubble(0)
  const modes: Mode[] = []
  for (let i = 0; i <= nMax; i++) {
    for (let j = -nMax; j <= nMax; j++) {
      if (i === 0 && j <= 0) {
        continue
      }
      const wave = size / Math.hypot(i, j)
      if (wave < COSMOS.minWave || wave > COSMOS.maxWave) {
        continue
      }
      const kx = (TWO_PI * i) / size
      const ky = (TWO_PI * j) / size
      const k = Math.hypot(kx, ky)
      const omega2 = TWO_PI * G * surfaceDensity * k
      const growth = -h0 + Math.sqrt(h0 * h0 + omega2)
      const rayleigh = Math.sqrt(-Math.log(Math.max(rng.next(), 1e-12)))
      modes.push({ kx, ky, k, amp: (rayleigh * Math.pow(k, 0.5 * COSMOS.tilt)) / (k * k), phase: TWO_PI * rng.next(), growth })
    }
  }
  let sumSq = 0
  for (const m of modes) {
    sumSq += 0.5 * (m.amp * m.k) ** 2
  }
  const scale = sumSq > 0 ? COSMOS.delta / Math.sqrt(sumSq) : 0
  for (const m of modes) {
    m.amp *= scale
  }
  return modes
}

/* Uniform dark matter and gas on jittered lattices filling the box, displaced by the modes, with no global spin and zero net momentum. */
export function planPeriodicCosmos(rng: Rng, gasCount: number, G: number): BangPlan {
  const size = COSMOS.size
  const dmCount = COSMOS.dmCount
  const total = dmCount + gasCount
  const totalMass = dmCount * COSMOS.dmMass + gasCount * COSMIC.gasMass
  const modes = drawModes(rng, G, totalMass / (size * size))
  const dm = latticePoints(rng, dmCount, size)
  const gas = latticePoints(rng, gasCount, size)
  const tx = new Float64Array(total)
  const ty = new Float64Array(total)
  const vx = new Float64Array(total)
  const vy = new Float64Array(total)
  const kind = new Uint8Array(total)
  const mass = new Float64Array(total)
  const place = (i: number, qx: number, qy: number, bodyKind: number, bodyMass: number): void => {
    let dx = 0
    let dy = 0
    let ux = 0
    let uy = 0
    for (const m of modes) {
      const s = m.amp * Math.sin(m.kx * qx + m.ky * qy + m.phase)
      const ex = m.kx / m.k
      const ey = m.ky / m.k
      dx += s * ex
      dy += s * ey
      ux += m.growth * s * ex
      uy += m.growth * s * ey
    }
    tx[i] = wrapInto(qx + dx, 0, size)
    ty[i] = wrapInto(qy + dy, 0, size)
    vx[i] = ux
    vy[i] = uy
    kind[i] = bodyKind
    mass[i] = bodyMass
  }
  for (let i = 0; i < dmCount; i++) {
    place(i, dm.x[i], dm.y[i], Kind.DarkMatter, COSMOS.dmMass)
  }
  for (let i = 0; i < gasCount; i++) {
    place(dmCount + i, gas.x[i], gas.y[i], Kind.Dust, COSMIC.gasMass)
  }
  let m = 0
  let px = 0
  let py = 0
  for (let i = 0; i < total; i++) {
    m += mass[i]
    px += mass[i] * vx[i]
    py += mass[i] * vy[i]
  }
  for (let i = 0; i < total; i++) {
    vx[i] -= px / m
    vy[i] -= py / m
  }
  return { tx, ty, vx, vy, kind, mass }
}

export function baryonBudget(): number {
  return (COSMOS.dmCount * COSMOS.dmMass) / COSMOS.darkPerBaryon
}

export const cosmosBangFeature: Feature = createBangFeature(
  (region, count) => {
    feedState(region).pool = Math.max(0, baryonBudget() - count * COSMIC.gasMass)
    return planPeriodicCosmos(region.rng, count, region.config.G ?? GAME_SIM.G)
  },
  { inflationDuration: 0, defaultCount: () => COSMOS.gasCount },
)
