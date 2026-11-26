import { describe, expect, test } from 'bun:test'
import { GAME_SIM, HALOS, LIMITS } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { attachPair, binariesFeature } from '../src/features/binaries'
import { collisionsFeature } from '../src/features/collisions'
import { bodyRoom, dustCapFeature, type DustCapState } from '../src/features/dustCap'
import { runCensus } from '../src/features/halos/census'
import { haloFeature } from '../src/features/halos'
import { haloRecords } from '../src/features/halos/model'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { setFuel } from '../src/features/stellarFuel'
import { Kind } from '../src/sim/bodies'
import { Rng } from '../src/sim/rng'

function withMaxBodies<T>(maxBodies: number, run: () => T): T {
  const saved = LIMITS.maxBodies
  Object.assign(LIMITS, { maxBodies })
  try {
    return run()
  } finally {
    Object.assign(LIMITS, { maxBodies: saved })
  }
}

function dyingPair(): { region: Region; deaths: () => number } {
  const region = new Region(7, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature).install(stellarEvolutionFeature).install(binariesFeature)
  region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 })).cap = 0
  region.cosmic = { hubble: () => 0, scale: () => 1, settle: () => {}, period: () => ({ size: 1e6, lowX: 0, lowY: 0 }) }
  const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 90 })
  attachPair(region, id, { regime: 'wide', a0: 100, e: 0, mA: 70, mB: 20 })
  setFuel(region, id, 0.995)
  let deaths = 0
  region.events.on('starDied', (event) => {
    if (event.pair === true) {
      deaths++
    }
  })
  return { region, deaths: () => deaths }
}

describe('spawners that add a body wait for body room', () => {
  test('a pair supernova, whose remnant is a new body, waits at the cap and goes off once there is room', () => {
    const scene = dyingPair()
    const { region } = scene
    const full = region.bodies.count + 60
    withMaxBodies(full, () => {
      expect(bodyRoom(region)).toBe(0)
      for (let s = 0; s < 900; s++) {
        region.step()
      }
      expect(scene.deaths()).toBe(0)
      expect(region.bodies.count).toBe(1)
    })
    for (let s = 0; s < 30 && scene.deaths() === 0; s++) {
      region.step()
    }
    expect(scene.deaths()).toBe(1)
    expect(region.bodies.count).toBe(2)
  }, 60_000)

  test('a bound clump of dark grains is promoted to a halo only with body room, and waits as a candidate until then', () => {
    const region = new Region(5, GAME_SIM).install(haloFeature())
    const rng = new Rng(11)
    for (let k = 0; k < 200; k++) {
      region.addBody({ kind: Kind.DarkMatter, x: rng.range(-1000, 1000), y: rng.range(-1000, 1000), mass: 15 })
    }
    for (let k = 0; k < 60; k++) {
      const r = 10 * Math.sqrt(rng.next())
      const t = 2 * Math.PI * rng.next()
      region.addBody({ kind: Kind.DarkMatter, x: r * Math.cos(t), y: r * Math.sin(t), mass: 15 })
    }
    withMaxBodies(region.bodies.count, () => {
      expect(bodyRoom(region)).toBe(0)
      for (let k = 0; k < HALOS.stablePasses + 2; k++) {
        runCensus(region, region.config.dt)
      }
      expect(haloRecords(region)).toHaveLength(0)
    })
    runCensus(region, region.config.dt)
    expect(haloRecords(region)).toHaveLength(1)
  })
})
