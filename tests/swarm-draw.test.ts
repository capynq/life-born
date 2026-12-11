import { describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import { Kind } from '../src/sim/bodies'
import { Camera, SYSTEM_FADE_TO_PX } from '../src/render/camera'
import { fillInk, MAP_INK, routeInk } from '../src/render/civInk'
import { CloseStar } from '../src/render/closeStar'
import { starSurfaceLook } from '../src/render/closeStarLook'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { SceneRenderer } from '../src/render/scene'
import { drawDarkSphere, drawTransits, drawVeil, swarmSurface } from '../src/render/swarmDisc'
import { drawSwarmShell } from '../src/render/swarmShell'
import { emptyScene, type CivScene, type HomeRing, type SwarmLook } from '../src/render/territoryScene'
import { SwarmScene } from '../src/app/swarmScene'
import { SwarmIndex } from '../src/app/civSwarms'
import { HueBook } from '../src/render/civHues'
import { CIV_KEYS, civKeyOf } from '../src/surface/civLook'
import { homeRingSprites } from '../src/surface/homeRing'
import { STAGE } from '../src/systems/civ/config'
import { renderStar, starLook } from '../src/ui/starPortrait'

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

describe('the collector shell in the system view (W5)', () => {
  test('a swarmed star gets arcs in its builder\'s hue, a share-sized shell; a derelict in grey', () => {
    const half = systemScene(civWith(0.5, 4, 0))
    const full = systemScene(civWith(1, 4, 0))
    const inks = [routeInk(2), fillInk(2)]
    expect(half.shellDots).toBeGreaterThan(100)
    expect(full.shellDots).toBeGreaterThan(half.shellDots * 1.6)
    expect(count(half.fb, inks)).toBeGreaterThan(50)
    const derelict = systemScene(civWith(0.5, -1, 0))
    expect(count(derelict.fb, inks)).toBe(0)
    expect(count(derelict.fb, [MAP_INK.endedEdge, MAP_INK.ended])).toBeGreaterThan(30)
    expect(systemScene(civWith(0, 4, 0)).shellDots).toBe(0)
  })

  test('it turns on the civ clock and stands still when it does not', () => {
    const a = systemScene(civWith(0.5, 4, 10)).fb.pixels
    const b = systemScene(civWith(0.5, 4, 10)).fb.pixels
    const c = systemScene(civWith(0.5, 4, 12)).fb.pixels
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true)
    expect(Buffer.from(a).equals(Buffer.from(c))).toBe(false)
  })

  test('budget: 24 swarmed systems at a large shell draw in well under a millisecond each', () => {
    const fb = new Framebuffer(W, H)
    const look = { swarm: 0.96, hue: 3, seed: 7, spin: 0 }
    for (let k = 0; k < 24; k++) {
      drawSwarmShell(fb, 240, 150, 140, { ...look, seed: k }, 1)
    }
    const rounds = 20
    const begin = performance.now()
    let dots = 0
    for (let r = 0; r < rounds; r++) {
      for (let k = 0; k < 24; k++) {
        dots += drawSwarmShell(fb, 240, 150, 140, { ...look, seed: k, spin: r }, 1)
      }
    }
    const perFrame = (performance.now() - begin) / rounds
    expect(dots).toBeGreaterThan(0)
    expect(perFrame).toBeLessThan(4)
    expect(drawSwarmShell(fb, 240, 150, 1e6, look, 1)).toBeLessThan(4 * 3001)
  })
})

describe('a swarmed star close up (W5)', () => {
  test('the disc dims and reddens with the share; its surface map is not rebuilt', () => {
    const base = starSurfaceLook({ id: 3, mass: 12, giant: false, omega: 0.2 })
    const half = swarmSurface(base, 0.45)
    expect(half.tempK).toBeLessThan(base.tempK)
    expect(half.level ?? 1).toBeLessThan(0.6)
    expect(swarmSurface(base, 0)).toBe(base)
    const star = new CloseStar()
    const fb = new Framebuffer(120, 120)
    star.draw(fb, 60, 60, 40, base, 0)
    star.draw(fb, 60, 60, 40, half, 0)
    expect(star.builds).toBe(1)
  })

  test('collectors cross the disc and move; at 0.9 or more it is a dark sphere with a red rim', () => {
    const fb = new Framebuffer(120, 120)
    fb.clear(C.starYellow)
    drawVeil(fb, 60, 60, 40, { swarm: 0.6, seed: 9, spin: 0 })
    drawTransits(fb, 60, 60, 40, { swarm: 0.6, seed: 9, spin: 0 })
    const dark = count(fb, [C.void])
    expect(dark).toBeGreaterThan(400)
    const moved = new Framebuffer(120, 120)
    moved.clear(C.starYellow)
    drawTransits(moved, 60, 60, 40, { swarm: 0.6, seed: 9, spin: 5 })
    const still = new Framebuffer(120, 120)
    still.clear(C.starYellow)
    drawTransits(still, 60, 60, 40, { swarm: 0.6, seed: 9, spin: 0 })
    expect(Buffer.from(moved.pixels).equals(Buffer.from(still.pixels))).toBe(false)
    const sphere = new Framebuffer(120, 120)
    drawDarkSphere(sphere, 60, 60, 40, { swarm: 0.95, seed: 9, spin: 0 })
    expect(sphere.get(60, 60) === C.void || sphere.get(60, 60) === C.maroon).toBe(true)
    expect([C.starRed, C.starDeepRed] as number[]).toContain(sphere.get(99, 60))
  })

  test('the card portrait shows the swarm', () => {
    const plain = new Uint8ClampedArray(64 * 64 * 4)
    const swarmed = new Uint8ClampedArray(64 * 64 * 4)
    renderStar(starLook(Kind.Star, 0, 12), plain, 64)
    renderStar({ ...starLook(Kind.Star, 0, 12), swarm: 0.95 }, swarmed, 64)
    const centre = (32 * 64 + 32) * 4
    expect(swarmed[centre] + swarmed[centre + 1] + swarmed[centre + 2]).toBeLessThan(plain[centre] + plain[centre + 1] + plain[centre + 2] - 200)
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
