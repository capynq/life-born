import { Kind } from '../src/sim/bodies'
import { Region } from '../src/engine/region'

const SIZES = [250, 500, 1000, 1500, 2000, 3000, 4000, 5000]
const WARMUP_STEPS = 5
const TIMED_STEPS = 20
const BUDGET_MS = 6
const DISC_RADIUS = 400
const MAX_SPEED = 2

function buildRegion(n: number): Region {
  const region = new Region(1)
  for (let i = 0; i < n; i++) {
    const r = DISC_RADIUS * Math.sqrt(region.rng.next())
    const theta = 2 * Math.PI * region.rng.next()
    region.addBody({
      kind: Kind.Dust,
      x: r * Math.cos(theta),
      y: r * Math.sin(theta),
      vx: region.rng.range(-MAX_SPEED, MAX_SPEED),
      vy: region.rng.range(-MAX_SPEED, MAX_SPEED),
      mass: 1,
    })
  }
  return region
}

let largest: number | null = null

for (const n of SIZES) {
  const region = buildRegion(n)
  for (let s = 0; s < WARMUP_STEPS; s++) {
    region.step()
  }
  const start = performance.now()
  for (let s = 0; s < TIMED_STEPS; s++) {
    region.step()
  }
  const perStep = (performance.now() - start) / TIMED_STEPS
  console.log(`N=${n}  step=${perStep.toFixed(2)} ms`)
  if (perStep <= BUDGET_MS) {
    largest = n
  }
}

console.log(`max N with step <= ${BUDGET_MS}ms: ${largest ?? 'none'}`)
