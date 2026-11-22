import { describe, expect, test } from 'bun:test'
import { contactPairs } from '../src/features/collisions'
import { Kind } from '../src/sim/bodies'
import { Rng } from '../src/sim/rng'
import { createGameRegion } from '../src/worker/simHost'

function populated(seed: number) {
  const region = createGameRegion(seed, { threads: 0 })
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
})
