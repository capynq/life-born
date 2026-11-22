import { describe, expect, test } from 'bun:test'
import { COSMOS, DISCS, FATE, GAME_SIM } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { cosmosState, createCosmosFeature } from '../src/features/cosmos'
import { cosmicHubble, cosmicScale, fateEndOf, fateHubble, fateMilestones, fateScale, fateState, fateTide, FATES, type Fate, type FateKind } from '../src/features/fate'
import { configUniverseDefaults, optionsFromSearch } from '../src/save/boot'
import { universeKey, type UniverseOptions } from '../src/save/format'
import { BarnesHutGravity } from '../src/sim/barnesHut'
import { Bodies, Kind } from '../src/sim/bodies'
import { wrapDelta, type Period } from '../src/sim/period'
import { Rng } from '../src/sim/rng'
import { cosmicDrift, cosmicKick } from '../src/sim/integrator'
import { bodyStateHash } from '../src/sim/stateHash'
import { parseFate } from '../src/ui/params'
import type { ResumeState } from '../src/worker/protocol'
import { createGameRegion, SimHost } from '../src/worker/simHost'

const G = GAME_SIM.G
const EPS = Math.max(GAME_SIM.softening, DISCS.softening)
const TODAY_SEED1_3000 = '942576cc989f2010'
const LAMBDA_BOX_SEED1_3000 = '52360423fc3007b7'

function lightRegion(fate: Fate): Region {
  const region = new Region(1, GAME_SIM, { solver: new BarnesHutGravity(GAME_SIM.theta) })
  region.install(createCosmosFeature(fate))
  return region
}

function addPair(region: Region, m: number, d: number, x0: number, y0: number): void {
  const v = Math.sqrt((G * 2 * m * d * d) / Math.pow(d * d + EPS * EPS, 1.5)) / 2
  const h = fateHubble('lambda', region.epochTime())
  region.addBody({ kind: Kind.Star, x: x0 - d / 2, y: y0, vx: h * (d / 2), vy: -v, mass: m })
  region.addBody({ kind: Kind.Star, x: x0 + d / 2, y: y0, vx: -h * (d / 2), vy: v, mass: m })
}

function pairEnergy(region: Region, h: number): number {
  const b = region.bodies
  const size = (region.period() as Period).size
  const dx = wrapDelta(b.x[1] - b.x[0], size)
  const dy = wrapDelta(b.y[1] - b.y[0], size)
  const dvx = b.vx[1] - b.vx[0] + h * dx
  const dvy = b.vy[1] - b.vy[0] + h * dy
  return 0.5 * (dvx * dvx + dvy * dvy) - (G * (b.mass[0] + b.mass[1])) / Math.sqrt(dx * dx + dy * dy + EPS * EPS)
}

/* Runs one bound pair under a fate until the region halts or `until`; returns when the pair last became unbound (-1 if it never stayed unbound) and its worst relative energy drift while bound. */
function pairFate(fate: Fate, m: number, d: number, until: number): { torn: number; drift: number; halted: boolean } {
  const region = lightRegion(fate)
  addPair(region, m, d, 700, -400)
  const e0 = pairEnergy(region, fateHubble(fate, 0))
  let torn = -1
  let drift = 0
  while (region.epochTime() < until && !region.halted()) {
    region.step()
    const e = pairEnergy(region, fateHubble(fate, region.epochTime()))
    if (e > 0 && torn < 0) {
      torn = region.epochTime()
    } else if (e <= 0) {
      torn = -1
      drift = Math.max(drift, Math.abs(e / e0 - 1))
    }
  }
  return { torn, drift, halted: region.halted() }
}

function scatter(region: Region, count: number): void {
  const rng = new Rng(7)
  for (let k = 0; k < count; k++) {
    region.addBody({ kind: Kind.Star, x: (rng.next() - 0.5) * 3000, y: (rng.next() - 0.5) * 3000, vx: rng.gaussian(), vy: rng.gaussian(), mass: 20 })
  }
}

function runUntilHalt(region: Region, limit: number): SimEvent[] {
  const seen: SimEvent[] = []
  for (let s = 0; s < limit && !region.halted(); s++) {
    region.step()
    seen.push(...region.events.drain())
  }
  return seen
}

function kinds(events: readonly SimEvent[]): FateKind[] {
  return events.flatMap((e) => (e.type === 'cosmicFate' ? [e.kind] : []))
}

describe('fate schedules', () => {
  test('every fate follows Lambda exactly through the opening, then joins it with a and H continuous', () => {
    expect(FATE.from).toBeGreaterThanOrEqual(60)
    for (const fate of FATES) {
      for (let t = 0; t <= 60; t += 0.25) {
        expect(fateScale(fate, t)).toBe(cosmicScale(t))
        expect(fateHubble(fate, t)).toBe(cosmicHubble(t))
      }
      const after = FATE.from + 1e-6
      expect(Math.abs(fateScale(fate, after) / cosmicScale(FATE.from) - 1)).toBeLessThan(1e-8)
      expect(Math.abs(fateHubble(fate, after) / cosmicHubble(FATE.from) - 1)).toBeLessThan(1e-6)
    }
  })

  test('H is the log-rate of a, and the tide is H dot plus H squared, on every branch', () => {
    const h = 1e-3
    for (const fate of ['freeze', 'crunch', 'rip'] as const) {
      for (const t of [90, 600, 1500, 2100, 3000, 3500, 3580]) {
        const rate = (Math.log(fateScale(fate, t + h)) - Math.log(fateScale(fate, t - h))) / (2 * h)
        const hubble = fateHubble(fate, t)
        expect(Math.abs(rate - hubble)).toBeLessThan(1e-6 * Math.abs(hubble) + 1e-10)
        const tide = (fateHubble(fate, t + h) - fateHubble(fate, t - h)) / (2 * h) + hubble * hubble
        expect(Math.abs(tide - fateTide(fate, t))).toBeLessThan(1e-5 * Math.abs(tide) + 1e-12)
      }
    }
  })

  test('freeze slows forever with no milestones', () => {
    expect(fateMilestones('freeze')).toEqual([])
    expect(fateMilestones('lambda')).toEqual([])
    let last = fateScale('freeze', 60)
    for (let t = 120; t <= 7200; t += 60) {
      const a = fateScale('freeze', t)
      expect(a).toBeGreaterThan(last)
      expect(fateTide('freeze', t)).toBeLessThan(0)
      last = a
    }
    expect(fateScale('freeze', 2400)).toBeLessThan(cosmicScale(2400))
  })

  test('the crunch turns around near half an hour and ends back at its end scale within the hour', () => {
    const [turn, end] = fateMilestones('crunch')
    expect(turn.kind).toBe('turnaround')
    expect(end.kind).toBe('crunch')
    expect(turn.at / 60).toBeGreaterThan(25)
    expect(turn.at / 60).toBeLessThan(35)
    expect(end.at / 60).toBeGreaterThan(55)
    expect(end.at / 60).toBeLessThan(70)
    expect(fateHubble('crunch', turn.at - 10)).toBeGreaterThan(0)
    expect(fateHubble('crunch', turn.at + 10)).toBeLessThan(0)
    expect(fateScale('crunch', turn.at)).toBeGreaterThan(fateScale('crunch', turn.at - 60))
    expect(fateScale('crunch', turn.at)).toBeGreaterThan(fateScale('crunch', turn.at + 60))
    expect(fateScale('crunch', end.at)).toBeCloseTo(FATE.crunch.endScale, 9)
    expect(fateScale('crunch', end.at + 600)).toBe(fateScale('crunch', end.at))
  })

  test('the rip comes within the hour, galaxies before systems before the end, inside the step and lattice limits', () => {
    const [galaxies, systems, end] = fateMilestones('rip')
    expect([galaxies.kind, systems.kind, end.kind]).toEqual(['ripGalaxies', 'ripSystems', 'rip'])
    expect(galaxies.at).toBeLessThan(systems.at)
    expect(systems.at).toBeLessThan(end.at)
    expect(end.at / 60).toBeGreaterThan(55)
    expect(end.at / 60).toBeLessThan(70)
    expect(fateHubble('rip', end.at) * GAME_SIM.dt).toBeLessThanOrEqual(FATE.rip.endStep * (1 + 1e-9))
    expect(fateScale('rip', end.at)).toBeLessThanOrEqual(FATE.rip.maxScale * (1 + 1e-9))
    expect(Number.isFinite(fateScale('rip', FATE.rip.at + 100))).toBe(true)
    for (let t = 120; t < end.at; t += 30) {
      expect(fateHubble('rip', t)).toBeGreaterThan(0)
    }
  })
})

describe('fate in the box', () => {
  test('a contracting step drifts exactly and heats peculiar velocities (blueshift)', () => {
    const b = new Bodies()
    b.add({ kind: Kind.Star, x: 120, y: -40, vx: 3, vy: -2, mass: 1 })
    const h = -0.02
    const dt = GAME_SIM.dt
    cosmicDrift(b, dt, h)
    const s = Math.exp(h * dt)
    expect(b.x[0]).toBeCloseTo(120 * s + (3 * (s - 1)) / h, 12)
    expect(b.y[0]).toBeCloseTo(-40 * s + (-2 * (s - 1)) / h, 12)
    b.ax[0] = 0
    b.ay[0] = 0
    cosmicKick(b, dt, h)
    expect(Math.hypot(b.vx[0], b.vy[0])).toBeGreaterThan(Math.hypot(3, 2))
  })

  test('the rip tears a wide pair, then a galaxy-like pair, then a tight pair, all before the end; Lambda keeps all three', () => {
    const wide = pairFate('rip', 1000, 800, 4000)
    const mid = pairFate('rip', 100, 150, 4000)
    const tight = pairFate('rip', 10, 10, 4000)
    const end = fateMilestones('rip')[2].at
    for (const run of [wide, mid, tight]) {
      expect(run.halted).toBe(true)
      expect(run.torn).toBeGreaterThan(0)
      expect(run.torn).toBeLessThan(end)
    }
    expect(wide.torn).toBeLessThan(mid.torn)
    expect(mid.torn).toBeLessThan(tight.torn)
    for (const [m, d] of [[1000, 800], [100, 150], [10, 10]]) {
      const kept = pairFate('lambda', m, d, end)
      expect(kept.halted).toBe(false)
      expect(kept.torn).toBe(-1)
      expect(kept.drift).toBeLessThan(0.02)
    }
  }, 60_000)

  test('a crunching box fires turnaround then crunch, shrinks back, and stops stepping', () => {
    const region = lightRegion('crunch')
    scatter(region, 24)
    const [turn, end] = fateMilestones('crunch')
    const events = runUntilHalt(region, 200_000)
    expect(kinds(events)).toEqual(['turnaround', 'crunch'])
    const at = events.filter((e) => e.type === 'cosmicFate').map((e) => e.time)
    expect(Math.abs(at[0] - turn.at)).toBeLessThan(2 * GAME_SIM.dt)
    expect(Math.abs(at[1] - end.at)).toBeLessThan(2 * GAME_SIM.dt)
    expect(fateEndOf(region)).toBe('crunch')
    expect(cosmosState(region).box.size / COSMOS.size).toBeCloseTo(FATE.crunch.endScale, 2)
    const steps = region.steps
    const hash = bodyStateHash(region.bodies)
    const time = region.epochTime()
    region.step()
    region.step()
    expect(region.steps).toBe(steps)
    expect(region.epochTime()).toBe(time)
    expect(bodyStateHash(region.bodies)).toBe(hash)
    for (let i = 0; i < region.bodies.count; i++) {
      expect(Number.isFinite(region.bodies.x[i]) && Number.isFinite(region.bodies.vx[i])).toBe(true)
    }
  }, 60_000)

  test('the end flag is saved: a snapshot before the end reaches it on the same step, one after it stays ended', () => {
    const straight = lightRegion('crunch')
    scatter(straight, 24)
    while (straight.epochTime() < 3400) {
      straight.step()
    }
    straight.events.drain()
    const before = straight.snapshot()
    expect(fateState(straight).fired).toEqual(['turnaround'])
    const tail = kinds(runUntilHalt(straight, 100_000))
    const after = straight.snapshot()

    const resumed = lightRegion('crunch')
    resumed.restore(before)
    expect(kinds(runUntilHalt(resumed, 100_000))).toEqual(tail)
    expect(tail).toEqual(['crunch'])
    expect(resumed.steps).toBe(straight.steps)
    expect(bodyStateHash(resumed.bodies)).toBe(bodyStateHash(straight.bodies))

    const ended = lightRegion('crunch')
    ended.restore(after)
    expect(fateEndOf(ended)).toBe('crunch')
    ended.step()
    expect(ended.steps).toBe(straight.steps)
    expect(kinds(ended.events.drain())).toEqual([])
  }, 60_000)

  test('a host stops at the end, flags it in the frame, and resumes exactly from saves before and after it', () => {
    const saved = { ...FATE.crunch }
    Object.assign(FATE.crunch, { turnaround: 75, endScale: 1.1 })
    try {
      const d = configUniverseDefaults()
      const host = (resume?: ResumeState): SimHost =>
        new SimHost({ seed: 3, threads: 0, binaries: d.binaries, halos: d.halos, smbh: d.smbh, keepBirthMass: d.keepBirthMass, envelopeEscapes: d.envelopeEscapes, bhRule: d.bhRule, quasar: d.quasar, cosmos: true, fate: 'crunch', resume })
      const straight = host()
      straight.handle({ type: 'command', command: { type: 'bang' } })
      while (straight.region.epochTime() < 90) {
        straight.region.step()
      }
      const mid = structuredClone(straight.takeSave(0))
      expect(straight.snapshot(0).frame.fateEnd).toBeNull()
      expect(straight.snapshot(0).frame.scale).toBeCloseTo(fateScale('crunch', straight.region.epochTime()), 12)
      straight.speed = 64
      const fired: FateKind[] = []
      for (let k = 0; k < 400 && straight.snapshot(0).frame.fateEnd === null; k++) {
        straight.advance(1000, Infinity)
        fired.push(...kinds(straight.region.events.drain()))
      }
      expect(fired).toEqual(['crunch'])
      const tick = straight.snapshot(0)
      expect(tick.frame.fateEnd).toBe('crunch')
      expect(tick.frame.scale).toBeCloseTo(1.1, 2)
      const steps = straight.region.steps
      expect(straight.advance(1000, Infinity)).toBe(false)
      expect(straight.region.steps).toBe(steps)
      expect(straight.msUntilNextStep()).toBe(Infinity)
      const last = structuredClone(straight.takeSave(0))

      const resumed = host({ snapshot: mid.snapshot, host: mid.host })
      while (!resumed.region.halted()) {
        resumed.region.step()
      }
      expect(resumed.region.steps).toBe(steps)
      expect(bodyStateHash(resumed.region.bodies)).toBe(bodyStateHash(straight.region.bodies))

      const after = host({ snapshot: last.snapshot, host: last.host })
      expect(after.snapshot(0).frame.fateEnd).toBe('crunch')
      after.speed = 64
      expect(after.advance(1000, Infinity)).toBe(false)
      expect(after.region.steps).toBe(steps)
    } finally {
      Object.assign(FATE.crunch, saved)
    }
  }, 120_000)
})

describe('the fate option', () => {
  test('parses from the URL, applies only with the box on, and leaves the default and Lambda keys unchanged', () => {
    expect(parseFate('?fate=crunch')).toBe('crunch')
    expect(parseFate('?fate=rip')).toBe('rip')
    expect(parseFate('?fate=freeze')).toBe('freeze')
    expect(parseFate('?fate=lambda')).toBe('lambda')
    expect(parseFate('?fate=doom')).toBeUndefined()
    expect(parseFate('?seed=3')).toBeUndefined()
    const defaults = configUniverseDefaults()
    expect(defaults.fate).toBe('lambda')
    const legacy: UniverseOptions = { ...defaults, cosmos: false }
    const before = { ...defaults, fate: undefined } as unknown as UniverseOptions
    expect(universeKey(2, defaults)).toBe(universeKey(2, before))
    expect(universeKey(2, { ...legacy, fate: 'crunch' })).toBe(universeKey(2, legacy))
    const box: UniverseOptions = { ...defaults, cosmos: true }
    const older = { ...box, fate: undefined } as unknown as UniverseOptions
    expect(universeKey(2, box)).toBe(universeKey(2, older))
    expect(universeKey(2, { ...box, fate: 'crunch' })).not.toBe(universeKey(2, box))
    expect(universeKey(2, { ...box, fate: 'rip' })).not.toBe(universeKey(2, { ...box, fate: 'crunch' }))
    expect(optionsFromSearch('?fate=rip', legacy).fate).toBe('lambda')
    expect(optionsFromSearch('?cosmos=1&fate=rip', defaults).fate).toBe('rip')
    expect(optionsFromSearch('?cosmos=1', defaults).fate).toBe('lambda')
  })

  test('Lambda is still the box of before, bit for bit, and a fate is ignored with the box off', () => {
    const lambda = createGameRegion(1, { threads: 0, cosmos: true, fate: 'lambda' })
    lambda.enqueue({ type: 'bang' })
    const plain = createGameRegion(1, { threads: 0, cosmos: true })
    plain.enqueue({ type: 'bang' })
    for (let s = 0; s < 3000; s++) {
      lambda.step()
      plain.step()
    }
    expect(bodyStateHash(lambda.bodies)).toBe(LAMBDA_BOX_SEED1_3000)
    expect(bodyStateHash(plain.bodies)).toBe(LAMBDA_BOX_SEED1_3000)
    expect(lambda.featureState['cosmos.fate']).toBeUndefined()
    const off = createGameRegion(1, { threads: 0, cosmos: false, fate: 'crunch' })
    expect(off.cosmic).toBeNull()
    off.enqueue({ type: 'bang' })
    for (let s = 0; s < 3000; s++) {
      off.step()
    }
    expect(bodyStateHash(off.bodies)).toBe(TODAY_SEED1_3000)
  }, 120_000)
})
