import { COSMIC, GAME_SIM } from '../src/config'
import type { Region } from '../src/engine/region'
import { dustCap, dustCount } from '../src/features/dustCap'
import { Kind } from '../src/sim/bodies'
import { halos } from '../src/sim/fof'
import { createGameRegion } from '../src/worker/simHost'

const SEEDS = [1, 2, 3]
const SIM_SECONDS = 600
const CHECKPOINTS = [120, 300, 600]
const HALO_MIN_MEMBERS = 20
const HALO_LINKING = 0.2

const TARGET = {
  firstStarMin: 10,
  firstStarMax: 90,
  stars300: 40,
  stars600: 100,
  galaxy600: 30,
  inHalos: 0.7,
  bodies: 5000,
} as const

interface Checkpoint {
  stars: number
  dust: number
  cap: number
  inflowMass: number
  bodies: number
  largestGalaxy: number
  starsInHalos: number
}

interface SeedResult {
  seed: number
  firstStar: number
  starCollisions: number
  stepMs: number
  checkpoints: Map<number, Checkpoint>
}

function countKind(region: Region, kind: number): number {
  const { bodies } = region
  let n = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === kind) {
      n++
    }
  }
  return n
}

function galaxyStats(region: Region): { largest: number; inHalos: number } {
  const { bodies } = region
  const found = halos(bodies, Kind.DarkMatter, HALO_LINKING, HALO_MIN_MEMBERS)
  const perHalo = found.map(() => 0)
  let stars = 0
  let inside = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Star) {
      continue
    }
    stars++
    let hit = false
    found.forEach((h, k) => {
      if (Math.hypot(bodies.x[i] - h.cx, bodies.y[i] - h.cy) < h.radius90) {
        perHalo[k]++
        hit = true
      }
    })
    if (hit) {
      inside++
    }
  }
  return {
    largest: perHalo.reduce((best, n) => Math.max(best, n), 0),
    inHalos: stars === 0 ? 0 : inside / stars,
  }
}

function checkpointOf(region: Region): Checkpoint {
  const galaxy = galaxyStats(region)
  const inflow = region.featureState.inflow as { inflowMass: number } | undefined
  return {
    stars: countKind(region, Kind.Star),
    dust: dustCount(region),
    cap: dustCap(region),
    inflowMass: inflow?.inflowMass ?? 0,
    bodies: region.bodies.count,
    largestGalaxy: galaxy.largest,
    starsInHalos: galaxy.inHalos,
  }
}

function runSeed(seed: number): SeedResult {
  const region = createGameRegion(seed)
  region.enqueue({ type: 'bang' })

  const totalSteps = Math.round(SIM_SECONDS / GAME_SIM.dt)
  const checkpointSteps = new Map<number, number>(
    CHECKPOINTS.map((t): [number, number] => [Math.round(t / GAME_SIM.dt), t]),
  )
  const checkpoints = new Map<number, Checkpoint>()
  let firstStar = Infinity
  let starCollisions = 0
  let stepMs = 0

  for (let s = 1; s <= totalSteps; s++) {
    const started = performance.now()
    region.step()
    stepMs += performance.now() - started
    for (const event of region.events.drain()) {
      if (event.type === 'starBorn' && firstStar === Infinity) {
        firstStar = region.time
      }
      if (event.type === 'starCollision') {
        starCollisions++
      }
    }
    const checkpoint = checkpointSteps.get(s)
    if (checkpoint !== undefined) {
      checkpoints.set(checkpoint, checkpointOf(region))
    }
  }

  return { seed, firstStar, starCollisions, stepMs: stepMs / totalSteps, checkpoints }
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function formatTime(seconds: number): string {
  return Number.isFinite(seconds) ? `${seconds.toFixed(2)}s` : 'none'
}

function at(r: SeedResult, t: number): Checkpoint {
  return r.checkpoints.get(t) as Checkpoint
}

function formatSeed(r: SeedResult): string {
  const c600 = at(r, 600)
  return [
    `seed ${r.seed}`,
    `first-star ${formatTime(r.firstStar)}`,
    `stars@120 ${at(r, 120).stars}`,
    `stars@300 ${at(r, 300).stars}`,
    `stars@600 ${c600.stars}`,
    `largest-galaxy@600 ${c600.largestGalaxy}`,
    `stars-in-halos@600 ${c600.starsInHalos.toFixed(3)}`,
    `star-collisions ${r.starCollisions}`,
    `cap@600 ${c600.cap}`,
    `dust@600 ${c600.dust}`,
    `inflow-mass@600 ${c600.inflowMass.toFixed(1)}`,
    `bodies@600 ${c600.bodies}`,
    `${r.stepMs.toFixed(3)} ms/step`,
  ].join('  ')
}

const results: SeedResult[] = []
console.log(
  `tune: cosmic bang, ${SIM_SECONDS}s per seed, dt ${GAME_SIM.dt.toFixed(4)}, dark-matter ${COSMIC.dmCount}, seeds ${SEEDS.join(',')}`,
)
for (const seed of SEEDS) {
  const result = runSeed(seed)
  results.push(result)
  console.log(formatSeed(result))
}

const medFirst = median(results.map((r) => r.firstStar))
const med300 = median(results.map((r) => at(r, 300).stars))
const med600 = median(results.map((r) => at(r, 600).stars))
const medGalaxy = median(results.map((r) => at(r, 600).largestGalaxy))
const medInHalos = median(results.map((r) => at(r, 600).starsInHalos))
const medBodies = median(results.map((r) => at(r, 600).bodies))

const verdict = (ok: boolean): string => (ok ? 'ok' : 'MISS')
console.log(
  [
    'summary medians:',
    `first-star ${formatTime(medFirst)} [${verdict(medFirst >= TARGET.firstStarMin && medFirst <= TARGET.firstStarMax)} 10-90]`,
    `stars@300 ${med300} [${verdict(med300 >= TARGET.stars300)} >=40]`,
    `stars@600 ${med600} [${verdict(med600 >= TARGET.stars600)} >=100]`,
    `largest-galaxy@600 ${medGalaxy} [${verdict(medGalaxy >= TARGET.galaxy600)} >=30]`,
    `stars-in-halos ${medInHalos.toFixed(3)} [${verdict(medInHalos >= TARGET.inHalos)} >=0.7]`,
    `bodies@600 ${medBodies} [${verdict(medBodies <= TARGET.bodies)} <=5000]`,
    `mean ms/step ${median(results.map((r) => r.stepMs)).toFixed(3)}`,
  ].join('  |  '),
)
