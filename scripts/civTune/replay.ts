import { stepOfYear, yearOfStep } from '../../src/engine/civClock'
import { END, STAGE, TP } from '../../src/systems/civ/config'
import type { LightGraph } from '../../src/systems/civ/graph'
import { galaxyMerged, homeWarning, homeWorldLost, hostLost, queueFound } from '../../src/systems/civ/hooks'
import { advance } from '../../src/systems/civ/loop'
import { PATTERNS } from '../../src/systems/civ/patterns'
import type { CivEventKind, CivWorld } from '../../src/systems/civ/types'
import { createWorld, isLive } from '../../src/systems/civ/world'
import { STEPS_PER_SEC, type Timeline } from './timeline'

/* One replay of the C1 model on a recorded universe: the sim's lights open and close, galaxies merge, minds found civs and home worlds fall at their recorded steps; the model does the rest. It samples the census every SAMPLE game-s and hands every model event to `tap` (the event file). */

export const SAMPLE = 10
const STEPS_PER_MIN = 60 * STEPS_PER_SEC
const PHYSICS: readonly number[] = [END.worldLost, END.universe]
export const MARKS = [45, 60, 90] as const
export const RHYTHM = [37, 55] as const

export interface Census {
  seed: number
  salt: number
  firstMinds: number
  firstStarfarer: number
  firstContact: number
  united: number
  firstLost: number
  /* The first non-physics ending: END cause * 10 + the brink cause behind it (9 for none). */
  firstLostWhy: number
  alive: Record<number, number>
  starfaring: Record<number, number>
  inward: Record<number, number>
  settled: Record<number, number>
  bornMinds: Record<number, number>
  breakaways: Record<number, number>
  ended: Record<number, number>
  endedTps: number[]
  endedUnder3: number
  /* Endings by END cause and brink TPs by BRINK_CAUSE, to 90 min. */
  causes: Record<number, number>
  brinks: Record<number, number>
  /* Game-minutes of every change by a civ of 2 or more lights (a star pattern event or a split), to 90 min. */
  wideAt: number[]
  /* Game-minutes of every pattern change (a star pattern event or a split), of every place change (a settle, abandon, split or probe mark) and of the probe marks, to 90 min; contacts a replicator opened on arrival. */
  changeAt: number[]
  placeAt: number[]
  probeContacts: number
  firstProbeContact: number
  markAt: number[]
  /* Game-minutes from a maker's first probe launch to its first mark, for every maker and for stranded ones (no live light within reach of home at launch). */
  markDelay: number[]
  strandedDelay: number[]
  /* TPs opened by kind, to 90 min. */
  tpOpened: Record<number, number>
  /* changes: star pattern events and splits; wide: those of civs holding 2 or more lights (inward and one-light civs left out). */
  rhythm: { windows: number; changes: number; wide: number; patterns: number; splits: number; marks: number; settles: number; withChange: number; withWide: number }
}

export type Tap = (kind: CivEventKind | 'owner', civ: number, year: number, a: number, b: number) => void

const minuteOf = (year: number): number => stepOfYear(year) / STEPS_PER_MIN

function freshGraph(g: LightGraph): LightGraph {
  return { ...g, galaxy: Int32Array.from(g.galaxy), open: Uint8Array.from(g.open), galaxySize: new Map() }
}

/* The civ seed of a salt: salt 0 is the world seed itself. */
export function civSeedOf(seed: number, salt: number): number {
  return salt === 0 ? seed : (seed * 1000003 + salt * 7919) >>> 0
}

export function replay(tl: Timeline, salt: number, tap: Tap | null = null, onWorld: ((w: CivWorld) => void) | null = null): { census: Census; world: CivWorld } {
  const graph = freshGraph(tl.graph)
  const w = createWorld(civSeedOf(tl.seed, salt), graph, tl.startStep)
  onWorld?.(w)
  const c: Census = {
    seed: tl.seed,
    salt,
    firstMinds: -1,
    firstStarfarer: -1,
    firstContact: -1,
    united: -1,
    firstLost: -1,
    firstLostWhy: -1,
    alive: {},
    starfaring: {},
    inward: {},
    settled: {},
    bornMinds: {},
    breakaways: {},
    ended: {},
    endedTps: [],
    endedUnder3: 0,
    causes: {},
    brinks: {},
    tpOpened: {},
    wideAt: [],
    changeAt: [],
    placeAt: [],
    probeContacts: 0,
    firstProbeContact: -1,
    markAt: [],
    markDelay: [],
    strandedDelay: [],
    rhythm: { windows: 0, changes: 0, wide: 0, patterns: 0, splits: 0, marks: 0, settles: 0, withChange: 0, withWide: 0 },
  }
  let minds = 0
  let breakaways = 0
  let ended = 0
  let windowChanges = 0
  let lastMark = -1
  const launched = new Map<number, { at: number; stranded: boolean }>()
  const marked = new Set<number>()
  let windowWide = 0
  const inRhythm = (year: number): boolean => {
    const min = minuteOf(year)
    return min >= RHYTHM[0] && min < RHYTHM[1]
  }
  w.sink = (kind, civ, year, a, b) => {
    tap?.(kind, civ, year, a, b)
    if (kind === 'found') {
      if (a === 0) {
        minds++
      } else {
        breakaways++
      }
    } else if (kind === 'stage' && a === STAGE.starfaring && c.firstStarfarer < 0) {
      c.firstStarfarer = minuteOf(year)
    } else if (kind === 'contact' && c.firstContact < 0) {
      c.firstContact = minuteOf(year)
    } else if (kind === 'tpOpen') {
      c.tpOpened[a] = (c.tpOpened[a] ?? 0) + 1
      if (a === TP.brink) {
        const cause = w.civs[civ].tpCause[TP.brink]
        c.brinks[cause] = (c.brinks[cause] ?? 0) + 1
      }
    } else if (kind === 'ended') {
      ended++
      c.causes[a] = (c.causes[a] ?? 0) + 1
      const tps = w.civs[civ].tpCount
      c.endedTps.push(tps)
      if (!PHYSICS.includes(a)) {
        c.endedUnder3 += tps < 3 ? 1 : 0
        if (c.firstLost < 0) {
          c.firstLost = minuteOf(year)
          const brinkCause = w.civs[civ].tpCause[TP.brink]
          c.firstLostWhy = a * 10 + (brinkCause < 0 ? 9 : brinkCause)
        }
      }
    }
    const starChange = (kind === 'patternStart' || kind === 'patternEnd' || kind === 'patternPhase') && !PATTERNS[a].home
    if ((starChange && w.civs[civ].lights >= 2) || kind === 'split') {
      c.wideAt.push(minuteOf(year))
    }
    if (starChange || kind === 'split') {
      c.changeAt.push(minuteOf(year))
    }
    if (kind === 'settle' || kind === 'abandon' || kind === 'split' || kind === 'probeMark') {
      c.placeAt.push(minuteOf(year))
    }
    if (kind === 'contact' && lastMark === civ) {
      c.probeContacts++
      if (c.firstProbeContact < 0) {
        c.firstProbeContact = minuteOf(year)
      }
    }
    lastMark = kind === 'probeMark' ? civ : -1
    if (kind === 'probeLaunch' && !launched.has(civ)) {
      const home = w.civs[civ].home
      let stranded = true
      for (let k = graph.nStart[home]; k < graph.nStart[home + 1]; k++) {
        stranded &&= graph.open[graph.nIdx[k]] !== 1
      }
      launched.set(civ, { at: minuteOf(year), stranded })
    }
    if (kind === 'probeMark') {
      c.markAt.push(minuteOf(year))
      const first = launched.get(civ)
      if (first !== undefined && !marked.has(civ)) {
        marked.add(civ)
        c.markDelay.push(minuteOf(year) - first.at)
        if (first.stranded) {
          c.strandedDelay.push(minuteOf(year) - first.at)
        }
      }
    }
    if (!inRhythm(year)) {
      return
    }
    if ((kind === 'patternStart' || kind === 'patternEnd' || kind === 'patternPhase') && !PATTERNS[a].home) {
      c.rhythm.patterns++
      c.rhythm.changes++
      windowChanges++
      if (w.civs[civ].lights >= 2) {
        c.rhythm.wide++
        windowWide++
      }
    } else if (kind === 'split') {
      c.rhythm.splits++
      c.rhythm.changes++
      c.rhythm.wide++
      windowChanges++
      windowWide++
    } else if (kind === 'probeMark') {
      c.rhythm.marks++
    } else if (kind === 'settle') {
      c.rhythm.settles++
    }
  }
  const civOfHome = (light: number, slot: number): number => {
    for (let i = w.live.length - 1; i >= 0; i--) {
      const civ = w.civs[w.live[i]]
      if (civ.home === light && civ.slot === slot) {
        return civ.id
      }
    }
    return -1
  }
  const runs = new Map<string, number>()
  const owners = tap === null ? null : new Int32Array(graph.n).fill(-1)
  const diffOwners = (): void => {
    if (owners === null || tap === null) {
      return
    }
    const now = w.lights.owner
    for (let i = 0; i < graph.n; i++) {
      if (owners[i] !== now[i]) {
        tap('owner', now[i], w.civYear, i, owners[i])
        owners[i] = now[i]
      }
    }
  }
  const sampleEvery = SAMPLE * STEPS_PER_SEC
  const h = tl.happenings
  let hi = 0
  let nextSample = tl.startStep + sampleEvery - (tl.startStep % sampleEvery)
  for (;;) {
    const nextEvent = hi < h.length ? h[hi].step : Infinity
    const step = Math.min(nextEvent, nextSample)
    if (step > tl.endStep) {
      break
    }
    if (owners === null) {
      advance(w, yearOfStep(step))
    } else {
      while (w.step < step) {
        advance(w, yearOfStep(w.step + 1))
        diffOwners()
      }
      advance(w, yearOfStep(step))
    }
    diffOwners()
    const year = w.civYear
    while (hi < h.length && h[hi].step === step) {
      const e = h[hi++]
      switch (e.kind) {
        case 'open':
          graph.open[e.light] = 1
          if (e.key >= 0 && graph.galaxy[e.light] < -1) {
            graph.galaxy[e.light] = e.key
          }
          break
        case 'close':
          hostLost(w, e.light, e.dwarf, year)
          graph.open[e.light] = 0
          graph.galaxy[e.light] = -2 - e.light
          break
        case 'merge':
          galaxyMerged(w, e.from, e.to, year)
          break
        case 'minds': {
          const key = `${e.light}:${e.slot}`
          const run = (runs.get(key) ?? 0) + 1
          runs.set(key, run)
          queueFound(w, { light: e.light, slot: e.slot, run, ice: e.ice }, year + 1)
          if (c.firstMinds < 0) {
            c.firstMinds = step / STEPS_PER_MIN
          }
          break
        }
        case 'fall': {
          const id = civOfHome(e.light, e.slot)
          if (id >= 0) {
            homeWorldLost(w, id, year)
          }
          break
        }
        case 'warn': {
          const id = civOfHome(e.light, e.slot)
          if (id >= 0 && isLive(w.civs[id])) {
            homeWarning(w, id, year)
          }
          break
        }
      }
    }
    if (step === nextSample) {
      nextSample += sampleEvery
      sample(tl, w, c, step, { minds, breakaways, ended }, windowChanges, windowWide)
      windowChanges = 0
      windowWide = 0
    }
  }
  advance(w, yearOfStep(tl.endStep + 1))
  diffOwners()
  return { census: c, world: w }
}

function sample(tl: Timeline, w: CivWorld, c: Census, step: number, counts: { minds: number; breakaways: number; ended: number }, windowChanges: number, windowWide: number): void {
  const min = step / STEPS_PER_MIN
  const mid = (step - (SAMPLE * STEPS_PER_SEC) / 2) / STEPS_PER_MIN
  if (mid >= RHYTHM[0] && mid < RHYTHM[1]) {
    c.rhythm.windows++
    c.rhythm.withChange += windowChanges > 0 ? 1 : 0
    c.rhythm.withWide += windowWide > 0 ? 1 : 0
  }
  if (c.united < 0) {
    const open = tl.open.get(Math.round(step / STEPS_PER_SEC))
    if (open !== undefined) {
      const held = new Map<string, number>()
      const t = w.lights
      for (let s = 0; s < t.count; s++) {
        const g = w.graph.galaxy[t.light[s]]
        const k = `${g}:${t.civ[s]}`
        held.set(k, (held.get(k) ?? 0) + 1)
      }
      for (const [k, n] of held) {
        const g = Number(k.split(':')[0])
        const rec = open.get(g)
        if (rec !== undefined && rec[1] === 1 && rec[0] > 0 && n > rec[0] / 2) {
          c.united = min
          break
        }
      }
    }
  }
  const mark = MARKS.find((m) => Math.abs(m - min) < 1e-9)
  if (mark !== undefined) {
    c.alive[mark] = w.live.length
    c.starfaring[mark] = w.live.filter((id) => w.civs[id].stage === STAGE.starfaring).length
    c.inward[mark] = w.live.filter((id) => w.civs[id].stage === STAGE.inward).length
    c.settled[mark] = w.lights.count
    c.bornMinds[mark] = counts.minds
    c.breakaways[mark] = counts.breakaways
    c.ended[mark] = counts.ended
  }
}
