import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { BIND } from '../src/galaxies/binding'
import { ClusterFinder, type GalaxySource } from '../src/galaxies/cluster'
import { GalaxyTracker } from '../src/galaxies/tracker'
import { cosmicHubble } from '../src/features/cosmos'
import { SimHost } from '../src/worker/simHost'

const PERIOD = 20000

interface Body {
  id: number
  kind?: number
  x: number
  y: number
  vx?: number
  vy?: number
  mass?: number
}

function mulberry32(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function sourceOf(bodies: readonly Body[], period = PERIOD): GalaxySource {
  const n = bodies.length
  return {
    count: n,
    id: Uint32Array.from(bodies, (b) => b.id),
    kind: Uint8Array.from(bodies, (b) => b.kind ?? Kind.Star),
    x: Float64Array.from(bodies, (b) => b.x),
    y: Float64Array.from(bodies, (b) => b.y),
    vx: Float32Array.from(bodies, (b) => b.vx ?? 0),
    vy: Float32Array.from(bodies, (b) => b.vy ?? 0),
    mass: Float32Array.from(bodies, (b) => b.mass ?? 1),
    age: new Float32Array(n),
    period,
    originX: -0.5 * period,
    originY: -0.5 * period,
    hubble: 0,
  }
}

function clump(first: number, n: number, cx: number, cy: number, rand: () => number, spread: number, mass: number, speed = 0): Body[] {
  return Array.from({ length: n }, (_, k) => ({
    id: first + k,
    x: cx + (rand() - 0.5) * spread,
    y: cy + (rand() - 0.5) * spread,
    vx: speed * (rand() - 0.5),
    vy: speed * (rand() - 0.5),
    mass,
  }))
}

function field(rand: () => number): Body[] {
  return Array.from({ length: 40 }, (_, k) => ({ id: 1000 + k, x: (rand() - 0.5) * 2000, y: 600 + rand() * 400, vx: 80, vy: 0 }))
}

interface Run {
  tracker: GalaxyTracker
  time: number
  pass(bodies: readonly Body[], period?: number): void
}

function runner(): Run {
  const tracker = new GalaxyTracker(5)
  const run: Run = {
    tracker,
    time: 0,
    pass(bodies, period = PERIOD) {
      run.time += 2
      tracker.observe(sourceOf(bodies, period), run.time, run.time * 1000)
    },
  }
  return run
}

function memberOf(run: Run, id: number): boolean {
  return run.tracker.list.some((g) => g.members.has(id))
}

describe('membership by binding (expanding box)', () => {
  const rand = mulberry32(11)
  const galaxy = clump(1, 40, 0, 0, rand, 10, 10)
  const background = field(rand)
  const bound: Body = { id: 500, x: 60, y: 0, vx: 0, vy: 2 }
  const fast: Body = { id: 501, x: -60, y: 0, vx: 0, vy: 20 }

  test('a bound star outside the link joins after the join streak; an unbound one never does', () => {
    const bodies = [...galaxy, ...background, bound, fast]
    const link = new ClusterFinder()
    link.find(sourceOf(bodies))
    expect(link.linkLength).toBeLessThan(60)
    const run = runner()
    for (let k = 0; k < 2; k++) {
      run.pass(bodies)
    }
    expect(memberOf(run, 1)).toBe(true)
    expect(memberOf(run, 500)).toBe(false)
    for (let k = 0; k < BIND.joinRuns + 2; k++) {
      run.pass(bodies)
    }
    expect(memberOf(run, 500)).toBe(true)
    expect(memberOf(run, 501)).toBe(false)
    expect(run.tracker.list.length).toBe(1)
  })

  test('with the box off the same scene keeps the old friends-of-friends membership', () => {
    const run = runner()
    for (let k = 0; k < 8; k++) {
      run.pass([...galaxy, ...background, bound, fast], 0)
    }
    expect(memberOf(run, 1)).toBe(true)
    expect(memberOf(run, 500)).toBe(false)
  })

  test('release needs the longer streak; a brief unbound spell keeps the star', () => {
    const run = runner()
    const settled = [...galaxy, ...background, bound]
    for (let k = 0; k < 8; k++) {
      run.pass(settled)
    }
    expect(memberOf(run, 500)).toBe(true)
    const kicked = [...galaxy, ...background, { ...bound, vy: 25 }]
    for (let k = 0; k < BIND.releaseRuns - 1; k++) {
      run.pass(kicked)
    }
    expect(memberOf(run, 500)).toBe(true)
    run.pass(settled)
    for (let k = 0; k < BIND.releaseRuns - 1; k++) {
      run.pass(kicked)
    }
    expect(memberOf(run, 500)).toBe(true)
    const needed = Math.max(BIND.releaseRuns, Math.ceil(BIND.releaseSeconds / 2) + 1)
    for (let k = 0; k < needed; k++) {
      run.pass(kicked)
    }
    expect(memberOf(run, 500)).toBe(false)
    expect(memberOf(run, 1)).toBe(true)
  })

  test('a small bound clump becomes a dwarf galaxy; a hot clump of the same size does not', () => {
    const dwarf = clump(200, 9, 900, -800, rand, 6, 5)
    const hot = clump(300, 9, -900, -800, rand, 6, 5, 200)
    const run = runner()
    for (let k = 0; k < 6; k++) {
      run.pass([...galaxy, ...background, ...dwarf, ...hot])
    }
    const sizes = run.tracker.list.map((g) => g.count).sort((a, b) => a - b)
    expect(sizes).toEqual([9, 40])
    expect(memberOf(run, 200)).toBe(true)
    expect(memberOf(run, 300)).toBe(false)
    expect(run.tracker.list.find((g) => g.members.has(200))?.size).toBe('DWARF')

    const old = runner()
    old.pass([...galaxy, ...background, ...dwarf, ...hot], 0)
    expect(old.tracker.list.length).toBe(3)
  })

  test('a satellite bound to its own clump keeps its members while it orbits the host', () => {
    const satellite = clump(600, 12, 150, 0, rand, 4, 6).map((b) => ({ ...b, vy: 5 }))
    const run = runner()
    for (let k = 0; k < 10; k++) {
      run.pass([...galaxy, ...background, ...satellite])
    }
    const sizes = run.tracker.list.map((g) => g.count).sort((a, b) => a - b)
    expect(sizes).toEqual([12, 40])
  })
})

describe('the frame carries the Hubble rate', () => {
  test('in the box it is H(t) of the frame time; with the box off it is 0', () => {
    for (const cosmos of [true, false]) {
      const host = new SimHost({ seed: 2, threads: 0, cosmos })
      host.handle({ type: 'command', command: { type: 'bang' } })
      for (let k = 0; k < 90; k++) {
        host.region.step()
      }
      const { frame } = host.snapshot()
      if (cosmos) {
        expect(frame.period).toBeGreaterThan(0)
        expect(frame.hubble).toBeGreaterThan(0)
        expect(frame.hubble).toBeCloseTo(cosmicHubble(frame.epochTime), 12)
      } else {
        expect(frame.hubble).toBe(0)
      }
    }
  })
})
