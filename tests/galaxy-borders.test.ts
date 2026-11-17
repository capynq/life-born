import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { Framebuffer } from '../src/render/framebuffer'
import {
  CONTOUR_THRESHOLD,
  GalaxyBorders,
  LINK_RADIUS_FACTOR,
  marchSquares,
  splatKernels,
} from '../src/render/galaxyBorders'
import { C } from '../src/render/palette'
import { GalaxyFrame, type FrameBodies } from '../src/galaxies/membership'
import { Kind } from '../src/sim/bodies'
import type { Galaxy } from '../src/galaxies/tracker'

const SEG_CAP = 64 * 64 * 2
const EASE_STEPS = 50
const TIMING_GUARD_MS = 3

interface Point {
  x: number
  y: number
}

function viewOf(points: { x: number; y: number; mass?: number; id: number }[]): FrameBodies {
  return {
    count: points.length,
    kind: Uint8Array.from(points, () => Kind.Star),
    x: Float64Array.from(points, (p) => p.x),
    y: Float64Array.from(points, (p) => p.y),
    id: Uint32Array.from(points, (p) => p.id),
    mass: Float64Array.from(points, (p) => p.mass ?? 1),
  }
}

function galaxyOf(uid: number, ids: readonly number[]): Galaxy {
  return { uid, members: new Set(ids), count: ids.length } as unknown as Galaxy
}

function blob(cx: number, cy: number, n: number, spread: number, firstId: number): { x: number; y: number; id: number }[] {
  const out: { x: number; y: number; id: number }[] = []
  for (let k = 0; k < n; k++) {
    const a = k * 2.39996
    const r = spread * Math.sqrt((k + 0.5) / n)
    out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), id: firstId + k })
  }
  return out
}

function blobField(w: number, h: number, blobs: [number, number, number][]): Float32Array {
  const field = new Float32Array(w * h)
  for (const [cx, cy, r] of blobs) {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const t = ((i - cx) * (i - cx) + (j - cy) * (j - cy)) / (r * r)
        if (t < 1) {
          field[j * w + i] += (1 - t) * (1 - t)
        }
      }
    }
  }
  return field
}

function settle(
  borders: GalaxyBorders,
  view: FrameBodies,
  galaxies: readonly Galaxy[],
  linkWorld: number,
  highlight: number | null,
): void {
  for (let k = 0; k <= EASE_STEPS; k++) {
    borders.update(view, galaxies, linkWorld, (k * 1000) / EASE_STEPS, highlight)
  }
}

function traceLoops(segs: Float64Array, keys: Int32Array, count: number): Point[][] {
  const byKey = new Map<number, number[]>()
  for (let s = 0; s < count; s++) {
    for (const end of [0, 1]) {
      const k = keys[2 * s + end]
      const list = byKey.get(k)
      if (list === undefined) {
        byKey.set(k, [s])
      } else {
        list.push(s)
      }
    }
  }
  const used = new Uint8Array(count)
  const loops: Point[][] = []
  for (let s0 = 0; s0 < count; s0++) {
    if (used[s0]) {
      continue
    }
    const loop: Point[] = []
    let s = s0
    let entry = 0
    for (;;) {
      used[s] = 1
      loop.push({ x: segs[4 * s + 2 * entry], y: segs[4 * s + 2 * entry + 1] })
      const exitKey = keys[2 * s + (1 - entry)]
      const next = (byKey.get(exitKey) ?? []).find((o) => !used[o])
      if (next === undefined) {
        break
      }
      entry = keys[2 * next] === exitKey ? 0 : 1
      s = next
    }
    loops.push(loop)
  }
  return loops
}

function insidePolygon(p: Point, poly: Point[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside
    }
  }
  return inside
}

function contoursOf(field: Float32Array, w: number, h: number): Point[][] {
  const segs = new Float64Array(SEG_CAP * 4)
  const keys = new Int32Array(SEG_CAP * 2)
  const count = marchSquares(field, w, h, CONTOUR_THRESHOLD, segs, keys)
  return traceLoops(segs, keys, count)
}

function countSolidBlocks(fb: Framebuffer, index: number): number {
  let blocks = 0
  for (let y = 0; y < fb.height - 1; y++) {
    for (let x = 0; x < fb.width - 1; x++) {
      const p = y * fb.width + x
      if (
        fb.pixels[p] === index &&
        fb.pixels[p + 1] === index &&
        fb.pixels[p + fb.width] === index &&
        fb.pixels[p + fb.width + 1] === index
      ) {
        blocks++
      }
    }
  }
  return blocks
}

function countIndex(fb: Framebuffer, index: number): number {
  let n = 0
  for (let k = 0; k < fb.pixels.length; k++) {
    if (fb.pixels[k] === index) {
      n++
    }
  }
  return n
}

describe('marching squares contours', () => {
  test('a single blob gives one closed contour enclosing every member', () => {
    const w = 60
    const h = 60
    const field = blobField(w, h, [[30, 30, 12]])
    const loops = contoursOf(field, w, h)
    expect(loops.length).toBe(1)
    const poly = loops[0]
    expect(poly.length).toBeGreaterThan(4)
    for (const member of [
      { x: 30, y: 30 },
      { x: 36, y: 30 },
      { x: 24, y: 33 },
      { x: 30, y: 24 },
    ]) {
      expect(insidePolygon(member, poly)).toBe(true)
    }
  })

  test('two far blobs give two contours', () => {
    const w = 80
    const h = 60
    const field = blobField(w, h, [
      [20, 30, 8],
      [60, 30, 8],
    ])
    expect(contoursOf(field, w, h).length).toBe(2)
  })

  test('two close blobs give one contour', () => {
    const w = 80
    const h = 60
    const field = blobField(w, h, [
      [32, 30, 8],
      [42, 30, 8],
    ])
    expect(contoursOf(field, w, h).length).toBe(1)
  })
})

describe('border drawing', () => {
  const zooms = [0.6, 2, 6]
  for (const zoom of zooms) {
    test(`the dotted border is 1 px with no solid 2x2 blocks at zoom ${zoom}`, () => {
      const camera = new Camera()
      camera.setView(240, 240)
      camera.zoom = zoom
      const members = blob(0, 0, 24, 8, 1)
      const borders = new GalaxyBorders()
      settle(borders, viewOf(members), [galaxyOf(1, members.map((m) => m.id))], 12, null)
      const fb = new Framebuffer(240, 240)
      fb.clear(C.void)
      borders.draw(fb, camera, 1)
      expect(countIndex(fb, C.teal)).toBeGreaterThan(0)
      expect(countSolidBlocks(fb, C.teal)).toBe(0)
    })
  }

  test('the selected border is a solid 1 px line in the brighter colour', () => {
    const camera = new Camera()
    camera.setView(240, 240)
    camera.zoom = 2
    const members = blob(0, 0, 24, 40, 1)
    const borders = new GalaxyBorders()
    settle(borders, viewOf(members), [galaxyOf(1, members.map((m) => m.id))], 12, 1)
    const fb = new Framebuffer(240, 240)
    fb.clear(C.void)
    borders.draw(fb, camera, 1)
    expect(countIndex(fb, C.cyan)).toBeGreaterThan(0)
    expect(countIndex(fb, C.teal)).toBe(0)
    expect(countSolidBlocks(fb, C.cyan)).toBe(0)
  })

  test('nothing is drawn for a galaxy fully off screen, and nothing is drawn fully faded', () => {
    const camera = new Camera()
    camera.setView(200, 200)
    camera.zoom = 1
    const far = blob(5000, 5000, 20, 30, 1)
    const borders = new GalaxyBorders()
    settle(borders, viewOf(far), [galaxyOf(1, far.map((m) => m.id))], 10, null)
    const fb = new Framebuffer(200, 200)
    fb.clear(C.void)
    borders.draw(fb, camera, 1)
    expect(countIndex(fb, C.teal)).toBe(0)

    const near = blob(100, 100, 20, 30, 100)
    settle(borders, viewOf(near), [galaxyOf(2, near.map((m) => m.id))], 10, null)
    fb.clear(C.void)
    borders.draw(fb, camera, 0)
    expect(countIndex(fb, C.teal)).toBe(0)
  })

  test('a partly off-screen galaxy draws only inside the viewport', () => {
    const camera = new Camera()
    camera.setView(120, 120)
    camera.zoom = 2
    const members = blob(40, 20, 20, 40, 1)
    const borders = new GalaxyBorders()
    settle(borders, viewOf(members), [galaxyOf(1, members.map((m) => m.id))], 10, null)
    const fb = new Framebuffer(120, 120)
    fb.clear(C.void)
    borders.draw(fb, camera, 1)
    expect(countIndex(fb, C.teal)).toBeGreaterThan(0)
  })
})

describe('membership easing and centre of mass', () => {
  test('a member weight eases in to 1 over about a second and out to nothing after removal', () => {
    const frame = new GalaxyFrame()
    const members = blob(0, 0, 10, 20, 1)
    const view = viewOf(members)
    const galaxy = galaxyOf(7, members.map((m) => m.id))
    frame.update(view, [galaxy], 0)
    const stepMs = 1000 / EASE_STEPS
    for (let k = 1; k <= EASE_STEPS; k++) {
      frame.update(view, [galaxy], k * stepMs)
    }
    expect(frame.anchorOf(7)?.presence ?? 0).toBeGreaterThanOrEqual(0.99)

    for (let k = 1; k <= EASE_STEPS + 2; k++) {
      frame.update(view, [], 1000 + k * stepMs)
    }
    expect(frame.drawn.length).toBe(0)
    expect(frame.anchorOf(7)).toBeUndefined()
  })

  test('the centre of mass is the mass-weighted mean of the interpolated member positions every tick', () => {
    const frame = new GalaxyFrame()
    const members = [
      { x: 0, y: 0, mass: 1, id: 1 },
      { x: 10, y: 0, mass: 3, id: 2 },
      { x: 4, y: 8, mass: 0, id: 3 },
      { x: -6, y: 2, mass: 2, id: 4 },
      { x: 30, y: 30, mass: 5, id: 5 },
    ]
    const galaxy = galaxyOf(9, [1, 2, 3, 4, 5])
    for (let tick = 0; tick < 3; tick++) {
      const moved = members.map((m) => ({ ...m, x: m.x + tick * 1.5, y: m.y - tick * 0.5 }))
      frame.update(viewOf(moved), [galaxy], tick * 16)
      let wsum = 0
      let sx = 0
      let sy = 0
      for (const m of moved) {
        const w = m.mass > 0 ? m.mass : 1
        wsum += w
        sx += w * m.x
        sy += w * m.y
      }
      const anchor = frame.anchorOf(9)
      expect(anchor?.x ?? NaN).toBeCloseTo(sx / wsum, 9)
      expect(anchor?.y ?? NaN).toBeCloseTo(sy / wsum, 9)
    }
  })

  test('a member missing from the frame is skipped', () => {
    const frame = new GalaxyFrame()
    const all = [
      { x: 0, y: 0, mass: 1, id: 1 },
      { x: 10, y: 0, mass: 1, id: 2 },
      { x: 500, y: 500, mass: 1, id: 3 },
    ]
    frame.update(viewOf(all), [galaxyOf(4, [1, 2, 3])], 0)
    frame.update(viewOf(all.slice(0, 2)), [galaxyOf(4, [1, 2, 3])], 16)
    expect(frame.anchorOf(4)?.x ?? NaN).toBeCloseTo(5, 9)
  })
})

describe('connectivity and eligibility', () => {
  test('a chain spaced just under the linking length is one contour', () => {
    const linkWorld = 10
    const radius = LINK_RADIUS_FACTOR * linkWorld
    const count = 12
    const spacing = 0.95 * linkWorld
    const pad = radius + 2
    const w = Math.ceil((count - 1) * spacing + 2 * pad) + 1
    const h = Math.ceil(2 * pad) + 1
    const gx = Float64Array.from({ length: count }, (_, k) => k * spacing + pad)
    const gy = Float64Array.from({ length: count }, () => pad)
    const weight = Float64Array.from({ length: count }, () => 1)
    const field = new Float32Array(w * h)
    splatKernels(field, w, h, gx, gy, weight, count, radius)
    const segs = new Float64Array(SEG_CAP * 4)
    const keys = new Int32Array(SEG_CAP * 2)
    const segCount = marchSquares(field, w, h, CONTOUR_THRESHOLD, segs, keys)
    expect(traceLoops(segs, keys, segCount).length).toBe(1)
  })

  test('a group below the galaxy minimum draws no border', () => {
    const camera = new Camera()
    camera.setView(240, 240)
    camera.zoom = 2
    const members = blob(0, 0, 5, 20, 1)
    const borders = new GalaxyBorders()
    settle(borders, viewOf(members), [galaxyOf(1, members.map((m) => m.id))], 12, null)
    const fb = new Framebuffer(240, 240)
    fb.clear(C.void)
    borders.draw(fb, camera, 1)
    expect(countIndex(fb, C.teal) + countIndex(fb, C.cyan)).toBe(0)
  })
})

describe('far zoom style', () => {
  test('a compact ten-member group at far zoom keeps one contour of at least 24 px', () => {
    const camera = new Camera()
    camera.setView(240, 240)
    camera.zoom = 0.5
    const members = blob(0, 0, 10, 10, 1)
    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    settle(borders, viewOf(members), [galaxyOf(1, members.map((m) => m.id))], 8, null)
    const fb = new Framebuffer(240, 240)
    fb.clear(C.void)
    borders.draw(fb, camera, 1)
    const stats = borders.lastStats()
    expect(stats.length).toBe(1)
    expect(stats[0].contours).toBe(1)
    expect(stats[0].perimeterPx).toBeGreaterThanOrEqual(24)
    expect(countIndex(fb, C.teal)).toBeGreaterThan(0)
  })
})

describe('one contour per galaxy', () => {
  test('a chain drifted to 1.3 linking lengths after a refresh still gives one contour', () => {
    const camera = new Camera()
    camera.setView(400, 200)
    camera.zoom = 1
    const linkWorld = 10
    const members = Array.from({ length: 12 }, (_, k) => ({ x: k * 13 - 70, y: 0, id: k + 1 }))
    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    settle(borders, viewOf(members), [galaxyOf(1, members.map((m) => m.id))], linkWorld, null)
    const fb = new Framebuffer(400, 200)
    borders.draw(fb, camera, 1)
    expect(borders.lastStats().map((s) => s.contours)).toEqual([1])
    expect(countIndex(fb, C.teal)).toBeGreaterThan(0)
  })

  test('a small far island below the weight threshold is dropped, while its members still count', () => {
    const camera = new Camera()
    camera.setView(600, 400)
    camera.zoom = 1
    const chain = Array.from({ length: 12 }, (_, k) => ({ x: k * 9 - 50, y: 0, id: k + 1 }))
    const island = [
      { x: 250, y: 0, id: 13 },
      { x: 252, y: 0, id: 14 },
    ]
    const members = [...chain, ...island]
    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    settle(borders, viewOf(members), [galaxyOf(1, members.map((m) => m.id))], 10, null)
    const fb = new Framebuffer(600, 400)
    fb.clear(C.void)
    borders.draw(fb, camera, 1)
    const [stat] = borders.lastStats()
    expect(stat.contours).toBe(1)
    expect(stat.mapped).toBe(members.length)
    let nearIsland = 0
    for (let y = 180; y < 220; y++) {
      for (let x = 530; x < 580; x++) {
        if (fb.pixels[y * 600 + x] !== C.void) {
          nearIsland++
        }
      }
    }
    expect(nearIsland).toBe(0)
  })

  test('a ring of members with an empty centre is one contour with the hole filled', () => {
    const camera = new Camera()
    camera.setView(300, 300)
    camera.zoom = 1
    const members = Array.from({ length: 24 }, (_, k) => ({
      x: 20 * Math.cos((k * 2 * Math.PI) / 24),
      y: 20 * Math.sin((k * 2 * Math.PI) / 24),
      id: k + 1,
    }))
    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    settle(borders, viewOf(members), [galaxyOf(1, members.map((m) => m.id))], 10, null)
    const fb = new Framebuffer(300, 300)
    borders.draw(fb, camera, 1)
    expect(borders.lastStats().map((s) => s.contours)).toEqual([1])
  })
})

describe('timing', () => {
  test('twelve galaxies of about 25 members update and draw well inside the guard', () => {
    const camera = new Camera()
    camera.setView(640, 360)
    camera.zoom = 1.5
    const points: { x: number; y: number; mass: number; id: number }[] = []
    const galaxies: Galaxy[] = []
    let id = 1
    for (let g = 0; g < 12; g++) {
      const cx = ((g % 4) - 1.5) * 160
      const cy = (Math.floor(g / 4) - 1) * 120
      const members = blob(cx, cy, 25, 45, id)
      const ids: number[] = []
      for (const m of members) {
        points.push({ ...m, mass: 1 + (m.id % 3) })
        ids.push(m.id)
      }
      galaxies.push(galaxyOf(g + 1, ids))
      id += 25
    }
    const view = viewOf(points)
    const borders = new GalaxyBorders()
    const fb = new Framebuffer(640, 360)
    settle(borders, view, galaxies, 10, null)
    borders.draw(fb, camera, 1)
    const frames = 60
    const start = performance.now()
    for (let f = 0; f < frames; f++) {
      borders.update(view, galaxies, 10, (5 + f) * 16, null)
      fb.clear(C.void)
      borders.draw(fb, camera, 1)
    }
    const perFrame = (performance.now() - start) / frames
    expect(perFrame).toBeLessThan(TIMING_GUARD_MS)
    expect(countIndex(fb, C.teal)).toBeGreaterThan(0)
  })
})
