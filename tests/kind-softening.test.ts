import { describe, expect, test } from 'bun:test'
import { DISCS, GAME_SIM } from '../src/config'
import { boxSoftening } from '../src/features/cosmos'
import { AutoGravity } from '../src/sim/autoGravity'
import { BarnesHutGravity } from '../src/sim/barnesHut'
import { Bodies, Kind } from '../src/sim/bodies'
import { DirectGravity, dueDirect, potentialEnergy } from '../src/sim/gravity'
import { wrapDelta } from '../src/sim/period'
import { Rng } from '../src/sim/rng'
import { createGameRegion } from '../src/worker/simHost'

const G = GAME_SIM.G
const EPS = GAME_SIM.softening
const KINDS = [Kind.Dust, Kind.Star, Kind.DarkMatter, Kind.BlackHole, Kind.WhiteDwarf, Kind.NeutronStar] as const

function table(): Float64Array {
  return boxSoftening(EPS)
}

/* every kind at the global softening, except a kind no body has, so receivers take the per-pair loops */
function flatTable(): Float64Array {
  const t = new Float64Array(256).fill(EPS * EPS)
  t[Kind.Comet] = 4 * EPS * EPS
  return t
}

function forces(b: Bodies): Float64Array[] {
  return [b.ax.slice(0, b.count), b.ay.slice(0, b.count)]
}

function rms(f: Float64Array[]): number {
  let s = 0
  for (let i = 0; i < f[0].length; i++) {
    s += f[0][i] * f[0][i] + f[1][i] * f[1][i]
  }
  return Math.sqrt(s / f[0].length)
}

function maxGap(a: Float64Array[], b: Float64Array[]): number {
  let worst = 0
  for (let i = 0; i < a[0].length; i++) {
    worst = Math.max(worst, Math.hypot(a[0][i] - b[0][i], a[1][i] - b[1][i]))
  }
  return worst
}

function medianRelative(a: Float64Array[], b: Float64Array[]): number {
  const gaps = Array.from(a[0], (_, i) => Math.hypot(a[0][i] - b[0][i], a[1][i] - b[1][i]) / Math.max(1e-12, Math.hypot(b[0][i], b[1][i]))).sort((p, q) => p - q)
  return gaps[Math.floor(gaps.length / 2)]
}

function same(a: Float64Array[], b: Float64Array[]): boolean {
  for (let i = 0; i < a[0].length; i++) {
    if (!Object.is(a[0][i], b[0][i]) || !Object.is(a[1][i], b[1][i])) {
      return false
    }
  }
  return true
}

/* a clumpy galaxy-like scene of mixed kinds in a box of side `size` centred on (cx, cy), with clumps cut by the seams and a few massless probes */
function mixedScene(seed: number, size: number, cx: number, cy: number, massive: number, probes: number): Bodies {
  const rng = new Rng(seed)
  const b = new Bodies(massive + probes)
  const half = size / 2
  const clumps = [
    { x: cx + half - 20, y: cy + 0.1 * size },
    { x: cx - 0.2 * size, y: cy - half + 15 },
    { x: cx + 0.15 * size, y: cy + 0.25 * size },
  ]
  for (let i = 0; i < massive; i++) {
    const kind = KINDS[i % KINDS.length]
    const c = clumps[i % clumps.length]
    const clumped = i % 4 !== 3
    const x = clumped ? c.x + 25 * rng.gaussian() : cx + rng.range(-half, half)
    const y = clumped ? c.y + 25 * rng.gaussian() : cy + rng.range(-half, half)
    const mass = kind === Kind.BlackHole ? rng.range(100, 200) : kind === Kind.Dust ? 2.5 : rng.range(1, 30)
    b.add({ kind, x, y, mass })
  }
  for (let p = 0; p < probes; p++) {
    b.add({ kind: p % 2 === 0 ? Kind.Probe : Kind.Halo, x: cx + rng.range(-half, half), y: cy + rng.range(-half, half), mass: 0 })
  }
  return b
}

function minimumImageSum(b: Bodies, size: number, t: Float64Array): Float64Array[] {
  const n = b.count
  const ax = new Float64Array(n)
  const ay = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (j === i || !(b.mass[j] > 0)) {
        continue
      }
      const dx = wrapDelta(b.x[j] - b.x[i], size)
      const dy = wrapDelta(b.y[j] - b.y[i], size)
      const r2 = dx * dx + dy * dy + Math.max(t[b.kind[i]], t[b.kind[j]])
      const f = (G * b.mass[j]) / (r2 * Math.sqrt(r2))
      ax[i] += f * dx
      ay[i] += f * dy
    }
  }
  return [ax, ay]
}

describe('softening by kind: the pair rule', () => {
  test('a star and a gas grain pull each other with the larger softening, equal and opposite', () => {
    const b = new Bodies(2)
    b.add({ kind: Kind.Star, x: 0, y: 0, mass: 7 })
    b.add({ kind: Kind.Dust, x: 10, y: 0, mass: 2.5 })
    const direct = new DirectGravity()
    direct.useKindSoftening(table())
    direct.compute(b, G, EPS)
    const soft2 = DISCS.softening * DISCS.softening
    const want = (G * 2.5 * 10) / Math.pow(100 + soft2, 1.5)
    expect(b.ax[0]).toBeCloseTo(want, 12)
    expect(b.mass[0] * b.ax[0] + b.mass[1] * b.ax[1]).toBeCloseTo(0, 14)
    expect(potentialEnergy(b, G, EPS, table())).toBeCloseTo((-G * 7 * 2.5) / Math.sqrt(100 + soft2), 12)
  })

  test('the mixed direct sum conserves momentum', () => {
    const b = mixedScene(3, 2000, 0, 0, 400, 0)
    const direct = new DirectGravity()
    direct.useKindSoftening(table())
    direct.compute(b, G, EPS)
    let px = 0
    let py = 0
    let scale = 0
    for (let i = 0; i < b.count; i++) {
      px += b.mass[i] * b.ax[i]
      py += b.mass[i] * b.ay[i]
      scale += b.mass[i] * Math.hypot(b.ax[i], b.ay[i])
    }
    expect(Math.hypot(px, py) / scale).toBeLessThan(1e-13)
  })

  test('a flat table gives the single-softening bits in every path', () => {
    const scalar = (solve: (b: Bodies) => void): Float64Array[] => {
      const b = mixedScene(5, 3000, 100, -40, 700, 20)
      solve(b)
      return forces(b)
    }
    const direct = new DirectGravity()
    const flatDirect = new DirectGravity()
    flatDirect.useKindSoftening(flatTable())
    expect(same(scalar((b) => flatDirect.compute(b, G, EPS)), scalar((b) => direct.compute(b, G, EPS)))).toBe(true)
    const open = new BarnesHutGravity(GAME_SIM.theta)
    const flatOpen = new BarnesHutGravity(GAME_SIM.theta)
    flatOpen.useKindSoftening(flatTable())
    expect(same(scalar((b) => flatOpen.compute(b, G, EPS)), scalar((b) => open.compute(b, G, EPS)))).toBe(true)
    const box = { on: true, size: 3000, cx: 100, cy: -40 }
    const periodic = new BarnesHutGravity(GAME_SIM.theta)
    const flatPeriodic = new BarnesHutGravity(GAME_SIM.theta)
    Object.assign(periodic.periodic, box)
    Object.assign(flatPeriodic.periodic, box)
    flatPeriodic.useKindSoftening(flatTable())
    expect(same(scalar((b) => flatPeriodic.compute(b, G, EPS)), scalar((b) => periodic.compute(b, G, EPS)))).toBe(true)
    const due = (t: Float64Array | null): Float64Array[] => {
      const b = mixedScene(5, 3000, 100, -40, 300, 0)
      const mask = new Uint8Array(b.count).map((_, i) => (i % 3 === 0 ? 1 : 0))
      const ax = new Float64Array(b.count)
      const ay = new Float64Array(b.count)
      dueDirect(b, G, EPS, mask, ax, ay, t)
      return [ax, ay]
    }
    expect(same(due(flatTable()), due(null))).toBe(true)
  })
})

describe('softening by kind: the tree', () => {
  test('at theta 0 the open tree equals the mixed direct sum, probes included', () => {
    const b = mixedScene(7, 2500, 0, 0, 600, 30)
    const direct = new DirectGravity()
    direct.useKindSoftening(table())
    direct.compute(b, G, EPS)
    const massive = forces(b)
    const tree = new BarnesHutGravity(0)
    tree.useKindSoftening(table())
    tree.compute(b, G, EPS)
    const got = forces(b)
    const want = [massive[0].slice(), massive[1].slice()]
    const t = table()
    for (let i = 0; i < b.count; i++) {
      if (b.mass[i] > 0) {
        continue
      }
      let ax = 0
      let ay = 0
      for (let j = 0; j < b.count; j++) {
        if (!(b.mass[j] > 0)) {
          continue
        }
        const dx = b.x[j] - b.x[i]
        const dy = b.y[j] - b.y[i]
        const r2 = dx * dx + dy * dy + Math.max(t[b.kind[i]], t[b.kind[j]])
        const f = (G * b.mass[j]) / (r2 * Math.sqrt(r2))
        ax += f * dx
        ay += f * dy
      }
      want[0][i] = ax
      want[1][i] = ay
    }
    expect(maxGap(got, want) / rms(want)).toBeLessThan(1e-10)
  })

  test('at theta 0 the periodic tree equals the minimum-image mixed sum, seams included', () => {
    const size = 2400
    const b = mixedScene(9, size, 300, -150, 500, 0)
    const tree = new BarnesHutGravity(0)
    Object.assign(tree.periodic, { on: true, size, cx: 300, cy: -150 })
    tree.useKindSoftening(table())
    tree.compute(b, G, EPS)
    const want = minimumImageSum(b, size, table())
    expect(maxGap(forces(b), want) / rms(want)).toBeLessThan(1e-10)
  })

  test('the due paths soften by kind too: the tree at theta 0 and the direct due sum give the mixed forces on the due bodies', () => {
    const b = mixedScene(13, 2500, 0, 0, 500, 0)
    const direct = new DirectGravity()
    direct.useKindSoftening(table())
    direct.compute(b, G, EPS)
    const want = forces(b)
    const mask = new Uint8Array(b.count).map((_, i) => (i % 3 === 0 ? 1 : 0))
    const due = (solve: (ax: Float64Array, ay: Float64Array) => void): Float64Array[] => {
      const ax = new Float64Array(b.count)
      const ay = new Float64Array(b.count)
      solve(ax, ay)
      return [ax, ay].map((f, axis) => f.map((v, i) => (mask[i] === 1 ? v : want[axis][i])))
    }
    const tree = new BarnesHutGravity(0)
    tree.useKindSoftening(table())
    expect(maxGap(due((ax, ay) => tree.computeDue(b, G, EPS, mask, ax, ay)), want) / rms(want)).toBeLessThan(1e-10)
    expect(maxGap(due((ax, ay) => dueDirect(b, G, EPS, mask, ax, ay, table())), want) / rms(want)).toBeLessThan(1e-12)
  })

  test('at the game theta the node softening keeps the tree as close to the exact sum as with one softening', () => {
    const size = 3000
    const run = (t: Float64Array | null): number => {
      const b = mixedScene(11, size, 0, 0, 1500, 0)
      const tree = new BarnesHutGravity(GAME_SIM.theta)
      Object.assign(tree.periodic, { on: true, size, cx: 0, cy: 0 })
      tree.useKindSoftening(t)
      tree.compute(b, G, EPS)
      return medianRelative(forces(b), minimumImageSum(b, size, t ?? new Float64Array(256).fill(EPS * EPS)))
    }
    const mixed = run(table())
    const single = run(null)
    expect(mixed).toBeLessThan(2 * single)
    expect(mixed).toBeLessThan(0.01)
  })

  test('the box softens stars, remnants and holes; gas and dark grains keep the global softening; legacy has no table', () => {
    const box = createGameRegion(1, { threads: 0, cosmos: true })
    const t = box.solver.kindSoftening as Float64Array
    const heavy = DISCS.softening * DISCS.softening
    for (const kind of [Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar, Kind.BlackHole]) {
      expect(t[kind]).toBe(heavy)
    }
    for (const kind of [Kind.Dust, Kind.DarkMatter, Kind.Halo, Kind.Planet]) {
      expect(t[kind]).toBe(EPS * EPS)
    }
    const legacy = createGameRegion(1, { threads: 0, cosmos: false })
    expect(legacy.solver.kindSoftening ?? null).toBeNull()
  })
})

async function untilReady(solver: AutoGravity): Promise<void> {
  const limit = performance.now() + 10000
  while (!solver.poolReady) {
    if (performance.now() > limit) {
      throw new Error('gravity helpers did not start')
    }
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

describe('softening by kind on helper threads', () => {
  test('pooled forces match single-thread bit for bit while the box grows and moves and the bodies grow', async () => {
    const serial = new AutoGravity(0, GAME_SIM.theta, { threads: 0 })
    const threaded = new AutoGravity(0, GAME_SIM.theta, { threads: 3, parallelMinMassive: 0 })
    serial.useKindSoftening(table())
    threaded.useKindSoftening(table())
    try {
      expect(threaded.helperCount).toBeGreaterThan(0)
      await untilReady(threaded)
      const a = mixedScene(21, 3600, 0, 0, 1500, 40)
      const b = mixedScene(21, 3600, 0, 0, 1500, 40)
      const boxes = [
        { size: 3600, cx: 0, cy: 0 },
        { size: 3700, cx: 120, cy: -40 },
        { size: 3900, cx: 1500, cy: 1500 },
      ]
      for (const box of boxes) {
        Object.assign(serial.periodic, { on: true, ...box })
        Object.assign(threaded.periodic, { on: true, ...box })
        serial.compute(a, G, EPS)
        threaded.compute(b, G, EPS)
        expect(same(forces(b), forces(a))).toBe(true)
      }
      const grow = (scene: Bodies): void => {
        const rng = new Rng(23)
        for (let k = 0; k < 700; k++) {
          scene.add({ kind: KINDS[k % KINDS.length], x: 1500 + rng.range(-1950, 1950), y: 1500 + rng.range(-1950, 1950), mass: rng.range(1, 30) })
        }
      }
      grow(a)
      grow(b)
      serial.compute(a, G, EPS)
      threaded.compute(b, G, EPS)
      expect(same(forces(b), forces(a))).toBe(true)
      expect(threaded.pooledEvaluations).toBe(boxes.length + 1)
      const mixed = forces(a)
      serial.useKindSoftening(null)
      serial.compute(a, G, EPS)
      expect(maxGap(forces(a), mixed) / rms(mixed)).toBeGreaterThan(1e-4)
    } finally {
      serial.dispose()
      threaded.dispose()
    }
  })
})
