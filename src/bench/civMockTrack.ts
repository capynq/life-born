import type { LightRow, MockData, Snap } from './civMockData'

/* Where each recorded light is at any game time. The recording keeps a light only at its first and last sight and at the reference marks, so the path between two such anchors is rebuilt: in its galaxy's frame (radius and shortest-arc angle about the galaxy centre, which the 10 s snaps give at every moment) when the galaxy is the same at both anchors, else in comoving box coordinates. */

export interface Anchor {
  t: number
  x: number
  y: number
  key: number
}

export interface Spot {
  x: number
  y: number
}

export interface GalaxyInfo {
  key: number
  radius: number
  core: number
  spacing: number
  lights: number
}

export function wrap(delta: number, size: number): number {
  return size > 0 ? delta - size * Math.round(delta / size) : delta
}

function anchorsOf(row: LightRow): Anchor[] {
  const list: Anchor[] = [{ t: row.first, x: row.xFirst, y: row.yFirst, key: row.keyFirst }]
  for (const [ref, [x, y, key]] of Object.entries(row.at)) {
    list.push({ t: Number(ref), x, y, key })
  }
  list.push({ t: row.last, x: row.xLast, y: row.yLast, key: row.keyLast })
  list.sort((a, b) => a.t - b.t)
  return list.filter((a, i) => i === 0 || a.t - list[i - 1].t > 1e-6)
}

export class Track {
  readonly lights: readonly LightRow[]
  readonly anchors: Anchor[][]
  readonly indexOfSys = new Map<number, number>()
  private readonly snaps: Snap[]
  private readonly merges: MockData['recording']['merges']

  constructor(data: MockData) {
    this.lights = data.recording.lights
    this.snaps = data.recording.snaps
    this.merges = data.recording.merges
    this.anchors = this.lights.map(anchorsOf)
    this.lights.forEach((row, i) => this.indexOfSys.set(row.sys, i))
  }

  resolve(key: number, t: number): number {
    let at = key
    for (let hop = 0; hop < 16; hop++) {
      const next = this.merges.find((m) => m.from === at && m.t <= t + 1e-6)
      if (next === undefined || next.to < 0) {
        return at
      }
      at = next.to
    }
    return at
  }

  private snapPair(t: number): { a: Snap; b: Snap; f: number } {
    const snaps = this.snaps
    let lo = 0
    let hi = snaps.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (snaps[mid].t <= t) {
        lo = mid
      } else {
        hi = mid
      }
    }
    const a = snaps[lo]
    const b = snaps[hi]
    const span = b.t - a.t
    return { a, b, f: span > 0 ? Math.min(1, Math.max(0, (t - a.t) / span)) : 0 }
  }

  box(t: number): { size: number; lowX: number; lowY: number } {
    const { a, b, f } = this.snapPair(t)
    return { size: a.size + (b.size - a.size) * f, lowX: a.lowX + (b.lowX - a.lowX) * f, lowY: a.lowY + (b.lowY - a.lowY) * f }
  }

  centre(key: number, t: number, out: Spot): boolean {
    const { a, b, f } = this.snapPair(t)
    const ga = a.galaxies[String(key)]
    const gb = b.galaxies[String(key)]
    if (ga === undefined && gb === undefined) {
      return false
    }
    if (ga === undefined || gb === undefined) {
      const g = ga ?? gb
      out.x = g[0]
      out.y = g[1]
      return true
    }
    out.x = ga[0] + wrap(gb[0] - ga[0], a.size) * f
    out.y = ga[1] + wrap(gb[1] - ga[1], a.size) * f
    return true
  }

  stars(key: number, t: number): number {
    const g = this.snapPair(t).a.galaxies[String(key)]
    return g === undefined ? 0 : g[3]
  }

  isBig(key: number, t: number): boolean {
    const g = this.snapPair(t).a.galaxies[String(key)]
    return g !== undefined && g[4] === 1
  }

  liveKeys(t: number): number[] {
    return Object.keys(this.snapPair(t).a.galaxies).map(Number)
  }

  private readonly ca = { x: 0, y: 0 }
  private readonly cb = { x: 0, y: 0 }
  private readonly ct = { x: 0, y: 0 }

  private inFrame(a: Anchor, b: Anchor): boolean {
    return a.key >= 0 && b.key >= 0 && this.resolve(a.key, b.t) === this.resolve(b.key, b.t)
  }

  at(index: number, t: number, out: Spot): boolean {
    const list = this.anchors[index]
    const row = this.lights[index]
    if (t < row.first - 1e-6 || t > row.last + 1e-6) {
      return false
    }
    let j = 0
    while (j < list.length - 2 && list[j + 1].t < t) {
      j++
    }
    const a = list[j]
    const b = list[Math.min(j + 1, list.length - 1)]
    if (b.t - a.t < 1e-6) {
      out.x = a.x
      out.y = a.y
      return true
    }
    const f = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)))
    const boxA = this.box(a.t)
    if (this.inFrame(a, b)) {
      const keyT = this.resolve(a.key, t)
      const keyB = this.resolve(b.key, b.t)
      if (this.centre(a.key, a.t, this.ca) && this.centre(keyB, b.t, this.cb) && this.centre(keyT, t, this.ct)) {
        const boxB = this.box(b.t)
        const ax = wrap(a.x - this.ca.x, boxA.size)
        const ay = wrap(a.y - this.ca.y, boxA.size)
        const bx = wrap(b.x - this.cb.x, boxB.size)
        const by = wrap(b.y - this.cb.y, boxB.size)
        const ra = Math.hypot(ax, ay)
        const rb = Math.hypot(bx, by)
        const turn = Math.atan2(ax * by - ay * bx, ax * bx + ay * by)
        const angle = Math.atan2(ay, ax) + turn * f
        const radius = ra + (rb - ra) * f
        out.x = this.ct.x + Math.cos(angle) * radius
        out.y = this.ct.y + Math.sin(angle) * radius
        return true
      }
    }
    const boxB = this.box(b.t)
    const boxT = this.box(t)
    const ux = wrap((b.x - boxB.lowX) / boxB.size - (a.x - boxA.lowX) / boxA.size, 1)
    const uy = wrap((b.y - boxB.lowY) / boxB.size - (a.y - boxA.lowY) / boxA.size, 1)
    out.x = boxT.lowX + ((a.x - boxA.lowX) / boxA.size + ux * f) * boxT.size
    out.y = boxT.lowY + ((a.y - boxA.lowY) / boxA.size + uy * f) * boxT.size
    return true
  }

  galaxyInfo(key: number, t: number): GalaxyInfo {
    const spots: Spot[] = []
    const here: Spot = { x: 0, y: 0 }
    const mid: Spot = { x: 0, y: 0 }
    const known = this.centre(key, t, mid)
    const size = this.box(t).size
    for (let i = 0; i < this.lights.length; i++) {
      if (known && this.at(i, t, here) && this.owns(i, key, t)) {
        spots.push({ x: wrap(here.x - mid.x, size), y: wrap(here.y - mid.y, size) })
      }
    }
    if (spots.length < 3) {
      return { key, radius: 200, core: 80, spacing: 12, lights: spots.length }
    }
    const radii = spots.map((s) => Math.hypot(s.x, s.y)).sort((p, q) => p - q)
    const gaps: number[] = []
    for (let i = 0; i < Math.min(spots.length, 160); i++) {
      let best = Infinity
      for (let j = 0; j < spots.length; j++) {
        if (j !== i) {
          best = Math.min(best, Math.hypot(spots[i].x - spots[j].x, spots[i].y - spots[j].y))
        }
      }
      gaps.push(best)
    }
    gaps.sort((p, q) => p - q)
    return { key, radius: radii[Math.floor(radii.length * 0.8)], core: radii[Math.floor(radii.length * 0.55)], spacing: gaps[gaps.length >> 1], lights: spots.length }
  }

  keyAt(index: number, t: number): number {
    const list = this.anchors[index]
    let best = list[0]
    for (const a of list) {
      if (Math.abs(a.t - t) < Math.abs(best.t - t)) {
        best = a
      }
    }
    return best.key < 0 ? -1 : this.resolve(best.key, t)
  }

  private owns(index: number, key: number, t: number): boolean {
    return this.keyAt(index, t) === this.resolve(key, t)
  }
}
