import { describe, expect, test } from 'bun:test'
import { GAME_SIM, SIM } from '../src/config'
import { Region } from '../src/engine/region'
import { AutoGravity, TREE_THRESHOLD } from '../src/sim/autoGravity'
import { BarnesHutGravity } from '../src/sim/barnesHut'
import { Bodies, Kind } from '../src/sim/bodies'
import { DirectGravity, type GravitySolver } from '../src/sim/gravity'
import { accuracy as benchAccuracy } from '../src/bench/gravityBench'
import { Rng } from '../src/sim/rng'

const G = 50
const SOFTENING = 2

function cloud(rng: Rng, massive: number, probes = 0): Bodies {
  const bodies = new Bodies(massive + probes)
  const centres = Array.from({ length: 6 }, () => ({ x: rng.range(-300, 300), y: rng.range(-300, 300) }))
  const clumped = Math.floor(massive * 0.6)
  for (let i = 0; i < massive; i++) {
    let x: number
    let y: number
    if (i < clumped) {
      const c = centres[i % centres.length]
      x = c.x + 20 * rng.gaussian()
      y = c.y + 20 * rng.gaussian()
    } else {
      x = rng.range(-300, 300)
      y = rng.range(-300, 300)
    }
    bodies.add({ kind: Kind.Dust, x, y, mass: rng.range(0.5, 2) })
  }
  for (let p = 0; p < probes; p++) {
    bodies.add({ kind: Kind.Probe, x: rng.range(-400, 400), y: rng.range(-400, 400), mass: 0 })
  }
  return bodies
}

function solve(solver: GravitySolver, bodies: Bodies): { ax: Float64Array; ay: Float64Array } {
  solver.compute(bodies, G, SOFTENING)
  return { ax: bodies.ax.slice(0, bodies.count), ay: bodies.ay.slice(0, bodies.count) }
}

type Accel = { ax: Float64Array; ay: Float64Array }

function errorMagnitudes(reference: Accel, candidate: Accel, indices: number[]): number[] {
  return indices.map((i) => Math.hypot(candidate.ax[i] - reference.ax[i], candidate.ay[i] - reference.ay[i]))
}

function referenceMagnitudes(reference: Accel, indices: number[]): number[] {
  return indices.map((i) => Math.hypot(reference.ax[i], reference.ay[i]))
}

function rmsOver(values: number[]): number {
  return Math.sqrt(values.reduce((sum, v) => sum + v * v, 0) / values.length)
}

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)]
}

function weightedError(reference: Accel, candidate: Accel, indices: number[]): number {
  const diffSq = errorMagnitudes(reference, candidate, indices).reduce((sum, v) => sum + v * v, 0)
  const refSq = referenceMagnitudes(reference, indices).reduce((sum, v) => sum + v * v, 0)
  return Math.sqrt(diffSq) / Math.sqrt(refSq)
}

function relativeErrors(reference: Accel, candidate: Accel, indices: number[]): number[] {
  const diff = errorMagnitudes(reference, candidate, indices)
  const ref = referenceMagnitudes(reference, indices)
  return diff.map((d, k) => d / ref[k])
}

function medianRelativeError(reference: Accel, candidate: Accel, indices: number[]): number {
  return percentile(relativeErrors(reference, candidate, indices), 0.5)
}

function p99NormalizedError(reference: Accel, candidate: Accel, indices: number[], rmsIndices: number[]): number {
  const diff = errorMagnitudes(reference, candidate, indices)
  const scale = rmsOver(referenceMagnitudes(reference, rmsIndices))
  return percentile(diff.map((d) => d / scale), 0.99)
}

function allIndices(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i)
}

describe('BarnesHutGravity', () => {
  test('theta 0.6 matches direct summation on weighted, median and p99 metrics', () => {
    const bodies = cloud(new Rng(3), 2000)
    const direct = solve(new DirectGravity(), bodies)
    const tree = solve(new BarnesHutGravity(0.6), bodies)
    const all = allIndices(bodies.count)
    expect(weightedError(direct, tree, all)).toBeLessThanOrEqual(0.025)
    expect(medianRelativeError(direct, tree, all)).toBeLessThanOrEqual(0.02)
    expect(p99NormalizedError(direct, tree, all, all)).toBeLessThanOrEqual(0.06)
    const fine = solve(new BarnesHutGravity(0.3), bodies)
    expect(weightedError(direct, fine, all)).toBeLessThanOrEqual(0.006)
  })

  test('theta 0 reproduces direct summation per body within 1e-9', () => {
    const bodies = cloud(new Rng(5), 300)
    const direct = solve(new DirectGravity(), bodies)
    const tree = solve(new BarnesHutGravity(0), bodies)
    for (const error of relativeErrors(direct, tree, allIndices(bodies.count))) {
      expect(error).toBeLessThanOrEqual(1e-9)
    }
  })

  test('coincident bodies produce finite accelerations and exact results for the rest', () => {
    const bodies = new Bodies(128)
    for (let i = 0; i < 50; i++) {
      bodies.add({ kind: Kind.Dust, x: 5, y: 5, mass: 1 })
    }
    const rng = new Rng(9)
    const randomIndices: number[] = []
    for (let i = 0; i < 50; i++) {
      randomIndices.push(bodies.count)
      bodies.add({ kind: Kind.Dust, x: rng.range(-200, 200), y: rng.range(-200, 200), mass: rng.range(0.5, 2) })
    }
    const direct = solve(new DirectGravity(), bodies)
    const tree = solve(new BarnesHutGravity(0), bodies)
    for (let i = 0; i < bodies.count; i++) {
      expect(Number.isFinite(tree.ax[i])).toBe(true)
      expect(Number.isFinite(tree.ay[i])).toBe(true)
    }
    for (const error of relativeErrors(direct, tree, randomIndices)) {
      expect(error).toBeLessThanOrEqual(1e-6)
    }
  })

  test('massless probes match direct summation and do not change massive accelerations', () => {
    const withoutProbes = solve(new BarnesHutGravity(0.6), cloud(new Rng(3), 2000))
    const probed = cloud(new Rng(3), 2000, 20)
    const direct = solve(new DirectGravity(), probed)
    const tree = solve(new BarnesHutGravity(0.6), probed)
    for (let i = 0; i < 2000; i++) {
      expect(tree.ax[i]).toBe(withoutProbes.ax[i])
      expect(tree.ay[i]).toBe(withoutProbes.ay[i])
    }
    for (let i = 0; i < 2000; i++) {
      expect(tree.ax[i]).toBe(withoutProbes.ax[i])
      expect(tree.ay[i]).toBe(withoutProbes.ay[i])
    }
    const probeIndices = Array.from({ length: 20 }, (_, p) => 2000 + p)
    const everyIndex = allIndices(probed.count)
    expect(weightedError(direct, tree, probeIndices)).toBeLessThanOrEqual(0.025)
    expect(medianRelativeError(direct, tree, probeIndices)).toBeLessThanOrEqual(0.02)
    expect(p99NormalizedError(direct, tree, probeIndices, everyIndex)).toBeLessThanOrEqual(0.06)
  })

  test('identical input gives bitwise identical accelerations', () => {
    const first = solve(new BarnesHutGravity(0.6), cloud(new Rng(3), 2000))
    const second = solve(new BarnesHutGravity(0.6), cloud(new Rng(3), 2000))
    expect(second.ax).toEqual(first.ax)
    expect(second.ay).toEqual(first.ay)
  })

  test('AutoGravity uses direct below tree_threshold bodies and tree from tree_threshold', () => {
    const solver = new AutoGravity()
    solver.compute(cloud(new Rng(1), TREE_THRESHOLD - 1), G, SOFTENING)
    expect(solver.lastMode).toBe('direct')
    solver.compute(cloud(new Rng(1), TREE_THRESHOLD), G, SOFTENING)
    expect(solver.lastMode).toBe('tree')
  })

  test('the theta knob reaches the tree: GAME_SIM.theta matches the default, another theta changes forces', () => {
    const bodies = cloud(new Rng(5), 600)
    const defaults = solve(new AutoGravity(), bodies)
    const configured = solve(new AutoGravity(TREE_THRESHOLD, GAME_SIM.theta), bodies)
    const wider = solve(new AutoGravity(TREE_THRESHOLD, 1.7), bodies)
    expect(Array.from(configured.ax)).toEqual(Array.from(defaults.ax))
    expect(Array.from(configured.ay)).toEqual(Array.from(defaults.ay))
    const diff = Array.from(wider.ax).reduce((max, v, i) => Math.max(max, Math.abs(v - configured.ax[i])), 0)
    expect(diff).toBeGreaterThan(0)
  })

  test('tree-driven rotating disc keeps energy drift within 2% over 600 steps', () => {
    const count = 1200
    const radius = 400
    const region = new Region(11, SIM, { solver: new AutoGravity(0) })
    for (let i = 0; i < count; i++) {
      const r = radius * Math.sqrt(region.rng.next())
      const theta = 2 * Math.PI * region.rng.next()
      const speed = Math.sqrt((SIM.G * count * r) / (radius * radius))
      region.addBody({
        kind: Kind.Dust,
        x: r * Math.cos(theta),
        y: r * Math.sin(theta),
        vx: -speed * Math.sin(theta),
        vy: speed * Math.cos(theta),
        mass: 1,
      })
    }
    const e0 = region.totalEnergy()
    for (let s = 0; s < 600; s++) {
      region.step()
    }
    const e1 = region.totalEnergy()
    const { bodies } = region
    for (let i = 0; i < bodies.count; i++) {
      expect(Number.isFinite(bodies.x[i])).toBe(true)
      expect(Number.isFinite(bodies.y[i])).toBe(true)
      expect(Number.isFinite(bodies.vx[i])).toBe(true)
      expect(Number.isFinite(bodies.vy[i])).toBe(true)
    }
    expect(Number.isFinite(e1)).toBe(true)
    expect(Math.abs(e1 - e0) / Math.abs(e0)).toBeLessThanOrEqual(0.02)
  })
})

function solveWith(solver: GravitySolver, bodies: Bodies, softening: number): Accel {
  solver.compute(bodies, G, softening)
  return { ax: bodies.ax.slice(0, bodies.count), ay: bodies.ay.slice(0, bodies.count) }
}

function sceneOf(sources: [number, number, number][], probes: [number, number][]): Bodies {
  const bodies = new Bodies(sources.length + probes.length)
  for (const [x, y, mass] of sources) {
    bodies.add({ kind: Kind.Dust, x, y, mass })
  }
  for (const [x, y] of probes) {
    bodies.add({ kind: Kind.Probe, x, y, mass: 0 })
  }
  return bodies
}

function probeRelativeErrors(solver: GravitySolver, bodies: Bodies, sourceCount: number): number[] {
  const direct = solveWith(new DirectGravity(), bodies, FAR_SOFTENING)
  const tree = solveWith(solver, bodies, FAR_SOFTENING)
  return Array.from({ length: bodies.count - sourceCount }, (_, p) => {
    const i = sourceCount + p
    return Math.hypot(tree.ax[i] - direct.ax[i], tree.ay[i] - direct.ay[i]) / Math.hypot(direct.ax[i], direct.ay[i])
  })
}

const FAR_SOFTENING = 1e-6
const FAR_DISTANCE = 100

function ring(count: number, phase: number): [number, number][] {
  return Array.from({ length: count }, (_, k) => {
    const angle = phase + (2 * Math.PI * k) / count
    return [FAR_DISTANCE * Math.cos(angle), FAR_DISTANCE * Math.sin(angle)]
  })
}

describe('BarnesHutGravity quadrupole far field', () => {
  test('two-point cluster far away matches direct summation and beats monopole-only', () => {
    const sources: [number, number, number][] = [
      [-1, 0, 1],
      [1, 0, 1],
    ]
    const bodies = sceneOf(sources, ring(6, 0.3))
    const quad = probeRelativeErrors(new BarnesHutGravity(0.95), bodies, sources.length)
    const mono = probeRelativeErrors(new BarnesHutGravity(0.95, { quadrupole: false }), bodies, sources.length)
    expect(Math.max(...quad)).toBeLessThanOrEqual(1e-4)
    expect(Math.max(...mono)).toBeGreaterThan(1e-4)
    expect(Math.max(...quad)).toBeLessThan(Math.max(...mono) / 10)
  })

  test('four-point asymmetric cluster far away matches direct summation and beats monopole-only', () => {
    const sources: [number, number, number][] = [
      [1, 0.2, 1],
      [-1, 0, 1.5],
      [0.1, 2, 2],
      [0, -0.8, 0.5],
    ]
    const bodies = sceneOf(sources, ring(8, 0.7))
    const quad = probeRelativeErrors(new BarnesHutGravity(0.95), bodies, sources.length)
    const mono = probeRelativeErrors(new BarnesHutGravity(0.95, { quadrupole: false }), bodies, sources.length)
    expect(Math.max(...quad)).toBeLessThanOrEqual(1e-4)
    expect(Math.max(...mono)).toBeGreaterThan(1e-4)
    expect(Math.max(...quad)).toBeLessThan(Math.max(...mono) / 10)
  })
})

describe('BarnesHutGravity determinism and probes', () => {
  test('a solve after an unrelated solve reproduces the first result bitwise', () => {
    const solver = new BarnesHutGravity(0.95)
    const first = solve(solver, cloud(new Rng(3), 2000))
    solve(solver, cloud(new Rng(8), 1500))
    const again = solve(solver, cloud(new Rng(3), 2000))
    for (let i = 0; i < 2000; i++) {
      expect(again.ax[i]).toBe(first.ax[i])
      expect(again.ay[i]).toBe(first.ay[i])
    }
  })

  test('probes inside the massive cloud receive forces and leave massive accelerations bitwise unchanged', () => {
    const plain = cloud(new Rng(4), 1500)
    const withProbes = new Bodies(1500 + 12)
    for (let i = 0; i < plain.count; i++) {
      withProbes.add({ kind: plain.kind[i] as Kind, x: plain.x[i], y: plain.y[i], mass: plain.mass[i] })
    }
    for (let p = 0; p < 12; p++) {
      withProbes.add({ kind: Kind.Probe, x: 10 * p - 60, y: 5 * p - 30, mass: 0 })
    }
    const reference = solve(new BarnesHutGravity(0.95), plain)
    const probed = solve(new BarnesHutGravity(0.95), withProbes)
    for (let i = 0; i < 1500; i++) {
      expect(probed.ax[i]).toBe(reference.ax[i])
      expect(probed.ay[i]).toBe(reference.ay[i])
    }
    const direct = solve(new DirectGravity(), withProbes)
    const probeIndices = Array.from({ length: 12 }, (_, p) => 1500 + p)
    expect(weightedError(direct, probed, probeIndices)).toBeLessThanOrEqual(0.025)
    expect(p99NormalizedError(direct, probed, probeIndices, allIndices(withProbes.count))).toBeLessThanOrEqual(0.06)
  })
})

describe('BarnesHutGravity leaf-size edge cases', () => {
  test('zero, one and two bodies are handled exactly', () => {
    const empty = new Bodies(4)
    new BarnesHutGravity(0.95).compute(empty, G, SOFTENING)
    const single = new Bodies(4)
    single.add({ kind: Kind.Dust, x: 3, y: -2, mass: 1 })
    const one = solve(new BarnesHutGravity(0.95), single)
    expect(one.ax[0]).toBe(0)
    expect(one.ay[0]).toBe(0)
    const pair = new Bodies(4)
    pair.add({ kind: Kind.Dust, x: 0, y: 0, mass: 2 })
    pair.add({ kind: Kind.Dust, x: 30, y: 40, mass: 3 })
    const direct = solve(new DirectGravity(), pair)
    const tree = solve(new BarnesHutGravity(0.95), pair)
    for (let i = 0; i < 2; i++) {
      expect(Math.abs(tree.ax[i] - direct.ax[i])).toBeLessThanOrEqual(1e-12)
      expect(Math.abs(tree.ay[i] - direct.ay[i])).toBeLessThanOrEqual(1e-12)
    }
  })

  test('all bodies at one point stay finite and feel no net force', () => {
    const bodies = new Bodies(200)
    for (let i = 0; i < 200; i++) {
      bodies.add({ kind: Kind.Dust, x: -7, y: 11, mass: 1 })
    }
    const tree = solve(new BarnesHutGravity(0.95), bodies)
    for (let i = 0; i < 200; i++) {
      expect(Number.isFinite(tree.ax[i])).toBe(true)
      expect(Number.isFinite(tree.ay[i])).toBe(true)
      expect(tree.ax[i]).toBe(0)
      expect(tree.ay[i]).toBe(0)
    }
  })

  test('10,000 bodies in a line match direct summation within the accuracy budget', () => {
    const bodies = new Bodies(10000)
    for (let i = 0; i < 10000; i++) {
      bodies.add({ kind: Kind.Dust, x: i * 0.1 - 500, y: 0, mass: 1 })
    }
    const direct = solve(new DirectGravity(), bodies)
    const tree = solve(new BarnesHutGravity(0.95), bodies)
    const all = allIndices(bodies.count)
    for (let i = 0; i < bodies.count; i++) {
      expect(Number.isFinite(tree.ax[i])).toBe(true)
      expect(Number.isFinite(tree.ay[i])).toBe(true)
    }
    expect(weightedError(direct, tree, all)).toBeLessThanOrEqual(0.025)
    expect(p99NormalizedError(direct, tree, all, all)).toBeLessThanOrEqual(0.06)
  })
})

describe('gravity bench metrics', () => {
  test('bench accuracy helper matches hand-computed weighted, median and p99 values', () => {
    const reference = { ax: Float64Array.from([3, 6]), ay: Float64Array.from([4, 8]) }
    const candidate = { ax: Float64Array.from([3.3, 6.6]), ay: Float64Array.from([4.4, 8.8]) }
    const acc = benchAccuracy(reference, candidate, [0, 1])
    expect(acc.weighted).toBeCloseTo(0.1, 9)
    expect(acc.median).toBeCloseTo(0.1, 9)
    expect(acc.p99).toBeCloseTo(1 / Math.sqrt(62.5), 9)
  })
})
