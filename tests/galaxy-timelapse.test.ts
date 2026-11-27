import { describe, expect, test } from 'bun:test'
import { TIMELAPSE_BYTE_CAP, TimelapseRecorder, type TimelapseGalaxy, type TimelapseSource } from '../src/galaxies/timelapse'
import { Kind } from '../src/sim/bodies'
import { frameIndexAt, phaseAt, TimelapseView } from '../src/render/timelapseView'
import { PALETTE_RGB, C } from '../src/render/palette'
import type { TimelapseFrame } from '../src/galaxies/timelapse'

function source(stars: { x: number; y: number; age: number; kind?: number }[], period = 0): TimelapseSource {
  return {
    count: stars.length,
    id: stars.map((_, i) => i),
    kind: stars.map((s) => s.kind ?? Kind.Star),
    x: stars.map((s) => s.x),
    y: stars.map((s) => s.y),
    age: stars.map((s) => s.age),
    period,
  }
}

function galaxyOf(uid: number, cx: number, cy: number, members: number[], radius = 4): TimelapseGalaxy {
  return { uid, cx, cy, radius, members: new Set(members) }
}

function ring(cx: number, cy: number, n: number, offset = 0): { x: number; y: number; age: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    return { x: cx + 2 * Math.cos(a) + offset, y: cy + 2 * Math.sin(a), age: 1 + i }
  })
}

describe('capture cadence', () => {
  test('a capture every 20 sim-s, not more often', () => {
    const rec = new TimelapseRecorder()
    const src = source(ring(50, 50, 12))
    const galaxy = galaxyOf(1, 50, 50, [...Array(12).keys()])
    for (let t = 0; t <= 100; t += 1) {
      rec.update(t, src, [galaxy])
    }
    expect(rec.frames(1).map((f) => f.time)).toEqual([0, 20, 40, 60, 80, 100])
  })
})

describe('ring halving', () => {
  test('a full ring halves and keeps its first and newest frames', () => {
    const rec = new TimelapseRecorder()
    const src = source(ring(50, 50, 12))
    const galaxy = galaxyOf(1, 50, 50, [...Array(12).keys()])
    for (let k = 0; k < 96; k++) {
      rec.update(k * 20, src, [galaxy])
    }
    expect(rec.frames(1).length).toBe(96)
    expect(rec.frames(1)[95].time).toBe(1900)
    rec.update(1920, src, [galaxy])
    const frames = rec.frames(1)
    expect(frames.length).toBe(50)
    expect(frames[0].time).toBe(0)
    expect(frames[frames.length - 2].time).toBe(1900)
    expect(frames[frames.length - 1].time).toBe(1920)
    expect(rec.stride(1)).toBe(40)
  })

  test('after halving the galaxy captures at the doubled stride', () => {
    const rec = new TimelapseRecorder()
    const src = source(ring(50, 50, 12))
    const galaxy = galaxyOf(1, 50, 50, [...Array(12).keys()])
    for (let k = 0; k < 96; k++) {
      rec.update(k * 20, src, [galaxy])
    }
    rec.update(1920, src, [galaxy])
    rec.update(1940, src, [galaxy])
    rec.update(1960, src, [galaxy])
    expect(rec.frames(1).slice(-2).map((f) => f.time)).toEqual([1920, 1960])
  })
})

describe('memory cap', () => {
  test('total bytes stay under 2 mb and galaxies no longer asked for go first', () => {
    const rec = new TimelapseRecorder()
    const stars = ring(0, 0, 40)
    const src = source(stars)
    const galaxies = Array.from({ length: 8 }, (_, g) => galaxyOf(g + 1, 0, 0, [...Array(40).keys()], 4 + g * 0.01))
    for (let t = 0; t <= 4000; t += 20) {
      rec.update(t, src, galaxies)
      expect(rec.bytes()).toBeLessThanOrEqual(TIMELAPSE_BYTE_CAP)
    }
    const unasked = galaxies.slice(0, 1).map((g) => ({ ...g, uid: 100 + g.uid }))
    for (let t = 4020; t <= 6000; t += 20) {
      rec.update(t, src, [galaxies[0], ...galaxies.slice(1, 3)].map((g) => g))
      expect(rec.bytes()).toBeLessThanOrEqual(TIMELAPSE_BYTE_CAP)
    }
    rec.update(6020, src, unasked)
    expect(rec.bytes()).toBeLessThanOrEqual(TIMELAPSE_BYTE_CAP)
    expect(rec.uids()).toContain(unasked[0].uid)
  })
})

describe('seam-straddling galaxies', () => {
  test('a galaxy across the box seam bins the same as the same galaxy in the middle', () => {
    const period = 100
    const offsets = [
      { x: -1.2, y: 0.4, age: 2 },
      { x: 0.8, y: -0.6, age: 5 },
      { x: 1.5, y: 1.1, age: 9 },
      { x: -0.3, y: -1.4, age: 4 },
    ]
    const seamCentre = 99
    const seam = source(
      offsets.map((o) => ({ x: (seamCentre + o.x + period) % period, y: 50 + o.y, age: o.age })),
      period,
    )
    const middle = source(offsets.map((o) => ({ x: 50 + o.x, y: 50 + o.y, age: o.age })), period)
    const members = [0, 1, 2, 3]
    const a = new TimelapseRecorder()
    const b = new TimelapseRecorder()
    a.update(0, seam, [galaxyOf(7, seamCentre, 50, members, 2)])
    b.update(0, middle, [galaxyOf(7, 50, 50, members, 2)])
    const fa = a.frames(7)[0]
    const fb = b.frames(7)[0]
    expect(fa.stars).toBe(4)
    expect(fa.stars).toBe(fb.stars)
    expect(Array.from(fa.density)).toEqual(Array.from(fb.density))
    expect(Array.from(fa.age)).toEqual(Array.from(fb.age))
  })
})

describe('determinism and scale', () => {
  test('the same input gives the same bins and scale', () => {
    const src = source(ring(10, 10, 30, 0.5))
    const galaxy = galaxyOf(3, 10, 10, [...Array(30).keys()], 3)
    const a = new TimelapseRecorder()
    const b = new TimelapseRecorder()
    a.update(40, src, [galaxy])
    b.update(40, src, [galaxy])
    const fa = a.frames(3)[0]
    const fb = b.frames(3)[0]
    expect(fa).toEqual(fb)
    expect(fa.halfSpan).toBe(6)
    expect(fa.density.length).toBe(48 * 48)
  })
})

describe('timelapse view playback', () => {
  const blank = (): TimelapseFrame => ({
    time: 0,
    cx: 0,
    cy: 0,
    halfSpan: 1,
    stars: 0,
    peak: 0,
    ageLo: 0,
    ageHi: 0,
    density: new Uint8Array(48 * 48),
    age: new Uint8Array(48 * 48),
  })
  const full = (): TimelapseFrame => {
    const f = blank()
    f.density.fill(255)
    return f
  }

  test('the frame index follows real time at 8 fps', () => {
    expect(frameIndexAt(0, 10)).toBe(0)
    expect(frameIndexAt(124, 10)).toBe(0)
    expect(frameIndexAt(125, 10)).toBe(1)
    expect(frameIndexAt(1000, 10)).toBe(8)
    expect(frameIndexAt(1250, 10)).toBe(0)
    expect(frameIndexAt(500, 0)).toBe(0)
  })

  test('the crossfade mixes two frames by the fraction of a frame period', () => {
    expect(phaseAt(62.5, 4)).toEqual({ index: 0, next: 1, mix: 0.5 })
    expect(phaseAt(125, 4).index).toBe(1)
  })

  test('the panel brightens smoothly between frames and returns to void at the start', () => {
    const view = new TimelapseView([blank(), full()], 1)
    view.play(0)
    const start = view.render(0).rgba.slice(0, 3)
    const mid = view.render(62.5).rgba.slice(0, 3)
    const end = view.render(125).rgba.slice(0, 3)
    expect(Array.from(start)).toEqual([PALETTE_RGB[C.void * 3], PALETTE_RGB[C.void * 3 + 1], PALETTE_RGB[C.void * 3 + 2]])
    for (let c = 0; c < 3; c++) {
      expect(mid[c]).toBeGreaterThan(start[c])
      expect(mid[c]).toBeLessThan(end[c])
    }
  })

  test('play, pause and scrub hold the position', () => {
    const frames = [blank(), full(), blank(), full()]
    const view = new TimelapseView(frames, 1)
    view.play(0)
    expect(view.phase(1000).index).toBe(0)
    view.pause(300)
    expect(view.isPlaying).toBe(false)
    const held = view.phase(9000)
    expect(view.phase(20000)).toEqual(held)
    view.play(20000)
    expect(view.phase(20000 + 125).index).toBe(held.index + 1)
    view.scrub(3)
    expect(view.phase(99999)).toEqual({ index: 3, next: 0, mix: 0 })
  })

  test('the panel is a pixel grid of 48 bins times the scale', () => {
    const view = new TimelapseView([blank()], 3)
    const panel = view.render(0)
    expect(panel.width).toBe(144)
    expect(panel.height).toBe(144)
    expect(panel.rgba.length).toBe(144 * 144 * 4)
  })
})
