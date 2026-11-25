import { ClusterFinder } from './cluster'
import type { GalaxySource } from './cluster'
import type { HaloHint } from './haloRows'
import { classify, settleMorph, type MorphTrack } from './morphology'
import type { Identity } from './names'
import { linkRecords, noteMerge, NO_KEYS } from './trackerKeys'
import { galaxyByName, renameGalaxy } from './trackerNames'
import { resolveKey } from './recordLink'
import { bindHalos, candidateOf, galaxyOf, identityFor, joinOf, lived, prune, quiet } from './trackerLife'
import { haloOwners, overlapMatrix, overlapOf, shouldRunTracker, successorOf, type HeldJoin } from './trackerMatch'
import { galaxyOfSerial, serialGalaxy, type GalaxyTrackerState, type KeyName, type TrackerStore } from './trackerState'
import type { Galaxy, GalaxyEvent } from './trackerTypes'
import { ANNOUNCE_RUNS, INHERIT_SHARE, MERGE_MIN_AGE_RUNS, MERGE_MIN_AGE_S, MERGE_MIN_MEMBERS, MERGE_SHARE, RUN_SIM_STEP_S } from './trackerTypes'

export * from './trackerTypes'
export { overlapMatrix, shouldRunTracker } from './trackerMatch'
export type { GalaxyTrackerState } from './trackerState'

export class GalaxyTracker implements TrackerStore {
  readonly finder = new ClusterFinder()
  galaxies: Galaxy[] = []
  held: HeldJoin[] = []
  readonly born = new Map<number, { time: number; run: number }>()
  readonly firstBirth = new Map<number, number>()
  run = 0
  readonly loud = new Set<number>()
  readonly settled = new Map<number, number>()
  readonly initial = new Set<number>()
  started = false
  lastRunMs = Number.NEGATIVE_INFINITY
  lastTime = Number.NEGATIVE_INFINITY
  lastRunSim = Number.NEGATIVE_INFINITY
  rewindCount = 0
  nextUid = 1
  readonly haloNames = new Map<number, Identity>()
  covering = new Map<number, number>()
  readonly morphs = new Map<number, MorphTrack>()
  autoNames = new Map<number, string>()
  aliases = new Map<string, number>()
  keyNames = new Map<number, KeyName>()
  merged = new Map<number, number>()
  liveKeys: ReadonlySet<number> = NO_KEYS

  constructor(
    readonly worldSeed: number,
    readonly runSimStep: number = RUN_SIM_STEP_S,
  ) {}

  get list(): readonly Galaxy[] {
    return this.galaxies
  }

  get announced(): readonly Galaxy[] {
    return this.galaxies.filter((g) => this.loud.has(g.uid))
  }

  get established(): boolean {
    return this.galaxies.some((g) => lived(this, g.uid, this.lastTime, MERGE_MIN_AGE_S, ANNOUNCE_RUNS))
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

  rename(uid: number, name: string): boolean {
    return renameGalaxy(this, uid, name)
  }

  /* The name the galaxy was given by the tracker, before the player named it. */
  autoNameOf(uid: number): string | undefined {
    return this.autoNames.get(uid) ?? this.find(uid)?.name
  }

  byName(name: string): Galaxy | undefined {
    const uid = galaxyByName(this, name)
    return uid === undefined ? undefined : this.find(uid)
  }

  /* The record key a galaxy is linked to, once its halo has a record. */
  keyOf(uid: number): number | undefined {
    return this.find(uid)?.key
  }

  /* A key's live key: itself while its record exists, else the one it merged into. */
  liveKeyOf(key: number): number {
    return resolveKey(this.merged, this.liveKeys, key)
  }

  noteMerge(lost: number, kept: number): void {
    noteMerge(this, lost, kept)
  }

  haloName(uid: number): string | undefined {
    return this.haloNames.get(uid)?.name
  }

  coveringHalo(galaxyUid: number): number | undefined {
    return this.covering.get(galaxyUid)
  }

  ageOf(galaxyUid: number, time: number): number | undefined {
    const birth = this.firstBirth.get(galaxyUid)
    return birth === undefined ? undefined : Math.max(0, time - birth)
  }

  private noteBirth(uid: number, time: number, oldest: number): void {
    if (!Number.isFinite(oldest)) {
      return
    }
    const birth = time - oldest
    const prior = this.firstBirth.get(uid)
    if (prior === undefined || birth < prior) {
      this.firstBirth.set(uid, birth)
    }
  }

  galaxyNameOfBody(id: number): string | undefined {
    return this.galaxies.find((g) => g.members.has(id))?.name
  }

  exportState(): GalaxyTrackerState {
    return {
      galaxies: this.galaxies.map(serialGalaxy),
      held: this.held.map((j) => ({ ...j, absorbed: serialGalaxy(j.absorbed) })),
      born: [...this.born].map(([uid, birth]): [number, { time: number; run: number }] => [uid, { ...birth }]),
      births: [...this.firstBirth],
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
      ...(this.autoNames.size > 0 ? { autoNames: [...this.autoNames] } : {}),
      ...(this.aliases.size > 0 ? { aliases: [...this.aliases] } : {}),
      ...(this.keyNames.size > 0 ? { keyNames: [...this.keyNames].map(([key, name]): [number, KeyName] => [key, { ...name }]) } : {}),
      ...(this.merged.size > 0 ? { merged: [...this.merged] } : {}),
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
    this.firstBirth.clear()
    for (const [uid, time] of state.births ?? []) {
      this.firstBirth.set(uid, time)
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
    this.autoNames = new Map(state.autoNames ?? [])
    this.aliases = new Map(state.aliases ?? [])
    this.keyNames = new Map((state.keyNames ?? []).map(([key, name]): [number, KeyName] => [key, { ...name }]))
    this.merged = new Map(state.merged ?? [])
    this.liveKeys = NO_KEYS
  }

  observe(source: GalaxySource, time: number, nowMs: number, halos: readonly HaloHint[] = [], keys: ReadonlySet<number> = NO_KEYS): GalaxyEvent[] | null {
    if (!shouldRunTracker(nowMs, this.lastRunMs, time, this.lastRunSim, this.runSimStep)) {
      return null
    }
    this.lastRunMs = nowMs
    this.lastRunSim = time
    this.run++
    const span = time >= this.lastTime ? time - this.lastTime : 0
    if (time < this.lastTime) {
      this.rewindCount++
      this.galaxies = []
      this.held = []
      this.born.clear()
      this.firstBirth.clear()
      this.loud.clear()
      this.settled.clear()
      this.initial.clear()
      this.haloNames.clear()
      this.covering = new Map()
      this.morphs.clear()
      this.autoNames.clear()
      this.aliases.clear()
      this.keyNames.clear()
      this.merged.clear()
      this.started = false
    }
    this.lastTime = time

    const candidates = this.finder
      .find(source, { previous: this.galaxies, halos, time })
      .map((members) => candidateOf(source, members, span))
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
        joins.push(joinOf(this, winner, previous[pi], time))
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
      if (this.loud.has(p.uid) || (this.initial.has(p.uid) && lived(this, p.uid, time, MERGE_MIN_AGE_S, MERGE_MIN_AGE_RUNS))) {
        events.push({ type: 'dispersed', name: p.name })
      }
      this.loud.delete(p.uid)
    })

    const owners = haloOwners(candidates, halos)
    const fresh = new Set<number>()
    this.galaxies = candidates.map((c, ci) => {
      const given = heirs[ci] ?? returned.get(ci)
      if (given !== undefined) {
        return galaxyOf(c, given.uid, given.name, given.tag)
      }
      const identity = identityFor(this, c.summary, ci, owners, halos)
      const uid = this.nextUid++
      fresh.add(uid)
      /* Galaxies met on the first run of a universe already past MERGE_MIN_AGE_S have lived that age: counted from now, a slow rung would never let them age. */
      const backdated = !this.started && time >= MERGE_MIN_AGE_S
      this.born.set(uid, backdated ? { time: time - MERGE_MIN_AGE_S, run: this.run - MERGE_MIN_AGE_RUNS } : { time, run: this.run })
      if (!this.started) {
        this.initial.add(uid)
      }
      return galaxyOf(c, uid, identity.name, identity.tag)
    })
    this.started = true
    candidates.forEach((c, ci) => {
      this.noteBirth(this.galaxies[ci].uid, time, c.oldest)
    })
    linkRecords(this, source, halos, keys, new Map(previous.flatMap((p): [number, number][] => (p.key === undefined ? [] : [[p.uid, p.key]]))), fresh)
    bindHalos(this, halos)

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
      if (!this.settled.has(g.uid) && lived(this, g.uid, time, MERGE_MIN_AGE_S, ANNOUNCE_RUNS)) {
        this.settled.set(g.uid, time)
      }
      g.established = this.settled.has(g.uid)
    }

    for (const g of this.galaxies) {
      if (
        !this.loud.has(g.uid) &&
        g.count >= MERGE_MIN_MEMBERS &&
        lived(this, g.uid, time, MERGE_MIN_AGE_S, ANNOUNCE_RUNS)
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
      if (!quiet(this, j, time)) {
        return true
      }
      if (j.major) {
        events.push({ type: 'merged', into: j.into, absorbed: j.absorbed.name })
      } else if (this.loud.has(j.absorbed.uid)) {
        events.push({ type: 'absorbed', into: j.into, absorbed: j.absorbed.name })
      }
      return false
    })
    prune(this)
    return events
  }

}
