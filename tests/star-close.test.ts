import { describe, expect, spyOn, test } from 'bun:test'
import { Kind, radiusFor } from '../src/sim/bodies'
import { Camera } from '../src/render/camera'
import { ballTable, stepBallTable } from '../src/render/ballTable'
import { CloseStar } from '../src/render/closeStar'
import { COVER_STEPS, REVEAL_FRAMES, SURFACE_FROM } from '../src/render/closeStar.constants'
import { dwarfSurfaceLook, starKindOf, starSurfaceLook, type StarSurfaceLook } from '../src/render/closeStarLook'
import { selfTarget } from '../src/render/closeSelfSize'
import { drawSun, type Sun } from '../src/render/closeSun'
import { Framebuffer } from '../src/render/framebuffer'
import { drawPlanetMarks } from '../src/render/planetMarks'
import * as giantCells from '../src/render/giantCells'
import { GIANT_GRID, SPRITE_MAX_PX } from '../src/render/star.constants'
import { isBlue } from '../src/render/starBall'
import { StarMap } from '../src/render/starMap'
import { drawnRadius, starBasePx } from '../src/render/starSize'
import { drawGiant, drawStar } from '../src/render/stars'
import { setTwinkleStill, stepStarTime } from '../src/render/starTime'
import { starTempK } from '../src/systems/spin'
import { renderStar, starLook } from '../src/ui/starPortrait'

const W = 200
const H = 160
const LOOKS: StarSurfaceLook[] = [
  starSurfaceLook({ id: 3, mass: 2, giant: false, omega: 3e-5 }),
  starSurfaceLook({ id: 4, mass: 12, giant: false, omega: 3e-6 }),
  starSurfaceLook({ id: 5, mass: 40, giant: false, omega: 1e-5 }),
  starSurfaceLook({ id: 6, mass: 20, giant: true, omega: 0 }),
  dwarfSurfaceLook(7, 9000),
]

const sunOf = (mass: number, r: number, over: Partial<Sun> = {}): Sun => ({ id: 9, mass, age: 500, giant: false, dwarf: false, omega: 3e-6, x: W / 2, y: H / 2, r, base: starBasePx(mass), ...over })

/* More frames than any surface takes. */
function finish(star: { step(look: StarSurfaceLook): number }, look: StarSurfaceLook): void {
  for (let k = 0; k < 600; k++) {
    star.step(look)
  }
}

function face(star: CloseStar, look: StarSurfaceLook, time = 0, phase = 0): number[] {
  const fb = new Framebuffer(W, H)
  star.draw(fb, W / 2, H / 2, 60, look, { phase, time })
  return [...fb.pixels, ...fb.emissive]
}

describe('a star\'s surface', () => {
  test('is on screen within a third of a second, in full within one, and made to its finest points soon after, whatever its kind', () => {
    for (const look of LOOKS) {
      const map = new StarMap()
      let frames = 1
      while (map.step(look) === 0) {
        frames++
      }
      expect(frames).toBeLessThan(20)
      while (map.step(look) < 1) {
        frames++
      }
      expect(frames).toBeLessThan(60)
      while (map.now?.fine !== true) {
        map.step(look)
        frames++
      }
      expect(frames).toBeLessThan(110)
    }
    while (!stepBallTable()) {
      continue
    }
    expect(ballTable().length).toBeGreaterThan(0)
  })

  test('is worked out point by point from the star alone, however it came to be', () => {
    const [red, blue] = [LOOKS[0], { ...LOOKS[2], seed: LOOKS[0].seed }]
    const [straight, turned] = [new StarMap(), new StarMap()]
    finish(straight, blue)
    finish(turned, red)
    finish(turned, blue)
    expect(turned.now?.points).toEqual(straight.now?.points as Int16Array)
    expect(turned.marks).toEqual(straight.marks)
  })

  test('never goes when its kind changes: the new one comes in over it, and only another star starts anew', () => {
    const map = new StarMap()
    const kinds = [LOOKS[0], { ...LOOKS[1], seed: LOOKS[0].seed }, { ...LOOKS[2], seed: LOOKS[0].seed }, { ...LOOKS[3], seed: LOOKS[0].seed }]
    finish(map, kinds[0])
    for (const look of [kinds[1], kinds[2], kinds[3], kinds[0]]) {
      let over = 0
      for (let k = 0; !map.whole || map.now?.kind !== look.kind; k++) {
        const had = map.now
        expect(map.step(look)).toBe(1)
        expect(map.now?.ready).toBe(true)
        if (map.now === had) {
          expect(map.share - over).toBeLessThanOrEqual(1 / REVEAL_FRAMES + 1e-9)
          over = map.share
        } else {
          expect(over).toBeGreaterThan(1 - 2 / REVEAL_FRAMES)
          over = 0
        }
        expect(k).toBeLessThan(1000)
      }
    }
    finish(map, kinds[0])
    for (let k = 0; k < 600; k++) {
      expect(map.step(kinds[k < 40 ? 1 : k < 90 ? 2 : k < 95 ? 1 : 3])).toBe(1)
    }
    expect(map.now?.kind).toBe('giant')
    expect(map.step({ ...kinds[0], seed: 77 })).toBe(0)
  })

  test('is one star\'s own, for good, and stands still with its clock', () => {
    const [a, b] = [new CloseStar(), new CloseStar()]
    for (const look of LOOKS) {
      finish(a, look)
      finish(b, look)
      expect(face(a, look)).toEqual(face(b, look))
      expect(face(a, look, 40)).toEqual(face(b, look, 40))
    }
    const other = new CloseStar()
    finish(other, { ...LOOKS[1], seed: 99 })
    finish(b, LOOKS[1])
    expect(face(other, { ...LOOKS[1], seed: 99 })).not.toEqual(face(b, LOOKS[1]))
  })

  test('comes in one kind for each heat, and its blue is the map\'s', () => {
    const kinds = new Set<string>()
    for (let mass = 1; mass < 100; mass += 0.5) {
      const kind = starKindOf(starTempK(mass))
      kinds.add(kind)
      expect(kind === 'blue').toBe(isBlue(mass))
    }
    expect([...kinds]).toEqual(['red', 'orange', 'sun', 'white', 'blue'])
    expect(starSurfaceLook({ id: 1, mass: 2, giant: false, omega: 1e-3 }).spots).toBe(COVER_STEPS)
  })
})

describe('the way into a star', () => {
  test('shows a giant without its surface at any size for what its pixels cost', () => {
    const cells = spyOn(giantCells, 'cellTone')
    const fb = new Framebuffer(480, 300)
    for (const r of [14, 60, 150, 300]) {
      cells.mockClear()
      for (let k = 0; k < 20; k++) {
        drawGiant(fb, 240, 150, 8, 0, 9, 1, r / 8)
      }
      expect(cells.mock.calls.length).toBeLessThanOrEqual(GIANT_GRID * GIANT_GRID)
    }
    cells.mockRestore()
  })

  test('has one giant on both sides of the largest sprite', () => {
    const at = (r: number): Framebuffer => {
      const fb = new Framebuffer(W, H)
      drawGiant(fb, W / 2, H / 2, 8, 0, 9, 1, r / 8)
      return fb
    }
    const [sprite, large] = [at(SPRITE_MAX_PX), at(SPRITE_MAX_PX + 0.01)]
    const moved = sprite.pixels.reduce((n, p, i) => n + (p === large.pixels[i] ? 0 : 1), 0)
    expect(moved).toBeLessThan(0.15 * Math.PI * SPRITE_MAX_PX ** 2)
  })

  test('grows with its star\'s age and life without steps', () => {
    const focus = { kind: 'star' as const, protostar: false, disc: null }
    const smooth = (sizes: number[]): void => {
      for (let k = 1; k < sizes.length; k++) {
        expect(Math.abs(sizes[k] / sizes[k - 1] - 1)).toBeLessThan(0.012)
      }
    }
    smooth(Array.from({ length: 1500 }, (_, k) => selfTarget({ ...focus, giant: false, mass: 60, age: k * 0.1 }).basePx))
    for (const mass of [12, 25]) {
      const main = selfTarget({ ...focus, giant: false, mass, age: 500, life: 0.8999 }).basePx
      smooth([main, ...Array.from({ length: 1001 }, (_, k) => selfTarget({ ...focus, giant: true, mass, age: 500, life: 0.9 + k * 1e-4 }).basePx)])
    }
  })

  test('starts from the very picture of the map', () => {
    const star = new CloseStar()
    for (const mass of [2, 12, 40]) {
      const sun = sunOf(mass, starBasePx(mass), { omega: 0 })
      finish(star, starSurfaceLook(sun))
      const [close, map] = [new Framebuffer(W, H), new Framebuffer(W, H)]
      drawSun(close, star, sun, 1, 0, 1)
      drawStar(map, W / 2, H / 2, drawnRadius(sun.base), mass, 0, sun.id, 1, mass, 1, 1, 0, 1, { gathered: 1, rays: 1, spotted: 0 })
      expect(close.pixels).toEqual(map.pixels)
      expect(close.emissive).toEqual(map.emissive)
    }
  })

  test('changes a few pixels at a time', () => {
    const star = new CloseStar()
    const at = (grow: number): Framebuffer => {
      const fb = new Framebuffer(W, H)
      drawSun(fb, star, sunOf(12, starBasePx(12) * grow), 1, 0, 1)
      return fb
    }
    finish(star, starSurfaceLook(sunOf(12, 1)))
    for (let k = 0; k < 60; k++) {
      at(1)
    }
    let before = at(SURFACE_FROM[0])
    for (let grow: number = SURFACE_FROM[0]; grow < SURFACE_FROM[1] + 0.3; grow += 0.02) {
      const now = at(grow)
      const disc = Math.PI * (starBasePx(12) * grow) ** 2
      const moved = now.pixels.reduce((n, p, i) => n + (p === before.pixels[i] ? 0 : 1), 0)
      expect(moved).toBeLessThan(0.6 * disc + 2 * Math.PI * starBasePx(12) * grow)
      before = now
    }
  })
})

describe('a star\'s surface lives by the stars\' own clock', () => {
  const star = new CloseStar()
  const frame = (sun: Sun, realTime: number): number[] => {
    const fb = new Framebuffer(W, H)
    drawSun(fb, star, sun, 1, realTime, 1)
    return [...fb.pixels, ...fb.emissive]
  }

  test('it moves, a pause and reduced motion hold it, and a fast world clock changes nothing', () => {
    for (const sun of [sunOf(2, 60, { omega: 3e-5 }), sunOf(12, 60), sunOf(60, 60), sunOf(20, 60, { giant: true, base: 8 })]) {
      finish(star, starSurfaceLook(sun))
      stepStarTime(undefined, 0)
      for (let k = 0; k < 60; k++) {
        frame(sun, 0)
      }
      stepStarTime(1, 1)
      const first = frame(sun, 1)
      stepStarTime(1, 6)
      expect(frame(sun, 6)).toEqual(first)
      stepStarTime(2, 11)
      const slow = frame(sun, 11)
      expect(slow).not.toEqual(first)
      stepStarTime(undefined, 0)
      stepStarTime(1, 1)
      stepStarTime(1, 6)
      stepStarTime(90000, 11)
      expect(frame(sun, 11)).toEqual(slow)
      setTwinkleStill(true)
      const still = frame(sun, 11)
      stepStarTime(90001, 30)
      expect(frame(sun, 30)).toEqual(still)
      setTwinkleStill(false)
      stepStarTime(undefined, 0)
    }
  })
})

describe('the planet dots round a map star', () => {
  test('stop on a pause and go on from there', () => {
    const camera = new Camera()
    camera.setView(W, H)
    camera.zoom = 6
    const view = { count: 1, kind: [Kind.Star], x: [0], y: [0], radius: [radiusFor(Kind.Star, 12)], id: [5] }
    const at = (realTime: number): number[] => {
      const fb = new Framebuffer(W, H)
      drawPlanetMarks(fb, view, camera, { get: () => ({ planets: 3, habitable: 1 }) } as never, 1, { realTime })
      return [...fb.pixels]
    }
    stepStarTime(undefined, 0)
    stepStarTime(1, 1)
    stepStarTime(2, 2)
    const held = at(2)
    stepStarTime(2, 9)
    expect(at(9)).toEqual(held)
    stepStarTime(3, 11)
    expect(at(11)).not.toEqual(held)
    stepStarTime(undefined, 0)
  })
})

describe('a star on a card', () => {
  test('is one picture whatever the clocks did before, large or small', () => {
    for (const art of [21, 48, 72]) {
      const at = (): number[] => {
        const px = new Uint8ClampedArray(art * art * 4)
        renderStar(starLook(Kind.Star, 0, 60, 500, 0, { id: 12, omega: 1e-5, disc: null }), px, art)
        return [...px]
      }
      const first = at()
      stepStarTime(1, 1)
      stepStarTime(1, 8)
      expect(at()).toEqual(first)
      stepStarTime(undefined, 0)
    }
  })
})
