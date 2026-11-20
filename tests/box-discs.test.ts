import { describe, expect, test } from 'bun:test'
import { COSMIC, DISCS, GAME_SIM } from '../src/config'
import { Region } from '../src/engine/region'
import { hostSense } from '../src/features/blackHoleJets'
import { coolingSystem } from '../src/features/cooling'
import { cosmosFeature } from '../src/features/cosmos'
import { formDiscStars } from '../src/features/starFormation'
import { BarnesHutGravity } from '../src/sim/barnesHut'
import { Bodies, Kind } from '../src/sim/bodies'
import { dampAlongLine } from '../src/sim/merge'
import { Rng } from '../src/sim/rng'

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

function region(box: boolean): Region {
  const r = new Region(4, GAME_SIM, { solver: new BarnesHutGravity(GAME_SIM.theta) })
  if (box) {
    r.install(cosmosFeature)
  }
  return r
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

function spinAbout(b: Bodies, cx: number, cy: number, kind: number = Kind.Dust): number {
  let L = 0
  for (let i = 0; i < b.count; i++) {
    if (b.kind[i] === kind) {
      L += b.mass[i] * ((b.x[i] - cx) * b.vy[i] - (b.y[i] - cy) * b.vx[i])
    }
  }
  return L
}

/* a gas disc about (cx, cy) between r0 and r1 with a flat rotation curve v0 (sense +1 counter-clockwise), bulk velocity (ux, uy) and random motion sigma */
function gasDisc(r: Region, seed: number, count: number, cx: number, cy: number, r0: number, r1: number, v0: number, sigma: number, ux = 0, uy = 0): void {
  const rng = new Rng(seed)
  for (let k = 0; k < count; k++) {
    const radius = Math.sqrt(rng.range(r0 * r0, r1 * r1))
    const angle = rng.range(0, 2 * Math.PI)
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const id = r.addBody({
      kind: Kind.Dust,
      x: cx + radius * c,
      y: cy + radius * s,
      vx: ux - v0 * s + sigma * rng.gaussian(),
      vy: uy + v0 * c + sigma * rng.gaussian(),
      mass: COSMIC.gasMass,
    })
    r.bodies.age[r.bodies.indexOf(id)] = 10
  }
}

function count(b: Bodies, kind: number): number {
  let n = 0
  for (let i = 0; i < b.count; i++) {
    if (b.kind[i] === kind) {
      n++
    }
  }
  return n
}

describe('cooling along the line of centres', () => {
  test('damps only the approach speed and keeps momentum and angular momentum', () => {
    const b = new Bodies(2)
    b.add({ kind: Kind.Dust, x: 0, y: 0, vx: 1, vy: 2, mass: 2.5 })
    b.add({ kind: Kind.Dust, x: 10, y: 5, vx: -3, vy: 4, mass: 5 })
    const p0 = momentum(b)
    const L0 = spinAbout(b, 0, 0)
    const along = (): number => ((b.vx[1] - b.vx[0]) * 10 + (b.vy[1] - b.vy[0]) * 5) / Math.hypot(10, 5)
    const across = (): number => ((b.vx[1] - b.vx[0]) * -5 + (b.vy[1] - b.vy[0]) * 10) / Math.hypot(10, 5)
    const a0 = along()
    const c0 = across()
    dampAlongLine(b, 0, 1, 0.5)
    const p1 = momentum(b)
    expect(p1[0]).toBeCloseTo(p0[0], 12)
    expect(p1[1]).toBeCloseTo(p0[1], 12)
    expect(spinAbout(b, 0, 0)).toBeCloseTo(L0, 12)
    expect(a0).toBeLessThan(0)
    expect(along()).toBeCloseTo(0.5 * a0, 12)
    expect(across()).toBeCloseTo(c0, 12)
  })

  test('a receding pair is left alone', () => {
    const b = new Bodies(2)
    b.add({ kind: Kind.Dust, x: 0, y: 0, vx: -1, vy: 0, mass: 2.5 })
    b.add({ kind: Kind.Dust, x: 10, y: 0, vx: 1, vy: 3, mass: 2.5 })
    dampAlongLine(b, 0, 1, 0.9)
    expect([b.vx[0], b.vy[0], b.vx[1], b.vy[1]]).toEqual([-1, 0, 1, 3])
  })

  test('in the box a rotating gas disc keeps its spin under cooling, while legacy cooling drains it', () => {
    const run = (box: boolean): number => {
      const r = region(box)
      gasDisc(r, 3, 150, 0, 0, 20, 120, 8, 1.5)
      const L0 = spinAbout(r.bodies, 0, 0)
      for (let k = 0; k < 20; k++) {
        coolingSystem.update(r, 0.1)
      }
      return spinAbout(r.bodies, 0, 0) / L0
    }
    expect(run(true)).toBeCloseTo(1, 9)
    expect(run(false)).toBeLessThan(0.98)
  })
})

describe('quasar rain swirls with its host', () => {
  test('the host sense is the sign of the spin of the gas and stars about the hole, whatever their bulk motion', () => {
    for (const [v0, ux, want] of [
      [6, 0, 1],
      [-6, 0, -1],
      [6, 40, 1],
      [-6, -25, -1],
    ] as const) {
      const r = region(true)
      const hole = r.addBody({ kind: Kind.BlackHole, x: 200, y: -100, vx: ux, vy: 0, mass: 150 })
      gasDisc(r, 8, 80, 200, -100, 30, 300, v0, 1, ux, 0)
      expect(hostSense(r, r.bodies.indexOf(hole))).toBe(want)
    }
  })
})

describe('disc star formation (box only)', () => {
  test('a cold rotating gas disc forms stars from gathered gas at its centre of mass and mean velocity, keeping momentum', () => {
    const r = region(true)
    gasDisc(r, 5, 600, 0, 0, 100, 300, 20, 0.3)
    const gas0 = count(r.bodies, Kind.Dust)
    const p0 = momentum(r.bodies)
    const L0 = spinAbout(r.bodies, 0, 0)
    const born: number[] = []
    r.events.on('starBorn', (e) => born.push(e.mass))
    withKnobs(DISCS, { starTime: 2 }, () => {
      for (let k = 0; k < 4; k++) {
        formDiscStars(r, 1)
      }
    })
    const stars = count(r.bodies, Kind.Star)
    expect(stars).toBeGreaterThan(20)
    expect(born.length).toBe(stars)
    expect(gas0 - count(r.bodies, Kind.Dust)).toBeGreaterThan(stars)
    const p1 = momentum(r.bodies)
    expect(Math.hypot(p1[0] - p0[0], p1[1] - p0[1])).toBeLessThan(1e-9 * Math.abs(L0))
    const starSpin = spinAbout(r.bodies, 0, 0, Kind.Star)
    expect(starSpin).toBeGreaterThan(0)
    let circular = 0
    for (let i = 0; i < r.bodies.count; i++) {
      if (r.bodies.kind[i] === Kind.Star) {
        const R = Math.hypot(r.bodies.x[i], r.bodies.y[i])
        circular += (r.bodies.x[i] * r.bodies.vy[i] - r.bodies.y[i] * r.bodies.vx[i]) / R / 20
      }
    }
    expect(circular / stars).toBeGreaterThan(0.9)
  })

  test('hot gas, thin gas and the legacy universe form no disc stars, and a cold sheet that does not turn forms almost none', () => {
    const born = (box: boolean, n: number, v0: number, sigma: number): number => {
      const r = region(box)
      gasDisc(r, 6, n, 0, 0, 100, 300, v0, sigma)
      withKnobs(DISCS, { starTime: 2 }, () => {
        for (let k = 0; k < 4; k++) {
          formDiscStars(r, 1)
        }
      })
      return count(r.bodies, Kind.Star)
    }
    expect(born(true, 600, 20, 8)).toBe(0)
    expect(born(true, 30, 20, 0.3)).toBe(0)
    expect(born(false, 600, 20, 0.3)).toBe(0)
    expect(born(true, 600, 0, 0.3)).toBeLessThan(0.05 * born(true, 600, 20, 0.3))
  })
})
