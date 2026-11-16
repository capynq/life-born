import { describe, expect, test } from 'bun:test'
import { SIM } from '../src/config'
import { Region } from '../src/engine/region'
import { AutoGravity } from '../src/sim/autoGravity'
import { BarnesHutGravity } from '../src/sim/barnesHut'
import { Bodies, Kind } from '../src/sim/bodies'
import { DirectGravity, type GravitySolver } from '../src/sim/gravity'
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

  test('AutoGravity uses direct below 800 bodies and tree from 800', () => {
    const solver = new AutoGravity()
    solver.compute(cloud(new Rng(1), 799), G, SOFTENING)
    expect(solver.lastMode).toBe('direct')
    solver.compute(cloud(new Rng(1), 800), G, SOFTENING)
    expect(solver.lastMode).toBe('tree')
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
