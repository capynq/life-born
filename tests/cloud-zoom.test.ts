import { describe, expect, test } from 'bun:test'
import { Camera, MAX_PX_PER_WORLD_CSS } from '../src/render/camera'
import { ART_SCALE } from '../src/config'
import { BEACON, DEATH_INTRO_S, DEATH_S, DEATH_SHAPES, FINE_FROM_PX, FLASH_S, LARGE_CAP } from '../src/render/death.constants'
import { stepDetailTile } from '../src/render/deathDetail'
import { TILE } from '../src/render/deathDetail.constants'
import { TIDY_S } from '../src/render/deathPaint.constants'
import { covers, stepRegion } from '../src/render/deathRegion'
import type { SheetWindow } from '../src/render/deathCells'
import { flashLook } from '../src/render/deathFlash'
import { DeathPaintings } from '../src/render/deathPaintings'
import { poseOf, type DeathShape } from '../src/render/deathShape'
import { DeathSheet } from '../src/render/deathSheet'
import { BARE_SCENE, DeathStore, worldRadius, type DeathEffect, type DeathScene } from '../src/render/deathStore'
import { Effects } from '../src/render/effects'
import { Framebuffer } from '../src/render/framebuffer'
import { ReadyPaintings } from './helpers/readyPaintings'

const W = 480
const H = 300
const NEAR = MAX_PX_PER_WORLD_CSS / ART_SCALE

const paintings = new ReadyPaintings()
stepDetailTile(TILE)
for (const shape of DEATH_SHAPES) {
  paintings.fineOf(shape, poseOf(5).painting)
  paintings.pump(Infinity)
}

/* The large copies, of which only the last few are kept. */
function warm(shape: DeathEffect['shape']): void {
  while (paintings.largeOf(shape, poseOf(5).painting) === null) {
    paintings.pump(Infinity)
  }
}

function camera(zoom: number, x = 0, y = 0): Camera {
  const cam = new Camera()
  cam.setView(W, H)
  cam.place(x, y, zoom)
  return cam
}

function cloudAt(shape: DeathEffect['shape'], age: number): Effects {
  const fx = new Effects(new DeathStore(paintings))
  fx.update(100, 100)
  fx.add({ kind: 'death', x: 0, y: 0, born: 100 - age, duration: DEATH_S, shape, seed: 5, mass: 16, bodyId: -1, fast: false, simAge: age })
  return fx
}

function drawn(fx: Effects, cam: Camera, scene: DeathScene = BARE_SCENE): Framebuffer {
  fx.update(100, 100)
  const fb = new Framebuffer(W, H)
  fx.drawUnder(fb, cam, 100, scene)
  return fb
}

/* Where in world units the wall of the drawn gas ends to one side of the star, read off the pixels of a view centred on the rim there: the furthest place where at least half as many pixels are lit as where most are. */
function rimOf(fx: Effects, zoom: number, rim: number, side: number): number {
  const [cos, sin] = [Math.cos(side), Math.sin(side)]
  const fb = drawn(fx, camera(zoom, rim * cos, rim * sin))
  const bins = 200
  const lit = new Float64Array(bins)
  const all = new Float64Array(bins)
  fb.pixels.forEach((v, i) => {
    const x = ((i % W) - W / 2) / zoom + rim * cos
    const y = (Math.floor(i / W) - H / 2) / zoom + rim * sin
    const bin = Math.floor((Math.hypot(x, y) / rim) * 100)
    if (x * cos + y * sin > 0 && Math.abs(y * cos - x * sin) < rim * 0.12 && bin >= 40 && bin < bins) {
      all[bin]++
      lit[bin] += v === 0 ? 0 : 1
    }
  })
  const near = Math.max(2, Math.ceil(50 / (zoom * rim)))
  const share = Array.from(lit, (_, k) => {
    const from = Math.max(0, k - near)
    const seen = all.subarray(from, k + near + 1).reduce((sum, n) => sum + n, 0)
    return seen === 0 ? 0 : lit.subarray(from, k + near + 1).reduce((sum, n) => sum + n, 0) / seen
  })
  const most = Math.max(...share)
  return (rim * (share.reduce((last, v, k) => (v >= most / 2 ? k : last), 0) + 0.5)) / 100
}

/* The side on which a painting ends in its thickest wall: elsewhere it may be broken or fray into rays, whose ends thin out by the zoom. */
function wallSide(shape: DeathShape): number {
  const pose = poseOf(5)
  const { size, texels } = paintings.of(shape, pose.painting)?.[0] ?? { size: 0, texels: [] }
  let best = 0
  let most = 0
  for (let k = 0; k < 72; k++) {
    const angle = (k * Math.PI) / 36
    let edge = 0
    for (let r = size / 2; r > size / 6 && edge === 0; r--) {
      const at = (d: number): number => texels[Math.round(size / 2 + (r - d) * Math.sin(angle)) * size + Math.round(size / 2 + (r - d) * Math.cos(angle))] & 255
      edge = at(0) > 40 ? at(1) + at(2) + at(3) + at(4) : 0
    }
    if (edge > most) {
      most = edge
      best = angle
    }
  }
  const [u, v] = [Math.cos(best), Math.sin(best)]
  return Math.atan2(pose.sin * u + pose.cos * v, pose.mirror * (pose.cos * u - pose.sin * v))
}

describe('a cloud has one size in space', () => {
  test('its rim is drawn at the same place in space in all seven kinds, from the galaxy map until systems open, lively and settled', () => {
    for (const shape of DEATH_SHAPES) {
      warm(shape)
      const side = wallSide(shape)
      for (const age of [1.2, 3, 60]) {
        const fx = cloudAt(shape, age)
        drawn(fx, camera(1))
        const at = worldRadius(fx.deaths.list[0])
        const base = rimOf(fx, 6, at, side)
        expect(base, `${shape} ${age}`).toBeGreaterThan(at * 0.5)
        for (const zoom of [1.5, 3, 9, 14, 22, ...(age < DEATH_S ? [28] : [])]) {
          if (at * zoom >= 8) {
            expect(Math.abs(rimOf(fx, zoom, at, side) - base) * zoom, `${shape} ${age} ${zoom}`).toBeLessThan(Math.max(1.5, 0.065 * at * zoom))
          }
        }
      }
    }
  })

  test('the pixels follow: the same gas is found at the same place in space at every zoom at which the whole cloud is in view', () => {
    for (const shape of DEATH_SHAPES) {
      for (const age of [3, 60]) {
        const reach = (zoom: number): number => {
          const fb = drawn(cloudAt(shape, age), camera(zoom))
          const far: number[] = []
          fb.pixels.forEach((v, i) => {
            if (v !== 0) {
              far.push(Math.hypot((i % W) - W / 2, Math.floor(i / W) - H / 2))
            }
          })
          far.sort((a, b) => a - b)
          return far[Math.floor(far.length * 0.97)]
        }
        const base = reach(4) / 4
        for (const zoom of [2.5, 6, 9]) {
          expect(Math.abs(reach(zoom) - base * zoom), `${shape} ${age} ${zoom}`).toBeLessThan(Math.max(2, base * zoom * 0.07))
        }
      }
    }
  })

  test('its rim stands where space puts it when the view is far inside', () => {
    for (const shape of ['neutron', 'ia', 'ring'] as const) {
      const fx = cloudAt(shape, 60)
      drawn(fx, camera(1))
      const rim = worldRadius(fx.deaths.list[0])
      for (const zoom of [30, 60, 120]) {
        const past = drawn(fx, camera(zoom, rim * 1.35 + W / 2 / zoom, 0))
        expect(past.pixels.every((v) => v === 0)).toBe(true)
      }
      const on = drawn(fx, camera(14, rim * 0.8, 0))
      expect(on.pixels.some((v) => v !== 0)).toBe(true)
    }
  })

  test('the fire, its rays and its light double with the zoom too', () => {
    for (const age of [0.1, 0.3, 0.6, 1.1]) {
      const a = flashLook(age, 20, 30, BEACON.to[1], 1e9, 1)
      const b = flashLook(age, 20, 60, BEACON.to[1] * 2, 1e9, 1)
      expect(b.radius).toBeCloseTo(a.radius * 2, 9)
      expect(b.rays).toBeCloseTo(a.rays * 2, 9)
      expect(b.glowRadius).toBeCloseTo(a.glowRadius * 2, 9)
    }
  })

  test('from afar its light is a beacon while it is young, its fire keeps its size, and all of it is out before the gas settles', () => {
    for (const fullPx of [8, 14, 26]) {
      for (const age of [0.25, 0.6, 0.9]) {
        const far = flashLook(age, 20, fullPx / 2, fullPx, 283, 1)
        expect(far.rays, `${fullPx} ${age}`).toBeGreaterThan(10)
        expect(far.glowRadius).toBeGreaterThan(15)
        expect(far.radius).toBeLessThan(fullPx / 2)
      }
      const last = flashLook(FLASH_S - 1 / 60, 20, fullPx / 2, fullPx, 283, 1)
      expect(last.rays).toBeLessThan(1)
      expect(last.glow).toBeLessThan(0.05)
    }
    expect(FLASH_S).toBeLessThan(DEATH_INTRO_S)
    expect(flashLook(0.5, 20, 0.25, 0.5, 283, 1).rays).toBeLessThan(1)
  })

  test('nothing slides: a pan inside a cloud moves the whole picture by as many pixels', () => {
    for (const shape of ['neutron', 'ring', 'eye'] as const) {
      warm(shape)
      for (const zoom of [12, 25, 35]) {
        const fx = cloudAt(shape, 60)
        const at = 6 / zoom
        const here = drawn(fx, camera(zoom, 5, 3))
        const moved = drawn(fx, camera(zoom, 5 + at, 3 + at))
        let differ = 0
        let lit = 0
        for (let y = 8; y < H - 8; y++) {
          for (let x = 8; x < W - 8; x++) {
            const v = moved.pixels[y * W + x]
            lit += v === 0 ? 0 : 1
            differ += v === here.pixels[(y + 6) * W + x + 6] ? 0 : 1
          }
        }
        expect(lit, `${shape} ${zoom}`).toBeGreaterThan(0)
        expect(differ, `${shape} ${zoom}`).toBe(0)
      }
    }
  })
})

describe('the inside of a cloud', () => {
  test('is made for the view alone, however large the cloud is', () => {
    for (const zoom of [20, 100, NEAR]) {
      const fx = cloudAt('neutron', 60)
      drawn(fx, camera(zoom))
      expect(fx.deaths.list[0].sheet.size).toBeLessThanOrEqual((W + 8) * (H + 8))
    }
    const sheet = new DeathSheet()
    const painting = paintings.of('ia', 0)
    if (painting === null) {
      throw new Error('not painted')
    }
    sheet.fit(painting, null, poseOf(3), FINE_FROM_PX * 300, 1, { x0: -100, y0: -100, x1: 99, y1: 99, clearing: { share: 0, from: 0, to: 1, mist: 0 }, worn: 0.1, body: 1 })
    expect(sheet.size).toBeLessThanOrEqual(204 * 204)
  })

  test('is clear round the dead star at the zoom of its planets', () => {
    for (const shape of DEATH_SHAPES) {
      const fb = drawn(cloudAt(shape, 60), camera(110))
      let lit = 0
      for (let y = H / 2 - 100; y < H / 2 + 100; y++) {
        for (let x = W / 2 - 100; x < W / 2 + 100; x++) {
          lit += fb.pixels[y * W + x] === 0 ? 0 : 1
        }
      }
      expect(lit / 40000, shape).toBeLessThan(0.02)
    }
  })

  test('leaves the systems that stand in it clear: at their zoom there is nothing of it, at no cost, and going out it comes back softly', () => {
    for (const shape of DEATH_SHAPES) {
      const share = (fb: Framebuffer): number => fb.pixels.reduce((n, v) => n + (v === 0 ? 0 : 1), 0) / (W * H)
      const map = cloudAt(shape, 60)
      drawn(map, camera(1))
      const rim = worldRadius(map.deaths.list[0])
      expect(Math.max(...[0.3, 0.6, 0.8].map((out) => share(drawn(map, camera(14, rim * out, 0)))), 0), shape).toBeGreaterThan(0.04)
      for (const out of [0.3, 0.6, 0.8]) {
        for (const age of [2, 5, 60]) {
          const fx = cloudAt(shape, age)
          for (const zoom of [54, 125, NEAR]) {
            const fb = drawn(fx, camera(zoom, rim * out, 0))
            expect(share(fb), `${shape} ${age} ${zoom}`).toBeLessThan(0.005)
            expect(fb.emissive.every((v) => v === 0)).toBe(true)
          }
          expect(fx.deaths.list[0].sheet.bakes, `${shape} ${age}`).toBe(0)
        }
        const lit: number[] = []
        for (let zoom = 60; zoom > 8; zoom /= 1.02) {
          lit.push(share(drawn(map, camera(zoom, rim * out, 0))))
        }
        expect(Math.max(...lit.slice(1).map((v, k) => Math.abs(v - lit[k]))), `${shape} ${out}`).toBeLessThan(0.03)
      }
    }
  }, 30000)

  test('comes and goes softly as the view flies in', () => {
    for (const shape of DEATH_SHAPES) {
      const fx = cloudAt(shape, 60)
      const lit: number[] = []
      for (let zoom = 2; zoom < NEAR; zoom *= 1.02) {
        lit.push(drawn(fx, camera(zoom)).pixels.reduce((n, v) => n + (v === 0 ? 0 : 1), 0) / (W * H))
      }
      const worst = lit.reduce((most, v, k) => (k === 0 ? 0 : Math.max(most, Math.abs(v - lit[k - 1]))), 0)
      expect(worst, shape).toBeLessThan(0.03)
      expect(lit[lit.length - 1], shape).toBeLessThan(0.01)
    }
  }, 30000)
})

describe('clouds side by side', () => {
  const others = new ReadyPaintings()

  function crowd(shapes: readonly DeathShape[], spread: number): Effects {
    const fx = new Effects(new DeathStore(others))
    fx.update(100, 100)
    shapes.forEach((shape, k) => fx.add({ kind: 'death', x: ((k % 4) - 1.5) * spread, y: (Math.floor(k / 4) - 0.5) * spread, born: 40, duration: DEATH_S, shape, seed: 2 + k, mass: 16, bodyId: -1, fast: false, simAge: 60 }))
    return fx
  }

  test('seven different ones stand still at every size, and all their copies get made', () => {
    for (const radiusPx of [40, 70, 110, 200, 300]) {
      const fx = crowd(DEATH_SHAPES, 14)
      drawn(fx, camera(1))
      const cam = camera(radiusPx / worldRadius(fx.deaths.list[0]))
      for (let k = 0; k < 40; k++) {
        drawn(fx, cam)
        others.pump(Infinity)
      }
      expect(others.sizes.waiting, `${radiusPx}`).toBe(0)
      const bakes = fx.deaths.list.map((s) => s.sheet.bakes)
      const still = Array.from(drawn(fx, cam).pixels)
      for (let k = 0; k < 20; k++) {
        expect(Array.from(drawn(fx, cam).pixels)).toEqual(still)
      }
      expect(fx.deaths.list.map((s) => s.sheet.bakes)).toEqual(bakes)
    }
  })

  test('more clouds than there is room for copies: some go without, none take turns', () => {
    const copies = new DeathPaintings()
    const asked = Array.from({ length: LARGE_CAP + 3 }, (_, k) => [DEATH_SHAPES[k % 7], Math.floor(k / 7)] as const)
    const frame = (): boolean[] => {
      const got = asked.map(([shape, painting]) => copies.largeOf(shape, painting) !== null)
      copies.pump(Infinity)
      return got
    }
    for (let k = 0; k < 60; k++) {
      frame()
    }
    const settled = frame()
    expect(settled.filter(Boolean).length).toBe(LARGE_CAP)
    for (let k = 0; k < 60; k++) {
      expect(frame()).toEqual(settled)
    }
    const next = [DEATH_SHAPES[6], 4] as const
    for (let k = 0; k < 6; k++) {
      copies.largeOf(...next)
      copies.pump(Infinity)
    }
    expect(copies.largeOf(...next)).not.toBeNull()
  })
})

/* The same pixels and the same light, of which it returns the most; the light is a sum, whose last bits hang on the order it was added in. */
function sameLook(a: Framebuffer, b: Framebuffer): number {
  expect(Array.from(a.pixels)).toEqual(Array.from(b.pixels))
  const most = b.emissive.reduce((max, v) => Math.max(max, v), 0)
  expect(a.emissive.reduce((max, v, i) => Math.max(max, Math.abs(v - b.emissive[i])), 0)).toBeLessThanOrEqual(most * 1e-4)
  return most
}

describe('a sheet that filled the view', () => {
  test('is made once for a slow pan and grows by strips, with the pixels of a fresh one', () => {
    for (const [shape, zoom] of [['neutron', 25], ['ring', 45]] as const) {
      warm(shape)
      const fx = cloudAt(shape, 60)
      drawn(fx, camera(zoom, 3, 2))
      const [s] = fx.deaths.list
      const first = s.sheet.bakes
      let light = 0
      for (let k = 1; k <= 200; k++) {
        const cam = camera(zoom, 3 - (3 * k) / zoom, 2 - (2 * k) / zoom)
        const panned = drawn(fx, cam)
        if (k % 25 === 0) {
          light = Math.max(light, sameLook(panned, drawn(cloudAt(shape, 60), cam)))
        }
      }
      expect(light, shape).toBeGreaterThan(0)
      expect(s.sheet.bakes - first).toBeLessThan(45)
      expect(s.sheet.room).toBeLessThan(700000)
    }
  })

  test('a small cloud at or past the edge of the view is not made again and again, and out of sight it keeps no room', () => {
    warm('neutron')
    for (const [out, room] of [[0.9, true], [3, false]] as const) {
      const fx = cloudAt('neutron', 60)
      drawn(fx, camera(3))
      const [s] = fx.deaths.list
      const cam = camera(3, W / 2 / 3 + worldRadius(s) * out, 0)
      const bakes = s.sheet.bakes
      for (let time = 100; time < 100 + 3 * TIDY_S; time += 0.1) {
        fx.update(time, 100)
        fx.drawUnder(new Framebuffer(W, H), cam, time, BARE_SCENE)
      }
      expect(s.sheet.bakes).toBe(bakes)
      expect(s.sheet.room > 0).toBe(room)
    }
  })

  test('never makes more than the view at a step, and jumps leave the pixels of a fresh one', () => {
    const whole = { x0: -800, y0: -800, x1: 799, y1: 799 }
    const size = (w: SheetWindow): number => (w.x1 - w.x0 + 1) * (w.y1 - w.y0 + 1)
    let held: SheetWindow | null = null
    warm('ring')
    const fx = cloudAt('ring', 60)
    for (let k = 0; k < 120; k++) {
      const x = 4 * Math.round(70 * Math.sin(k * k))
      const y = 4 * Math.round(50 * Math.cos(k * 1.7))
      const view = { x0: x - 240, y0: y - 152, x1: x + 239, y1: y + 151 }
      if (!covers(held, view)) {
        const step = stepRegion(held, view, whole)
        expect(step.strips.reduce((sum, w) => sum + size(w), 0)).toBeLessThanOrEqual(size(view))
        expect(size(step.region)).toBe(step.strips.reduce((sum, w) => sum + size(w), step.keep === null ? 0 : size(step.keep)))
        held = step.region
      }
      expect(covers(held, view)).toBe(true)
      if (k % 10 === 0) {
        const cam = camera(45, x / 45, y / 45)
        sameLook(drawn(fx, cam), drawn(cloudAt('ring', 60), cam))
      }
    }
  })

  test('gives its room back once the cloud is small again or out of sight, and not for a short look away', () => {
    warm('neutron')
    const fx = cloudAt('neutron', 60)
    const [s] = fx.deaths.list
    let time = 100
    const watch = (cam: Camera, seconds: number): void => {
      for (const until = time + seconds; time < until; time += 0.1) {
        fx.update(time, 100)
        fx.drawUnder(new Framebuffer(W, H), cam, time, BARE_SCENE)
      }
    }
    watch(camera(25), 10)
    const full = s.sheet.room
    expect(full).toBeGreaterThan(30000)
    const bakes = s.sheet.bakes
    watch(camera(25, 1000, 0), 1)
    watch(camera(25), 1)
    expect(s.sheet.bakes).toBe(bakes)
    watch(camera(1.5), 2 * TIDY_S + 1)
    expect(s.sheet.room).toBeLessThan(full / 8)
    watch(camera(25), 1)
    watch(camera(25, 1000, 0), 2 * TIDY_S + 1)
    expect(s.sheet.room).toBe(0)
  })
})
