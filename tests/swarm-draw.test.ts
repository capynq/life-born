import { describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import { Flag, Kind } from '../src/sim/bodies'
import { Camera, SYSTEM_FADE_TO_PX } from '../src/render/camera'
import { fillInk, routeInk } from '../src/render/civInk'
import { Framebuffer } from '../src/render/framebuffer'
import { SceneRenderer } from '../src/render/scene'
import { PALETTE_RGB } from '../src/render/palette'
import { DERELICT_OUTER } from '../src/render/plates.constants'
import { PLATE_TABLES } from '../src/render/plateTables'
import { RING_MARK_CLEAR_PX, RING_MARK_CLEAR_UNDER_PX } from '../src/render/homeRingMark.constants'
import { planetAnchorInto } from '../src/render/planetGeometry'
import { drawnPlanetPx } from '../src/render/planetSize'
import { emptyScene, type CivScene, type HomeRing, type SwarmLook } from '../src/render/territoryScene'
import { SwarmScene } from '../src/app/swarmScene'
import { SwarmIndex } from '../src/app/civSwarms'
import { HueBook } from '../src/render/civHues'
import { CIV_KEYS, civKeyOf } from '../src/surface/civLook'
import { homeRingSprites } from '../src/surface/homeRing'
import { COOL_INKS } from '../src/render/star.constants'
import { drawHomeRings } from '../src/render/sceneSwarms'
import { systemOfStar } from '../src/systems'
import { STAGE } from '../src/systems/civ/config'
import { renderStar, starLook } from '../src/ui/starPortrait'

PLATE_TABLES.finish()

const W = 480
const H = 300

function count(fb: Framebuffer, inks: readonly number[]): number {
  let n = 0
  for (const p of fb.pixels) {
    if (inks.includes(p)) {
      n++
    }
  }
  return n
}

const view = {
  count: 1,
  kind: new Uint8Array([Kind.Star]),
  x: new Float64Array([0]),
  y: new Float64Array([0]),
  radius: new Float64Array([0.4]),
  mass: new Float64Array([12]),
  id: new Float64Array([101]),
  flags: new Uint8Array([0]),
  sysId: new Float64Array([101]),
}

function civWith(swarm: number, civ: number, spin: number, rings: HomeRing[] = []): CivScene {
  const scene = emptyScene()
  scene.swarms = new Map<number, SwarmLook>([[101, { swarm, civ }]])
  scene.swarmHue = new Map([[4, 2]])
  scene.homeRings = new Map([[101, rings]])
  scene.swarmSpin = spin
  return scene
}

function systemScene(civ: CivScene | undefined): SceneRenderer {
  const scene = new SceneRenderer(W, H, 5)
  scene.cloudLevel = 'off'
  const camera = new Camera()
  camera.setView(W, H)
  camera.zoom = (SYSTEM_FADE_TO_PX * 1.2) / ART_SCALE
  scene.draw(view, camera, { epoch: 'cosmos', time: 100, realTime: 3, systemTime: 3, showDarkMatter: false, ...(civ === undefined ? {} : { civ }) })
  return scene
}

describe('the plates in the system view', () => {
  test('a swarmed star stands in its builder\'s plates, more of them as the share grows; a derelict in grey', () => {
    const inks = [routeInk(2), fillInk(2)]
    const [low, half, full] = [0.15, 0.5, 1].map((share) => systemScene(civWith(share, 4, 0)))
    expect(count(low.fb, inks)).toBeGreaterThan(20)
    expect(count(half.fb, inks)).toBeGreaterThan(count(low.fb, inks))
    expect(count(full.fb, inks)).toBeGreaterThan(count(half.fb, inks))
    expect(full.plateCount).toBe(1)
    const derelict = systemScene(civWith(0.5, -1, 0))
    expect(count(derelict.fb, inks)).toBe(0)
    expect(count(derelict.fb, DERELICT_OUTER)).toBeGreaterThan(100)
    expect(systemScene(civWith(0, 4, 0)).plateCount).toBe(0)
  })

  test('they turn on the civ clock and stand still when it does', () => {
    const [a, b, c] = [10, 10, 14].map((spin) => Buffer.from(systemScene(civWith(0.5, 4, spin)).fb.pixels))
    expect(a.equals(b)).toBe(true)
    expect(a.equals(c)).toBe(false)
  })

  test('the card portrait shows them', () => {
    const plain = new Uint8ClampedArray(64 * 64 * 4)
    const swarmed = new Uint8ClampedArray(64 * 64 * 4)
    const sun = starLook(Kind.Star, 0, 12)
    renderStar(sun, plain, 64)
    renderStar({ ...sun, swarm: { swarm: 1, hue: 2, seed: 101, spin: 0, tone: 0.6 } }, swarmed, 64)
    const inks = new Set([routeInk(2), fillInk(2)].map((ink) => PALETTE_RGB.slice(ink * 3, ink * 3 + 3).join()))
    const hued = (px: Uint8ClampedArray): number => {
      let n = 0
      for (let i = 0; i < px.length; i += 4) {
        n += inks.has([px[i], px[i + 1], px[i + 2]].join()) ? 1 : 0
      }
      return n
    }
    expect(hued(plain)).toBe(0)
    expect(hued(swarmed)).toBeGreaterThan(300)
  })
})

describe('the home ring (W5)', () => {
  const look = { stage: STAGE.starfaring, hue: 3, cover: 0.4, mode: 0, ice: false, colony: false }

  test('a ring line and floor(ring x 12) habitats; none without a ring, on a colony', () => {
    expect(homeRingSprites(look)).toHaveLength(0)
    expect(homeRingSprites({ ...look, ring: 0.67 })).toHaveLength(1 + 8)
    expect(homeRingSprites({ ...look, ring: 1 })).toHaveLength(1 + 12)
    expect(homeRingSprites({ ...look, ring: 0.02 })).toHaveLength(1)
    expect(homeRingSprites({ ...look, ring: 1, colony: true })).toHaveLength(0)
    expect(homeRingSprites({ ...look, ring: 1 })[0].glyph).toBe('arc')
  })

  test('the ring is in the paint key, inside CIV_KEYS', () => {
    const keys = new Set([0, 0.02, 0.1, 0.5, 0.99, 1].map((ring) => civKeyOf({ ...look, ring })))
    expect(keys.size).toBe(6)
    expect(civKeyOf({ ...look, ring: 0 })).toBe(civKeyOf(look))
    expect(Math.max(...keys)).toBeLessThan(CIV_KEYS)
  })

  test('the page lists each live home ring by its host and each swarm holder\'s hue', () => {
    const swarms = new SwarmIndex()
    swarms.read(new Float64Array([10, 101, 0.6, 4, 0, 11, 102, 0.3, -1, 0]))
    const hues = new HueBook()
    const book = {
      rev: 1,
      civs: new Map([
        [4, { id: 4, homeHost: 101, slot: 2, ring: 0.5, stage: STAGE.starfaring }],
        [5, { id: 5, homeHost: 103, slot: 0, ring: 0, stage: STAGE.starfaring }],
      ]),
    } as unknown as Parameters<SwarmScene['sync']>[0]
    const scene = new SwarmScene()
    scene.sync(book, swarms, hues)
    expect([...scene.hues.keys()]).toEqual([4])
    expect(scene.rings.get(101)).toEqual([{ slot: 2, ring: 0.5, hue: scene.hues.get(4) ?? -1 }])
    expect(scene.rings.has(103)).toBe(false)
  })
})

describe('the ring of a small home world on the map', () => {
  test('keeps the whole disc, and the pixels right round it, in sight', () => {
    const spec = systemOfStar(5, 101)
    const zoom = (SYSTEM_FADE_TO_PX * 1.2) / ART_SCALE
    const at = { x: 0, y: 0 }
    for (const planet of spec.planets) {
      const plain = systemScene(civWith(0, -1, 0))
      const ringed = systemScene(civWith(0, -1, 0, [{ slot: planet.index, ring: 1, hue: 2 }]))
      planetAnchorInto(at, W / 2, H / 2, zoom, planet, 3)
      const r = drawnPlanetPx(spec, planet, zoom)
      expect(r).toBeLessThan(RING_MARK_CLEAR_UNDER_PX)
      let moved = 0
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (plain.fb.get(x, y) !== ringed.fb.get(x, y)) {
            moved++
            expect(Math.hypot(x + 0.5 - at.x, y + 0.5 - at.y)).toBeGreaterThanOrEqual(r + RING_MARK_CLEAR_PX)
          }
        }
      }
      expect(moved).toBeGreaterThan(3)
    }
  })
})

describe('a home world before its star', () => {
  test('is drawn over it with the ring of its people whole', () => {
    let seen = 0
    for (let id = 1; id <= 60; id++) {
      const planets = systemOfStar(5, id).planets
      if (planets.length === 0) {
        continue
      }
      const slot = planets[0].index
      const civ = emptyScene()
      civ.homeRings = new Map([[id, [{ slot, ring: 1, hue: 2 } as HomeRing]]])
      const camera = new Camera()
      camera.setView(W, H)
      camera.zoom = 60
      const scene = new SceneRenderer(W, H, 5)
      scene.cloudLevel = 'off'
      const state = { epoch: 'cosmos' as const, time: 100, realTime: 3, systemTime: 3, showDarkMatter: false, civ }
      scene.draw({ ...view, mass: new Float64Array([60]), id: new Float64Array([id]), sysId: new Float64Array([id]) }, camera, state)
      const roster = (scene as unknown as { roster: Parameters<typeof drawHomeRings>[1] }).roster
      if ((((roster.slots[0].over ?? 0) >>> slot) & 1) === 0) {
        continue
      }
      const alone = new Framebuffer(W, H)
      drawHomeRings(alone, roster, camera, state, 1, true)
      const ring = [...alone.pixels.keys()].filter((o) => alone.pixels[o] !== 0)
      expect(ring.length).toBeGreaterThan(0)
      expect(ring.filter((o) => scene.fb.pixels[o] !== alone.pixels[o])).toEqual([])
      seen++
    }
    expect(seen).toBeGreaterThan(3)
  })
})

describe('a swarmed pair whose greater star is dead', () => {
  test('is its living giant from afar', () => {
    const camera = new Camera()
    camera.setView(W, H)
    camera.zoom = 8
    const scene = new SceneRenderer(W, H, 5)
    scene.cloudLevel = 'off'
    const giant = { ...view, mass: new Float64Array([20]), radius: new Float64Array([0.8]), flags: new Uint8Array([Flag.Giant]), life: new Float64Array([0.97]), age: new Float64Array([900]), pairStage: new Uint8Array([3]), pairMassA: new Float64Array([4]), pairMassB: new Float64Array([16]), pairSep: new Float64Array([0.05]) }
    scene.draw(giant as never, camera, { epoch: 'cosmos', time: 100, realTime: 3, systemTime: 3, showDarkMatter: false, civ: civWith(0.3, 4, 0) })
    expect(scene.plateCount).toBe(1)
    expect(count(scene.fb, COOL_INKS.slice(1, 4))).toBeGreaterThan(8)
  })
})
