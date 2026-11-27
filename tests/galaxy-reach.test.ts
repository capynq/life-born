import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { Framebuffer } from '../src/render/framebuffer'
import { FAR_OUTLINE_DIM, GalaxyBorders, OUTLINE_BINS, OUTLINE_FULL_PX, OUTLINE_SHOW_PX, outlineVisibility, REACH_PERCENTILE, reachProfileOf, tidalRadius } from '../src/render/galaxyBorders'
import { memberTintOf, SceneRenderer } from '../src/render/scene'
import { C } from '../src/render/palette'
import { nearImage } from '../src/render/period'
import type { FrameBodies } from '../src/galaxies/membership'
import { Kind } from '../src/sim/bodies'
import type { Galaxy } from '../src/galaxies/tracker'
import { galaxyCardLines } from '../src/ui/describe'

const PERIOD = 1000
const LINK = 10
const SIM_FRAME_MS = 1000
const JITTER_MAX_PX = 4

interface Star {
  x: number
  y: number
  id: number
}

function diskOf(cx: number, cy: number, n: number, spread: number, firstId: number): Star[] {
  const out: Star[] = []
  for (let k = 0; k < n; k++) {
    const a = k * 2.39996
    const r = spread * Math.sqrt((k + 0.5) / n)
    out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), id: firstId + k })
  }
  return out
}

function galaxyOf(uid: number, members: Star[], cx: number, cy: number, stellarMass = members.length): Galaxy {
  return {
    uid,
    established: true,
    members: new Set(members.map((s) => s.id)),
    count: members.length,
    cx,
    cy,
    stellarMass,
    radius: 60,
  } as unknown as Galaxy
}

function viewOf(stars: Star[], camX: number, camY: number, period: number): FrameBodies {
  return {
    count: stars.length,
    kind: Uint8Array.from(stars, () => Kind.Star),
    x: Float64Array.from(stars, (s) => nearImage(s.x, camX, period)),
    y: Float64Array.from(stars, (s) => nearImage(s.y, camY, period)),
    id: Uint32Array.from(stars, (s) => s.id),
    mass: Float64Array.from(stars, () => 1),
  }
}

function haloBeyond(fb: Framebuffer, cx: number, cy: number, radius: number): number {
  let sum = 0
  for (let y = 0; y < fb.height; y++) {
    for (let x = 0; x < fb.width; x++) {
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > radius + 2) {
        sum += fb.emissive[(y * fb.width + x) * 3]
      }
    }
  }
  return sum
}

function binOf(x: number, y: number): number {
  return Math.min(OUTLINE_BINS - 1, Math.floor(((Math.atan2(y, x) + Math.PI) / (Math.PI * 2)) * OUTLINE_BINS))
}

describe('reach radius', () => {
  test('the 90th-percentile reach encloses about 90% of members', () => {
    const members = diskOf(0, 0, 2000, 30, 1)
    const px = Float64Array.from(members, (s) => s.x)
    const py = Float64Array.from(members, (s) => s.y)
    const reach = new Float64Array(OUTLINE_BINS)
    const kept = reachProfileOf(px, py, members.length, 0, 0, 0, Infinity, reach)
    expect(kept).toBe(members.length)
    let inside = 0
    for (const s of members) {
      if (Math.hypot(s.x, s.y) <= reach[binOf(s.x, s.y)]) {
        inside++
      }
    }
    const share = inside / members.length
    expect(REACH_PERCENTILE).toBe(0.9)
    expect(share).toBeGreaterThan(0.86)
    expect(share).toBeLessThan(0.94)
  })

  test('members beyond the tidal radius are never used, and the reach never exceeds it', () => {
    const near = diskOf(0, 0, 200, 10, 1)
    const far = diskOf(0, 0, 5, 50, 1000)
    const all = [...near, ...far]
    const out = new Float64Array(OUTLINE_BINS)
    const tidal = 20
    const kept = reachProfileOf(Float64Array.from(all, (s) => s.x), Float64Array.from(all, (s) => s.y), all.length, 0, 0, LINK, tidal, out)
    expect(kept).toBe(all.filter((s) => Math.hypot(s.x, s.y) <= tidal).length)
    expect(kept).toBeLessThan(all.length)
    for (let b = 0; b < OUTLINE_BINS; b++) {
      expect(out[b]).toBeLessThanOrEqual(tidal + 1e-9)
    }
  })

  test('the tidal radius is D (m / 3M)^(1/3) against the nearest heavier galaxy, with minimum-image distance', () => {
    const g = galaxyOf(1, [], 0, 0, 1)
    const heavy = galaxyOf(2, [], 100, 0, 27)
    expect(tidalRadius(g, [g, heavy], 0)).toBeCloseTo(100 * Math.cbrt(1 / 81), 9)

    const wrapped = galaxyOf(3, [], 480, 0, 8)
    const across = galaxyOf(4, [], -480, 0, 27)
    expect(tidalRadius(wrapped, [wrapped, across], PERIOD)).toBeCloseTo(40 * Math.cbrt(8 / 81), 9)

    const lighter = galaxyOf(5, [], 50, 0, 0.5)
    expect(tidalRadius(g, [g, lighter], 0)).toBe(Infinity)
  })
})

describe('reach easing and focus', () => {
  for (const fps of [60, 120]) {
    test(`the reach moves at most ${JITTER_MAX_PX} px per frame under membership jitter at ${fps} fps`, () => {
      const camera = new Camera()
      camera.setView(800, 600)
      camera.zoom = 1
      const core = diskOf(0, 0, 40, 300, 1)
      const outer = diskOf(0, 0, 12, 450, 1000)
      const all = [...core, ...outer]
      const heavy = galaxyOf(2, [], 100000, 0, 1e6)
      const borders = new GalaxyBorders()
      borders.statsEnabled = true
      const frameMs = 1000 / fps
      let prev = Number.NaN
      let worst = 0
      for (let f = 0; f < 3 * fps; f++) {
        const members = f % 2 === 0 ? [...core, ...outer.slice(0, 6)] : [...core, ...outer.slice(6)]
        const galaxy = galaxyOf(1, members, 0, 0)
        borders.clockMs = () => f * frameMs
        borders.update(viewOf(all, camera.x, camera.y, 0), [galaxy, heavy], LINK, f * SIM_FRAME_MS, 1)
        borders.draw(new Framebuffer(800, 600), camera, 1)
        const s = borders.lastStats()[0]
        if (s === undefined) {
          expect(f).toBeLessThan(fps)
          prev = Number.NaN
          continue
        }
        const reach = s.reachMaxPx
        if (f >= fps && !Number.isNaN(prev)) {
          worst = Math.max(worst, Math.abs(reach - prev))
        }
        prev = reach
      }
      expect(worst).toBeLessThanOrEqual(JITTER_MAX_PX)
    })
  }

  test('the reach is drawn only while its galaxy is hovered or selected, and fades in over real time', () => {
    const camera = new Camera()
    camera.setView(800, 600)
    camera.zoom = 1
    const stars = diskOf(0, 0, 200, 40, 1)
    const outward = diskOf(0, 0, 40, 160, 500)
    const all = [...stars, ...outward]
    const wide = { ...galaxyOf(1, all, 0, 0), radius: 200 } as Galaxy
    const frame = (borders: GalaxyBorders, f: number, highlight: number | null): void => {
      borders.clockMs = () => f * 16
      borders.update(viewOf(all, camera.x, camera.y, 0), [wide], LINK, f * 16, highlight)
    }

    const idle = new GalaxyBorders()
    idle.statsEnabled = true
    for (let f = 0; f < 200; f++) {
      frame(idle, f, null)
    }
    const idleFb = new Framebuffer(800, 600)
    idle.draw(idleFb, camera, 1)
    const idleStat = idle.lastStats()[0]

    const hovered = new GalaxyBorders()
    hovered.statsEnabled = true
    for (let f = 0; f < 200; f++) {
      frame(hovered, f, 1)
    }
    const hoverFb = new Framebuffer(800, 600)
    hovered.draw(hoverFb, camera, 1)

    expect(idleStat.reachMaxPx).toBeGreaterThan(idleStat.maxRadiusPx + 4)
    expect(haloBeyond(idleFb, 400, 300, idleStat.maxRadiusPx)).toBe(0)
    expect(haloBeyond(hoverFb, 400, 300, idleStat.maxRadiusPx)).toBeGreaterThan(0)

    const cold = new GalaxyBorders()
    cold.statsEnabled = true
    frame(cold, 0, 1)
    const coldFb = new Framebuffer(800, 600)
    cold.draw(coldFb, camera, 1)
    expect(haloBeyond(coldFb, 400, 300, idleStat.maxRadiusPx)).toBe(0)
  })

  test('with the box on, members past the 2-radius gather cut still set the reach and the outer count', () => {
    const camera = new Camera()
    camera.setView(800, 600)
    camera.zoom = 1
    const core = diskOf(0, 0, 200, 20, 1)
    const far: Star[] = Array.from({ length: 60 }, (_, k) => ({ x: 100 * Math.cos(k * 0.1047), y: 100 * Math.sin(k * 0.1047), id: 1000 + k }))
    const strays: Star[] = Array.from({ length: 6 }, (_, k) => ({ x: 400 * Math.cos(k * 1.047), y: 400 * Math.sin(k * 1.047), id: 2000 + k }))
    const all = [...core, ...far, ...strays]
    const galaxy = { ...galaxyOf(1, all, 0, 0), radius: 30 } as Galaxy
    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    for (let f = 0; f < 80; f++) {
      borders.clockMs = () => f * 16
      borders.update(viewOf(all, camera.x, camera.y, PERIOD), [galaxy], LINK, f * 16, null, PERIOD)
    }
    borders.draw(new Framebuffer(800, 600), camera, 1)
    const stat = borders.lastStats()[0]
    expect(stat.maxRadiusPx).toBeLessThan(60)
    expect(stat.reachMaxPx).toBeGreaterThan(90)
    expect(stat.reachMaxPx).toBeLessThan(130)
    expect(borders.outerCountOf(1)!).toBeGreaterThanOrEqual(far.length + strays.length)
  })

  test('the reach band keeps its pixel count when the camera moves by one pixel', () => {
    const stars = diskOf(0, 0, 200, 40, 1)
    const outward = diskOf(0, 0, 40, 160, 500)
    const all = [...stars, ...outward]
    const wide = { ...galaxyOf(1, all, 0, 0), radius: 200 } as Galaxy
    const bandAt = (camX: number): number => {
      const camera = new Camera()
      camera.setView(800, 600)
      camera.zoom = 1
      camera.x = camX
      const borders = new GalaxyBorders()
      borders.statsEnabled = true
      for (let f = 0; f < 200; f++) {
        borders.clockMs = () => f * 16
        borders.update(viewOf(all, 0, 0, 0), [wide], LINK, f * 16, 1)
      }
      const fb = new Framebuffer(800, 600)
      borders.draw(fb, camera, 1)
      const stat = borders.lastStats()[0]
      return haloBeyond(fb, camera.worldToScreenX(0), camera.worldToScreenY(0), stat.maxRadiusPx)
    }
    const base = bandAt(0)
    const shifted = bandAt(1)
    expect(base).toBeGreaterThan(0)
    expect(shifted / base).toBeGreaterThan(0.7)
    expect(shifted / base).toBeLessThan(1.4)
  })

  test('the outer-halo count is the number of drawn members beyond the disc line', () => {
    const camera = new Camera()
    camera.setView(800, 600)
    camera.zoom = 1
    const core = diskOf(0, 0, 200, 20, 1)
    const far: Star[] = Array.from({ length: 10 }, (_, k) => ({ x: 100 * Math.cos(k * 0.6283), y: 100 * Math.sin(k * 0.6283), id: 1000 + k }))
    const galaxy = galaxyOf(1, [...core, ...far], 0, 0)
    const borders = new GalaxyBorders()
    for (let f = 0; f < 80; f++) {
      borders.clockMs = () => f * 16
      borders.update(viewOf([...core, ...far], camera.x, camera.y, 0), [galaxy], LINK, f * 16, null)
    }
    const outer = borders.outerCountOf(1)
    expect(outer).toBeDefined()
    expect(outer!).toBeGreaterThanOrEqual(far.length)
    expect(outer!).toBeLessThanOrEqual(far.length + 0.4 * core.length)
    expect(borders.outerCountOf(99)).toBeUndefined()
  })
})

describe('outline visibility from afar', () => {
  test('outlines are full at normal zoom, appear with their label on screen, and stay dim as galaxies become glows', () => {
    expect(outlineVisibility(OUTLINE_SHOW_PX / 2, 1)).toBe(1)
    expect(outlineVisibility(OUTLINE_SHOW_PX / 2, 0)).toBe(0)
    expect(outlineVisibility(OUTLINE_FULL_PX, 0)).toBeCloseTo(FAR_OUTLINE_DIM, 9)
    const mid = (OUTLINE_SHOW_PX + OUTLINE_FULL_PX) / 2
    expect(outlineVisibility(mid, 0)).toBeGreaterThan(0)
    expect(outlineVisibility(mid, 0)).toBeLessThan(FAR_OUTLINE_DIM)
    expect(outlineVisibility(OUTLINE_FULL_PX, 0.5)).toBeGreaterThanOrEqual(0.5)
  })
})

describe('member tint and card line', () => {
  test('the tint set is the hovered or selected galaxy members only, and absent when nothing is picked', () => {
    const a = galaxyOf(1, diskOf(0, 0, 5, 5, 1), 0, 0)
    const b = galaxyOf(2, diskOf(50, 0, 5, 5, 100), 50, 0)
    const list = [a, b]
    expect(memberTintOf(list, null)).toBeUndefined()
    expect(memberTintOf(list, undefined)).toBeUndefined()
    expect(memberTintOf(undefined, 1)).toBeUndefined()
    expect(memberTintOf(list, 3)).toBeUndefined()
    const tint = memberTintOf(list, 2)
    expect(tint).toBe(b.members)
    expect(tint?.has(1)).toBe(false)
    expect(tint?.has(100)).toBe(true)
  })

  test('a tinted galaxy marks its own stars after bloom, leaving the glow unchanged', () => {
    const scene = new SceneRenderer(200, 120, 1)
    const camera = new Camera()
    camera.setView(200, 120)
    camera.zoom = 1
    camera.x = 0
    camera.y = 0
    const view = {
      count: 2,
      kind: Uint8Array.of(Kind.Star, Kind.Star),
      x: Float64Array.of(20, -20),
      y: Float64Array.of(0, 0),
      radius: Float64Array.of(1.5, 1.5),
      id: Uint32Array.of(1, 2),
      mass: Float64Array.of(1, 1),
    }
    const base = { epoch: 'cosmos' as const, time: 0, realTime: 0.5, showDarkMatter: false }
    scene.draw(view, camera, base)
    const plain = Float32Array.from(scene.fb.emissive)
    scene.draw(view, camera, { ...base, tint: new Set([1]) })
    const tinted = scene.fb.emissive
    const memberAt = (Math.round(camera.worldToScreenY(0)) * 200 + Math.round(camera.worldToScreenX(20))) * 3
    const otherAt = (Math.round(camera.worldToScreenY(0)) * 200 + Math.round(camera.worldToScreenX(-20))) * 3
    expect(Array.from(tinted)).toEqual(Array.from(plain))
    const memberPixel = memberAt / 3
    const otherPixel = otherAt / 3
    expect(scene.fb.pixels[memberPixel]).toBe(C.ice)
    expect(scene.fb.pixels[otherPixel]).not.toBe(C.ice)
    scene.draw(view, camera, base)
    expect(scene.fb.pixels[memberPixel]).not.toBe(C.ice)
  })

  test('the card shows the outer-halo count in plain words, and nothing when it is unknown', () => {
    const live = { stars: 100, whiteDwarfs: 0, neutronStars: 0, blackHoles: 0, galaxySuns: 83.33333333333333, planets: 0, habitable: 0, age: 1000 }
    const id = { name: 'Vorlor', tag: 'LBG-0042' }
    expect(galaxyCardLines(id, 'Standard disc', live, undefined, undefined, 7).halo).toBe('7 members in the outer halo')
    expect(galaxyCardLines(id, 'Standard disc', live, undefined, undefined, 1).halo).toBe('1 member in the outer halo')
    expect(galaxyCardLines(id, 'Standard disc', live).halo).toBeUndefined()
  })
})
