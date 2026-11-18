import { describe, expect, test } from 'bun:test'
import { contactPairs } from '../src/features/collisions'
import { parseHalos } from '../src/ui/params'
import { initMessage } from '../src/worker/client'
import { Kind } from '../src/sim/bodies'
import { Rng } from '../src/sim/rng'
import { createGameRegion, SimHost } from '../src/worker/simHost'

function populated(seed: number) {
  const region = createGameRegion(seed, { threads: 0, binaries: true, halos: true })
  const rng = new Rng(seed + 100)
  const anchorId = region.addBody({ kind: Kind.Halo, x: 0, y: 0, vx: 0, vy: 0, mass: 0 })
  for (let k = 0; k < 80; k++) {
    const kind = k % 4 === 0 ? Kind.Star : Kind.Dust
    region.addBody({
      kind,
      x: rng.range(-120, 120),
      y: rng.range(-120, 120),
      vx: rng.gaussian() * 0.5,
      vy: rng.gaussian() * 0.5,
      mass: kind === Kind.Star ? 12 : 1,
    })
  }
  return { region, anchorId }
}

describe('Halo kind', () => {
  test('is registered as collidable false, visible false, massless', () => {
    const region = createGameRegion(2, { threads: 0 })
    expect(region.kinds.byName('Halo')).toEqual({ id: 9, name: 'Halo', collidable: false, visible: false, massless: true })
  })

  test('steps for 600 steps with every feature installed without NaN, and never collides', () => {
    const { region, anchorId } = populated(5)
    const anchor = region.bodies.indexOf(anchorId)
    expect(region.bodies.kind[anchor]).toBe(Kind.Halo)
    expect(region.bodies.mass[anchor]).toBe(0)
    for (let step = 0; step < 600; step++) {
      region.step()
      if (step % 50 === 0) {
        const pairs = contactPairs(region)
        expect(pairs.includes(anchorId)).toBe(false)
      }
    }
    const { bodies } = region
    for (let i = 0; i < bodies.count; i++) {
      expect(Number.isFinite(bodies.x[i])).toBe(true)
      expect(Number.isFinite(bodies.y[i])).toBe(true)
      expect(Number.isFinite(bodies.vx[i])).toBe(true)
      expect(Number.isFinite(bodies.vy[i])).toBe(true)
      expect(Number.isFinite(bodies.ax[i])).toBe(true)
      expect(Number.isFinite(bodies.ay[i])).toBe(true)
    }
  })

  test('the frame carries no halo rows and zero hole state while the switch is off', () => {
    const host = new SimHost({ seed: 2, threads: 0, halos: false })
    host.region.enqueue({ type: 'bang' })
    host.tick(500)
    const { frame } = host.tick(0)
    expect(frame.halos.length).toBe(0)
    expect(frame.holeState.subarray(0, frame.count).every((value) => value === 0)).toBe(true)
  })
})

describe('halos switch plumbing', () => {
  test('?halos=1 and ?halos=0 parse, and absence is undefined', () => {
    expect(parseHalos('?halos=1')).toBe(true)
    expect(parseHalos('?halos=0')).toBe(false)
    expect(parseHalos('?seed=3')).toBeUndefined()
  })

  test('the init message carries the flag only when it is given', () => {
    expect(initMessage(2, { halos: true }).halos).toBe(true)
    expect(initMessage(2, {}).halos).toBeUndefined()
  })
})
