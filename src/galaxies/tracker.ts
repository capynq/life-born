import { ClusterFinder, summarize, type GalaxySource, type Summary } from './cluster'
import { identityOf } from './names'
import { shapeOf, sizeClassOf, type Morphology, type Shape, type SizeClass } from './morphology'

export const RUN_INTERVAL_MS = 2000
export const INHERIT_SHARE = 0.5
export const MERGE_SHARE = 0.3
export const MERGE_MIN_MEMBERS = 12
export const MERGE_MIN_AGE_S = 30
export const MERGE_QUIET_S = 60

export interface Galaxy {
  uid: number
  name: string
  tag: string
  anchorId: number
  count: number
  members: ReadonlySet<number>
  cx: number
  cy: number
  vx: number
  vy: number
  stellarMass: number
  stars: number
  whiteDwarfs: number
  neutronStars: number
  blackHoles: number
  radius: number
  morph: Morphology
  vOverSigma: number
  axisRatio: number
  size: SizeClass
}

export type GalaxyEvent =
  | { type: 'formed'; name: string }
  | { type: 'merged'; into: string; absorbed: string }
  | { type: 'absorbed'; into: string; absorbed: string }
  | { type: 'dispersed'; name: string }

interface Candidate {
  ids: number[]
  members: Set<number>
  summary: Summary
  shape: Shape
}

interface HeldJoin {
  winnerUid: number
  into: string
  absorbed: Galaxy
  major: boolean
  quietSince: number
}

interface Join {
  winner: Galaxy
  absorbed: Galaxy
}

function overlapOf(ids: readonly number[], members: ReadonlySet<number>): number {
  let shared = 0
  for (const id of ids) {
    if (members.has(id)) {
      shared++
    }
  }
  return shared
}

export class GalaxyTracker {
  private readonly finder = new ClusterFinder()
  private galaxies: Galaxy[] = []
  private held: HeldJoin[] = []
  private readonly born = new Map<number, number>()
  private lastRunMs = Number.NEGATIVE_INFINITY
  private lastTime = Number.NEGATIVE_INFINITY
  private nextUid = 1

  constructor(private readonly worldSeed: number) {}

  get list(): readonly Galaxy[] {
    return this.galaxies
  }

  get linkWorld(): number {
    return this.finder.linkLength
  }

  find(uid: number): Galaxy | undefined {
    return this.galaxies.find((g) => g.uid === uid)
  }

  observe(source: GalaxySource, time: number, nowMs: number): GalaxyEvent[] | null {
    if (nowMs - this.lastRunMs < RUN_INTERVAL_MS) {
      return null
    }
    this.lastRunMs = nowMs
    if (time < this.lastTime) {
      this.galaxies = []
      this.held = []
      this.born.clear()
    }
    this.lastTime = time

    const candidates = this.finder
      .find(source)
      .map((members) => this.candidateOf(source, members))
      .sort((a, b) => b.ids.length - a.ids.length || a.summary.anchorId - b.summary.anchorId)
    const previous = this.galaxies
    const events: GalaxyEvent[] = []
    const claimed = previous.map(() => false)
    const overlaps = candidates.map((c) => previous.map((p) => overlapOf(c.ids, p.members)))
    const heirs: (Galaxy | undefined)[] = candidates.map(() => undefined)

    const splitting = new Set<number>()
    previous.forEach((p, pi) => {
      const sharing = overlaps.filter((row) => row[pi] >= MERGE_SHARE * p.count).length
      if (sharing >= 2) {
        splitting.add(p.uid)
      }
    })
    const orphans = this.held.filter((j) => splitting.has(j.winnerUid))
    this.held = this.held.filter((j) => !splitting.has(j.winnerUid))

    const joins: Join[] = []
    candidates.forEach((_, ci) => {
      const hits: number[] = []
      previous.forEach((p, pi) => {
        if (!claimed[pi] && p.count > 0 && overlaps[ci][pi] >= MERGE_SHARE * p.count) {
          hits.push(pi)
        }
      })
      if (hits.length < 2) {
        return
      }
      hits.sort((a, b) => previous[b].count - previous[a].count || a - b)
      const winner = previous[hits[0]]
      heirs[ci] = winner
      claimed[hits[0]] = true
      for (const pi of hits.slice(1)) {
        claimed[pi] = true
        joins.push({ winner, absorbed: previous[pi] })
      }
    })

    const pairs: { ci: number; pi: number; shared: number }[] = []
    candidates.forEach((_, ci) => {
      if (heirs[ci] !== undefined) {
        return
      }
      previous.forEach((p, pi) => {
        const shared = overlaps[ci][pi]
        if (!claimed[pi] && shared > 0 && shared >= INHERIT_SHARE * p.count) {
          pairs.push({ ci, pi, shared })
        }
      })
    })
    pairs.sort((a, b) => b.shared - a.shared || a.ci - b.ci || a.pi - b.pi)
    for (const pair of pairs) {
      if (heirs[pair.ci] !== undefined || claimed[pair.pi]) {
        continue
      }
      heirs[pair.ci] = previous[pair.pi]
      claimed[pair.pi] = true
    }

    for (const { winner, absorbed } of joins) {
      this.held = this.held.map((j) => (j.winnerUid === winner.uid ? { ...j, quietSince: time } : j))
      this.held.push({
        winnerUid: winner.uid,
        into: winner.name,
        absorbed,
        major: this.isMajorJoin(winner, absorbed, time),
        quietSince: time,
      })
    }

    previous.forEach((p, pi) => {
      if (!claimed[pi]) {
        events.push({ type: 'dispersed', name: p.name })
      }
    })

    const returnable = [...orphans]
    this.galaxies = candidates.map((c, ci) => {
      const heir = heirs[ci]
      let uid: number
      let name: string
      let tag: string
      if (heir !== undefined) {
        uid = heir.uid
        name = heir.name
        tag = heir.tag
      } else {
        const back = returnable.findIndex((j) => overlapOf(c.ids, j.absorbed.members) >= INHERIT_SHARE * j.absorbed.count)
        if (back >= 0) {
          const [returned] = returnable.splice(back, 1)
          uid = returned.absorbed.uid
          name = returned.absorbed.name
          tag = returned.absorbed.tag
        } else {
          const identity = identityOf(this.worldSeed, c.summary.anchorId)
          uid = this.nextUid++
          name = identity.name
          tag = identity.tag
          this.born.set(uid, time)
          events.push({ type: 'formed', name })
        }
      }
      return {
        uid,
        name,
        tag,
        anchorId: c.summary.anchorId,
        count: c.ids.length,
        members: c.members,
        cx: c.summary.cx,
        cy: c.summary.cy,
        vx: c.summary.vx,
        vy: c.summary.vy,
        stellarMass: c.summary.stellarMass,
        stars: c.summary.stars,
        whiteDwarfs: c.summary.whiteDwarfs,
        neutronStars: c.summary.neutronStars,
        blackHoles: c.summary.blackHoles,
        radius: c.summary.radius,
        morph: c.shape.morph,
        vOverSigma: c.shape.vOverSigma,
        axisRatio: c.shape.axisRatio,
        size: sizeClassOf(c.ids.length),
      }
    })

    this.held = this.held.filter((j) => {
      if (!this.galaxies.some((g) => g.uid === j.winnerUid)) {
        return false
      }
      if (time - j.quietSince < MERGE_QUIET_S) {
        return true
      }
      const kind = j.major ? 'merged' : 'absorbed'
      events.push({ type: kind, into: j.into, absorbed: j.absorbed.name })
      return false
    })
    return events
  }

  private isMajorJoin(winner: Galaxy, absorbed: Galaxy, time: number): boolean {
    return (
      winner.count >= MERGE_MIN_MEMBERS &&
      absorbed.count >= MERGE_MIN_MEMBERS &&
      time - (this.born.get(winner.uid) ?? time) >= MERGE_MIN_AGE_S &&
      time - (this.born.get(absorbed.uid) ?? time) >= MERGE_MIN_AGE_S
    )
  }

  private candidateOf(source: GalaxySource, members: number[]): Candidate {
    const summary = summarize(source, members)
    const shape = shapeOf(source, members, summary.cx, summary.cy, summary.vx, summary.vy)
    return { ids: summary.ids, members: new Set(summary.ids), summary, shape }
  }
}
