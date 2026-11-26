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
  buildCloseScene,
  drawCloseScene,
  globeShare,
  handoffMode,
  isFrontPhase,
  meanPaletteMix,
  moonAngleAt,
  moonOffsetInto,
  pixelUsesGlobe,
  planetOffsetInto,
  type CloseActor,
  type CloseScene,
} from '../src/render/closeScene'
import { DEEP_MAX_PX, Z0, closeFrameFor, moonBasePx } from '../src/render/closeup'
import { capDetail } from '../src/render/closeNeighbours'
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

function buildShifted(zoom: number, moonIndex: number, shiftX: number, shiftY: number): CloseScene {
  const scene = buildCloseScene(new CloseRigs(), {
    starId: 1,
    spec: generateSystem(SYS),
    starSeed: starSystemSeed(SYS, 1),
    planetIndex: PLANET,
    moonIndex,
    mass: MASS,
    sunKind: 'star',
    zoom,
    time: 0,
    viewW: VIEW_W,
    viewH: VIEW_H,
    shiftX,
    shiftY,
  })
  if (scene === null) {
    throw new Error('no close scene for the test system')
  }
  return scene
}

/* The same camera, once with the planet as the subject and once with its moon: the shift puts the moon where the camera sees it. */
function bothSubjects(zoom: number): { planet: CloseScene; moon: CloseScene } {
  const spec = generateSystem(SYS)
  const p = planetOffsetInto({ dx: 0, dy: 0 }, spec, PLANET, 0)
  const m = moonOffsetInto({ dx: 0, dy: 0 }, spec, PLANET, 0, 0)
  return { planet: buildShifted(zoom, -1, 0, 0), moon: buildShifted(zoom, 0, (m.dx - p.dx) * zoom, (m.dy - p.dy) * zoom) }
}

describe('one layout for a planet and its moons (LB-122)', () => {
  test('picking the moon keeps every body of the family at the same place and size', () => {
    for (const zoom of [moonZoomForRadius(12), moonZoomForRadius(40), planetZoomForRadius(60)]) {
      const { planet, moon } = bothSubjects(zoom)
      const key = (a: CloseActor): string => `${a.planetIndex}:${a.moonIndex}`
      expect(moon.actors.map(key).sort()).toEqual(planet.actors.map(key).sort())
      for (const a of planet.actors) {
        const b = moon.actors.find((x) => key(x) === key(a))
        if (b === undefined) {
          throw new Error(`no ${key(a)} in the moon scene`)
        }
        expect(Math.abs(b.sx - a.sx)).toBeLessThanOrEqual(1)
        expect(Math.abs(b.sy - a.sy)).toBeLessThanOrEqual(1)
        expect(b.r).toBeCloseTo(a.r, 9)
      }
    }
  })

  test('a shifted subject lands on the pixel the map rounds its place to, round(view/2 + shift)', () => {
    for (const [sx, sy] of [[0.3, -0.4], [-0.6, 0.49], [12.51, -7.5], [-40.2, 19.8]]) {
      const planet = buildShifted(moonZoomForRadius(20), -1, sx, sy).actors.find((a) => a.layer === LAYER_FOCUS)!
      expect(planet.sx).toBe(Math.round(VIEW_W / 2 + sx))
      expect(planet.sy).toBe(Math.round(VIEW_H / 2 + sy))
    }
  })

  test('the parent is a body of the scene, not a sky backdrop: the focus layers hold the planet and the moon', () => {
    const { moon } = bothSubjects(moonZoomForRadius(30))
    expect(moon.actors.filter((a) => a.layer === LAYER_FOCUS).map((a) => a.moonIndex)).toEqual([null])
    expect(moon.actors.filter((a) => a.layer === LAYER_FOCUS_MOON).map((a) => a.moonIndex)).toEqual([0])
    expect(moon.actors.some((a) => a.layer === 0 && a.moonIndex === null && a.planetIndex === PLANET)).toBe(false)
  })

  test('the moon rings and the sky sun hang off the planet, whichever body is the subject', () => {
    const { planet, moon } = bothSubjects(moonZoomForRadius(30))
    expect(moon.rings.length).toBe(planet.rings.length)
    moon.rings.forEach((ring, i) => {
      expect(Math.abs(ring.cx - planet.rings[i].cx)).toBeLessThanOrEqual(1)
      expect(Math.abs(ring.cy - planet.rings[i].cy)).toBeLessThanOrEqual(1)
      expect(ring.r).toBeCloseTo(planet.rings[i].r, 9)
    })
    expect(moon.suns.length).toBe(1)
    expect(Math.abs(moon.suns[0].x - planet.suns[0].x)).toBeLessThanOrEqual(1)
    expect(Math.abs(moon.suns[0].y - planet.suns[0].y)).toBeLessThanOrEqual(1)
    expect(moon.suns[0].radius).toBe(planet.suns[0].radius)
  })
})

describe('a body past the deepest end size is a disc', () => {
  test('the parent at its true size beside a deep moon is drawn as a disc, the moon keeps its detail', () => {
    const parent = flatActor(LAYER_FOCUS, 600, 120, DEEP_MAX_PX * 3, C.ochre)
    const moon = { ...flatActor(LAYER_FOCUS_MOON, 213, 120, 90, C.steel), moonIndex: 0 }
    capDetail([parent, moon], [LAYER_FOCUS, LAYER_FOCUS_MOON], VIEW_W, VIEW_H)
    expect(parent.tier).toBe('disc')
    expect(moon.tier).toBe('detail')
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
