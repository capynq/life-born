import type { Galaxy } from '../galaxies/trackerTypes'
import { over } from '../render/glass/ease'
import { RING_ARC_PX, RING_GONE_PX, RING_OFF_PX, RING_REACH, RING_SURE, RING_SURE_S } from '../render/glass/glass.constants'
import type { ShareArc, ShareRing } from '../render/glass/shareRing'
import { wrapDelta } from '../sim/period'
import { flowMulOf } from './civFlow'
import type { CivMapBuilder, CivSceneInput } from './civMap'
import { galaxyShares, homeOnlyHost, type GalaxyShare } from './civShare'

/* The share rings (LB-133): for each tracked galaxy with peoples, seen from afar, who holds how much of it as arcs, in founding order as on the share bar so that no two change places, and where its held stars stand: the ring is centred on their median and reaches past four in five of them, so it never stands beside its galaxy. The shares and each galaxy's held systems are read again only when lights change hands or the galaxy's members change, and then on the tick after the lanes are laid anew, so the two never fall on one tick. */

interface Holding {
  key: string
  systems: number[]
  arcs: { civ: number; share: number; trades: boolean }[]
  /* How far its held stars reach in world units, and when that was read. */
  reach: number
  read: number
}

const middle = (list: readonly number[]): number => Float64Array.from(list).sort()[list.length >> 1]
const NONE: readonly Holding[] = []
const TAU = 2 * Math.PI

export class CivRings {
  private held = new Map<ReadonlySet<number>, Holding>()
  private looseKey = ''
  private loose: readonly Holding[] = []
  private version = -1
  private waits = false

  build(m: CivMapBuilder, input: CivSceneInput): ShareRing[] {
    const { camera, galaxies } = input
    const out: ShareRing[] = []
    if (galaxies === undefined) {
      return out
    }
    this.waits = !m.settled && this.version >= 0 && this.version !== m.shapes.version
    this.version = m.shapes.version
    const kept = new Map<ReadonlySet<number>, Holding>()
    for (const g of galaxies) {
      const x = camera.worldToScreenX(g.cx)
      const y = camera.worldToScreenY(g.cy)
      const reach = g.radius * camera.zoom + RING_OFF_PX
      if (g.radius * camera.zoom * RING_REACH.share > 4 * RING_GONE_PX[1] || x < -reach || y < -reach || x > camera.viewW + reach || y > camera.viewH + reach) {
        continue
      }
      const had = this.held.get(g.members)
      if (had !== undefined && gone(had, input)) {
        kept.set(g.members, had)
        continue
      }
      const holding = this.holdingOf(m, g)
      kept.set(g.members, holding)
      const ring = ringOf(m, input, holding)
      if (ring !== null) {
        out.push(ring)
      }
    }
    this.held = kept
    for (const holding of this.untracked(m, input)) {
      const ring = ringOf(m, input, holding)
      if (ring !== null) {
        out.push(ring)
      }
    }
    return out
  }

  private holdingOf(m: CivMapBuilder, g: Galaxy): Holding {
    const key = `${m.shapes.version}|${g.stars}`
    const had = this.held.get(g.members)
    if (had !== undefined && (this.waits || had.key === key)) {
      return had
    }
    const rows: number[] = []
    for (let r = 0; r < m.book.count; r++) {
      if (!m.book.isMark(r) && g.members.has(m.book.host[r])) {
        rows.push(r)
      }
    }
    return { key, systems: systemsOf(m, rows, (host) => g.members.has(host)), arcs: arcsOf(m, rows, galaxyShares(m.book, g.members, g.stars)), reach: had?.reach ?? 0, read: had?.read ?? 0 }
  }

  /* The galaxies the sim counts and the page does not track: each holds the unclaimed stars of the peoples at home there. */
  private untracked(m: CivMapBuilder, input: CivSceneInput): readonly Holding[] {
    const { galaxies = [], records = [] } = input
    if (this.waits) {
      return this.loose
    }
    if (this.loose.length > 0 && this.loose.every((h) => gone(h, input))) {
      return NONE
    }
    const tracked = new Set(galaxies.map((g) => g.key))
    const loose = records.filter((rec) => !tracked.has(rec.key))
    const key = `${m.shapes.version}|${galaxies.map((g) => g.stars).join()}|${loose.map((rec) => `${rec.key}:${rec.stars}`).join()}`
    if (key === this.looseKey) {
      return this.loose
    }
    this.looseKey = key
    const { book } = m
    const free = (host: number): boolean => !galaxies.some((g) => g.members.has(host))
    this.loose = loose.flatMap((rec) => {
      const homes = [...book.civs.values()].filter((info) => info.galaxy === rec.key).map(homeOnlyHost).filter((host) => host >= 0 && free(host))
      const rows: number[] = []
      for (let r = 0; r < book.count; r++) {
        if (!book.isMark(r) && book.civs.get(book.civ[r])?.galaxy === rec.key && free(book.host[r])) {
          rows.push(r)
        }
      }
      const hosts = new Set([...rows.map((r) => book.host[r]), ...homes])
      return hosts.size === 0 ? [] : [{ key, systems: systemsOf(m, rows, (host) => hosts.has(host)), arcs: arcsOf(m, rows, galaxyShares(book, hosts, rec.stars)), reach: 0, read: 0 }]
    })
    return this.loose
  }
}

/* The systems a galaxy's peoples hold: their settled ones, and the home of a people that has none. */
function systemsOf(m: CivMapBuilder, rows: readonly number[], inside: (host: number) => boolean): number[] {
  const { book } = m
  const homes = [...book.civs.values()].filter((info) => inside(homeOnlyHost(info))).map((info) => book.capitalSysOf(info))
  return [...new Set([...rows.map((r) => book.sys[r]), ...homes.filter((sys) => sys >= 0)])]
}

function arcsOf(m: CivMapBuilder, rows: readonly number[], shares: GalaxyShare): Holding['arcs'] {
  const mine = new Set(rows)
  const { routes, routeCount } = m.shapes
  const trading = new Set<number>()
  for (let k = 0; k < routeCount; k++) {
    if (mine.has(routes[2 * k]) && mine.has(routes[2 * k + 1])) {
      trading.add(m.book.civ[routes[2 * k]])
    }
  }
  const whole = Math.max(1, shares.settled + shares.rest)
  return shares.civs.map((c) => ({ civ: c.civ, share: c.here / whole, trades: trading.has(c.civ) }))
}

/* Each arc's part of a ring `round` pixels long: its share, but no shorter than RING_ARC_PX. What that adds comes out of the stars nobody holds and, once those are used up, out of the longer arcs. */
function partsOf(shares: readonly number[], round: number): number[] {
  const least = Math.min(RING_ARC_PX / round, 1 / shares.length)
  const parts = shares.map((s) => Math.max(least, s))
  const over = parts.reduce((sum, p) => sum + p - least, 0)
  const room = 1 - least * parts.length
  return over <= room ? parts : parts.map((p) => least + ((p - least) * room) / over)
}

/* Whether a galaxy was so far open a moment ago that its ring is gone and nothing of it needs reading. */
const gone = (h: Holding, input: CivSceneInput): boolean => h.reach * input.camera.zoom > RING_SURE * RING_GONE_PX[1] && input.at - h.read < RING_SURE_S

/* A holding's middle and reach on screen, from its held stars where they stand now. */
function ringOf(m: CivMapBuilder, input: CivSceneInput, h: Holding): ShareRing | null {
  const { camera } = input
  const wide = camera.period * camera.zoom
  const xs: number[] = []
  const ys: number[] = []
  let ax = Number.NaN
  let ay = Number.NaN
  for (const sys of h.systems) {
    const at = m.screen(input, sys, Infinity)
    if (at === null) {
      continue
    }
    if (Number.isNaN(ax)) {
      ax = at.x
      ay = at.y
    }
    xs.push(wide > 0 ? ax + wrapDelta(at.x - ax, wide) : at.x)
    ys.push(wide > 0 ? ay + wrapDelta(at.y - ay, wide) : at.y)
  }
  if (xs.length === 0) {
    return null
  }
  const x = middle(xs)
  const y = middle(ys)
  const reaches = Float64Array.from(xs, (v, k) => Math.hypot(v - x, ys[k] - y)).sort()
  const reach = reaches[Math.floor(reaches.length * RING_REACH.share)]
  h.reach = reach / camera.zoom
  h.read = input.at
  const alpha = 1 - over(RING_GONE_PX, reach)
  if (alpha <= 0 || x < -RING_OFF_PX || y < -RING_OFF_PX || x > camera.viewW + RING_OFF_PX || y > camera.viewH + RING_OFF_PX) {
    return null
  }
  const r = Math.max(RING_REACH.least, reach * RING_REACH.times + RING_REACH.plus)
  const parts = partsOf(h.arcs.map((a) => a.share), TAU * r)
  let end = 0
  const arcs: ShareArc[] = h.arcs.map((a, k) => ({ civ: a.civ, hue: m.hues.hueOf(a.civ), end: (end += parts[k]), trades: a.trades && flowMulOf(m.book.civs.get(a.civ)?.pattern ?? -1, m.fx.phase.get(a.civ) ?? 0) > 0 }))
  return { x, y, r, alpha, arcs }
}
