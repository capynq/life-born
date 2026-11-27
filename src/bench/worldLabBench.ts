import { axialTiltRad, generateClimate, generateSurface, samplePlanet } from '../surface'
import { advance } from '../systems/civ/loop'
import { classById, WORLD_CLASSES, type WorldClass } from '../systems/world/classes'
import { buildLand } from '../systems/world/land'
import { landInputOf } from '../systems/world/landInput'
import { buildPartition, cellRegions } from '../systems/world/partition'
import { createRun } from '../systems/world/run'
import { advanceWorld } from '../systems/world/tick'
import type { PlanetSpec } from '../systems/types'

/* World model timings (LB-124 W1b): land build by part and tick cost by class and stage, over SEEDS seeds per class. `bun src/bench/worldLabBench.ts`; env CLASSES=temperate,desert, SEEDS=1..6, REPEAT=3, PART=land|ticks. */

const env = process.env
const seeds = (env.SEEDS ?? '1..6').split('..').map(Number)
const SEED_LIST = Array.from({ length: seeds[1] - seeds[0] + 1 }, (_, i) => seeds[0] + i)
const CLASSES = (env.CLASSES ?? WORLD_CLASSES.map((c) => c.id).join(',')).split(',')
const REPEAT = Number(env.REPEAT ?? 3)
const PART = env.PART ?? 'all'
const STAGE_NAMES = ['rising', 'settled', 'worldwide', 'spacefaring', 'starfaring', 'inward', 'ended']

function median(xs: number[]): number {
  const s = xs.slice().sort((a, b) => a - b)
  return s.length === 0 ? 0 : s[Math.floor(s.length / 2)]
}

function spread(xs: number[]): string {
  if (xs.length === 0) {
    return '-'
  }
  const s = xs.slice().sort((a, b) => a - b)
  return `${median(s).toFixed(2)} [${s[0].toFixed(2)}..${s[s.length - 1].toFixed(2)}]`
}

function planetOf(kind: WorldClass, seed: number): PlanetSpec {
  const base = samplePlanet(kind.cls, seed)
  return { ...base, massEarth: kind.massEarth ?? base.massEarth, radiusEarth: kind.massEarth !== undefined ? Math.cbrt(kind.massEarth) * 1.1 : base.radiusEarth, wet: kind.wet ?? base.wet }
}

function landParts(kind: WorldClass, seed: number): Record<string, number> {
  const planet = planetOf(kind, seed)
  const t0 = performance.now()
  const surface = generateSurface(planet, kind.cls, seed + 500000)
  const t1 = performance.now()
  const climate = generateClimate(surface, planet, kind.tempK, 0, axialTiltRad(seed))
  const t2 = performance.now()
  const input = landInputOf(surface, climate, kind.under)
  const t3 = performance.now()
  const partition = buildPartition(input.seed)
  const t4 = performance.now()
  cellRegions(partition, input.cols, input.rows)
  const t5 = performance.now()
  buildLand(input, partition)
  const t6 = performance.now()
  return { surface: t1 - t0, climate: t2 - t1, landInput: t3 - t2, partition: t4 - t3, cellRegions: t5 - t4, buildLand: t6 - t5, world: t3 - t2 + (t4 - t3) + (t6 - t5) }
}

function benchLand(): void {
  console.log('land build, ms (median [min..max]) over seeds and repeats; "world" is the world model part (landInput + partition + buildLand, which includes its own cellRegions)')
  for (const id of CLASSES) {
    const kind = classById(id)
    const parts: Record<string, number[]> = {}
    landParts(kind, 999)
    for (let rep = 0; rep < REPEAT; rep++) {
      for (const seed of SEED_LIST) {
        for (const [k, v] of Object.entries(landParts(kind, 1000 + seed * 7 + rep * 1000))) {
          ;(parts[k] ??= []).push(v)
        }
      }
    }
    console.log(id.padEnd(10), Object.entries(parts).map(([k, v]) => `${k} ${spread(v)}`).join(' | '))
  }
}

function benchTicks(): void {
  console.log('tick cost, us per tick by stage (median over seeds of the stage mean; [min..max] over seeds and repeats); ticks per arc')
  for (const id of CLASSES) {
    const kind = classById(id)
    const perStage: number[][] = STAGE_NAMES.map(() => [])
    const event: number[] = []
    const arcs: number[] = []
    const habs: number[] = []
    for (const seed of SEED_LIST) {
      const planet = planetOf(kind, 1000 + seed)
      const surface = generateSurface(planet, kind.cls, 1000 + seed)
      const climate = generateClimate(surface, planet, kind.tempK, 0, axialTiltRad(1000 + seed))
      const land = buildLand(landInputOf(surface, climate, kind.under))
      habs.push(land.habList.length)
      for (let rep = 0; rep < REPEAT; rep++) {
        const run = createRun(seed, land, kind.under)
        advance(run.civ, 3e9)
        const sum = new Float64Array(STAGE_NAMES.length)
        const n = new Float64Array(STAGE_NAMES.length)
        let evSum = 0
        let evN = 0
        let ticks = 0
        for (;;) {
          const stage = run.world.stage
          const ev = run.world.evNext >= 0
          const t0 = performance.now()
          const ran = advanceWorld(run.world, run.land, run.civ.civYear, 1)
          const dt = (performance.now() - t0) * 1000
          if (ran === 0) {
            break
          }
          ticks++
          const st = Math.max(0, stage)
          sum[st] += dt
          n[st]++
          if (ev) {
            evSum += dt
            evN++
          }
        }
        arcs.push(ticks)
        for (let s = 0; s < STAGE_NAMES.length; s++) {
          if (n[s] > 0) {
            perStage[s].push(sum[s] / n[s])
          }
        }
        if (evN > 0) {
          event.push(evSum / evN)
        }
      }
    }
    console.log(id.padEnd(10), `hab ${Math.min(...habs)}..${Math.max(...habs)}`, `ticks ${spread(arcs)}`, STAGE_NAMES.slice(0, 6).map((s, i) => `${s} ${spread(perStage[i])}`).join(' | '), `| event ${spread(event)}`)
  }
}

if (PART === 'all' || PART === 'land') {
  benchLand()
}
if (PART === 'all' || PART === 'ticks') {
  benchTicks()
}
