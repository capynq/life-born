import { advance } from '../systems/civ/loop'
import { buildWorld, classById, WORLD_CLASSES, type BuiltWorld } from '../systems/world/classes'
import { createRun, FOUND_YEAR, type WorldRun } from '../systems/world/run'
import { owedSince, schedulePass, type Slot } from '../systems/world/schedule'
import { worldDigest } from '../systems/world/state'
import { advanceWorld } from '../systems/world/tick'
import { runLandBench } from './worldLabLand'

/* The world tick bench (LB-124, before W3): the pure model only, no drawing, the same code in bun, in a Web Worker and on a page. Engine-neutral: no process, no DOM; it returns plain JSON.
   alone: each class and seed runs its whole arc one tick at a time; many: `worlds` worlds founded STAGGER apart on one clock that moves one sim step a pass, served by the lag scheduler's own rule (earliest owed tick first) at `budget` ticks a pass, each tick timed; pass: the same clock through the real schedulePass, timed a pass at a time.
   Every run is replayed `replays` times after one untimed warm-up with the same inputs; the tick sequence is the same each time, so a tick's time is the mean over its replays (this beats a coarse clock), and percentiles are taken over ticks. gapKb > 0 walks a buffer that size after every pass (a sim step's worth of other work evicting the caches). */

export interface TickBenchOptions {
  mode: 'alone' | 'many' | 'pass' | 'land'
  classes?: readonly string[]
  seeds: readonly number[]
  replays: number
  budget: number
  worlds: number
  gapKb: number
  horizon?: number
  check?: boolean
  /* pass mode: sleep this long after every pass (a frame's idle time, as the lab's many-worlds view has), for at most maxPasses passes. */
  idleMs?: number
  maxPasses?: number
  /* The universe year the first world is founded in: the game's civs rise after a few Gyr, where years are past the engines' small-integer range (V8 31 bits) and civDraw's high word is set. */
  found?: number
}

export interface Group {
  key: string
  n: number
  mean: number
  median: number
  p90: number
  max: number
}

export interface TickBenchResult {
  mode: string
  budget: number
  gapKb: number
  ticks: number
  totalMs: number
  passes: number
  groups: Group[]
  digests: string[]
  aloneDigests?: string[]
  passUsPerTick?: number
  passP90Us?: number
  sequenceStable: boolean
}

export const STAGE_NAMES = ['rising', 'settled', 'worldwide', 'spacefaring', 'starfaring', 'inward', 'ended']
const STEP_YEARS = 92.6e3
const STAGGER = 500e3
const HORIZON = 300e6

const lands = new Map<string, BuiltWorld>()

function landFor(cls: string, seed: number): BuiltWorld {
  const key = `${cls}:${seed}`
  let hit = lands.get(key)
  if (hit === undefined) {
    hit = buildWorld(classById(cls), seed)
    lands.set(key, hit)
  }
  return hit
}

let sink = 0
const idleCell = new Int32Array(new SharedArrayBuffer(4))
let gapBuf = new Float64Array(0)

function gap(kb: number): void {
  if (kb <= 0) {
    return
  }
  const n = kb * 128
  if (gapBuf.length !== n) {
    gapBuf = new Float64Array(n)
  }
  let acc = 0
  for (let i = 0; i < n; i += 8) {
    gapBuf[i] = gapBuf[i] * 0.5 + 1
    acc += gapBuf[i]
  }
  sink += acc
}

interface Sample {
  world: Int32Array
  group: Int32Array
  event: Uint8Array
  dt: Float64Array
  n: number
}

function samples(cap: number): Sample {
  return { world: new Int32Array(cap), group: new Int32Array(cap), event: new Uint8Array(cap), dt: new Float64Array(cap), n: 0 }
}

function grow(s: Sample): Sample {
  const out = samples(s.world.length * 2)
  out.world.set(s.world)
  out.group.set(s.group)
  out.event.set(s.event)
  out.dt.set(s.dt)
  out.n = s.n
  return out
}

/* One timed tick of one world: returns the ticks run (0 or 1) and records the stage it ran in and whether an event grid was on. */
let rec = samples(4096)

function timedTick(run: WorldRun, limit: number, world: number, classIndex: number): number {
  const w = run.world
  const evBefore = w.evNext >= 0
  const stageBefore = w.stage
  const t0 = performance.now()
  const ran = advanceWorld(w, run.land, limit, 1)
  const dt = performance.now() - t0
  if (ran === 0) {
    return ran
  }
  if (rec.n === rec.world.length) {
    rec = grow(rec)
  }
  const s = rec
  const stage = w.stage === 6 ? Math.max(0, stageBefore) : Math.max(0, w.stage)
  s.world[s.n] = world
  s.group[s.n] = classIndex * 8 + stage
  s.event[s.n] = evBefore || w.evNext >= 0 ? 1 : 0
  s.dt[s.n] = dt * 1000
  s.n++
  return ran
}

function statsOf(key: string, xs: number[]): Group {
  const s = xs.slice().sort((a, b) => a - b)
  const n = s.length
  let sum = 0
  for (const x of s) {
    sum += x
  }
  return { key, n, mean: n > 0 ? sum / n : 0, median: n > 0 ? s[Math.floor(n / 2)] : 0, p90: n > 0 ? s[Math.min(n - 1, Math.floor(n * 0.9))] : 0, max: n > 0 ? s[n - 1] : 0 }
}

function groupsOf(r: Sample, mean: Float64Array, classes: readonly string[]): Group[] {
  const by = new Map<string, number[]>()
  const put = (k: string, v: number): void => {
    let list = by.get(k)
    if (list === undefined) {
      list = []
      by.set(k, list)
    }
    list.push(v)
  }
  for (let i = 0; i < r.n; i++) {
    const cls = classes[Math.floor(r.group[i] / 8)]
    const stage = STAGE_NAMES[r.group[i] % 8]
    const v = mean[i]
    put(`${cls}|${stage}`, v)
    put(`${cls}|all`, v)
    put(`all|${stage}`, v)
    put('all|all', v)
    if (r.event[i] === 1) {
      put(`${cls}|event`, v)
      put('all|event', v)
    }
  }
  return [...by.entries()].map(([k, v]) => statsOf(k, v)).sort((a, b) => (a.key < b.key ? -1 : 1))
}

interface Roster {
  runs: WorldRun[]
  ends: number[]
  classIndex: number[]
}

function rosterOf(opts: TickBenchOptions): Roster {
  const horizon = opts.horizon ?? HORIZON
  const runs: WorldRun[] = []
  const ends: number[] = []
  const classIndex: number[] = []
  const offset = opts.seeds[0] ?? 0
  for (let i = 0; i < opts.worlds; i++) {
    const c = i % WORLD_CLASSES.length
    const kind = WORLD_CLASSES[c]
    const seed = 1 + offset + Math.floor(i / WORLD_CLASSES.length) + 10 * c
    const built = landFor(kind.id, 1000 + seed)
    const found = (opts.found ?? FOUND_YEAR) + i * STAGGER
    runs.push(createRun(seed, built.land, kind.under, found))
    ends.push(found + horizon)
    classIndex.push(c)
  }
  return { runs, ends, classIndex }
}

function aloneOnce(opts: TickBenchOptions, classes: readonly string[], digests: string[]): void {
  let world = 0
  for (let c = 0; c < classes.length; c++) {
    const kind = classById(classes[c])
    for (const seed of opts.seeds) {
      const built = landFor(kind.id, 1000 + seed)
      const found = opts.found ?? FOUND_YEAR
      const run = createRun(seed, built.land, kind.under, found)
      advance(run.civ, found + (opts.horizon ?? HORIZON) + 20e6)
      let k = 0
      for (;;) {
        if (timedTick(run, run.civ.civYear, world, c) === 0) {
          break
        }
        if (++k % opts.budget === 0) {
          gap(opts.gapKb)
        }
      }
      digests.push(worldDigest(run.world))
      world++
    }
  }
}

function manyOnce(opts: TickBenchOptions, digests: string[]): number {
  const { runs, ends, classIndex } = rosterOf(opts)
  const last = Math.max(...ends)
  const done = new Uint8Array(runs.length)
  let clock = opts.found ?? FOUND_YEAR
  let passes = 0
  for (;;) {
    if (clock < last) {
      clock = Math.min(last, clock + STEP_YEARS)
      for (let i = 0; i < runs.length; i++) {
        advance(runs[i].civ, Math.min(clock, ends[i]))
      }
    }
    done.fill(0)
    let ran = 0
    while (ran < opts.budget) {
      let best = -1
      let bestYear = Infinity
      for (let i = 0; i < runs.length; i++) {
        if (done[i] === 1) {
          continue
        }
        const owed = owedSince(runs[i].world, runs[i].civ.civYear)
        if (owed < bestYear) {
          best = i
          bestYear = owed
        }
      }
      if (best < 0) {
        break
      }
      const one = timedTick(runs[best], runs[best].civ.civYear, best, classIndex[best])
      if (one === 0) {
        done[best] = 1
      }
      ran += one
    }
    passes++
    gap(opts.gapKb)
    if (clock >= last && ran === 0) {
      break
    }
  }
  for (const run of runs) {
    digests.push(worldDigest(run.world))
  }
  return passes
}

function passOnce(opts: TickBenchOptions, times: number[]): { ticks: number; passes: number; digests: string[] } {
  const { runs, ends } = rosterOf(opts)
  const last = Math.max(...ends)
  let clock = opts.found ?? FOUND_YEAR
  let passes = 0
  let ticks = 0
  for (;;) {
    if (clock < last) {
      clock = Math.min(last, clock + STEP_YEARS)
      for (let i = 0; i < runs.length; i++) {
        advance(runs[i].civ, Math.min(clock, ends[i]))
      }
    }
    const slots: Slot[] = runs.map((r) => ({ world: r.world, land: r.land, limit: r.civ.civYear }))
    const t0 = performance.now()
    const res = schedulePass(slots, opts.budget)
    const dt = performance.now() - t0
    passes++
    if (res.background > 0) {
      times.push((dt * 1000) / res.background)
    }
    ticks += res.background
    gap(opts.gapKb)
    if ((opts.idleMs ?? 0) > 0) {
      Atomics.wait(idleCell, 0, 0, opts.idleMs)
    }
    if ((clock >= last && res.background === 0) || passes >= (opts.maxPasses ?? Infinity)) {
      break
    }
  }
  return { ticks, passes, digests: runs.map((r) => worldDigest(r.world)) }
}

function aloneDigestsOf(opts: TickBenchOptions): string[] {
  const { runs, ends } = rosterOf(opts)
  return runs.map((run, i) => {
    advance(run.civ, ends[i])
    advanceWorld(run.world, run.land, run.civ.civYear)
    return worldDigest(run.world)
  })
}

export function runTickBench(opts: TickBenchOptions): TickBenchResult {
  if (opts.mode === 'land') {
    return runLandBench(opts)
  }
  const classes = opts.mode === 'alone' ? (opts.classes ?? WORLD_CLASSES.map((c) => c.id)) : WORLD_CLASSES.map((c) => c.id)
  const t0 = performance.now()
  if (opts.mode === 'pass') {
    const times: number[] = []
    let ticks = 0
    let passes = 0
    let digests: string[] = []
    for (let rep = 0; rep < opts.replays; rep++) {
      const r = passOnce(opts, times)
      ticks = r.ticks
      passes = r.passes
      digests = r.digests
    }
    const st = statsOf('pass', times)
    return { mode: opts.mode, budget: opts.budget, gapKb: opts.gapKb, ticks, totalMs: performance.now() - t0, passes, groups: [st], digests, passUsPerTick: st.mean, passP90Us: st.p90, sequenceStable: true }
  }
  let first: Sample | null = null
  let sum = new Float64Array(0)
  let stable = true
  let digests: string[] = []
  let passes = 0
  for (let rep = -1; rep < opts.replays; rep++) {
    const ds: string[] = []
    rec = samples(4096)
    if (opts.mode === 'alone') {
      aloneOnce(opts, classes, ds)
    } else {
      passes = manyOnce(opts, ds)
    }
    if (rep < 0) {
      continue
    }
    if (first === null) {
      first = rec
      sum = new Float64Array(rec.n)
      digests = ds
    } else if (rec.n !== first.n || ds.join() !== digests.join()) {
      stable = false
    } else {
      for (let i = 0; i < rec.n; i++) {
        if (rec.world[i] !== first.world[i] || rec.group[i] !== first.group[i]) {
          stable = false
          break
        }
      }
    }
    if (stable && first !== null) {
      for (let i = 0; i < first.n; i++) {
        sum[i] += rec.dt[i]
      }
    }
  }
  const base = first as Sample
  const mean = new Float64Array(base.n)
  for (let i = 0; i < base.n; i++) {
    mean[i] = sum[i] / opts.replays
  }
  const out: TickBenchResult = { mode: opts.mode, budget: opts.budget, gapKb: opts.gapKb, ticks: base.n, totalMs: performance.now() - t0, passes, groups: groupsOf(base, mean, classes), digests, sequenceStable: stable }
  if (opts.check === true && opts.mode === 'many') {
    out.aloneDigests = aloneDigestsOf(opts)
  }
  return out
}

/* The clock: whether it is cross-origin isolated and its smallest step, in us. */
export function clockInfo(): { isolated: boolean; stepUs: number } {
  let step = Infinity
  let last = performance.now()
  for (let i = 0; i < 200000 && step > 0.001; i++) {
    const t = performance.now()
    if (t > last && t - last < step) {
      step = t - last
    }
    last = t
  }
  const g = globalThis as { crossOriginIsolated?: boolean }
  return { isolated: g.crossOriginIsolated === true, stepUs: step * 1000 + sink * 0 }
}
