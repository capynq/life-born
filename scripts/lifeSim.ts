import { mkdirSync, writeFileSync } from 'node:fs'
import { serialize } from 'node:v8'
import { lifeDigestOf } from '../src/features/life'
import { bodyStateHash } from '../src/sim/stateHash'
import type { SimHost } from '../src/worker/simHost'
import { recordUniverse } from './lifeTune/record'
import { replayUniverse, slotsOf, type SlotData } from './lifeTune/replay'
import { HORIZONS, contextOf, firstMinds, quantile, tallyOf, type Tally, type Universe } from './lifeTune/stats'
import type { Arrival, Recorded, SlotOutcome } from './lifeTune/types'

/* The sim's own life numbers (LB-7 patch 2 gate), counted the way scripts/lifeTune/stats.ts counts the replay. Records each seed headless with the real life tick, takes the minds from the sim's lifeRose events (rung 7 reached), and prints per horizon: minds per 3-Gyr surface world, minds per universe, the under-ice share, big galaxies with minds and first-minds times. Next to each line it prints the replay of the same recording at salt 0 (the sim's own draws) and the p10 / p50 / p90 over SALTS other salts. At each mark in SAVES it writes a save (DIR/new-s<seed>-<t>.v8, the name scripts/speedLock.ts reads) and prints the life digest and body hash. Env: SEEDS=1,2,3 DURATION=5400 THREADS=6 SALTS=100 DIR=<dir> SAVES=1800,2400,3600,4200,5400 DURATION_<seed>=<epoch s> for one seed. */
const env = process.env
const seeds = (env.SEEDS ?? '1,2,3').split(',').map(Number)
const threads = Number(env.THREADS ?? 6)
const salts = Number(env.SALTS ?? 100)
const dir = env.DIR ?? `${env.TMPDIR ?? '/tmp'}/lifeSim`
const saveMarks = (env.SAVES ?? '1800,2400,3600,4200,5400').split(',').map(Number)
const durationOf = (seed: number): number => Number(env[`DURATION_${seed}`] ?? env.DURATION ?? 5400)
const f = (x: number, d = 2): string => (Number.isFinite(x) ? x.toFixed(d) : 'never')
const pct = (x: number): string => `${(100 * x).toFixed(0)}%`

interface Arrived {
  sysId: number
  slot: number
  time: number
  mode: 1 | 2
}

interface Checkpoint {
  t: number
  steps: number
  hash: string
  life: string
}

function record(seed: number): { data: Recorded; arrivals: Arrived[]; checkpoints: Checkpoint[] } {
  const arrivals: Arrived[] = []
  const checkpoints: Checkpoint[] = []
  let marked = 0
  let simHost: SimHost | null = null
  const marks = [...saveMarks].sort((a, b) => a - b)
  mkdirSync(dir, { recursive: true })
  const data = recordUniverse(seed, durationOf(seed), 2, threads, (line) => console.log(line), {
    start(host) {
      simHost = host
      host.region.events.on('lifeRose', (event) => {
        if (event.from < 7 && event.to >= 7) {
          arrivals.push({ sysId: event.sysId, slot: event.index, time: event.time, mode: event.mode as 1 | 2 })
        }
      })
    },
    sample(region) {
      if (marked < marks.length && region.epochTime() >= marks[marked]) {
        const t = marks[marked++]
        writeFileSync(`${dir}/new-s${seed}-${t}.v8`, serialize(simHost?.takeSave(0)))
        checkpoints.push({ t, steps: region.steps, hash: bodyStateHash(region.bodies), life: lifeDigestOf(region) })
        console.log(`seed ${seed} checkpoint ${t} step ${region.steps} hash ${checkpoints[checkpoints.length - 1].hash} life ${checkpoints[checkpoints.length - 1].life}`)
      }
    },
  })
  return { data, arrivals, checkpoints }
}

function outcomesOf(universe: Universe, arrivals: readonly Arrived[]): SlotOutcome[] {
  const byKey = new Map<string, number>()
  universe.slots.forEach((slot, i) => byKey.set(`${slot.sysId}:${slot.slot}`, i))
  const out: SlotOutcome[] = universe.slots.map((slot) => ({ sysId: slot.sysId, slot: slot.slot, firstLife: Infinity, minds: [], stalledRung: 0, closedStalled: false, lastMode: 0, everLife: false, everSurfaceLife: false }))
  for (const arrival of arrivals) {
    const index = byKey.get(`${arrival.sysId}:${arrival.slot}`)
    if (index === undefined) {
      continue
    }
    const slot: SlotData = universe.slots[index]
    let at = slot.spells.findIndex((spell) => spell.start <= arrival.time && (spell.end < 0 || arrival.time <= spell.end))
    if (at < 0) {
      at = slot.spells.filter((spell) => spell.start <= arrival.time).length - 1
    }
    if (at < 0) {
      continue
    }
    const entry: Arrival = { time: arrival.time, mode: arrival.mode, key: slot.spells[at].key, chain: slot.chainOf[at] }
    out[index].minds.push(entry)
  }
  return out
}

interface Line {
  nS: number
  rate: number
  minds: number
  ice: number
  bigWith: number
  big: number
  first: number
}

function lineOf(universe: Universe, outcomes: readonly SlotOutcome[], h: number): Line {
  const t: Tally = tallyOf(outcomes, contextOf(universe, h))
  return { nS: t.nS, rate: t.nS === 0 ? 0 : t.mS / t.nS, minds: t.minds, ice: t.minds === 0 ? 0 : t.ice / t.minds, bigWith: t.big === 0 ? 0 : t.bigWith / t.big, big: t.big, first: firstMinds(outcomes, universe.data.offset) }
}

function show(label: string, l: Line): string {
  return `${label}: 3-Gyr worlds ${l.nS}, rate ${f(l.rate, 3)}, minds ${l.minds}, ice ${pct(l.ice)}, big ${l.big} with minds ${pct(l.bigWith)}, first minds ${f(l.first, 1)} min`
}

function spread(values: number[]): string {
  return `${f(quantile(values, 0.1), 3)}/${f(quantile(values, 0.5), 3)}/${f(quantile(values, 0.9), 3)}`
}

function report(seed: number, universe: Universe, arrivals: readonly Arrived[]): void {
  const sim = outcomesOf(universe, arrivals)
  const replays = Array.from({ length: salts }, (_, salt) => replayUniverse(universe.data, universe.slots, 'real', salt))
  for (const h of HORIZONS) {
    const own = lineOf(universe, sim, h)
    const salt0 = lineOf(universe, replays[0], h)
    const all = replays.map((r) => lineOf(universe, r, h))
    console.log(`seed ${seed} H${h / 60}`)
    console.log(`  ${show('sim    ', own)}`)
    console.log(`  ${show('salt 0 ', salt0)}`)
    console.log(`  replay p10/p50/p90 of ${salts}: rate ${spread(all.map((l) => l.rate))}, minds ${spread(all.map((l) => l.minds))}, ice ${spread(all.map((l) => l.ice))}, big with minds ${spread(all.map((l) => l.bigWith))}, first minds ${spread(all.map((l) => l.first))}`)
    const inside = (v: number, xs: number[]): string => (v >= quantile(xs, 0.1) && v <= quantile(xs, 0.9) ? 'in' : 'OUT')
    console.log(`  sim inside p10-p90: rate ${inside(own.rate, all.map((l) => l.rate))}, minds ${inside(own.minds, all.map((l) => l.minds))}, ice ${inside(own.ice, all.map((l) => l.ice))}, big with minds ${inside(own.bigWith, all.map((l) => l.bigWith))}, first ${inside(own.first, all.map((l) => l.first))}`)
  }
}

for (const seed of seeds) {
  const t0 = Date.now()
  const { data, arrivals, checkpoints } = record(seed)
  writeFileSync(`${dir}/life-seed${seed}.json`, JSON.stringify(data))
  writeFileSync(`${dir}/life-seed${seed}-sim.json`, JSON.stringify({ arrivals, checkpoints }))
  const universe: Universe = { data, slots: slotsOf(data) }
  console.log(`seed ${seed}: ${universe.slots.length} ever-habitable slots, ${arrivals.length} minds arrivals, recorded in ${((Date.now() - t0) / 1000).toFixed(0)}s`)
  report(seed, universe, arrivals)
}
process.exit(0)
