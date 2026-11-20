import { ClusterFinder, summarize, type GalaxySource, type Summary } from './cluster'
import { identityOf, type Identity } from './names'
import { nearestHalo, type HaloHint } from './haloRows'
import { classify, settleMorph, shapeOf, sizeClassOf, type MorphTrack, type Morphology, type Shape, type SizeClass } from './morphology'

export const RUN_INTERVAL_MS = 2000
export const RUN_WALL_FLOOR_MS = 250
export const RUN_SIM_STEP_S = 16
export const INHERIT_SHARE = 0.5
export const MERGE_SHARE = 0.3
export const MERGE_MIN_MEMBERS = 12
export const MERGE_MIN_AGE_S = 30
export const MERGE_QUIET_S = 60
export const MERGE_MIN_AGE_RUNS = 15
export const MERGE_QUIET_RUNS = 30
export const HALO_NAME_LIMIT = 256

export interface Galaxy {
  established?: boolean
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
  oneWay?: number
  bar?: number
  spiral?: number
  barNoise?: number
  spiralNoise?: number
  axisRatio: number
  size: SizeClass
}

export type GalaxyEvent =
  | { type: 'formed'; name: string }
  | { type: 'merged'; into: string; absorbed: string }
  | { type: 'absorbed'; into: string; absorbed: string }
  | { type: 'dispersed'; name: string }

export function shouldRunTracker(
  wallNow: number,
  lastWall: number,
  simNow: number,
  lastSim: number,
  simStep: number = RUN_SIM_STEP_S,
): boolean {
  if (simNow < lastSim) {
    return true
  }
  const wall = wallNow - lastWall
  if (wall >= RUN_INTERVAL_MS) {
    return true
  }
  return wall >= RUN_WALL_FLOOR_MS && simNow - lastSim >= simStep
}

interface Candidate {
  ids: number[]
  members: Set<number>
  summary: Summary
  shape: Shape
}

function haloKey(uid: number): number {
  return -1 - uid
}

interface HeldJoin {
  winnerUid: number
  into: string
  absorbed: Galaxy
  major: boolean
  quietSince: number
  quietRun: number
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

export function overlapMatrix(candidates: readonly (readonly number[])[], previous: readonly ReadonlySet<number>[]): number[][] {
  const owner = new Map<number, number>()
  previous.forEach((members, pi) => {
    for (const id of members) {
      owner.set(id, pi)
    }
  })
  return candidates.map((ids) => {
    const row = previous.map(() => 0)
    for (const id of ids) {
      const pi = owner.get(id)
      if (pi !== undefined) {
        row[pi]++
      }
    }
    return row
  })
}

function haloOwners(candidates: readonly Candidate[], halos: readonly HaloHint[]): Map<number, number> {
  const owners = new Map<number, number>()
  if (halos.length === 0) {
    return owners
  }
  candidates.forEach((c, ci) => {
    const hint = nearestHalo(c.summary.cx, c.summary.cy, halos)
    if (hint === undefined) {
      return
    }
    const best = owners.get(hint.uid)
    if (best === undefined || c.ids.length > candidates[best].ids.length) {
      owners.set(hint.uid, ci)
    }
  })
  return owners
}

function successorOf(gone: Galaxy, galaxies: readonly Galaxy[]): Galaxy | undefined {
  const ids = [...gone.members]
  let best: Galaxy | undefined
  let bestShared = 0
  for (const g of galaxies) {
    const shared = overlapOf(ids, g.members)
    if (shared > bestShared) {
      best = g
      bestShared = shared
    }
  }
  return best !== undefined && bestShared >= INHERIT_SHARE * gone.count ? best : undefined
}

interface SerialGalaxy extends Omit<Galaxy, 'members'> {
  members: number[]
}

interface SerialJoin {
  winnerUid: number
  into: string
  absorbed: SerialGalaxy
  major: boolean
  quietSince: number
  quietRun: number
}

export interface GalaxyTrackerState {
  galaxies: SerialGalaxy[]
  held: SerialJoin[]
  born: [number, { time: number; run: number }][]
  run: number
  loud: number[]
  settled: [number, number][]
  initial: number[]
  started: boolean
  lastTime: number | null
  rewindCount: number
  nextUid: number
  haloNames: [number, Identity][]
  covering: [number, number][]
  morphs?: [number, MorphTrack][]
}

function serialGalaxy(g: Galaxy): SerialGalaxy {
  return { ...g, members: [...g.members] }
}

function galaxyOfSerial(g: SerialGalaxy): Galaxy {
  return { ...g, members: new Set(g.members) }
}

export class GalaxyTracker {
  private readonly finder = new ClusterFinder()
  private galaxies: Galaxy[] = []
  private held: HeldJoin[] = []
  private readonly born = new Map<number, { time: number; run: number }>()
  private run = 0
  private readonly loud = new Set<number>()
  private readonly settled = new Map<number, number>()
  private readonly initial = new Set<number>()
  private started = false
  private lastRunMs = Number.NEGATIVE_INFINITY
  private lastTime = Number.NEGATIVE_INFINITY
  private lastRunSim = Number.NEGATIVE_INFINITY
  private rewindCount = 0
  private nextUid = 1
  private readonly haloNames = new Map<number, Identity>()
  private covering = new Map<number, number>()
  private readonly morphs = new Map<number, MorphTrack>()

  constructor(
    private readonly worldSeed: number,
    private readonly runSimStep: number = RUN_SIM_STEP_S,
  ) {}

  get list(): readonly Galaxy[] {
    return this.galaxies
  }

  get announced(): readonly Galaxy[] {
    return this.galaxies.filter((g) => this.loud.has(g.uid))
  }

  get established(): boolean {
    return this.galaxies.some((g) => this.lived(g.uid, this.lastTime, MERGE_MIN_AGE_S, MERGE_MIN_AGE_RUNS))
  }

  isEstablished(uid: number): boolean {
    return this.settled.has(uid)
  }

  get rewinds(): number {
    return this.rewindCount
  }

  get linkWorld(): number {
    return this.finder.linkLength
  }

  find(uid: number): Galaxy | undefined {
    return this.galaxies.find((g) => g.uid === uid)
  }

  haloName(uid: number): string | undefined {
    return this.haloNames.get(uid)?.name
  }

  coveringHalo(galaxyUid: number): number | undefined {
    return this.covering.get(galaxyUid)
  }

  galaxyNameOfBody(id: number): string | undefined {
    return this.galaxies.find((g) => g.members.has(id))?.name
  }

  exportState(): GalaxyTrackerState {
    return {
      galaxies: this.galaxies.map(serialGalaxy),
      held: this.held.map((j) => ({ ...j, absorbed: serialGalaxy(j.absorbed) })),
      born: [...this.born].map(([uid, birth]): [number, { time: number; run: number }] => [uid, { ...birth }]),
      run: this.run,
      loud: [...this.loud],
      settled: [...this.settled],
      initial: [...this.initial],
      started: this.started,
      lastTime: Number.isFinite(this.lastTime) ? this.lastTime : null,
      rewindCount: this.rewindCount,
      nextUid: this.nextUid,
      haloNames: [...this.haloNames].map(([uid, identity]): [number, Identity] => [uid, { ...identity }]),
      covering: [...this.covering],
      morphs: [...this.morphs].map(([uid, track]): [number, MorphTrack] => [uid, { ...track }]),
    }
  }

  importState(state: GalaxyTrackerState): void {
    this.finder.reset()
    this.galaxies = state.galaxies.map(galaxyOfSerial)
    this.held = state.held.map((j) => ({ ...j, absorbed: galaxyOfSerial(j.absorbed) }))
    this.born.clear()
    for (const [uid, birth] of state.born) {
      this.born.set(uid, { ...birth })
    }
    this.run = state.run
    this.loud.clear()
    for (const uid of state.loud) {
      this.loud.add(uid)
    }
    this.settled.clear()
    for (const [uid, time] of state.settled) {
      this.settled.set(uid, time)
    }
    this.initial.clear()
    for (const uid of state.initial) {
      this.initial.add(uid)
    }
    this.started = state.started
    this.lastRunMs = Number.NEGATIVE_INFINITY
    this.lastRunSim = Number.NEGATIVE_INFINITY
    this.lastTime = state.lastTime ?? Number.NEGATIVE_INFINITY
    this.rewindCount = state.rewindCount
    this.nextUid = state.nextUid
    this.haloNames.clear()
    for (const [uid, identity] of state.haloNames) {
      this.haloNames.set(uid, { ...identity })
    }
    this.covering = new Map(state.covering)
    this.morphs.clear()
    for (const g of this.galaxies) {
      this.morphs.set(g.uid, { morph: g.morph, pending: g.morph, wins: 0 })
    }
    for (const [uid, track] of state.morphs ?? []) {
      this.morphs.set(uid, { ...track })
    }
  }

  observe(source: GalaxySource, time: number, nowMs: number, halos: readonly HaloHint[] = []): GalaxyEvent[] | null {
    if (!shouldRunTracker(nowMs, this.lastRunMs, time, this.lastRunSim, this.runSimStep)) {
      return null
    }
    this.lastRunMs = nowMs
    this.lastRunSim = time
    this.run++
    if (time < this.lastTime) {
      this.rewindCount++
      this.galaxies = []
      this.held = []
      this.born.clear()
      this.loud.clear()
      this.settled.clear()
      this.initial.clear()
      this.haloNames.clear()
      this.covering = new Map()
      this.morphs.clear()
      this.started = false
    }
    this.lastTime = time

    const candidates = this.finder
      .find(source, { previous: this.galaxies, halos, time })
      .map((members) => this.candidateOf(source, members))
      .sort((a, b) => b.ids.length - a.ids.length || a.summary.anchorId - b.summary.anchorId)
    const previous = this.galaxies
    const events: GalaxyEvent[] = []
    const claimed = previous.map(() => false)
    const overlaps = overlapMatrix(
      candidates.map((c) => c.ids),
      previous.map((p) => p.members),
    )
    const heirs: (Galaxy | undefined)[] = candidates.map(() => undefined)

    const joins: HeldJoin[] = []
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
        joins.push(this.joinOf(winner, previous[pi], time))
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

    const returned = new Map<number, Galaxy>()
    const reversed = new Set<HeldJoin>()
    const pool = [...this.held, ...joins]
    candidates.forEach((c, ci) => {
      if (heirs[ci] !== undefined) {
        return
      }
      const join = pool.find(
        (j) => !reversed.has(j) && overlapOf(c.ids, j.absorbed.members) >= INHERIT_SHARE * j.absorbed.count,
      )
      if (join !== undefined) {
        reversed.add(join)
        returned.set(ci, join.absorbed)
      }
    })
    let kept = this.held.filter((j) => !reversed.has(j))
    for (const j of joins) {
      if (reversed.has(j)) {
        continue
      }
      if (j.major) {
        kept = kept.map((h) => (h.winnerUid === j.winnerUid ? { ...h, quietSince: time, quietRun: this.run } : h))
      }
      kept.push(j)
    }
    this.held = kept

    previous.forEach((p, pi) => {
      if (claimed[pi]) {
        return
      }
      if (this.loud.has(p.uid) || (this.initial.has(p.uid) && this.lived(p.uid, time, MERGE_MIN_AGE_S, MERGE_MIN_AGE_RUNS))) {
        events.push({ type: 'dispersed', name: p.name })
      }
      this.loud.delete(p.uid)
    })

    const owners = haloOwners(candidates, halos)
    this.galaxies = candidates.map((c, ci) => {
      const given = heirs[ci] ?? returned.get(ci)
      if (given !== undefined) {
        return this.galaxyOf(c, given.uid, given.name, given.tag)
      }
      const identity = this.identityFor(c.summary, ci, owners, halos)
      const uid = this.nextUid++
      this.born.set(uid, { time, run: this.run })
      if (!this.started) {
        this.initial.add(uid)
      }
      return this.galaxyOf(c, uid, identity.name, identity.tag)
    })
    this.started = true
    this.bindHalos(halos)

    for (const uid of [...this.settled.keys()]) {
      if (!this.galaxies.some((g) => g.uid === uid)) {
        this.settled.delete(uid)
      }
    }
    for (const g of this.galaxies) {
      const previous = this.morphs.get(g.uid)
      const observed = classify({ vOverSigma: g.vOverSigma, oneWay: g.oneWay ?? 0, axisRatio: g.axisRatio, bar: g.bar ?? 0, spiral: g.spiral ?? 0, barNoise: g.barNoise ?? 1, spiralNoise: g.spiralNoise ?? 1 }, previous?.morph)
      const track = settleMorph(previous, observed)
      this.morphs.set(g.uid, track)
      g.morph = track.morph
    }
    for (const uid of [...this.morphs.keys()]) {
      if (!this.galaxies.some((g) => g.uid === uid)) {
        this.morphs.delete(uid)
      }
    }

    for (const g of this.galaxies) {
      if (!this.settled.has(g.uid) && this.lived(g.uid, time, MERGE_MIN_AGE_S, MERGE_MIN_AGE_RUNS)) {
        this.settled.set(g.uid, time)
      }
      g.established = this.settled.has(g.uid)
    }

    for (const g of this.galaxies) {
      if (
        !this.loud.has(g.uid) &&
        g.count >= MERGE_MIN_MEMBERS &&
        this.lived(g.uid, time, MERGE_MIN_AGE_S, MERGE_MIN_AGE_RUNS)
      ) {
        this.loud.add(g.uid)
        events.push({ type: 'formed', name: g.name })
      }
    }

    this.held = this.held.map((j) => {
      if (this.galaxies.some((g) => g.uid === j.winnerUid)) {
        return j
      }
      const gone = previous.find((p) => p.uid === j.winnerUid)
      const heir = gone === undefined ? undefined : successorOf(gone, this.galaxies)
      return heir === undefined ? j : { ...j, winnerUid: heir.uid, into: heir.name }
    })

    this.held = this.held.filter((j) => {
      if (!this.galaxies.some((g) => g.uid === j.winnerUid)) {
        if (this.loud.has(j.absorbed.uid)) {
          events.push({ type: 'dispersed', name: j.absorbed.name })
        }
        return false
      }
      if (!this.quiet(j, time)) {
        return true
      }
      if (j.major) {
        events.push({ type: 'merged', into: j.into, absorbed: j.absorbed.name })
      } else if (this.loud.has(j.absorbed.uid)) {
        events.push({ type: 'absorbed', into: j.into, absorbed: j.absorbed.name })
      }
      return false
    })
    this.prune()
    return events
  }

  private identityFor(summary: Summary, ci: number, owners: ReadonlyMap<number, number>, halos: readonly HaloHint[]): Identity {
    const hint = nearestHalo(summary.cx, summary.cy, halos)
    if (hint === undefined || owners.get(hint.uid) !== ci) {
      return identityOf(this.worldSeed, summary.anchorId)
    }
    return this.haloNames.get(hint.uid) ?? identityOf(this.worldSeed, haloKey(hint.uid))
  }

  private bindHalos(halos: readonly HaloHint[]): void {
    this.covering = new Map()
    const largest = new Map<number, Galaxy>()
    for (const g of this.galaxies) {
      const hint = nearestHalo(g.cx, g.cy, halos)
      if (hint === undefined) {
        continue
      }
      this.covering.set(g.uid, hint.uid)
      const current = largest.get(hint.uid)
      if (current === undefined || g.count > current.count || (g.count === current.count && g.uid < current.uid)) {
        largest.set(hint.uid, g)
      }
    }
    for (const [haloUid, g] of largest) {
      this.nameHalo(haloUid, g.name, g.tag)
    }
  }

  private nameHalo(uid: number, name: string, tag: string): void {
    this.haloNames.delete(uid)
    this.haloNames.set(uid, { name, tag })
    while (this.haloNames.size > HALO_NAME_LIMIT) {
      const oldest = this.haloNames.keys().next()
      if (oldest.done === true) {
        break
      }
      this.haloNames.delete(oldest.value)
    }
  }

  private joinOf(winner: Galaxy, absorbed: Galaxy, time: number): HeldJoin {
    return {
      winnerUid: winner.uid,
      into: winner.name,
      absorbed,
      major: this.isMajorJoin(winner, absorbed, time),
      quietSince: time,
      quietRun: this.run,
    }
  }

  private prune(): void {
    const keep = new Set<number>(this.galaxies.map((g) => g.uid))
    for (const j of this.held) {
      keep.add(j.winnerUid)
      keep.add(j.absorbed.uid)
    }
    for (const uid of this.born.keys()) {
      if (!keep.has(uid)) {
        this.born.delete(uid)
      }
    }
    for (const uid of this.loud) {
      if (!keep.has(uid)) {
        this.loud.delete(uid)
      }
    }
    for (const uid of this.initial) {
      if (!keep.has(uid)) {
        this.initial.delete(uid)
      }
    }
  }

  private galaxyOf(c: Candidate, uid: number, name: string, tag: string): Galaxy {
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
      oneWay: c.shape.oneWay,
      bar: c.shape.bar,
      spiral: c.shape.spiral,
      barNoise: c.shape.barNoise,
      spiralNoise: c.shape.spiralNoise,
      axisRatio: c.shape.axisRatio,
      size: sizeClassOf(c.ids.length),
    }
  }

  private lived(uid: number, time: number, seconds: number, runs: number): boolean {
    const birth = this.born.get(uid)
    if (birth === undefined) {
      return false
    }
    return Math.max(0, time - birth.time) >= seconds && this.run - birth.run >= runs
  }

  private quiet(join: HeldJoin, time: number): boolean {
    return Math.max(0, time - join.quietSince) >= MERGE_QUIET_S && this.run - join.quietRun >= MERGE_QUIET_RUNS
  }

  private isMajorJoin(winner: Galaxy, absorbed: Galaxy, time: number): boolean {
    return (
      winner.count >= MERGE_MIN_MEMBERS &&
      absorbed.count >= MERGE_MIN_MEMBERS &&
      this.lived(winner.uid, time, MERGE_MIN_AGE_S, MERGE_MIN_AGE_RUNS) &&
      this.lived(absorbed.uid, time, MERGE_MIN_AGE_S, MERGE_MIN_AGE_RUNS)
    )
  }

  private candidateOf(source: GalaxySource, members: number[]): Candidate {
    const summary = summarize(source, members)
    const shape = shapeOf(source, members, summary.cx, summary.cy, summary.vx, summary.vy)
    return { ids: summary.ids, members: new Set(summary.ids), summary, shape }
  }
}
