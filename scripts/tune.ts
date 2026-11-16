import { BANG, COSMIC, GAME_SIM } from '../src/config'
import type { Region } from '../src/engine/region'
import { Kind } from '../src/sim/bodies'
import { halos } from '../src/sim/fof'
import { createGameRegion } from '../src/worker/simHost'

const SEEDS = [1, 2, 3, 4, 5]
const SIM_SECONDS = 300
const CHECKPOINTS = [60, 120, 300]
const HALO_MIN_MEMBERS = 20
const HALO_LINKING = 0.2
const INITIAL_GAS_MASS = BANG.initialDust * COSMIC.gasMass

interface Checkpoint {
  stars: number
  dust: number
  dustMass: number
  halos: number
}

interface SeedResult {
  seed: number
  firstStar: number
  checkpoints: Map<number, Checkpoint>
  starsInHalos: number
  stepMs: number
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

function dustMassOf(region: Region): number {
  const { bodies } = region
  let total = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.Dust) {
      total += bodies.mass[i]
    }
  }
  return total
}

function checkpointOf(region: Region): Checkpoint {
  return {
    stars: countKind(region, Kind.Star),
    dust: countKind(region, Kind.Dust),
    dustMass: dustMassOf(region),
    halos: halos(region.bodies, Kind.DarkMatter, HALO_LINKING, HALO_MIN_MEMBERS).length,
  }
}

function starsInHalos(region: Region): number {
  const { bodies } = region
  const found = halos(bodies, Kind.DarkMatter, HALO_LINKING, HALO_MIN_MEMBERS)
  let stars = 0
  let inside = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Star) {
      continue
    }
    stars++
    const x = bodies.x[i]
    const y = bodies.y[i]
    if (found.some((h) => Math.hypot(x - h.cx, y - h.cy) < h.radius90)) {
      inside++
    }
  }
  return stars === 0 ? 0 : inside / stars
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
  let stepMs = 0

  for (let s = 1; s <= totalSteps; s++) {
    const started = performance.now()
    region.step()
    stepMs += performance.now() - started
    const events = region.events.drain()
    if (firstStar === Infinity && events.some((e) => e.type === 'starBorn')) {
      firstStar = region.time
    }
    const checkpoint = checkpointSteps.get(s)
    if (checkpoint !== undefined) {
      checkpoints.set(checkpoint, checkpointOf(region))
    }
  }

  return {
    seed,
    firstStar,
    checkpoints,
    starsInHalos: starsInHalos(region),
    stepMs: stepMs / totalSteps,
  }
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function formatTime(seconds: number): string {
  return Number.isFinite(seconds) ? `${seconds.toFixed(2)}s` : 'none'
}

function formatSeed(r: SeedResult): string {
  const c60 = r.checkpoints.get(60) as Checkpoint
  const c120 = r.checkpoints.get(120) as Checkpoint
  const c300 = r.checkpoints.get(300) as Checkpoint
  const dustFrac120 = c120.dustMass / INITIAL_GAS_MASS
  const dustFrac300 = c300.dustMass / INITIAL_GAS_MASS
  return [
    `seed ${r.seed}`,
    `first-star ${formatTime(r.firstStar)}`,
    `stars@60 ${c60.stars}`,
    `stars@120 ${c120.stars}`,
    `stars@300 ${c300.stars}`,
    `dust@120 ${c120.dust} (${dustFrac120.toFixed(3)})`,
    `dust@300 ${c300.dust} (${dustFrac300.toFixed(3)})`,
    `halos@120 ${c120.halos}`,
    `halos@300 ${c300.halos}`,
    `stars-in-halos@300 ${r.starsInHalos.toFixed(3)}`,
    `${r.stepMs.toFixed(3)} ms/step`,
  ].join('  ')
}

const results: SeedResult[] = []
console.log(
  `tune: cosmic bang + expansion + collisions + accretion, AutoGravity, dt ${GAME_SIM.dt.toFixed(4)}, ${SIM_SECONDS}s per seed`,
)
for (const seed of SEEDS) {
  const result = runSeed(seed)
  results.push(result)
  console.log(formatSeed(result))
}

const firstStars = results.map((r) => r.firstStar)
const stars300 = results.map((r) => (r.checkpoints.get(300) as Checkpoint).stars)
const dustFrac120 = results.map((r) => (r.checkpoints.get(120) as Checkpoint).dustMass / INITIAL_GAS_MASS)
const halos300 = results.map((r) => (r.checkpoints.get(300) as Checkpoint).halos)
const inHalos300 = results.map((r) => r.starsInHalos)

const medianFirstStar = median(firstStars)
const medianStars300 = median(stars300)
const medianDustFrac120 = median(dustFrac120)
const medianHalos300 = median(halos300)
const medianInHalos300 = median(inHalos300)

console.log(
  [
    `summary medians:`,
    `first-star ${formatTime(medianFirstStar)} (target 20-90)`,
    `stars@300 ${medianStars300} (target 15-80)`,
    `dust-frac@120 ${medianDustFrac120.toFixed(3)} (target >= 0.25)`,
    `halos@300 ${medianHalos300} (target >= 3)`,
    `stars-in-halos@300 ${medianInHalos300.toFixed(3)} (target >= 0.6)`,
  ].join('  |  '),
)
