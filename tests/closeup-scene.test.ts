import { describe, expect, test } from 'bun:test'
import { Framebuffer } from '../src/render/framebuffer'
import { C, PALETTE_RGB } from '../src/render/palette'
import {
  CloseRigs,
  HANDOFF_DISC_MAX_PX,
  HANDOFF_GLOBE_MIN_PX,
  LAYER_BACK,
  LAYER_FOCUS,
  LAYER_FOCUS_MOON,
  LAYER_FRONT,
  LAYER_SKY,
  buildCloseScene,
  drawCloseScene,
  globeShare,
  handoffMode,
  isFrontPhase,
  meanPaletteMix,
  moonAngleAt,
  moonOffsetInto,
  PARENT_SKY_GAP,
  PARENT_SKY_MAX_RATIO,
  PARENT_SKY_VIEW_SHARE,
  parentSkyInto,
  parentSkyRatio,
  pixelUsesGlobe,
  planetOffsetInto,
  type CloseActor,
  type CloseScene,
} from '../src/render/closeScene'
import { Z0, closeFrameFor, moonBasePx } from '../src/render/closeup'
import { planetRadiusPx } from '../src/render/planets'
import { generateSystem, starSystemSeed } from '../src/systems'

const SYS = 21
const PLANET = 4
const MASS = 12
const VIEW_W = 427
const VIEW_H = 240
const MAX_MEAN_RGB_ERROR = 16

function buildFor(zoom: number, moonIndex: number, rigs = new CloseRigs()): CloseScene {
  const scene = buildCloseScene(rigs, {
    starId: 1,
    spec: generateSystem(SYS),
    starSeed: starSystemSeed(SYS, 1),
    planetIndex: PLANET,
    moonIndex,
    mass: MASS,
    zoom,
    time: 0,
    viewW: VIEW_W,
    viewH: VIEW_H,
  })
  if (scene === null) {
    throw new Error('no close scene for the test system')
  }
  return scene
}

function planetZoomForRadius(radiusPx: number): number {
  return (radiusPx * Z0) / planetRadiusPx(generateSystem(SYS).planets[PLANET].radiusEarth)
}

function moonZoomForRadius(radiusPx: number): number {
  const planet = generateSystem(SYS).planets[PLANET]
  const base = moonBasePx(planetRadiusPx(planet.radiusEarth), planet.moons[0].radiusEarth, planet.radiusEarth)
  return (radiusPx * Z0) / base
}

function flatActor(layer: number, sx: number, sy: number, r: number, colour: number): CloseActor {
  return { layer, sx, sy, r, planetIndex: 0, moonIndex: null, rig: null, fallback: colour, light: { x: -1, y: 0 }, time: 0 }
}

function flatScene(actors: CloseActor[], rings: { cx: number; cy: number; r: number }[] = []): CloseScene {
  return { starId: 1, planetIndex: 0, moonIndex: -1, frame: closeFrameFor(0, 0, { dx: 0, dy: 0 }, 1, VIEW_W, VIEW_H), actors, rings, suns: [] }
}

function countIndex(fb: Framebuffer, index: number, cx: number, cy: number, r: number): number {
  let n = 0
  for (let y = cy - Math.ceil(r); y <= cy + Math.ceil(r); y++) {
    for (let x = cx - Math.ceil(r); x <= cx + Math.ceil(r); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r && fb.pixels[y * fb.width + x] === index) {
        n++
      }
    }
  }
  return n
}

describe('handoff from flat disc to globe', () => {
  test('thresholds: disc below 6 art px, mix from 6 to 10, globe at 10 and above', () => {
    expect(HANDOFF_DISC_MAX_PX).toBe(6)
    expect(HANDOFF_GLOBE_MIN_PX).toBe(10)
    expect(handoffMode(5.99)).toBe('disc')
    expect(handoffMode(6)).toBe('disc')
    expect(handoffMode(8)).toBe('mix')
    expect(handoffMode(9.99)).toBe('mix')
    expect(handoffMode(10)).toBe('globe')
    expect(handoffMode(60)).toBe('globe')
  })

  test('globe share is clamped, linear across the band and never falls', () => {
    expect(globeShare(0)).toBe(0)
    expect(globeShare(6)).toBe(0)
    expect(globeShare(8)).toBeCloseTo(0.5, 12)
    expect(globeShare(10)).toBe(1)
    expect(globeShare(500)).toBe(1)
    let last = -1
    for (let r = 5; r <= 11; r += 0.25) {
      expect(globeShare(r)).toBeGreaterThanOrEqual(last)
      last = globeShare(r)
    }
  })

  test('the dither gives the globe exactly its share of pixels on a 4x4 tile', () => {
    for (const share of [0.25, 0.5, 0.75]) {
      let globe = 0
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          if (pixelUsesGlobe(share, x, y)) {
            globe++
          }
        }
      }
      expect(globe).toBe(share * 16)
    }
  })

  test('the disc colour is the two-colour dither closest to the globe mean', () => {
    const uniform = new Uint8Array(16 * 16).fill(7)
    const flat = meanPaletteMix(uniform, 16, 8, 8, 6)
    expect([flat.a, flat.b]).toContain(7)
    expect(flat.err).toBeLessThan(1e-9)
  })

  test('colour agreement: the disc and the globe at the same size differ by a small mean RGB error', () => {
    const scene = buildFor(planetZoomForRadius(HANDOFF_GLOBE_MIN_PX), -1)
    const focus = scene.actors[0]
    const rig = focus.rig
    expect(rig?.ready).toBe(true)
    if (rig === null) {
      return
    }
    const fb = new Framebuffer(VIEW_W, VIEW_H)
    drawCloseScene(fb, { ...scene, actors: [{ ...focus, sx: 200, sy: 120, r: 40 }] }, 1)
    let r = 0
    let g = 0
    let b = 0
    let n = 0
    for (let y = 80; y <= 160; y++) {
      for (let x = 160; x <= 240; x++) {
        if ((x - 200) ** 2 + (y - 120) ** 2 > 1600) {
          continue
        }
        const p = fb.pixels[y * VIEW_W + x] * 3
        r += PALETTE_RGB[p]
        g += PALETTE_RGB[p + 1]
        b += PALETTE_RGB[p + 2]
        n++
      }
    }
    const disc = [0, 1, 2].map((k) => PALETTE_RGB[rig.discA * 3 + k] + rig.discT * (PALETTE_RGB[rig.discB * 3 + k] - PALETTE_RGB[rig.discA * 3 + k]))
    const err = Math.hypot(disc[0] - r / n, disc[1] - g / n, disc[2] - b / n)
    expect(err).toBeLessThan(MAX_MEAN_RGB_ERROR)
  })

  test('the mix band leaves no holes: every pixel inside the disc is drawn', () => {
    for (const radius of [7, 8, 9]) {
      const scene = buildFor(planetZoomForRadius(radius), -1)
      const fb = new Framebuffer(VIEW_W, VIEW_H)
      drawCloseScene(fb, scene, 1)
      const focus = scene.actors[0]
      const cx = Math.round(focus.sx)
      const cy = Math.round(focus.sy)
      let holes = 0
      for (let y = cy - Math.ceil(focus.r); y <= cy + Math.ceil(focus.r); y++) {
        for (let x = cx - Math.ceil(focus.r); x <= cx + Math.ceil(focus.r); x++) {
          if ((x - cx) ** 2 + (y - cy) ** 2 <= focus.r * focus.r && fb.pixels[y * VIEW_W + x] === C.void) {
            holes++
          }
        }
      }
      expect(holes).toBe(0)
    }
  })
})

describe('parent in the moon sky', () => {
  test('apparent radius is the radius ratio times the moon and its centre sits a gap past the two limbs on the true bearing', () => {
    const out = { cx: 0, cy: 0, r: 0 }
    parentSkyInto(out, 100, 50, 100, 3, 4, 1.5)
    expect(out.r).toBeCloseTo(150, 12)
    const reach = (1 + 1.5 + PARENT_SKY_GAP) * 100
    expect(Math.hypot(out.cx - 100, out.cy - 50)).toBeCloseTo(reach, 9)
    expect((out.cx - 100) / reach).toBeCloseTo(0.6, 9)
    expect((out.cy - 50) / reach).toBeCloseTo(0.8, 9)
  })

  test('a parent never grows wider than half the view, nor smaller than its moon', () => {
    const out = { cx: 0, cy: 0, r: 0 }
    parentSkyInto(out, 0, 0, 100, 1, 0, 1.5, 200)
    expect(out.r).toBeCloseTo(100, 9)
    parentSkyInto(out, 0, 0, 100, 1, 0, 1.5, 400)
    expect(out.r).toBeCloseTo(150, 9)
    parentSkyInto(out, 0, 0, 400, 1, 0, 1.5, 200)
    expect(out.r).toBeCloseTo(400, 9)
  })

  test('the ratio is the true radius ratio, never under 1 and never past the clamp', () => {
    expect(parentSkyRatio(10, 0.1)).toBe(PARENT_SKY_MAX_RATIO)
    expect(parentSkyRatio(1.2, 1)).toBeCloseTo(1.2, 12)
    expect(parentSkyRatio(0.5, 1)).toBe(1)
  })

  test('a zero bearing falls back to a fixed direction rather than NaN', () => {
    const out = { cx: 0, cy: 0, r: 0 }
    parentSkyInto(out, 0, 0, 10, 0, 0)
    expect(Math.hypot(out.cx, out.cy)).toBeCloseTo((1 + PARENT_SKY_MAX_RATIO + PARENT_SKY_GAP) * 10, 9)
  })

  test('a moon close-up puts the real parent on its bearing and lights it from the moon light', () => {
    const spec = generateSystem(SYS)
    const scene = buildFor(moonZoomForRadius(100), 0)
    const focus = scene.actors.find((a) => a.layer === LAYER_FOCUS_MOON)
    const sky = scene.actors.find((a) => a.layer === LAYER_SKY)
    if (focus === undefined || sky === undefined) {
      throw new Error('moon close-up is missing the focus or the parent sky')
    }
    const ratio = parentSkyRatio(spec.planets[PLANET].radiusEarth, spec.planets[PLANET].moons[0].radiusEarth)
    const wanted = Math.min(ratio * focus.r, Math.max(focus.r, PARENT_SKY_VIEW_SHARE * VIEW_H))
    expect(sky.r).toBeCloseTo(wanted, 9)
    const dx = sky.sx - focus.sx
    const dy = sky.sy - focus.sy
    expect(Math.abs(Math.hypot(dx, dy) - (focus.r + wanted + PARENT_SKY_GAP * focus.r))).toBeLessThan(1)
    const moonOff = moonOffsetInto({ dx: 0, dy: 0 }, spec, PLANET, 0, 0)
    const planetOff = planetOffsetInto({ dx: 0, dy: 0 }, spec, PLANET, 0)
    const bx = planetOff.dx - moonOff.dx
    const by = planetOff.dy - moonOff.dy
    const len = Math.hypot(bx, by)
    expect(dx / Math.hypot(dx, dy)).toBeCloseTo(bx / len, 2)
    expect(dy / Math.hypot(dx, dy)).toBeCloseTo(by / len, 2)
    expect(sky.light).toEqual(focus.light)
  })
})

describe('moon front and back by orbit phase', () => {
  test('a moon is in front while the sine of its orbit angle is not negative', () => {
    expect(isFrontPhase(Math.PI / 2)).toBe(true)
    expect(isFrontPhase((3 * Math.PI) / 2)).toBe(false)
    expect(isFrontPhase(0)).toBe(true)
  })

  test('a planet close-up draws back moons, the planet, then front moons, each by its orbit phase', () => {
    const planet = generateSystem(SYS).planets[PLANET]
    const scene = buildFor(4 * Z0, -1)
    drawCloseScene(new Framebuffer(VIEW_W, VIEW_H), scene, 1)
    const layers = scene.actors.map((a) => a.layer)
    expect(layers).toEqual([...layers].sort((a, b) => a - b))
    const frontCount = planet.moons.filter((m) => isFrontPhase(moonAngleAt(m, 0))).length
    expect(scene.actors.filter((a) => a.layer === LAYER_FRONT).length).toBe(frontCount)
    expect(scene.actors.filter((a) => a.layer === LAYER_BACK).length).toBe(planet.moons.length - frontCount)
    const focusAt = scene.actors.findIndex((a) => a.layer === LAYER_FOCUS)
    expect(scene.actors.slice(0, focusAt).every((a) => a.layer < LAYER_FOCUS)).toBe(true)
    expect(scene.actors.slice(focusAt + 1).every((a) => a.layer > LAYER_FOCUS)).toBe(true)
  })
})

describe('draw order and overlap', () => {
  test('the focus is drawn on top of a sibling that overlaps it', () => {
    const focusColour = 60
    const siblingColour = 200
    const focus = flatActor(LAYER_FOCUS_MOON, 100, 60, 20, focusColour)
    const sibling = flatActor(LAYER_BACK, 112, 60, 20, siblingColour)
    const fb = new Framebuffer(VIEW_W, VIEW_H)
    drawCloseScene(fb, flatScene([focus, sibling]), 1)
    expect(fb.pixels[60 * VIEW_W + 100]).toBe(focusColour)
    expect(fb.pixels[60 * VIEW_W + 112 + 15]).toBe(siblingColour)
    expect(countIndex(fb, focusColour, 100, 60, 20)).toBeGreaterThan(Math.PI * 400 * 0.9)
  })

  test('orbit dots never overwrite a body pixel', () => {
    const bodyColour = 90
    const body = flatActor(LAYER_FOCUS, 150, 120, 30, bodyColour)
    const fb = new Framebuffer(VIEW_W, VIEW_H)
    drawCloseScene(fb, flatScene([body], [{ cx: 150, cy: 120, r: 30 }]), 1)
    expect(countIndex(fb, bodyColour, 150, 120, 30)).toBeGreaterThan(Math.PI * 900 * 0.95)
    expect(countIndex(fb, C.haze, 150, 120, 30)).toBe(0)
    expect(countIndex(fb, C.haze, 150, 120, 45)).toBeGreaterThan(0)
  })
})

describe('surface budget', () => {
  test('at most one new moon surface is built per frame, while the focus is never held back', () => {
    const rigs = new CloseRigs()
    const moonsReady = (scene: CloseScene): number =>
      scene.actors.filter((a) => (a.layer === LAYER_BACK || a.layer === LAYER_FRONT) && a.rig?.ready === true).length
    const frame = (): CloseScene => {
      rigs.beginFrame()
      return buildFor(4 * Z0, -1, rigs)
    }
    expect(frame().actors[0].rig?.ready).toBe(true)
    expect(moonsReady(frame())).toBe(1)
    expect(moonsReady(frame())).toBe(2)
  })
})
