import { mkdirSync, writeFileSync } from 'node:fs'
import { Bodies, Kind } from '../src/sim/bodies'
import { Rng } from '../src/sim/rng'
import { createGameRegion } from '../src/worker/simHost'
import type { Region } from '../src/engine/region'

const OUT_DIR = 'out/bench'
const CLUSTER_SEED = 2
const CLUSTER_TIMES = [300, 600]
const UNIFORM_COUNT = 3000
const UNIFORM_SEED = 7
const UNIFORM_RADIUS = 1000

interface Snapshot {
  x: number[]
  y: number[]
  mass: number[]
  kind: number[]
}

function serialize(bodies: Bodies): Snapshot {
  const n = bodies.count
  return {
    x: Array.from(bodies.x.slice(0, n)),
    y: Array.from(bodies.y.slice(0, n)),
    mass: Array.from(bodies.mass.slice(0, n)),
    kind: Array.from(bodies.kind.slice(0, n)),
  }
}

function write(name: string, snapshot: Snapshot): void {
  const path = `${OUT_DIR}/${name}`
  writeFileSync(path, JSON.stringify(snapshot))
  console.log(`${path} bodies=${snapshot.x.length}`)
}

function stepTo(region: Region, time: number): void {
  while (region.time < time) {
    region.step()
  }
}

function uniformDisc(): Bodies {
  const rng = new Rng(UNIFORM_SEED)
  const bodies = new Bodies(UNIFORM_COUNT)
  for (let i = 0; i < UNIFORM_COUNT; i++) {
    const r = UNIFORM_RADIUS * Math.sqrt(rng.next())
    const theta = 2 * Math.PI * rng.next()
    bodies.add({ kind: Kind.Dust, x: r * Math.cos(theta), y: r * Math.sin(theta), mass: 1 })
  }
  return bodies
}

mkdirSync(OUT_DIR, { recursive: true })
const region = createGameRegion(CLUSTER_SEED)
region.enqueue({ type: 'bang' })
for (const time of CLUSTER_TIMES) {
  stepTo(region, time)
  write(`clustered-${time}.json`, serialize(region.bodies))
}
write(`uniform-${UNIFORM_COUNT}.json`, serialize(uniformDisc()))
