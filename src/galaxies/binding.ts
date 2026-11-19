import { GAME_SIM } from '../config'
import { enclosedFraction, potentialAt } from '../features/halos/model'
import { nearImage } from '../render/period'
import { Kind } from '../sim/bodies'
import { isStellar, massWeight, type GalaxySource } from './cluster'
import type { HaloHint } from './haloRows'

/* Membership by binding (expanding box only). A star joins the galaxy it is bound to after joinRuns passes and joinSeconds, stays while bound, and leaves only after releaseRuns passes and releaseSeconds unbound. Energy is taken in the galaxy's frame with the peculiar velocity plus the Hubble flow H dr, against the monopole of the overdensity (every massive body within the aperture, less the box's mean surface density) plus the analytic halos anchored there. The aperture scales with the galaxy's friends-of-friends core, so far members cannot inflate it. Friends-of-friends only seeds new galaxies from loose bound stars and lets a newborn star in a galaxy's core join at once. */
export const BIND = {
  joinRuns: 3,
  joinSeconds: 6,
  releaseRuns: 6,
  releaseSeconds: 30,
  aperture: 4,
  minMembers: 8,
  seedBound: 0.5,
  coreShare: 0.5,
  shrink: 0.75,
  shrinkFloor: 8,
}

export interface PriorGalaxy {
  uid: number
  members: ReadonlySet<number>
  cx: number
  cy: number
}

export interface BindContext {
  previous: readonly PriorGalaxy[]
  halos: readonly HaloHint[]
  time: number
}

interface Well {
  cx: number
  cy: number
  vx: number
  vy: number
  core: number
  aperture: number
  mass: number
  n: number
  radii: Float64Array
  inner: Float64Array
  outer: Float64Array
  halos: number[]
  count: number
  root: number
}

interface Streak {
  out: number
  outSince: number
  pend: number
  pendRuns: number
  pendSince: number
}

const G = GAME_SIM.G
const SOFT2 = GAME_SIM.softening * GAME_SIM.softening
const MIN_CORE = 4

function lowerBound(sorted: Float64Array, n: number, r: number): number {
  let lo = 0
  let hi = n
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (sorted[mid] <= r) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo
}

function median(values: number[]): number {
  const sorted = values.slice().sort((a, b) => a - b)
  return sorted[Math.max(0, Math.ceil(0.5 * sorted.length) - 1)] ?? 0
}

export class Binder {
  private readonly streaks = new Map<number, Streak>()
  private readonly index = new Map<number, number>()
  private lastTime = Number.NEGATIVE_INFINITY
  private background = 0
  private period = 0
  private hubble = 0
  private halos: readonly HaloHint[] = []

  reset(): void {
    this.streaks.clear()
    this.lastTime = Number.NEGATIVE_INFINITY
  }

  groups(source: GalaxySource, fof: readonly number[][], context: BindContext): number[][] {
    const { time } = context
    if (time < this.lastTime) {
      this.reset()
    }
    this.lastTime = time
    this.period = source.period ?? 0
    this.hubble = source.hubble ?? 0
    this.halos = context.halos
    this.index.clear()
    let total = 0
    for (let i = 0; i < source.count; i++) {
      this.index.set(source.id[i], i)
      if (source.kind[i] !== Kind.Halo && source.mass[i] > 0) {
        total += source.mass[i]
      }
    }
    for (const h of context.halos) {
      total += h.mass ?? 0
    }
    this.background = this.period > 0 ? total / (this.period * this.period) : 0

    const previousOf = new Map<number, number>()
    context.previous.forEach((p, k) => {
      for (const id of p.members) {
        previousOf.set(id, k)
      }
    })
    const cores = context.previous.map((): number[] => [])
    const groupOwner = fof.map((group) => {
      const k = this.majority(group.map((i) => previousOf.get(source.id[i])))
      if (k >= 0) {
        cores[k].push(...group.filter((i) => previousOf.get(source.id[i]) === k))
      }
      return k
    })

    const wells: Well[] = []
    const wellOf = new Map<number, number>()
    context.previous.forEach((p, k) => {
      const live: number[] = []
      for (const id of p.members) {
        const i = this.index.get(id)
        if (i !== undefined && isStellar(source.kind[i])) {
          live.push(i)
        }
      }
      if (live.length === 0) {
        return
      }
      const w = this.wellOf(source, live, cores[k], p.cx, p.cy)
      w.root = wells.length
      wellOf.set(k, wells.length)
      wells.push(w)
    })
    this.mergeWells(wells)

    const stellar: number[] = []
    for (let i = 0; i < source.count; i++) {
      if (isStellar(source.kind[i])) {
        stellar.push(i)
      }
    }
    const finalOwner = new Map<number, number>()
    for (const i of stellar) {
      const id = source.id[i]
      const p = previousOf.get(id)
      const was = p === undefined ? undefined : wellOf.get(p)
      const home = was === undefined ? -1 : wells[was].root
      if (home >= 0 && this.energy(source, i, wells[home]) < 0) {
        this.streaks.delete(id)
        finalOwner.set(id, home)
        continue
      }
      let best = -1
      let bestScore = Infinity
      for (let k = 0; k < wells.length; k++) {
        const w = wells[k]
        if (w.root !== k || k === home || !(this.energy(source, i, w) < 0)) {
          continue
        }
        const score = this.distance(source, i, w) / w.core
        if (score < bestScore) {
          best = k
          bestScore = score
        }
      }
      const s = this.streaks.get(id) ?? { out: 0, outSince: time, pend: -1, pendRuns: 0, pendSince: time }
      this.streaks.set(id, s)
      if (home >= 0) {
        if (s.out === 0) {
          s.outSince = time
        }
        s.out++
        if (s.out < BIND.releaseRuns || time - s.outSince < BIND.releaseSeconds) {
          finalOwner.set(id, home)
          continue
        }
        s.out = 0
      }
      if (best < 0) {
        s.pend = -1
        continue
      }
      if (s.pend !== best) {
        s.pend = best
        s.pendRuns = 0
        s.pendSince = time
      }
      s.pendRuns++
      if (s.pendRuns >= BIND.joinRuns && time - s.pendSince >= BIND.joinSeconds) {
        s.pend = -1
        finalOwner.set(id, best)
      }
    }

    const groups: number[][] = []
    const seeded = new Set<number>()
    fof.forEach((group, g) => {
      const owned = groupOwner[g] >= 0 ? wellOf.get(groupOwner[g]) : undefined
      if (owned !== undefined) {
        const core = wells[owned].root
        for (const i of group) {
          const id = source.id[i]
          if (!finalOwner.has(id) && this.energy(source, i, wells[core]) < 0) {
            finalOwner.set(id, core)
            this.streaks.delete(id)
          }
        }
        return
      }
      const free = group.filter((i) => !finalOwner.has(source.id[i]))
      if (free.length < BIND.minMembers) {
        return
      }
      const seed = this.wellOf(source, free, free, source.x[free[0]], source.y[free[0]])
      const bound = free.filter((i) => this.energy(source, i, seed) < 0)
      if (bound.length >= BIND.minMembers && bound.length >= BIND.seedBound * free.length) {
        for (const i of bound) {
          seeded.add(source.id[i])
          this.streaks.delete(source.id[i])
        }
        groups.push(bound)
      }
    })

    const byWell = new Map<number, number[]>()
    for (const i of stellar) {
      const id = source.id[i]
      const k = finalOwner.get(id)
      if (k === undefined || seeded.has(id)) {
        continue
      }
      const list = byWell.get(k)
      if (list === undefined) {
        byWell.set(k, [i])
      } else {
        list.push(i)
      }
    }
    for (const list of byWell.values()) {
      if (list.length >= BIND.minMembers) {
        groups.push(list)
      }
    }
    for (const id of [...this.streaks.keys()]) {
      if (!this.index.has(id)) {
        this.streaks.delete(id)
      }
    }
    for (const g of groups) {
      g.sort((a, b) => source.id[a] - source.id[b])
    }
    return groups
  }

  private majority(owners: (number | undefined)[]): number {
    const counts = new Map<number, number>()
    for (const k of owners) {
      if (k !== undefined) {
        counts.set(k, (counts.get(k) ?? 0) + 1)
      }
    }
    let best = -1
    let bestCount = 0
    for (const [k, c] of counts) {
      if (c > bestCount || (c === bestCount && k < best)) {
        best = k
        bestCount = c
      }
    }
    return best >= 0 && bestCount >= BIND.coreShare * owners.length ? best : -1
  }

  private mergeWells(wells: Well[]): void {
    const order = wells.map((_, k) => k).sort((a, b) => wells[b].count - wells[a].count || a - b)
    const rootOf = (k: number): number => {
      let r = k
      while (wells[r].root !== r) {
        r = wells[r].root
      }
      return r
    }
    for (let qi = order.length - 1; qi > 0; qi--) {
      const q = wells[order[qi]]
      for (let pi = 0; pi < qi; pi++) {
        const pk = rootOf(order[pi])
        if (pk === rootOf(order[qi])) {
          continue
        }
        const p = wells[pk]
        const dx = nearImage(q.cx, p.cx, this.period) - p.cx
        const dy = nearImage(q.cy, p.cy, this.period) - p.cy
        const d = Math.hypot(dx, dy)
        if (!(d < p.core)) {
          continue
        }
        const ux = q.vx - p.vx + this.hubble * dx
        const uy = q.vy - p.vy + this.hubble * dy
        if (0.5 * (ux * ux + uy * uy) + this.wellPotential(p, d) < 0) {
          q.root = pk
          break
        }
      }
    }
    for (let k = 0; k < wells.length; k++) {
      wells[k].root = rootOf(k)
    }
  }

  private wellPotential(w: Well, r: number): number {
    const soft = Math.sqrt(r * r + SOFT2)
    const sheet = this.background * Math.PI
    if (r >= w.aperture) {
      return (-G * (w.mass - sheet * w.aperture * w.aperture)) / soft
    }
    const k = lowerBound(w.radii, w.n, r)
    const inner = k > 0 ? w.inner[k - 1] : 0
    const outer = k < w.n ? w.outer[k] : 0
    return -G * (inner / soft + outer) + G * sheet * (2 * w.aperture - r)
  }

  private distance(source: GalaxySource, i: number, w: Well): number {
    return Math.hypot(nearImage(source.x[i], w.cx, this.period) - w.cx, nearImage(source.y[i], w.cy, this.period) - w.cy)
  }

  private energy(source: GalaxySource, i: number, w: Well): number {
    const x = nearImage(source.x[i], w.cx, this.period)
    const y = nearImage(source.y[i], w.cy, this.period)
    const dx = x - w.cx
    const dy = y - w.cy
    const r = Math.hypot(dx, dy)
    const ux = source.vx[i] - w.vx + this.hubble * dx
    const uy = source.vy[i] - w.vy + this.hubble * dy
    let phi = this.wellPotential(w, r)
    if (r < w.aperture) {
      phi += (G * source.mass[i]) / Math.sqrt(r * r + SOFT2)
    }
    for (const h of w.halos) {
      const halo = this.halos[h]
      const hx = nearImage(halo.x, x, this.period)
      const hy = nearImage(halo.y, y, this.period)
      phi += potentialAt(halo.mass ?? 0, halo.rt ?? 0, Math.hypot(x - hx, y - hy), G)
    }
    return 0.5 * (ux * ux + uy * uy) + phi
  }

  private centreOf(source: GalaxySource, members: number[], refX: number, refY: number): [number, number] {
    const period = this.period
    let cx = 0
    let cy = 0
    let weight = 0
    for (const i of members) {
      const w = massWeight(source.mass[i])
      cx += w * nearImage(source.x[i], refX, period)
      cy += w * nearImage(source.y[i], refY, period)
      weight += w
    }
    cx /= weight
    cy /= weight
    let inside = members
    let radius = Infinity
    for (let pass = 0; pass < 8 && inside.length > BIND.shrinkFloor; pass++) {
      const dist = inside.map((i) => Math.hypot(nearImage(source.x[i], cx, period) - cx, nearImage(source.y[i], cy, period) - cy))
      radius = BIND.shrink * (Number.isFinite(radius) ? radius : Math.max(...dist))
      const next = inside.filter((_, k) => dist[k] <= radius)
      if (next.length < BIND.shrinkFloor) {
        break
      }
      let sx = 0
      let sy = 0
      let sw = 0
      for (const i of next) {
        const w = massWeight(source.mass[i])
        sx += w * nearImage(source.x[i], cx, period)
        sy += w * nearImage(source.y[i], cy, period)
        sw += w
      }
      cx = sx / sw
      cy = sy / sw
      inside = next
    }
    return [cx, cy]
  }

  private wellOf(source: GalaxySource, members: number[], core: number[], refX: number, refY: number): Well {
    const period = this.period
    const body = core.length >= MIN_CORE ? core : members
    const [cx, cy] = this.centreOf(source, body, refX, refY)
    const coreRadius = Math.max(median(body.map((i) => Math.hypot(nearImage(source.x[i], cx, period) - cx, nearImage(source.y[i], cy, period) - cy))), GAME_SIM.softening)
    const aperture = BIND.aperture * coreRadius
    const near: number[] = []
    const radii: number[] = []
    let vx = 0
    let vy = 0
    let vw = 0
    for (let j = 0; j < source.count; j++) {
      const m = source.mass[j]
      if (!(m > 0) || source.kind[j] === Kind.Halo) {
        continue
      }
      const r = Math.hypot(nearImage(source.x[j], cx, period) - cx, nearImage(source.y[j], cy, period) - cy)
      if (r >= aperture) {
        continue
      }
      near.push(j)
      radii.push(r)
      if (r <= coreRadius) {
        vx += m * source.vx[j]
        vy += m * source.vy[j]
        vw += m
      }
    }
    const inHalos: number[] = []
    this.halos.forEach((halo, h) => {
      const M = halo.mass ?? 0
      const rt = halo.rt ?? 0
      if (!(M > 0) || !(rt > 0)) {
        return
      }
      const d = Math.hypot(nearImage(halo.x, cx, period) - cx, nearImage(halo.y, cy, period) - cy)
      if (d >= aperture) {
        return
      }
      inHalos.push(h)
      const anchor = halo.anchorId === undefined ? undefined : this.index.get(halo.anchorId)
      if (anchor !== undefined && d <= coreRadius) {
        const m = M * enclosedFraction(coreRadius / rt)
        vx += m * source.vx[anchor]
        vy += m * source.vy[anchor]
        vw += m
      }
    })
    if (vw > 0) {
      vx /= vw
      vy /= vw
    }
    const order = near.map((_, k) => k).sort((a, b) => radii[a] - radii[b])
    const n = order.length
    const sortedR = new Float64Array(n)
    const inner = new Float64Array(n)
    const outer = new Float64Array(n)
    let mass = 0
    for (let k = 0; k < n; k++) {
      sortedR[k] = radii[order[k]]
      mass += source.mass[near[order[k]]]
      inner[k] = mass
    }
    let tail = 0
    for (let k = n - 1; k >= 0; k--) {
      const r = sortedR[k]
      tail += source.mass[near[order[k]]] / Math.sqrt(r * r + SOFT2)
      outer[k] = tail
    }
    return { cx, cy, vx, vy, core: coreRadius, aperture, mass, n, radii: sortedR, inner, outer, halos: inHalos, count: members.length, root: 0 }
  }
}
