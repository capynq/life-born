import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { deserialize } from 'node:v8'
import { gunzipSync } from 'node:zlib'
import { GAME_SIM } from '../src/config'
import { bandOf, blendBands, GalaxyMetals, metalBands, MIN_BIN_STARS, type MetalBands, type MetalSource } from '../src/galaxies/metalBands'
import { metalLedger } from '../src/features/metals'
import { Kind } from '../src/sim/bodies'
import type { SaveRecord } from '../src/save/format'
import { isOlderUniverse } from '../src/save/migrate'
import { ROCKY_FULL_Z } from '../src/systems/formation'
import { bandLine, metalsLine } from '../src/ui/describeMetals'
import { FeedLog } from '../src/ui/feedLog'
import { MetalFirsts, type MetalFrame } from '../src/ui/metalFirsts'
import { allocateFrame, fillFrame } from '../src/worker/frameData'
import { createGameRegion, openSimHost } from '../src/worker/simHost'

const OLD_FIXTURE = new URL('./fixtures/save-0d09c47.v8.gz', import.meta.url).pathname
const TIMEOUT = 300_000

function frameOf(region: ReturnType<typeof createGameRegion>): ReturnType<typeof allocateFrame> {
  const frame = allocateFrame(region.bodies.count)
  fillFrame(region, frame)
  return frame
}

function starsZ(frame: ReturnType<typeof allocateFrame>): number[] {
  const out: number[] = []
  for (let i = 0; i < frame.count; i++) {
    if (frame.kind[i] === Kind.Star) {
      out.push(frame.z[i])
    }
  }
  return out
}

describe('the star card metals line', () => {
  test('Z, [Fe/H] and the tier, and nothing when metals are unknown', () => {
    expect(metalsLine(0.42)).toBe('Metals 0.42 Z☉ · [Fe/H] −0.38 · Sun-like')
    expect(metalsLine(0.031)).toBe('Metals 0.031 Z☉ · [Fe/H] −1.51 · metal-poor')
    expect(metalsLine(0.02)).toBe('Metals 0.020 Z☉ · [Fe/H] −1.70 · pristine')
    expect(metalsLine(2.5)).toBe('Metals 2.5 Z☉ · [Fe/H] +0.40 · metal-rich')
    expect(metalsLine(0)).toBe('Metals below 0.001 Z☉ · pristine')
    expect(metalsLine(-1)).toBeUndefined()
  })
})

describe('the frame z column', () => {
  test('stars carry Z/Z☉ from the tracer, and every body reads -1 with the tracer off', () => {
    const on = createGameRegion(1, {})
    const off = createGameRegion(1, { metals: 'off' })
    on.enqueue({ type: 'bang' })
    off.enqueue({ type: 'bang' })
    const steps = Math.round(300 / GAME_SIM.dt)
    for (let s = 0; s < steps; s++) {
      on.step()
      off.step()
    }
    const zs = starsZ(frameOf(on))
    expect(zs.length).toBeGreaterThan(0)
    expect(zs.every((z) => z >= 0)).toBe(true)
    expect(zs.some((z) => z > 0)).toBe(true)
    expect(metalLedger(on).since).toBeUndefined()
    const offFrame = frameOf(off)
    expect(Array.from(offFrame.z.subarray(0, offFrame.count)).every((z) => z === -1)).toBe(true)
  }, TIMEOUT)

  test('a save made before the tracer marks its stars unknown, and stars born after the load are known', () => {
    const record = deserialize(gunzipSync(readFileSync(OLD_FIXTURE))) as SaveRecord
    const opened = openSimHost({ seed: record.seed, threads: 0, resume: { snapshot: record.snapshot, host: record.host, tolerant: isOlderUniverse(record) } })
    expect(opened.ok).toBe(true)
    if (!opened.ok) {
      return
    }
    const { region } = opened.host
    expect(metalLedger(region).since).toBe(region.time)
    const before = starsZ(frameOf(region))
    expect(before.length).toBeGreaterThan(0)
    expect(before.every((z) => z === -1)).toBe(true)
    let born = -1
    region.events.on('starBorn', (event) => {
      born = born < 0 ? event.id : born
    })
    for (let s = 0; s < 6000 && born < 0; s++) {
      region.step()
    }
    expect(born).toBeGreaterThan(0)
    const frame = frameOf(region)
    const at = Array.from(frame.id.subarray(0, frame.count)).indexOf(born)
    expect(at).toBeGreaterThanOrEqual(0)
    expect(frame.z[at]).toBeGreaterThanOrEqual(0)
  }, TIMEOUT)
})

function ringGalaxy(zAt: (r: number) => number, perRing: number): { source: MetalSource; members: Set<number> } {
  const radii = [0.2, 0.4, 0.6, 0.8, 1.2, 1.6, 1.9, 2.2, 2.6, 2.9]
  const n = radii.length * perRing
  const source = { count: n, id: new Uint32Array(n), kind: new Uint8Array(n), x: new Float64Array(n), y: new Float64Array(n), z: new Float32Array(n) }
  const members = new Set<number>()
  let i = 0
  for (const r of radii) {
    for (let k = 0; k < perRing; k++) {
      const angle = (2 * Math.PI * k) / perRing
      source.id[i] = i + 1
      source.kind[i] = Kind.Star
      source.x[i] = 100 * r * Math.cos(angle)
      source.y[i] = 100 * r * Math.sin(angle)
      source.z[i] = zAt(r)
      members.add(i + 1)
      i++
    }
  }
  return { source, members }
}

describe('the galaxy metals strip and habitable band', () => {
  test('a falling gradient gives four medians and a band that stops where Z drops below the rocky threshold', () => {
    const { source, members } = ringGalaxy((r) => 8 * Math.pow(10, -r), MIN_BIN_STARS * 2)
    const bands = metalBands(source, members, 0, 0, 0)
    expect(bands).not.toBeNull()
    if (bands === null) {
      return
    }
    expect(bands.medians.every((z) => z !== null)).toBe(true)
    expect(bands.medians[0]!).toBeGreaterThan(bands.medians[3]!)
    expect(bands.band).not.toBeNull()
    expect(bands.band!.inner).toBeGreaterThan(0)
    expect(bands.band!.outer).toBeLessThan(3)
    expect(bandLine(bands)).toBe(`Rocky worlds likely from ${bands.band!.inner.toFixed(1)} to ${bands.band!.outer.toFixed(1)} r50`)
  })

  test('too few stars give no strip, and a poor galaxy says so', () => {
    expect(metalBands(ringGalaxy(() => 1, 1).source, ringGalaxy(() => 1, 1).members, 0, 0, 0)).toBeNull()
    const poor = ringGalaxy(() => ROCKY_FULL_Z / 3, MIN_BIN_STARS * 2)
    const bands = metalBands(poor.source, poor.members, 0, 0, 0)
    expect(bands?.band).toBeNull()
    expect(bands === null ? undefined : bandLine(bands)).toBe('Too metal-poor for rocky worlds yet')
  })

  test('the band rule reads the four bins', () => {
    expect(bandOf([1, 0.8, 0.5, 0.3])).toEqual({ inner: 0, outer: 3 })
    expect(bandOf([3, 1.5, 0.5, 0.06])).toEqual({ inner: 0.55, outer: 2.3 })
    expect(bandOf([0.05, 0.03, 0.02, 0.01])).toBeNull()
    expect(bandOf([null, null, null, null])).toBeNull()
    expect(bandLine({ r50: 1, medians: [1, 1, 1, 1], counts: [9, 9, 9, 9], band: { inner: 0, outer: 3 }, poor: false })).toBe('Rocky worlds likely everywhere out to 3 r50')
  })
})

describe('the strip keeps calm between tracker passes', () => {
  const bandsOf = (medians: (number | null)[], r50 = 100): MetalBands => ({ r50, medians, counts: [9, 9, 9, 9], band: bandOf(medians), poor: false })

  test('log Z and r50 move a quarter of the way per pass, a short bin keeps its value, and a thin pass keeps the last bands', () => {
    const prev = bandsOf([1, 0.5, 0.2, 0.1])
    const next = blendBands(prev, bandsOf([0.01, null, 0.2, 0.1], 200))!
    expect(next.medians[0]).toBeCloseTo(Math.pow(10, -0.5), 9)
    expect(next.medians[1]).toBe(0.5)
    expect(next.medians[2]).toBeCloseTo(0.2, 9)
    expect(next.r50).toBeCloseTo(125, 9)
    expect(next.band).toEqual(bandOf(next.medians))
    expect(blendBands(prev, null)).toBe(prev)
    expect(blendBands(null, prev)).toBe(prev)
  })

  test('a new galaxy starts fresh, the same galaxy blends', () => {
    const watch = new GalaxyMetals()
    const rich = ringGalaxy(() => 1, MIN_BIN_STARS * 2)
    const poor = ringGalaxy(() => 0.01, MIN_BIN_STARS * 2)
    watch.update({ ...rich.source, period: 0 }, 1, rich.members, 0, 0)
    expect(watch.of(1)?.medians[0]).toBeCloseTo(1, 6)
    watch.notePass()
    watch.update({ ...poor.source, period: 0 }, 1, poor.members, 0, 0)
    expect(watch.of(1)?.medians[0]).toBeCloseTo(Math.pow(10, -0.5), 6)
    watch.update({ ...poor.source, period: 0 }, 2, poor.members, 0, 0)
    expect(watch.of(1)).toBeNull()
    expect(watch.of(2)?.medians[0]).toBeCloseTo(0.01, 6)
  })
})

function richFrame(z: number): MetalFrame {
  return { time: 100, count: 2, id: new Uint32Array([5, 6]), kind: new Uint8Array([Kind.Dust, Kind.Star]), x: new Float64Array([0, 1]), y: new Float64Array([0, 2]), z: new Float32Array([3, z]) }
}

describe('the first metal-rich star', () => {
  const world = { designation: (id: number) => `Star ${id}`, planetName: (id: number, k: number) => `Star ${id} ${k}` }

  test('the Story gets one pinned first, and a resumed log does not get a second', () => {
    const log = new FeedLog()
    const firsts = new MetalFirsts(log)
    expect(firsts.observe(richFrame(1.5), 0, world)).toBe(false)
    expect(firsts.observe(richFrame(2.4), 2000, world)).toBe(true)
    const pinned = log.entries.filter((e) => e.pin === 'metalRich')
    expect(pinned).toHaveLength(1)
    expect(pinned[0].pinned).toBe(true)
    expect(pinned[0].text).toBe('The first metal-rich star · Star 6')
    expect(firsts.observe(richFrame(3), 4000, world)).toBe(false)
    const resumed = new FeedLog()
    resumed.importState(log.exportState())
    expect(new MetalFirsts(resumed).observe(richFrame(3), 0, world)).toBe(false)
    expect(resumed.entries.filter((e) => e.pin === 'metalRich')).toHaveLength(1)
  })
})
