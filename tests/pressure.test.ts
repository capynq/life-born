import { describe, expect, test } from 'bun:test'
import { ACCRETION, COOLING, COSMIC, FEEDBACK, GAME_SIM, PRESSURE, STAR_FORMATION } from '../src/config'
import { Region } from '../src/engine/region'
import { pressureFeature } from '../src/features/pressure'
import { starFormationFeature } from '../src/features/starFormation'
import { Bodies, Kind } from '../src/sim/bodies'
import { Rng } from '../src/sim/rng'
import { createGameRegion } from '../src/worker/simHost'

const LONG_RUN_TIMEOUT_MS = 600000

function withKnobs(overrides: [object, Record<string, unknown>][], body: () => void): void {
  const saved = overrides.map(([target, values]) => {
    const record = target as Record<string, unknown>
    const previous: Record<string, unknown> = {}
    for (const key of Object.keys(values)) {
      previous[key] = record[key]
    }
    Object.assign(record, values)
    return { record, previous }
  })
  try {
    body()
  } finally {
    for (const { record, previous } of saved) {
      Object.assign(record, previous)
    }
  }
}

function pressureOnly(region: Region): Float64Array {
  const { bodies } = region
  bodies.ax.fill(0, 0, bodies.count)
  bodies.ay.fill(0, 0, bodies.count)
  const [gas] = pressureFeature.forces ?? []
  gas.apply(region)
  return Float64Array.from(bodies.ax.subarray(0, bodies.count))
}

function addGas(region: Region, rng: Rng, count: number, spread: number, velocity: number, age = 5): void {
  for (let k = 0; k < count; k++) {
    const id = region.addBody({
      kind: Kind.Dust,
      x: rng.range(-spread, spread),
      y: rng.range(-spread, spread),
      vx: rng.range(-velocity, velocity),
      vy: rng.range(-velocity, velocity),
      mass: COSMIC.gasMass,
    })
    region.bodies.age[region.bodies.indexOf(id)] = age
  }
}

describe('gas pressure', () => {
  test('pressure accelerations conserve total momentum to 1e-9 relative, with HII heating on', () => {
    withKnobs([[PRESSURE, { soundSpeed: 2, cell: 8, hiiSoundSpeed: 8, hiiRadius: 3, hiiMaxAge: 1e9 }]], () => {
      const region = new Region(31, { G: 0, dt: GAME_SIM.dt, softening: 4 })
      region.install(pressureFeature)
      const rng = new Rng(17)
      addGas(region, rng, 500, 60, 1.5)
      for (let k = 0; k < 6; k++) {
        const id = region.addBody({ kind: Kind.Star, x: rng.range(-50, 50), y: rng.range(-50, 50), mass: 12 })
        region.bodies.age[region.bodies.indexOf(id)] = 0
      }
      const a = pressureOnly(region)
      const b = region.bodies
      let px = 0
      let py = 0
      let scale = 0
      for (let i = 0; i < b.count; i++) {
        if (b.kind[i] !== Kind.Dust) {
          expect(a[i]).toBe(0)
          continue
        }
        px += b.mass[i] * a[i]
        py += b.mass[i] * b.ay[i]
        scale += b.mass[i] * Math.hypot(a[i], b.ay[i])
      }
      expect(scale).toBeGreaterThan(0)
      expect(Math.abs(px) / scale).toBeLessThanOrEqual(1e-9)
      expect(Math.abs(py) / scale).toBeLessThanOrEqual(1e-9)
    })
  })

  test('with G = 0 an isolated uniform gas blob expands, gains kinetic energy and keeps its centre of mass still', () => {
    withKnobs([[PRESSURE, { soundSpeed: 2, cell: 8, hiiSoundSpeed: 0 }]], () => {
      const region = new Region(33, { G: 0, dt: GAME_SIM.dt, softening: 4 })
      region.install(pressureFeature)
      const rng = new Rng(19)
      addGas(region, rng, 400, 40, 0, 5)
      const b = region.bodies
      const kinetic = (): number => {
        let e = 0
        for (let i = 0; i < b.count; i++) {
          e += b.mass[i] * (b.vx[i] * b.vx[i] + b.vy[i] * b.vy[i])
        }
        return e
      }
      const centre = (): [number, number] => {
        let m = 0
        let cx = 0
        let cy = 0
        for (let i = 0; i < b.count; i++) {
          m += b.mass[i]
          cx += b.mass[i] * b.x[i]
          cy += b.mass[i] * b.y[i]
        }
        return [cx / m, cy / m]
      }
      const [cx0, cy0] = centre()
      expect(kinetic()).toBe(0)
      for (let s = 0; s < 120; s++) {
        region.step()
      }
      expect(kinetic()).toBeGreaterThan(1)
      const [cx1, cy1] = centre()
      expect(Math.abs(cx1 - cx0)).toBeLessThanOrEqual(1e-9)
      expect(Math.abs(cy1 - cy0)).toBeLessThanOrEqual(1e-9)
    })
  })

  test('gas on a star with hot HII nodes moves outward; with the HII sound speed at 0 it does not', () => {
    const meanDistance = (hii: number): [number, number] => {
      let start = 0
      let end = 0
      withKnobs([[PRESSURE, { soundSpeed: 2, cell: 8, hiiSoundSpeed: hii, hiiRadius: 3, hiiMaxAge: 1e9 }]], () => {
        const region = new Region(5, { G: GAME_SIM.G, dt: GAME_SIM.dt, softening: 4 })
        region.install(pressureFeature)
        region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 12 })
        const rng = new Rng(3)
        addGas(region, rng, 60, 4, 0, 5)
        const mean = (): number => {
          const b = region.bodies
          let sum = 0
          let n = 0
          for (let i = 0; i < b.count; i++) {
            if (b.kind[i] === Kind.Dust) {
              sum += Math.hypot(b.x[i], b.y[i])
              n++
            }
          }
          return sum / n
        }
        start = mean()
        for (let s = 0; s < 60; s++) {
          region.step()
        }
        end = mean()
      })
      return [start, end]
    }
    const [hotStart, hotEnd] = meanDistance(8)
    const [coldStart, coldEnd] = meanDistance(0)
    expect(hotEnd).toBeGreaterThan(hotStart + 1)
    expect(coldEnd).toBeLessThanOrEqual(coldStart)
  })

  test('a warm diffuse gas sheet forms no stars in 300 steps while a cold dense converging clump forms at least one', () => {
    const formed = (spread: number, count: number, sound: number, inflow: number): number => {
      let stars = 0
      withKnobs(
        [
          [PRESSURE, { soundSpeed: sound, cell: 8, hiiSoundSpeed: 0 }],
          [STAR_FORMATION, { mode: 'jeans', jeansFactor: 1, efficiency: 1e6, timescale: 20 }],
        ],
        () => {
          const region = new Region(41, GAME_SIM)
          region.install(pressureFeature)
          region.install(starFormationFeature)
          const rng = new Rng(43)
          for (let k = 0; k < count; k++) {
            const x = rng.range(-spread, spread)
            const y = rng.range(-spread, spread)
            const id = region.addBody({ kind: Kind.Dust, x, y, vx: -inflow * x, vy: -inflow * y, mass: COSMIC.gasMass })
            region.bodies.age[region.bodies.indexOf(id)] = 5
          }
          for (let s = 0; s < 300; s++) {
            region.step()
          }
          for (let i = 0; i < region.bodies.count; i++) {
            if (region.bodies.kind[i] === Kind.Star) {
              stars++
            }
          }
        },
      )
      return stars
    }
    expect(formed(200, 200, 5, 0)).toBe(0)
    expect(formed(6, 80, 2, 0.5)).toBeGreaterThanOrEqual(1)
  })

  test('two P1 regions from the same seed give identical positions after 900 steps', () => {
    const run = (): Float64Array => {
      let out = new Float64Array(0)
      withKnobs(
        [
          [PRESSURE, { soundSpeed: 2, cell: 8, hiiSoundSpeed: 8, hiiRadius: 3 }],
          [STAR_FORMATION, { mode: 'jeans', jeansFactor: 1, efficiency: 0.05, timescale: 20 }],
          [COOLING, { mode: 'grid', cell: 8, gridRate: 0.3, haloDrag: 0 }],
          [ACCRETION, { dustDust: 'none', starStick: 0, starHitScale: 0.03 }],
          [COSMIC, { gasCount: 1200 }],
          [FEEDBACK, { radius: 0 }],
        ],
        () => {
          const region = createGameRegion(8)
          region.enqueue({ type: 'bang' })
          for (let s = 0; s < 900; s++) {
            region.step()
          }
          const b: Bodies = region.bodies
          out = new Float64Array(b.count * 2)
          for (let i = 0; i < b.count; i++) {
            out[2 * i] = b.x[i]
            out[2 * i + 1] = b.y[i]
          }
        },
      )
      return out
    }
    const first = run()
    const second = run()
    expect(first.length).toBeGreaterThan(0)
    expect(second).toEqual(first)
  }, LONG_RUN_TIMEOUT_MS)
})
