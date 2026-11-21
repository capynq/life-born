import { describe, expect, test } from 'bun:test'
import { Kind, radiusFor } from '../src/sim/bodies'
import type { Region } from '../src/engine/region'
import { SimHost, type SimHostOptions } from '../src/worker/simHost'

function boxAfterBang(galaxy: 'a' | 'classic', seed = 3): Region {
  const host = new SimHost({ seed, threads: 0, galaxy } as SimHostOptions)
  host.handle({ type: 'command', command: { type: 'bang' } })
  host.region.step()
  return host.region
}

function clearStellar(region: Region): void {
  const { bodies } = region
  for (let i = bodies.count - 1; i >= 0; i--) {
    if (bodies.kind[i] !== Kind.Halo) {
      region.removeBody(i)
    }
  }
}

function pairAfterOneStep(galaxy: 'a' | 'classic', ratio: number): { survivors: number; collisions: number } {
  const region = boxAfterBang(galaxy)
  clearStellar(region)
  const { bodies } = region
  const p = region.period()!
  const x = p.lowX + p.size / 2
  const y = p.lowY + p.size / 2
  const mass = 1
  const radius = radiusFor(Kind.Star, mass)
  const escape = Math.sqrt((2 * region.config.G * 2 * mass) / (2 * radius))
  const a = region.addBody({ kind: Kind.Star, x, y, vx: 0, vy: 0, mass })
  const b = region.addBody({ kind: Kind.Star, x, y, vx: ratio * escape, vy: 0, mass })
  region.step()
  const collisions = region.events.drain().filter((event) => event.type === 'starCollision').length
  const survivors = [a, b].filter((id) => bodies.indexOf(id) >= 0).length
  return { survivors, collisions }
}

describe('galaxy A: star pairs', () => {
  test('a fast star pair passes through under A and merges under classic', () => {
    expect(pairAfterOneStep('a', 2)).toEqual({ survivors: 2, collisions: 0 })
    expect(pairAfterOneStep('classic', 2).collisions).toBeGreaterThan(0)
  }, 60_000)

  test('a slow star pair merges under A', () => {
    const slow = pairAfterOneStep('a', 0.2)
    expect(slow.collisions).toBeGreaterThan(0)
    expect(slow.survivors).toBeLessThan(2)
  }, 60_000)
})
