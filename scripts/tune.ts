import { SIM } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { bangFeature } from '../src/features/bang'
import { collisionsFeature } from '../src/features/collisions'
import { haloFeature } from '../src/features/halo'
import { AutoGravity } from '../src/sim/autoGravity'
import { Kind } from '../src/sim/bodies'

const SEEDS = [1, 2, 3, 4, 5]
const SIM_SECONDS = 120
const CHECKPOINTS = [30, 60, 120]

interface Snapshot {
  stars: number
  dust: number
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

function snapshotOf(region: Region): Snapshot {
  return { stars: countKind(region, Kind.Star), dust: countKind(region, Kind.Dust) }
}

function runSeed(seed: number): string {
  const region = new Region(seed, SIM, { solver: new AutoGravity() })
    .install(haloFeature())
    .install(bangFeature)
    .install(collisionsFeature)
    .install(accretionFeature)
  region.enqueue({ type: 'bang' })

  const totalSteps = Math.round(SIM_SECONDS / SIM.dt)
  const checkpointSteps = new Map<number, number>(
    CHECKPOINTS.map((t): [number, number] => [Math.round(t / SIM.dt), t]),
  )
  const at = new Map<number, Snapshot>()
  let firstStar: number | null = null
  let stepMs = 0

  for (let s = 1; s <= totalSteps; s++) {
    const started = performance.now()
    region.step()
    stepMs += performance.now() - started
    const events = region.events.drain()
    if (firstStar === null && events.some((e) => e.type === 'starBorn')) {
      firstStar = region.time
    }
    const checkpoint = checkpointSteps.get(s)
    if (checkpoint !== undefined) {
      at.set(checkpoint, snapshotOf(region))
    }
  }

  const first = firstStar === null ? 'none' : `${firstStar.toFixed(2)}s`
  const starAt = (t: number): number => at.get(t)?.stars ?? 0
  const dust = at.get(SIM_SECONDS)?.dust ?? 0
  const msPerStep = stepMs / totalSteps
  return `seed ${seed}  first-star ${first.padStart(7)}  stars@30s ${String(starAt(30)).padStart(3)}  stars@60s ${String(starAt(60)).padStart(3)}  stars@120s ${String(starAt(120)).padStart(3)}  dust@120s ${String(dust).padStart(4)}  ${msPerStep.toFixed(3)} ms/step`
}

console.log(`tune: halo+bang+collisions+accretion, AutoGravity, ${SIM_SECONDS}s per seed`)
for (const seed of SEEDS) {
  console.log(runSeed(seed))
}
