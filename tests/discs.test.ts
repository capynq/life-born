import { describe, expect, test } from 'bun:test'
import { ACCRETION, COSMIC, FEEDBACK, STAR_FORMATION } from '../src/config'
import { Region } from '../src/engine/region'
import { contactPairs } from '../src/features/collisions'
import { coolGrid } from '../src/features/cooling'
import { formGrid, salpeterMass } from '../src/features/starFormation'
import { Bodies, Kind } from '../src/sim/bodies'
import { Rng } from '../src/sim/rng'
import { createGameRegion } from '../src/worker/simHost'

function withKnobs(target: object, overrides: Record<string, unknown>, body: () => void): void {
  const record = target as Record<string, unknown>
  const saved: Record<string, unknown> = {}
  for (const key of Object.keys(overrides)) {
    saved[key] = record[key]
  }
  Object.assign(record, overrides)
  try {
    body()
  } finally {
    Object.assign(record, saved)
  }
}

function momentum(b: Bodies): [number, number] {
  let px = 0
  let py = 0
  for (let i = 0; i < b.count; i++) {
    px += b.mass[i] * b.vx[i]
    py += b.mass[i] * b.vy[i]
  }
  return [px, py]
}

function angularMomentum(b: Bodies): number {
  let L = 0
  for (let i = 0; i < b.count; i++) {
    L += b.mass[i] * (b.x[i] * b.vy[i] - b.y[i] * b.vx[i])
  }
  return L
}

function ring(count: number, radius: number, tangential: number): Bodies {
  const b = new Bodies(count)
  for (let k = 0; k < count; k++) {
    const theta = (2 * Math.PI * k) / count
    const c = Math.cos(theta)
    const s = Math.sin(theta)
    b.add({ kind: Kind.Dust, x: radius * c, y: radius * s, vx: -tangential * s, vy: tangential * c, mass: COSMIC.gasMass })
    b.age[k] = 5
  }
  return b
}

function jitterEnergy(b: Bodies, reference: { vx: number; vy: number }[]): number {
  let E = 0
  for (let i = 0; i < b.count; i++) {
    const dx = b.vx[i] - reference[i].vx
    const dy = b.vy[i] - reference[i].vy
    E += b.mass[i] * (dx * dx + dy * dy)
  }
  return E
}

function settledDust(region: Region, x: number, y: number, count: number, spread: number, rng: Rng): void {
  for (let k = 0; k < count; k++) {
    const id = region.addBody({
      kind: Kind.Dust,
      x: x + rng.range(-spread, spread),
      y: y + rng.range(-spread, spread),
      vx: rng.range(-0.05, 0.05),
      vy: rng.range(-0.05, 0.05),
      mass: COSMIC.gasMass,
    })
    region.bodies.age[region.bodies.indexOf(id)] = 5
  }
}

describe('grid cooling', () => {
  test('momentum is conserved exactly by the cic deposit and interpolation', () => {
    const rng = new Rng(11)
    const b = new Bodies(400)
    for (let i = 0; i < 300; i++) {
      b.add({
        kind: Kind.Dust,
        x: rng.range(-200, 200),
        y: rng.range(-200, 200),
        vx: rng.range(-3, 3),
        vy: rng.range(-3, 3),
        mass: 1 + 2 * rng.next(),
      })
    }
    const before = momentum(b)
    for (let step = 0; step < 20; step++) {
      coolGrid(b, () => true, 0.1, 12, 0.5)
    }
    const after = momentum(b)
    expect(Math.abs(after[0] - before[0])).toBeLessThanOrEqual(1e-9)
    expect(Math.abs(after[1] - before[1])).toBeLessThanOrEqual(1e-9)
  })

  test('a rigidly rotating ring keeps at least 98% of its angular momentum after 10 s', () => {
    const b = ring(600, 150, 2)
    const L0 = angularMomentum(b)
    for (let step = 0; step < 100; step++) {
      coolGrid(b, () => true, 0.1, 12, 0.5)
    }
    expect(angularMomentum(b) / L0).toBeGreaterThanOrEqual(0.98)
  })

  test('a jittered ring loses at least 80% of its jitter energy after 10 s', () => {
    const b = ring(600, 150, 2)
    const rng = new Rng(5)
    const rigid: { vx: number; vy: number }[] = []
    for (let i = 0; i < b.count; i++) {
      rigid.push({ vx: b.vx[i], vy: b.vy[i] })
      b.vx[i] += rng.gaussian() * 0.5
      b.vy[i] += rng.gaussian() * 0.5
    }
    const E0 = jitterEnergy(b, rigid)
    for (let step = 0; step < 100; step++) {
      coolGrid(b, () => true, 0.1, 12, 0.5)
    }
    expect(jitterEnergy(b, rigid) / E0).toBeLessThanOrEqual(0.2)
  })
})

describe('stellar assembly', () => {
  test('assembly conserves mass and momentum and makes stars at least one gas parcel heavy', () => {
    const region = new Region(3)
    const rng = new Rng(9)
    settledDust(region, 100, 100, 60, 6, rng)
    const massBefore = region.bodies.mass.subarray(0, region.bodies.count).reduce((s, m) => s + m, 0)
    const momentumBefore = momentum(region.bodies)
    withKnobs(
      STAR_FORMATION,
      { mode: 'grid', gridDensity: 0.01, efficiency: 1e6, maxDispersion: 1e9, maxStarMass: 40, gatherRadius: 10 },
      () => {
        formGrid(region, 0.25)
      },
    )
    const b = region.bodies
    const massAfter = b.mass.subarray(0, b.count).reduce((s, m) => s + m, 0)
    const momentumAfter = momentum(b)
    const born = region.events.drain().filter((e) => e.type === 'starBorn')
    expect(born.length).toBeGreaterThan(0)
    expect(Math.abs(massAfter - massBefore)).toBeLessThanOrEqual(1e-9)
    expect(Math.abs(momentumAfter[0] - momentumBefore[0])).toBeLessThanOrEqual(1e-9)
    expect(Math.abs(momentumAfter[1] - momentumBefore[1])).toBeLessThanOrEqual(1e-9)
    for (let i = 0; i < b.count; i++) {
      if (b.kind[i] === Kind.Star) {
        expect(b.mass[i]).toBeGreaterThanOrEqual(COSMIC.gasMass - 1e-12)
      }
    }
  })

  test('the Salpeter sampler median over 10,000 draws is within 5% of the analytic median', () => {
    const rng = new Rng(7)
    const lo = COSMIC.gasMass
    const hi = 40
    const slope = STAR_FORMATION.salpeterSlope
    const draws: number[] = []
    for (let k = 0; k < 10000; k++) {
      draws.push(salpeterMass(rng.next(), lo, hi, slope))
    }
    draws.sort((a, b) => a - b)
    const empirical = (draws[4999] + draws[5000]) / 2
    const e = 1 - slope
    const analytic = ((lo ** e + hi ** e) / 2) ** (1 / e)
    expect(Math.abs(empirical / analytic - 1)).toBeLessThanOrEqual(0.05)
    expect(draws[0]).toBeGreaterThanOrEqual(lo)
    expect(draws[draws.length - 1]).toBeLessThanOrEqual(hi)
  })

  test('feedback suppresses assembly within its radius of a young star and not outside it', () => {
    const run = (radius: number): { inside: number; outside: number } => {
      const region = new Region(21)
      region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 12 })
      const rng = new Rng(4)
      settledDust(region, 5, 0, 40, 2, rng)
      const insideIds = new Set<number>()
      for (let i = 0; i < region.bodies.count; i++) {
        if (region.bodies.kind[i] === Kind.Dust) {
          insideIds.add(region.bodies.id[i])
        }
      }
      settledDust(region, 80, 0, 40, 2, rng)
      withKnobs(FEEDBACK, { radius }, () => {
        withKnobs(
          STAR_FORMATION,
          { mode: 'grid', gridDensity: 0.01, efficiency: 1e6, maxDispersion: 1e9, maxStarMass: 40, gatherRadius: 10 },
          () => {
            formGrid(region, 0.25)
          },
        )
      })
      const b = region.bodies
      let inside = 0
      let outside = 0
      for (let i = 0; i < b.count; i++) {
        if (b.kind[i] === Kind.Dust && insideIds.has(b.id[i])) {
          inside++
        }
      }
      for (let i = 0; i < b.count; i++) {
        if (b.kind[i] === Kind.Dust && !insideIds.has(b.id[i]) && b.x[i] >= 40) {
          outside++
        }
      }
      return { inside, outside }
    }
    const suppressed = run(15)
    expect(suppressed.inside).toBe(40)
    expect(suppressed.outside).toBeLessThan(40)
    const unsuppressed = run(0)
    expect(unsuppressed.inside).toBeLessThan(40)
  })
})

describe('no dust-dust contacts', () => {
  test("dustDust 'none' reports no dust-dust pair and the same non-dust pairs as 'merge'", () => {
    const region = new Region(4)
    const rng = new Rng(13)
    for (let k = 0; k < 60; k++) {
      region.addBody({ kind: Kind.Dust, x: rng.range(-4, 4), y: rng.range(-4, 4), mass: COSMIC.gasMass })
    }
    region.addBody({ kind: Kind.Star, x: 3, y: 3, mass: 12 })
    region.addBody({ kind: Kind.Star, x: -2, y: -2, mass: 400 })
    region.addBody({ kind: Kind.BlackHole, x: 1, y: -1, mass: 200 })
    const b = region.bodies
    const merge: Uint32Array[] = []
    withKnobs(ACCRETION, { dustDust: 'merge' }, () => {
      merge.push(contactPairs(region))
    })
    let none: Uint32Array = new Uint32Array(0)
    withKnobs(ACCRETION, { dustDust: 'none' }, () => {
      none = contactPairs(region)
    })
    const kindOf = (id: number): number => b.kind[b.indexOf(id)]
    let dustDustInNone = 0
    for (let k = 0; k < none.length; k += 2) {
      if (kindOf(none[k]) === Kind.Dust && kindOf(none[k + 1]) === Kind.Dust) {
        dustDustInNone++
      }
    }
    expect(dustDustInNone).toBe(0)
    const nonDustMerge: number[] = []
    let dustStarMerge = 0
    for (let k = 0; k < merge[0].length; k += 2) {
      const a = kindOf(merge[0][k])
      const c = kindOf(merge[0][k + 1])
      if (a === Kind.Dust && c === Kind.Dust) {
        continue
      }
      nonDustMerge.push(merge[0][k], merge[0][k + 1])
      if (a !== c && (a === Kind.Dust || c === Kind.Dust) && (a === Kind.Star || c === Kind.Star)) {
        dustStarMerge++
      }
    }
    expect(dustStarMerge).toBeGreaterThan(0)
    expect(Array.from(none)).toEqual(nonDustMerge)
  })
})

describe('determinism', () => {
  test('two createGameRegion(8) runs give identical positions after 900 steps', () => {
    const a = createGameRegion(8)
    const c = createGameRegion(8)
    a.enqueue({ type: 'bang' })
    c.enqueue({ type: 'bang' })
    for (let s = 0; s < 900; s++) {
      a.step()
      c.step()
    }
    expect(a.bodies.count).toBe(c.bodies.count)
    for (let i = 0; i < a.bodies.count; i++) {
      expect(a.bodies.x[i]).toBe(c.bodies.x[i])
      expect(a.bodies.y[i]).toBe(c.bodies.y[i])
    }
  }, 120000)
})
