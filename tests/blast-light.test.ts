import { beforeAll, describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { drawBlastLight } from '../src/render/blastLight'
import { PASS_S } from '../src/render/blastLight.constants'
import { Camera } from '../src/render/camera'
import { DEATH_S, FLASH_S } from '../src/render/death.constants'
import { cloudSize } from '../src/render/cloudSize'
import { stepDetailTile } from '../src/render/deathDetail'
import { BARE_SCENE, type DeathEffect, type DeathScene } from '../src/render/deathStore'
import { Effects, type Effect } from '../src/render/effects'
import { Framebuffer } from '../src/render/framebuffer'
import { C, PALETTE_RGB } from '../src/render/palette'
import { PassingLights, type Fire } from '../src/render/passingLights'
import { SceneRenderer } from '../src/render/scene'
import { setTwinkleStill } from '../src/render/starTime'
import { firstTwoLights } from './helpers/firstBlast'

const W = 480
const H = 300
const FRAME_S = 1 / 60
const MAP = 7
const SYSTEM = 63
const CLOSE = 17_659
const BORN = 100

/* The largest change of the whole view's light in one frame, out of 255: the old fire made 10 and more. */
const SOFT_STEP = 2

interface Run {
  light: number[]
  fx: Effects
}

interface Stage {
  zoom: number | ((t: number) => number)
  seconds?: number
  /* World units a second the camera leaves the blast at. */
  leaves?: number
  /* Where the camera begins. */
  from?: number
  simPace?: (t: number) => number
  /* The player holds the sim. */
  held?: (t: number) => boolean
  scene?: DeathScene
}

function death(x: number, y: number, over: Partial<DeathEffect> = {}): DeathEffect {
  return { kind: 'death', x, y, born: BORN, duration: DEATH_S, shape: 'hole', seed: 1234567, mass: 25, bodyId: -1, fast: false, ...over }
}

function light(fb: Framebuffer): number {
  let sum = 0
  for (let i = 0; i < fb.pixels.length; i++) {
    const p = fb.pixels[i] * 3
    sum += Math.min(255, 0.3 * (PALETTE_RGB[p] + 255 * fb.emissive[i * 3]) + 0.59 * (PALETTE_RGB[p + 1] + 255 * fb.emissive[i * 3 + 1]) + 0.11 * (PALETTE_RGB[p + 2] + 255 * fb.emissive[i * 3 + 2]))
  }
  return sum / fb.pixels.length
}

function play(effects: readonly Effect[], { zoom, seconds = PASS_S + 0.3, leaves = 0, from = 0, simPace = (t) => t, held = () => false, scene = BARE_SCENE }: Stage): Run {
  const fx = new Effects()
  const fb = new Framebuffer(W, H)
  const cam = new Camera()
  cam.setView(W, H)
  fx.update(BORN, BORN)
  for (const e of effects) {
    fx.add(e)
  }
  const seen: number[] = []
  for (let t = 0; t < seconds; t += FRAME_S) {
    cam.place(from + leaves * t, 0, typeof zoom === 'number' ? zoom : zoom(t))
    fb.clear(C.void)
    fx.update(BORN + t, BORN + simPace(t), held(t))
    fx.drawUnder(fb, cam, BORN + t, scene)
    fx.draw(fb, cam, BORN + t)
    seen.push(light(fb))
  }
  return { light: seen, fx }
}

function dotsIn(pixels: Framebuffer['pixels']): number {
  return pixels.filter((p) => p !== C.void).length
}

function worstStep(seen: readonly number[]): number {
  return Math.max(...seen.slice(1).map((v, i) => Math.abs(v - seen[i])))
}

function secondsLit(seen: readonly number[], share: number): number {
  const dark = seen[0]
  const top = Math.max(...seen) - dark
  return seen.filter((v) => v - dark > share * top).length * FRAME_S
}

/* A blast's light at its fullest, the sim then stopped: `look` gives the light over a dark view from a place, `seconds` of the sim's movement later. */
function stopped(period = 0): { still: number; lights: PassingLights; look: (x: number, seconds: number) => number } {
  const lights = new PassingLights()
  const fb = new Framebuffer(W, H)
  const cam = new Camera()
  cam.setView(W, H)
  cam.period = period
  const fire = { key: {}, x: 3, y: 1, size: 10, age: 0, seed: 9 }
  const look = (x: number, seconds: number, fires = lights.count === 0 && seconds === 0 ? [fire] : []): number => {
    cam.place(x, 0, SYSTEM)
    lights.step(seconds, fires, fb, cam)
    fb.clear(C.void)
    const dark = light(fb)
    lights.draw(fb, cam)
    return light(fb) - dark
  }
  look(0, 0)
  look(0, 1.3)
  return { still: look(0, 0), lights, look }
}

function blastAt(sx: number, sy: number, age: number, strength = 1): { sx: number; sy: number; age: number; strength: number } {
  return { sx, sy, age, strength }
}

function painted(blasts: Parameters<typeof drawBlastLight>[1], calm = false, base: number = C.void): Framebuffer {
  const fb = new Framebuffer(W, H)
  fb.clear(base)
  drawBlastLight(fb, blasts, { sx: W / 2, sy: H / 2, seed: 9 }, calm)
  return fb
}

/* The page makes the threads' tile in its first seconds, long before a star dies. */
beforeAll(() => {
  while (!stepDetailTile()) {}
})

test("a light that came before the threads were made stays without them, the next has them", () => {
  const { stdout } = spawnSync(process.execPath, [join(import.meta.dir, 'helpers/firstBlast.ts')], { encoding: 'utf8' })
  const { early, first, next } = JSON.parse(stdout)
  expect(early).toBe(true)
  expect(first).toBe(0)
  expect(next).toBeGreaterThan(1000)
  expect(firstTwoLights()).toEqual({ early: false, first: next, next })
})

describe('a star dies close by', () => {
  for (const [name, zoom] of [['inside a system', SYSTEM], ['in the close-up', CLOSE]] as const) {
    for (const [x, y] of [[0, 0], [4, -3]] as const) {
      test(`${name}, ${Math.hypot(x, y)} away, its light rises and falls softly and is seen`, () => {
        const seen = play([death(x, y)], { zoom }).light
        expect(worstStep(seen)).toBeLessThan(SOFT_STEP)
        expect(Math.max(...seen) - seen[0]).toBeGreaterThan(5)
        expect(secondsLit(seen, 0.1)).toBeGreaterThan(1.5)
        expect(seen[seen.length - 1]).toBeCloseTo(seen[0], 0)
      })
    }
  }

  test('a followed star that leaves the blast in a few frames still sees its light pass', () => {
    const still = play([death(4, -3)], { zoom: SYSTEM }).light
    const fast = play([death(4, -3)], { zoom: SYSTEM, leaves: 80 }).light
    expect(worstStep(fast)).toBeLessThan(SOFT_STEP)
    expect(secondsLit(fast, 0.1)).toBeGreaterThan(1.5)
    expect(Math.max(...fast)).toBeGreaterThan(0.6 * Math.max(...still))
  })

  test('a star that flies into a blast already burning meets it softly', () => {
    const seen = play([death(24, 0)], { zoom: SYSTEM, leaves: 40 }).light
    expect(Math.max(...seen) - seen[0]).toBeGreaterThan(5)
    expect(worstStep(seen)).toBeLessThan(SOFT_STEP)
  })

  test('it stands still while the player holds the sim, from the first moment', () => {
    const stop = 1
    const seen = play([death(4, -3)], { zoom: SYSTEM, seconds: 3, simPace: (t) => Math.min(t, stop), held: (t) => t > stop }).light
    const later = seen.slice(Math.ceil(stop / FRAME_S) + 1)
    expect(later[0]).toBeGreaterThan(seen[0] + 3)
    expect(new Set(later).size).toBe(1)
  })

  test('at slow clocks, whose steps are seconds or hours apart, it passes as at any other', () => {
    const usual = play([death(4, -3)], { zoom: SYSTEM }).light
    for (const rate of [0.09, 0.0036, 3.6e-7]) {
      const slow = play([death(4, -3)], { zoom: SYSTEM, simPace: (t) => Math.floor(t * rate * 30) / 30 })
      expect(slow.light).toEqual(usual)
      expect(slow.fx.deaths.passing.count).toBe(0)
    }
  })

  test('the page tells it of the pause, and of nothing else', () => {
    const scene = new SceneRenderer(W, H, 7)
    const cam = new Camera()
    cam.setView(W, H)
    cam.place(0, 0, SYSTEM)
    const none = { count: 0, period: 0, x: [], y: [], mass: [], radius: [], kind: [], id: [] } as unknown as Parameters<typeof scene.draw>[0]
    const passes = (paused: boolean): number => {
      scene.effects.deaths.clear()
      scene.effects.add(death(0, 0))
      for (let t = 0; t < PASS_S + 0.3; t += 0.1) {
        scene.draw(none, cam, { epoch: 'cosmos', time: 1, realTime: BORN + t, simTime: 5, showDarkMatter: false, paused })
      }
      return scene.effects.deaths.passing.count
    }
    expect(passes(false)).toBe(0)
    expect(passes(true)).toBe(1)
  })

  test('at every zoom between the map and a system, however large it is on the screen, the view brightens softly', () => {
    const half = Math.hypot(W, H) / 2
    for (const share of [0.4, 0.7, 0.85, 1, 1.3]) {
      const seen = play([death(0, 0)], { zoom: (share * half) / cloudSize('hole', 1234567, 25), seconds: 1.5 }).light
      expect(worstStep(seen)).toBeLessThan(SOFT_STEP)
      expect(Math.max(...seen) - seen[0]).toBeGreaterThan(8)
    }
  })

  test('zooming in while it burns, the fire hands its light over with no dark between', () => {
    for (const from of [0.2, 0.5, 0.9]) {
      const seen = play([death(0, 0)], { zoom: (t) => Math.min(300, MAP * 1.05 ** Math.max(0, (t - from) / FRAME_S)) }).light
      const at = (t: number): number => seen[Math.round(t / FRAME_S)] - seen[0]
      const full = play([death(0, 0)], { zoom: 300 }).light
      expect(Math.min(...[0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.5, 1.8, 2].filter((t) => t > from).map(at))).toBeGreaterThan(4)
      expect(at(2)).toBeCloseTo(full[Math.round(2 / FRAME_S)] - full[0], 0)
    }
  })

  test('with Nebulae off no gas shines, and its soft light stays', () => {
    const drawn = (linger: number): Framebuffer => {
      const { fx } = play([death(0, 0)], { zoom: SYSTEM, seconds: 1.4, scene: { ...BARE_SCENE, linger } })
      const fb = new Framebuffer(W, H)
      const cam = new Camera()
      cam.setView(W, H)
      cam.place(0, 0, SYSTEM)
      fx.deaths.drawClouds(fb, cam, BORN + 1.4, { ...BARE_SCENE, linger })
      return fb
    }
    const off = drawn(0)
    expect(dotsIn(off.pixels)).toBe(0)
    expect(Math.max(...off.emissive)).toBeGreaterThan(0)
    expect(dotsIn(drawn(1).pixels)).toBeGreaterThan(100)
  })

  test('under reduced motion its light only rises and falls where it is', () => {
    const rows = (still: boolean): number => {
      setTwinkleStill(still)
      const { lights } = stopped()
      const fb = new Framebuffer(W, H)
      const cam = new Camera()
      cam.setView(W, H)
      cam.place(0, 0, SYSTEM)
      lights.draw(fb, cam)
      setTwinkleStill(false)
      const left = fb.pixels.filter((p, i) => p !== C.void && i % W < W / 4).length
      return left / dotsIn(fb.pixels)
    }
    expect(rows(true)).toBeGreaterThan(1.1 * rows(false))
  })

  test('a view that flies away while the sim stands leaves the light behind, and comes back to it', () => {
    const { still, lights, look } = stopped()
    const near = look(1, 0)
    expect(near).toBeGreaterThan(0.6 * still)
    expect(Math.abs(look(0.02, 0) - still)).toBeLessThan(0.3)
    expect(look(8, 0)).toBeLessThan(near)
    expect(look(20, 0)).toBe(0)
    expect(look(0, 0)).toBeCloseTo(still, 6)
    expect(lights.count).toBe(1)
  })

  test('the light left behind stays there when the sim goes on', () => {
    const { still, lights, look } = stopped()
    const beside = look(8, 0)
    expect(Math.abs(look(8, FRAME_S) - beside)).toBeLessThan(SOFT_STEP)
    expect(look(0, FRAME_S)).toBeLessThan(still)
    look(0, 0)
    look(20, 0)
    look(20, FRAME_S)
    expect(lights.count).toBe(0)
  })

  test('a view that stood out of its reach keeps the light at a nudge, and leaves it by flying on', () => {
    const lights = new PassingLights()
    const fb = new Framebuffer(W, H)
    const cam = new Camera()
    cam.setView(W, H)
    const fire = { key: {}, x: 0, y: 0, size: 10, age: 0, seed: 9 }
    const look = (x: number, zoom: number, seconds: number, fires: Fire[] = []): number => {
      cam.place(x, 0, zoom)
      lights.step(seconds, fires, fb, cam)
      fb.clear(C.void)
      const dark = light(fb)
      lights.draw(fb, cam)
      return light(fb) - dark
    }
    look(0, MAP, 0, [fire])
    look(20, MAP, 0.1, [fire])
    for (let k = 0; k < 12; k++) {
      look(2, SYSTEM, 0.1, [fire])
    }
    const still = look(2, SYSTEM, 0)
    expect(still).toBeGreaterThan(5)
    expect(Math.abs(look(1.99, SYSTEM, 0) - still)).toBeLessThan(0.3)
    expect(look(40, SYSTEM, 0)).toBe(0)
    expect(look(2, SYSTEM, 0)).toBeCloseTo(still, 6)
    look(1.99, SYSTEM, 0)
    expect(Math.abs(look(1.99, SYSTEM, FRAME_S) - still)).toBeLessThan(SOFT_STEP)
  })

  test('in a world that wraps, a step over its edge is a short one', () => {
    const { still, look } = stopped(200)
    expect(Math.abs(look(200.02, 0) - still)).toBeLessThan(0.3)
  })

  test('on the map the fire itself is seen, and no light on the sky', () => {
    const run = play([death(0, 0)], { zoom: MAP, seconds: 0.4 })
    const fb = new Framebuffer(W, H)
    const cam = new Camera()
    cam.setView(W, H)
    cam.place(0, 0, MAP)
    run.fx.deaths.passing.draw(fb, cam)
    expect(light(fb)).toBe(light(new Framebuffer(W, H)))
    expect(play([death(0, 0)], { zoom: MAP, seconds: FLASH_S + 0.1 }).fx.deaths.passing.count).toBe(0)
    expect(Math.max(...run.light) - run.light[0]).toBeGreaterThan(5)
  })

  test('one far away, or long over, lights nothing', () => {
    expect(play([death(60, 0)], { zoom: SYSTEM, seconds: 0.5 }).fx.deaths.passing.count).toBe(0)
    expect(play([death(0, 0, { simAge: 40 })], { zoom: SYSTEM, seconds: 0.5 }).fx.deaths.passing.count).toBe(0)
    expect(play([death(0, 0, { shape: 'ring' })], { zoom: SYSTEM, seconds: 0.5 }).fx.deaths.passing.count).toBe(0)
    expect(play([death(0, 0)], { zoom: SYSTEM }).fx.deaths.passing.count).toBe(0)
  })

  test('a view that leaves the system leaves the light', () => {
    const { fx } = play([death(0, 0)], { zoom: SYSTEM, seconds: FLASH_S })
    const fb = new Framebuffer(W, H)
    const cam = new Camera()
    cam.setView(W, H)
    cam.place(0, 0, MAP)
    fx.deaths.passing.draw(fb, cam)
    expect(light(fb)).toBe(light(new Framebuffer(W, H)))
    fx.deaths.clear()
    expect(fx.deaths.passing.count).toBe(0)
  })
})

describe('the light', () => {
  test('lies on the empty sky only', () => {
    expect([...painted([blastAt(W / 2, H / 2, 1.3)]).pixels].some((p) => p !== C.void)).toBe(true)
    expect([...painted([blastAt(W / 2, H / 2, 1.3)], false, C.navy).pixels].every((p) => p === C.navy)).toBe(true)
  })

  test('of many blasts is no brighter than that of one', () => {
    const thrown = (fb: Framebuffer): number => fb.emissive.reduce((sum, v) => sum + v, 0)
    const one = thrown(painted([blastAt(100, 80, 1.3)]))
    expect(one).toBeGreaterThan(0)
    expect(thrown(painted([1, 2, 3, 4, 5].map((k) => blastAt(100 + k, 80, 1.3))))).toBeLessThan(1.05 * one)
  })

  test('of several blasts shines on one gas, which does not jump as another comes or the first goes', () => {
    const lights = new PassingLights()
    const fb = new Framebuffer(W, H)
    const cam = new Camera()
    cam.setView(W, H)
    cam.place(0, 0, SYSTEM)
    const fireAt = (x: number): Fire => ({ key: {}, x, y: 1, size: 10, age: 0, seed: 9 + x })
    const comes = 1.5
    lights.step(0, [fireAt(3)], fb, cam)
    let was = new Uint8Array(0)
    let mostNew = 0
    const seen: number[] = []
    for (let t = FRAME_S; t < comes + PASS_S; t += FRAME_S) {
      lights.step(FRAME_S, Math.abs(t - comes) < FRAME_S / 2 ? [fireAt(-4)] : [], fb, cam)
      fb.clear(C.void)
      lights.draw(fb, cam)
      seen.push(light(fb))
      mostNew = Math.max(mostNew, fb.pixels.filter((p, i) => was.length > 0 && p !== was[i]).length)
      was = Uint8Array.from(fb.pixels)
    }
    expect(mostNew).toBeGreaterThan(0)
    expect(mostNew).toBeLessThan(0.02 * W * H)
    expect(worstStep(seen)).toBeLessThan(SOFT_STEP)
  })

  test('grows softly on a view that is suddenly nearer', () => {
    const lights = new PassingLights()
    const fb = new Framebuffer(W, H)
    const cam = new Camera()
    cam.setView(W, H)
    const fire = { key: {}, x: 0, y: 0, size: 10, age: 0, seed: 9 }
    const seenFrom = (x: number, seconds: number): number => {
      cam.place(x, 0, SYSTEM)
      lights.step(seconds, [fire], fb, cam)
      fb.clear(C.void)
      lights.draw(fb, cam)
      return light(fb)
    }
    const dark = light(new Framebuffer(W, H))
    seenFrom(15, 0)
    const far = seenFrom(15, 1)
    const first = seenFrom(0, FRAME_S)
    expect(far - dark).toBeLessThan(3)
    expect(first - far).toBeLessThan(SOFT_STEP)
    expect(seenFrom(0, 0.4) - dark).toBeGreaterThan(5)
  })

  test('of a fire met late comes up softly, at the age of the fire, on the gas of its star', () => {
    const met = (seed: number): { lights: PassingLights; look: (seconds: number) => Framebuffer } => {
      const lights = new PassingLights()
      const cam = new Camera()
      cam.setView(W, H)
      cam.place(0, 0, SYSTEM)
      const key = {}
      let age = 1.2
      const look = (seconds: number): Framebuffer => {
        const fb = new Framebuffer(W, H)
        age += seconds
        lights.step(seconds, age < FLASH_S ? [{ key, x: 1, y: 0, size: 10, age, seed }] : [], fb, cam)
        lights.draw(fb, cam)
        return fb
      }
      return { lights, look }
    }
    const one = met(9)
    expect(light(one.look(0)) - light(new Framebuffer(W, H))).toBeLessThan(SOFT_STEP)
    const shone = one.look(FRAME_S)
    for (let k = 0; k < 7; k++) {
      one.look(FRAME_S)
    }
    const other = met(10)
    other.look(0)
    expect(dotsIn(one.look(0).pixels)).toBeGreaterThan(dotsIn(shone.pixels))
    for (let k = 0; k < 8; k++) {
      other.look(FRAME_S)
    }
    expect([...other.look(0).pixels]).not.toEqual([...one.look(0).pixels])
    one.look(PASS_S - 1.2)
    expect(one.lights.count).toBe(0)
  })

  test('goes with its fire while the map shows it, so a view that pans and then zooms in finds it there', () => {
    const lights = new PassingLights()
    const fb = new Framebuffer(W, H)
    const cam = new Camera()
    cam.setView(W, H)
    const fire = { key: {}, x: 0, y: 0, size: 10, age: 0, seed: 9 }
    const brightest = (zoom: number, x: number): number => {
      cam.place(x, 0, zoom)
      lights.step(0.5, [fire], fb, cam)
      fb.clear(C.void)
      lights.draw(fb, cam)
      const row = Array.from({ length: W }, (_, i) => fb.emissive[(148 * W + i) * 3])
      return row.indexOf(Math.max(...row))
    }
    brightest(MAP, 0)
    brightest(MAP, 3)
    expect(Math.abs(brightest(SYSTEM, 3) - (W / 2 - 3 * SYSTEM))).toBeLessThan(10)
  })

  test('crosses the view, and only rises and falls under reduced motion', () => {
    const near = (fb: Framebuffer): number => fb.pixels.filter((p, i) => p !== C.void && i % W < W / 4).length
    const share = (age: number, calm: boolean): number => {
      const fb = painted([blastAt(-400, H / 2, age)], calm)
      return near(fb) / Math.max(1, fb.pixels.filter((p) => p !== C.void).length)
    }
    expect(share(0.9, false)).toBeGreaterThan(2 * share(2.6, false))
    expect(share(0.9, true)).toBeCloseTo(share(2.6, true), 1)
  })
})

describe('other lights from close by', () => {
  const at = { x: 0.2, y: 0.1, born: BORN }

  function pictureOf(e: Effect, zoom: number, t: number, x = 0): Framebuffer {
    const fb = new Framebuffer(W, H)
    const cam = new Camera()
    cam.setView(W, H)
    cam.place(x, 0, zoom)
    const fx = new Effects()
    fx.add(e)
    fx.update(BORN + t, BORN + t)
    fx.draw(fb, cam, BORN + t)
    return fb
  }

  function dots(fb: Framebuffer): number {
    return dotsIn(fb.pixels)
  }

  test('a star born or two that meet make no hard disc over a system', () => {
    const flash: Effect = { kind: 'flash', ...at, duration: 1, radius: 16, color: C.starPale }
    expect(dots(pictureOf(flash, 2, 0.05))).toBeGreaterThan(1000)
    expect(dots(pictureOf(flash, SYSTEM, 0.05))).toBe(0)
    const seen = play([flash], { zoom: SYSTEM, seconds: 1.1 }).light
    expect(worstStep(seen)).toBeLessThan(0.3)
    const thrown = (t: number): number => pictureOf(flash, SYSTEM, t).emissive.reduce((sum, v) => sum + v, 0)
    expect(thrown(0.35)).toBeGreaterThan(0)
    expect(thrown(FRAME_S)).toBeLessThan(0.1 * thrown(0.35))
  })

  test("a nova's shell passes a view far beside it as a soft arc, and one it swept over long ago holds none of it", () => {
    const half = Math.hypot(W, H) / 2
    /* These seeds have their bright stretches on this side: a shell is patchy. */
    const nova = (seed: number): Effect => ({ kind: 'nova', x: 0, y: 0, born: BORN, duration: 20, shellWorld: 3, seed })
    for (const seed of [8, 9, 10]) {
      const mostSeen = Math.max(...Array.from({ length: 40 }, (_, k) => dots(pictureOf(nova(seed), 600, k / 2, (2.7 * half) / 600))))
      expect(mostSeen).toBeGreaterThan(60)
      expect(mostSeen).toBeLessThan(0.02 * W * H)
      expect(worstStep(play([nova(seed)], { zoom: 600, seconds: 8, from: (2.7 * half) / 600 }).light)).toBeLessThan(0.2)
    }
    expect(dots(pictureOf(nova(8), 1000, 14))).toBe(0)
  })

  test('a shock wave takes its whole time to cross the view', () => {
    const wave: Effect = { kind: 'shockwave', x: 0, y: 0, born: BORN, duration: 1.6, maxRadius: 60, color: C.ember }
    expect(dots(pictureOf(wave, SYSTEM, 0.4))).toBeGreaterThan(0)
  })

  test('with Nebulae off a cloud wider than the view comes up softly, one seen whole at once', () => {
    const cloud: Effect = { kind: 'nebula', x: 0, y: 0, born: BORN, duration: 7, radius: 20, ramp: 'magenta', seed: 77 }
    expect(dots(pictureOf(cloud, SYSTEM, 0.05))).toBeLessThan(0.1 * dots(pictureOf(cloud, SYSTEM, 1.2)))
    expect(dots(pictureOf(cloud, MAP, 0.05))).toBeGreaterThan(0.8 * dots(pictureOf(cloud, MAP, 1.2)))
  })

  test('zooming in on a new cloud with Nebulae off dims it without a step', () => {
    const cloud: Effect = { kind: 'nebula', x: 0, y: 0, born: BORN, duration: 7, radius: 20, ramp: 'magenta', seed: 77 }
    const wide = Math.hypot(W, H) / 40
    const seen = Array.from({ length: 61 }, (_, k) => light(pictureOf(cloud, wide * (0.7 + k * 0.015), 0.3)))
    expect(worstStep(seen)).toBeLessThan(0.15 * (Math.max(...seen) - Math.min(...seen)))
  })
})
