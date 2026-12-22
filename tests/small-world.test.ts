import { describe, expect, test } from 'bun:test'
import { CloseRigs, buildCloseScene, drawCloseScene } from '../src/render/closeScene'
import { Z0 } from '../src/render/closeup'
import { drawnPlanetPx } from '../src/render/planetSize'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { planetAnchorInto, planetRadiusPx } from '../src/render/planets'
import { drawSystemFront } from '../src/render/planetSystem'
import type { CloseInput } from '../src/render/closeTypes'
import { SystemWorlds } from '../src/app/systemWorlds'
import { drawFlatWorld, drawWorld } from '../src/render/smallWorld'
import { NIGHT_INKS } from '../src/render/smallWorld.constants'
import { drawOrbit } from '../src/render/systemOrbits'
import { lookFor } from '../src/render/planets'
import { CRAFT_CLEAR_PX } from '../src/render/sceneTraffic.constants'
import { arc, addWorld, clearWorlds, craftAt } from '../src/render/trafficPath'
import { ringSpecFor } from '../src/surface/rings'
import { generateSystem, planetStateFor, starSystemSeed, starLight } from '../src/systems'

const W = 200
const H = 160
const MASS = 12

function blank(): Framebuffer {
  const fb = new Framebuffer(W, H)
  fb.clear(C.void)
  return fb
}

function inputAt(sys: number, planetIndex: number, zoom: number): CloseInput {
  return { starId: 1, spec: generateSystem(sys), starSeed: starSystemSeed(sys, 1), planetIndex, moonIndex: -1, mass: MASS, zoom, time: 0, viewW: W, viewH: H }
}

/* One system's planets on the map, on the rigs the game gives them there, once they are all made. */
function mapAt(sys: number, planetIndex: number, zoom: number): Framebuffer {
  const spec = generateSystem(sys)
  const rigs = new CloseRigs()
  const worlds = new SystemWorlds(rigs, () => inputAt(sys, planetIndex, zoom))
  const at = { x: 0, y: 0 }
  planetAnchorInto(at, 0, 0, zoom, spec.planets[planetIndex], 0)
  const fb = blank()
  for (let frame = 0; frame < 80; frame++) {
    rigs.beginFrame()
    worlds.beginFrame()
    fb.clear(C.void)
    drawSystemFront(fb, W / 2 - at.x, H / 2 - at.y, zoom, spec, starLight(MASS), 0, 1, {
      emissive: false,
      names: null,
      discs: null,
      visibility: null,
      rigOf: (k, toStar, time) => worlds.rig(1, k, toStar, time),
    })
  }
  return fb
}

function closeAt(sys: number, planetIndex: number, zoom: number): Framebuffer {
  const fb = blank()
  drawCloseScene(fb, buildCloseScene(new CloseRigs(), inputAt(sys, planetIndex, zoom))!, 1)
  return fb
}

describe('a world on either side of the handover', () => {
  test('keeps its size, light and colours: the map and the close-up draw the same globe', () => {
    const worlds = [[21, 4], [21, 2], [21, 1], [3, 0], [3, 1], [5, 0], [5, 2]] as const
    /* The wheel passes Z0; a glide from Enter or Esc swaps the two at any zoom. */
    for (const [sys, index, mapZoom, closeZoom] of [...worlds.map(([s, i]) => [s, i, Z0 * 0.9999, Z0 * 1.0001] as const), ...worlds.map(([s, i]) => [s, i, 240, 240] as const)]) {
      const spec = generateSystem(sys)
      const map = mapAt(sys, index, mapZoom)
      const close = closeAt(sys, index, closeZoom)
      const r = drawnPlanetPx(spec, spec.planets[index], mapZoom)
      const reach = Math.ceil(r)
      const diff: string[] = []
      let inside = 0
      for (let dy = -reach; dy < reach; dy++) {
        for (let dx = -reach; dx < reach; dx++) {
          if (Math.hypot(dx + 0.5, dy + 0.5) > r) {
            continue
          }
          inside++
          const a = map.get(W / 2 + dx, H / 2 + dy)
          const b = close.get(W / 2 + dx, H / 2 + dy)
          if (a !== b) {
            diff.push(`${dx},${dy}:${a}/${b}`)
          }
        }
      }
      expect(inside).toBeGreaterThanOrEqual(4)
      expect(diff).toEqual([])
    }
  })
})

describe('a small world', () => {
  test('stays inside its radius and its lit side faces the star, from its surface and from its class alike', () => {
    const spec = generateSystem(21)
    const light = starLight(MASS)
    const rigs = new CloseRigs()
    spec.planets.forEach((planet, k) => {
      const state = planetStateFor(planet, light)
      if (ringSpecFor(planet, state.cls) !== null) {
        return
      }
      const toStar = { x: -1, y: 0 }
      const rig = rigs.acquire(`t${k}`, true, () => ({ planet, cls: state.cls, starSeed: 7, seedIndex: k, tempK: state.tempK }), toStar, 0)!
      for (const r of [2, 3, 5, 8]) {
        for (const draw of [(fb: Framebuffer) => drawWorld(fb, 100, 80, r, rig, toStar, 0, 1), (fb: Framebuffer) => drawFlatWorld(fb, 100, 80, r, lookFor(state.cls), false, null, toStar, 1)]) {
          const fb = blank()
          draw(fb)
          const night: number[] = [C.void, C.abyss, C.deep, C.navy]
          let left = 0
          let right = 0
          for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
              if (fb.get(x, y) === C.void) {
                continue
              }
              expect(Math.hypot(x + 0.5 - 100, y + 0.5 - 80)).toBeLessThanOrEqual(r + 1.5)
              const dark = night.includes(fb.get(x, y))
              left += x < 100 && !dark ? 1 : 0
              right += x >= 100 && !dark ? 1 : 0
            }
          }
          expect(left).toBeGreaterThan(right)
        }
      }
    })
  })
})

describe('the smallest worlds', () => {
  test('wear two day inks of their own surface, never a night one, whichever way the star is', () => {
    for (const [sys, index] of [[2, 0], [4, 2], [7, 2], [8, 1], [9, 1], [21, 2]] as const) {
      const planet = generateSystem(sys).planets[index]
      const { cls, tempK } = planetStateFor(planet, starLight(MASS))
      for (let k = 0; k < 8; k++) {
        const light = { x: Math.cos((k * Math.PI) / 4), y: Math.sin((k * Math.PI) / 4) }
        const rig = new CloseRigs().acquire('t', true, () => ({ planet, cls, starSeed: starSystemSeed(sys, 1), seedIndex: index, tempK }), light, 0)!
        const small = blank()
        drawWorld(small, 100, 80, 1.4, rig, light, 0, 1)
        const inks = new Set([...small.pixels].filter((p) => p !== C.void))
        const globe = blank()
        drawWorld(globe, 100, 80, 14, rig, light, 0, 1)
        const own = new Set(globe.pixels)
        for (const ink of inks) {
          expect(NIGHT_INKS.includes(ink)).toBe(false)
          expect(own.has(ink)).toBe(true)
        }
        expect(inks.size).toBeGreaterThan(0)
      }
    }
  })

  test('four pixels, all in the class\'s own two tones, clear of the orbit behind them', () => {
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8
      const fb = blank()
      drawFlatWorld(fb, 100, 80, 1.2, lookFor('barren'), false, null, { x: Math.cos(a), y: Math.sin(a) }, 1)
      const inks = [...fb.pixels].filter((p) => p !== C.void)
      expect(inks.length).toBe(4)
      expect(inks.filter((p) => p === lookFor('barren').lit).length).toBeGreaterThanOrEqual(2)
      expect(inks.filter((p) => p === lookFor('barren').shade).length).toBeGreaterThanOrEqual(1)
    }
    const spec = generateSystem(21)
    const p = spec.planets[1]
    const at = { x: 0, y: 0 }
    planetAnchorInto(at, W / 2, H / 2, 60, p, 0)
    const fb = blank()
    drawOrbit(fb, W / 2, H / 2, 60, p, planetRadiusPx(p.radiusEarth), 0, 1)
    for (let dy = -2; dy < 2; dy++) {
      for (let dx = -2; dx < 2; dx++) {
        expect(fb.get(Math.round(at.x) + dx, Math.round(at.y) + dy)).toBe(C.void)
      }
    }
  })
})

describe('a craft', () => {
  test('is five px across and three long with a tail behind it, on every heading, and never paints a world or the pixels round it', () => {
    for (let k = 0; k < 24; k++) {
      const a = (k * Math.PI) / 12
      const fb = blank()
      clearWorlds()
      arc(100, 80, 100 + 60 * Math.cos(a), 80 + 60 * Math.sin(a), 0, 0, 0, true)
      craftAt(fb, 0.5, false, 0, 0)
      const hull = fb.pixels.reduce((n, p) => n + (p === C.starPale || p === C.white ? 1 : 0), 0)
      const lit = fb.pixels.reduce((n, p) => n + (p === C.void ? 0 : 1), 0)
      expect(hull).toBeGreaterThanOrEqual(5)
      expect(lit).toBeGreaterThanOrEqual(12)
      expect(lit).toBeLessThanOrEqual(20)
      const hidden = blank()
      addWorld(100 + 30 * Math.cos(a), 80 + 30 * Math.sin(a), 6)
      craftAt(hidden, 0.5, false, 0, 0)
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          expect(hidden.get(x, y) !== C.void && Math.hypot(x + 0.5 - Math.round(100 + 30 * Math.cos(a)), y + 0.5 - Math.round(80 + 30 * Math.sin(a))) < 6 + CRAFT_CLEAR_PX).toBe(false)
        }
      }
    }
    clearWorlds()
  })
})
