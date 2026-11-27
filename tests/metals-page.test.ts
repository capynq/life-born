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
import { bandLine, formatZ, galaxyMedianZ, galaxyMetalLines, galaxyMetalsHeading, metalsLine, metalsTip } from '../src/ui/describeMetals'
import { ghzRingOf } from '../src/render/ghzRing'
import { FeedLog } from '../src/ui/feedLog'
import { MetalFirsts, type MetalFrame } from '../src/ui/metalFirsts'
import type { FeedRecord } from '../src/worker/feed'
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
  test('metals in plain words, with the exact terms in the tip, and nothing when metals are unknown', () => {
    expect(metalsLine(0.42)).toBe('Metals 0.42× Sun')
    expect(metalsTip(0.42)).toBe("Metals as a multiple of the Sun's · Sun-like · [Fe/H] −0.38")
    expect(metalsLine(0.031)).toBe('Metals 0.031× Sun')
    expect(metalsTip(0.031)).toBe("Metals as a multiple of the Sun's · metal-poor · [Fe/H] −1.51")
    expect(metalsLine(0.02)).toBe('Metals 0.020× Sun')
    expect(metalsTip(0.02)).toBe("Metals as a multiple of the Sun's · pristine · [Fe/H] −1.70")
    expect(metalsLine(2.5)).toBe('Metals 2.5× Sun')
    expect(metalsTip(2.5)).toBe("Metals as a multiple of the Sun's · metal-rich · [Fe/H] +0.40")
    expect(metalsLine(0)).toBe('Metals nearly none')
    expect(metalsLine(0.42, true)).toBe('Metals 0.42× Sun · at birth')
    expect(metalsLine(0, true)).toBe('Metals nearly none · at birth')
    expect(metalsLine(-1, true)).toBeUndefined()
    expect(metalsTip(0)).toBe("Born with less than 0.001 of the Sun's metals · pristine")
    expect(metalsLine(-1)).toBeUndefined()
    expect(metalsTip(-1)).toBeUndefined()
  })

  test('the strip shows a pristine cell as under a thousandth, never 0.0', () => {
    expect(formatZ(0)).toBe('<0.001')
    expect(formatZ(0.0004)).toBe('<0.001')
    expect(formatZ(0.012)).toBe('0.012')
  })
})

describe('the frame z column', () => {
  test('stars carry Z/Z☉ from the tracer', () => {
    const on = createGameRegion(1, {})
    on.enqueue({ type: 'bang' })
    const steps = Math.round(300 / GAME_SIM.dt)
    for (let s = 0; s < steps; s++) {
      on.step()
    }
    const zs = starsZ(frameOf(on))
    expect(zs.length).toBeGreaterThan(0)
    expect(zs.every((z) => z >= 0)).toBe(true)
    expect(zs.some((z) => z > 0)).toBe(true)
    expect(metalLedger(on).since).toBeUndefined()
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
  test('a falling gradient gives four medians and a band that starts at the core and stops where Z drops below the rocky threshold', () => {
    const { source, members } = ringGalaxy((r) => 8 * Math.pow(10, -r), MIN_BIN_STARS * 2)
    const bands = metalBands(source, members, 0, 0, 0)
    expect(bands).not.toBeNull()
    if (bands === null) {
      return
    }
    expect(bands.medians.every((z) => z !== null)).toBe(true)
    expect(bands.medians[0]!).toBeGreaterThan(bands.medians[3]!)
    expect(bands.band).not.toBeNull()
    expect(bands.band!.inner).toBe(0)
    expect(bands.band!.outer).toBeLessThan(3)
    expect(bands.band).toEqual({ inner: 0, outer: 1.45 })
    expect(bandLine(bands)).toBe('Rocky worlds likely: core and inner')
  })

  test('a uniform Z 0.03 galaxy is not too metal-poor, since its innermost rocky slot forms there', () => {
    const solar = ringGalaxy(() => 0.03, MIN_BIN_STARS * 2)
    const bands = metalBands(solar.source, solar.members, 0, 0, 0)
    expect(bands?.poor).toBe(false)
    expect(bands === null ? undefined : bandLine(bands)).not.toBe('Too metal-poor for rocky worlds yet')
  })

  test('a metal-rich galaxy keeps its rocky band past Z 2', () => {
    const rich = ringGalaxy(() => 2.5, MIN_BIN_STARS * 2)
    const bands = metalBands(rich.source, rich.members, 0, 0, 0)
    expect(bands === null ? undefined : bandLine(bands)).toBe('Rocky worlds likely: everywhere')
  })

  test('too few stars give no strip, and a poor galaxy says so', () => {
    expect(metalBands(ringGalaxy(() => 1, 1).source, ringGalaxy(() => 1, 1).members, 0, 0, 0)).toBeNull()
    const poor = ringGalaxy(() => 0.001, MIN_BIN_STARS * 2)
    const bands = metalBands(poor.source, poor.members, 0, 0, 0)
    expect(bands?.band).toBeNull()
    expect(bands === null ? undefined : bandLine(bands)).toBe('Too metal-poor for rocky worlds yet')
  })

  test('the band rule reads the four bins', () => {
    expect(bandOf([1, 0.8, 0.5, 0.3])).toEqual({ inner: 0, outer: 3 })
    expect(bandOf([3, 1.5, 0.5, 0.06])).toEqual({ inner: 0, outer: 2.3 })
    expect(bandOf([0.05, 0.03, 0.02, 0.01])).toBeNull()
    expect(bandOf([null, null, null, null])).toBeNull()
  })

  test('the band line names zones in plain words, never r50', () => {
    const line = (inner: number, outer: number) => bandLine({ r50: 1, medians: [1, 1, 1, 1], counts: [9, 9, 9, 9], band: { inner, outer }, poor: false })
    expect(line(0, 3)).toBe('Rocky worlds likely: everywhere')
    expect(line(0, 2.3)).toBe('Rocky worlds likely: core to outer')
    expect(line(1.2, 3)).toBe('Rocky worlds likely: outer and outskirts')
    expect(line(0.55, 2.3)).toBe('Rocky worlds likely: inner and outer')
    expect(line(2.05, 3)).toBe('Rocky worlds likely: outskirts only')
    expect(line(0.3, 0.5)).toBe('Rocky worlds likely: core only')
    for (const [a, b] of [[0, 3], [0, 1], [0.5, 2], [2, 3]]) {
      expect(line(a, b)).not.toContain('r50')
    }
  })

  test('the galaxy card shows the strip and the band line, and the ring marks the band', () => {
    const bands: MetalBands = { r50: 50, medians: [1, 0.5, 0.2, 0.05], counts: [9, 9, 9, 9], band: { inner: 0, outer: 2.3 }, poor: false }
    expect(galaxyMetalLines(bands)).toEqual({ metals: bands, band: 'Rocky worlds likely: core to outer' })
    const poor: MetalBands = { ...bands, medians: [0.01, 0.01, 0.01, 0.01], band: null, poor: true }
    expect(galaxyMetalLines(poor).band).toBe('Too metal-poor for rocky worlds yet')
    const ring = ghzRingOf(bands, 10, 20, 0)
    expect(ring).toMatchObject({ x: 10, y: 20, inner: 0, period: 0 })
    expect(ring?.outer).toBeCloseTo(115, 9)
    expect(ghzRingOf(poor, 10, 20, 0)).toBeUndefined()
    expect(ghzRingOf(null, 10, 20, 0)).toBeUndefined()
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
  return { time: 100, count: 2, id: new Uint32Array([5, 6]), kind: new Uint8Array([Kind.Dust, Kind.Star]), x: new Float64Array([0, 1]), y: new Float64Array([0, 2]), z: new Float32Array([3, z]), sysForming: new Uint16Array([0, 0xff00]) }
}

function born(id: number, z: number, time: number): FeedRecord {
  return { type: 'starBorn', time, subjectId: id, otherId: -1, x: 1, y: 2, value: 12, extra: { z } }
}

describe('the first metal-rich star', () => {
  const world = { designation: (id: number) => `Star ${id}`, planetName: (id: number, k: number) => `Star ${id} ${k}` }

  test('the Story gets one pinned first, and a resumed log does not get a second', () => {
    const log = new FeedLog()
    const firsts = new MetalFirsts(log)
    expect(firsts.noteBirths([born(5, 1.5, 10)], world)).toBe(false)
    expect(firsts.noteBirths([born(6, 2.4, 20)], world)).toBe(true)
    const pinned = log.entries.filter((e) => e.pin === 'metalRich')
    expect(pinned).toHaveLength(1)
    expect(pinned[0].pinned).toBe(true)
    expect(pinned[0].text).toBe('The first metal-rich star · Star 6')
    expect(firsts.noteBirths([born(7, 3, 30)], world)).toBe(false)
    const resumed = new FeedLog()
    resumed.importState(log.exportState())
    expect(new MetalFirsts(resumed).noteBirths([born(8, 3, 40)], world)).toBe(false)
    expect(resumed.entries.filter((e) => e.pin === 'metalRich')).toHaveLength(1)
  })

  test('the first one is the earliest born, with its birth time, however late the page sees the batch', () => {
    const log = new FeedLog()
    const firsts = new MetalFirsts(log)
    expect(firsts.noteBirths([born(9, 0.5, 11), born(4, 2.2, 12), born(2, 5, 13), born(8, 1, 14)], world)).toBe(true)
    const entry = log.entries.find((e) => e.pin === 'metalRich')
    expect(entry?.text).toBe('The first metal-rich star · Star 4')
    expect(entry?.time).toBe(12)
  })

  test('a birth without a known metallicity never counts, and the frame scan no longer names a star', () => {
    const log = new FeedLog()
    const firsts = new MetalFirsts(log)
    expect(firsts.noteBirths([born(3, -1, 5), { ...born(3, 4, 6), extra: undefined }], world)).toBe(false)
    expect(firsts.observe(richFrame(9), 0, world, 7)).toBe(false)
    expect(log.entries.filter((e) => e.pin === 'metalRich')).toHaveLength(0)
  })
})

describe('the galaxy card metals heading', () => {
  test('carries the galaxy median as its number, like the star card line', () => {
    expect(galaxyMetalsHeading({ medians: [2.6, 2.3, 1.4, 0.67], counts: [20, 20, 20, 20] })).toBe('Metals 1.4× Sun')
    expect(galaxyMetalsHeading({ medians: [0.16, 0.16, 0.16, 0.16], counts: [9, 9, 9, 9] })).toBe('Metals 0.16× Sun')
    expect(galaxyMetalsHeading({ medians: [0.0004, 0.0004, null, null], counts: [9, 9, 0, 0] })).toBe('Metals nearly none')
  })

  test('weights each zone by its stars and skips zones with no value', () => {
    expect(galaxyMedianZ({ medians: [3, 1, 0.5, 0.1], counts: [50, 10, 10, 10] })).toBe(3)
    expect(galaxyMedianZ({ medians: [null, 1, null, 0.1], counts: [0, 10, 0, 10] })).toBe(0.1)
    expect(galaxyMedianZ({ medians: [null, null, null, null], counts: [0, 0, 0, 0] })).toBeNull()
  })

  test('keeps the bare heading while no zone has a value', () => {
    expect(galaxyMetalsHeading({ medians: [null, null, null, null], counts: [0, 0, 0, 0] })).toBe('Metals × Sun')
  })
})
