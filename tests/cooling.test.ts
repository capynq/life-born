import { describe, expect, test } from 'bun:test'
import { COOLING, GAME_SIM } from '../src/config'
import { Region } from '../src/engine/region'
import { Scheduler } from '../src/engine/systems'
import { coolingSystem } from '../src/features/cooling'
import { Kind } from '../src/sim/bodies'

const SETTLED_AGE = 10

function twoParcels(): Region {
  const region = new Region(1, GAME_SIM)
  region.bodies.add({ kind: Kind.Dust, x: 0, y: 0, vx: 0, vy: 0, mass: 1 })
  region.bodies.add({ kind: Kind.Dust, x: 10, y: 0, vx: 4, vy: 0, mass: 1 })
  region.bodies.age[0] = SETTLED_AGE
  region.bodies.age[1] = SETTLED_AGE
  return region
}

function relativeSpeedAfter(seconds: number, rateHz: number): number {
  const previous = COOLING.rateHz
  Object.assign(COOLING, { rateHz })
  try {
    const region = twoParcels()
    const scheduler = new Scheduler()
    scheduler.add(coolingSystem)
    const steps = Math.round(seconds / GAME_SIM.dt)
    for (let s = 0; s < steps; s++) {
      scheduler.run(region, 'post', GAME_SIM.dt)
    }
    return region.bodies.vx[1] - region.bodies.vx[0]
  } finally {
    Object.assign(COOLING, { rateHz: previous })
  }
}

describe('cooling rate knob', () => {
  test('the default rate is 10 Hz, the value the system always ran at', () => {
    expect(COOLING.rateHz).toBe(10)
    expect(coolingSystem.rateHz).toBe(10)
  })

  test('a rate of 0 maps to every step (no rateHz)', () => {
    const previous = COOLING.rateHz
    Object.assign(COOLING, { rateHz: 0 })
    try {
      expect(coolingSystem.rateHz).toBeUndefined()
    } finally {
      Object.assign(COOLING, { rateHz: previous })
    }
  })

  test('10 Hz damping over 1 s agrees with every-step damping within 5%', () => {
    const everyStep = relativeSpeedAfter(1, 0)
    const tenHz = relativeSpeedAfter(1, 10)
    expect(everyStep).toBeGreaterThan(0)
    expect(everyStep).toBeLessThan(4)
    expect(Math.abs(tenHz - everyStep) / everyStep).toBeLessThan(0.05)
  })
})
