import { Kind } from '../src/sim/bodies'
import { World } from '../src/sim/world'

const SIZES = [250, 500, 1000, 1500, 2000, 3000, 4000, 5000]
const WARMUP_STEPS = 5
const TIMED_STEPS = 20
const BUDGET_MS = 6
const DISC_RADIUS = 400
const MAX_SPEED = 2

function buildWorld(n: number): World {
  const world = new World(1)
  for (let i = 0; i < n; i++) {
    const r = DISC_RADIUS * Math.sqrt(world.rng.next())
    const theta = 2 * Math.PI * world.rng.next()
    world.addBody({
      kind: Kind.Dust,
      x: r * Math.cos(theta),
      y: r * Math.sin(theta),
      vx: world.rng.range(-MAX_SPEED, MAX_SPEED),
      vy: world.rng.range(-MAX_SPEED, MAX_SPEED),
      mass: 1,
    })
  }
  return world
}

let largest: number | null = null

for (const n of SIZES) {
  const world = buildWorld(n)
  for (let s = 0; s < WARMUP_STEPS; s++) {
    world.step()
  }
  const start = performance.now()
  for (let s = 0; s < TIMED_STEPS; s++) {
    world.step()
  }
  const perStep = (performance.now() - start) / TIMED_STEPS
  console.log(`N=${n}  step=${perStep.toFixed(2)} ms`)
  if (perStep <= BUDGET_MS) {
    largest = n
  }
}

console.log(`max N with step <= ${BUDGET_MS}ms: ${largest ?? 'none'}`)
