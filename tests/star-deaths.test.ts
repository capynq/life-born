import { describe, expect, test } from 'bun:test'
import type { SimEvent } from '../src/engine/events'
import { Camera } from '../src/render/camera'
import { BAKE_BUDGET_MS, DEATH_INTRO_S, DEATH_S, DEATH_SHAPES } from '../src/render/death.constants'
import { cloudsOfBodies } from '../src/render/deathCensus'
import { coloursOf } from '../src/render/deathColours'
import { homeOf } from '../src/render/deathHomes'
import { DeathPaintings } from '../src/render/deathPaintings'
import { deathLift, deathSeed, poseOf, shapeOfEnd, type DeathShape } from '../src/render/deathShape'
import { DeathSheet, wornAt } from '../src/render/deathSheet'
import { BARE_SCENE, DeathStore, type DeathEffect, type DeathScene } from '../src/render/deathStore'
import { Effects, effectsFor } from '../src/render/effects'
import { Framebuffer } from '../src/render/framebuffer'
import { PALETTE_RGB } from '../src/render/palette'
import { cloudSize, grownShare } from '../src/render/cloudSize'
import { BLAST, GROWN_S, SIZE } from '../src/render/cloudSize.constants'
import { stepDetailTile } from '../src/render/deathDetail'
import { TILE } from '../src/render/deathDetail.constants'
import { chooseStanding, lifeOf } from '../src/render/linger'
import { GALAXY_CAP, LIFE, LIFE_MAX_S, STORE_CAP, TOTAL_CAP } from '../src/render/linger.constants'
import type { Galaxy } from '../src/galaxies/tracker'
import type { BodyView } from '../src/render/view'
import { Kind } from '../src/sim/bodies'
import { ReadyPaintings } from './helpers/readyPaintings'

const W = 240
const H = 160
const FPS = 60

/* The lively seconds alone: a cloud that does not linger. */
const BRIEF = { ...BARE_SCENE, linger: 0 }

const shared = new ReadyPaintings()
stepDetailTile(TILE)

function death(shape: DeathShape, at: Partial<DeathEffect> = {}): DeathEffect {
  return { kind: 'death', x: 0, y: 0, born: 0, duration: DEATH_S, shape, seed: 5, mass: 16, bodyId: -1, fast: false, ...at }
}

function effects(): Effects {
  return new Effects(new DeathStore(shared))
}

function camera(zoom: number): Camera {
  const cam = new Camera()
  cam.setView(W, H)
  cam.zoom = zoom
  return cam
}

function drawn(fx: Effects, cam: Camera, time: number): Framebuffer {
  const fb = new Framebuffer(W, H)
  fx.update(time)
  fx.drawUnder(fb, cam, time, BRIEF)
  fx.draw(fb, cam, time)
  return fb
}

/* Mean light of the frame, 0 to 1, pixels and glow together. */
function light(fb: Framebuffer): number {
  let sum = 0
  for (let i = 0; i < fb.pixels.length; i++) {
    const p = fb.pixels[i] * 3
    const glow = (fb.emissive[i * 3] + fb.emissive[i * 3 + 1] + fb.emissive[i * 3 + 2]) / 3
    sum += fb.pixels[i] === 0 ? Math.min(1, glow) : Math.min(1, (PALETTE_RGB[p] + PALETTE_RGB[p + 1] + PALETTE_RGB[p + 2]) / 765 + glow)
  }
  return sum / fb.pixels.length
}

function extent(fb: Framebuffer): number {
  let max = 0
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (fb.pixels[y * W + x] !== 0) {
        max = Math.max(max, Math.hypot(x - W / 2, y - H / 2))
      }
    }
  }
  return max
}

function lightCurve(fx: Effects, cam: Camera, from: number, to: number): number[] {
  const out: number[] = []
  for (let k = Math.round(from * FPS); k <= to * FPS; k++) {
    out.push(light(drawn(fx, cam, k / FPS)))
  }
  return out
}

function worstStep(curve: readonly number[]): number {
  return curve.reduce((worst, v, k) => (k === 0 ? 0 : Math.max(worst, Math.abs(v - curve[k - 1]))), 0)
}

function starDied(id: number, mass: number, end: 'whiteDwarf' | 'neutronStar' | 'blackHole', time: number): SimEvent {
  return { type: 'starDied', time, id: id + 1000, x: 3, y: 4, mass, end, remnantId: id, ejectaMass: 1, supernova: end !== 'whiteDwarf' }
}

describe('the shape comes from the star', () => {
  test('the same star draws the same pixels, another star others', () => {
    const at = (seed: number): number[] => {
      const fx = effects()
      fx.add(death('neutron', { seed }))
      return Array.from(drawn(fx, camera(5), 2).pixels)
    }
    expect(at(deathSeed(7))).toEqual(at(deathSeed(7)))
    expect(at(deathSeed(7))).not.toEqual(at(deathSeed(8)))
  })

  test('what is left decides the shell, and small stars take all four nebulae', () => {
    expect(shapeOfEnd('neutronStar', 1)).toBe('neutron')
    expect(shapeOfEnd('blackHole', 1)).toBe('hole')
    const seen = new Set(Array.from({ length: 60 }, (_, id) => shapeOfEnd('whiteDwarf', deathSeed(id))))
    expect([...seen].sort()).toEqual(['eye', 'hourglass', 'lobes', 'ring'])
  })

  test('a painting does not depend on the order or the slices it was made in', () => {
    const slow = new DeathPaintings()
    expect(slow.of('eye', 2)).toBeNull()
    for (let k = 0; k < 100000 && slow.of('eye', 2) === null; k++) {
      slow.pump(0)
    }
    expect(slow.of('eye', 2)).toEqual(shared.of('eye', 2))
  })

  test('a reloaded universe reads the same shape, turn, size and colours from the remnant as the event gave', () => {
    for (const [end, kind, mass] of [['whiteDwarf', Kind.WhiteDwarf, 5.3], ['neutronStar', Kind.NeutronStar, 41.7], ['blackHole', Kind.BlackHole, 65.1]] as const) {
      const [told] = effectsFor(starDied(77, mass, end, 12.5), 100) as DeathEffect[]
      const frame: BodyView = { count: 1, kind: Uint8Array.of(kind), id: Uint32Array.of(77), x: Float64Array.of(9), y: Float64Array.of(9), age: Float32Array.of(2.5), progenitor: Float32Array.of(mass), radius: Float32Array.of(1) }
      const [read] = cloudsOfBodies(frame, new Set(), 500)
      expect({ shape: read.shape, seed: read.seed, mass: read.mass, bodyId: read.bodyId }).toEqual({ shape: told.shape, seed: told.seed, mass: Math.fround(told.mass), bodyId: told.bodyId })
      expect(poseOf(read.seed)).toEqual(poseOf(told.seed))
      expect(cloudSize(read.shape, read.seed, read.mass)).toBe(cloudSize(told.shape, told.seed, told.mass))
      expect(coloursOf(read.shape, read.seed, read.mass)).toBe(coloursOf(told.shape, told.seed, told.mass))
      expect(500 - read.born).toBeCloseTo(2.5, 5)
    }
  })

  test('a reload never plays the explosion again, and an old or unknown remnant, a collapsed neutron star and a live star have no cloud', () => {
    const frame: BodyView = { count: 5, kind: Uint8Array.of(Kind.NeutronStar, Kind.NeutronStar, Kind.BlackHole, Kind.BlackHole, Kind.Star), id: Uint32Array.of(1, 2, 3, 4, 5), x: new Float64Array(5), y: new Float64Array(5), radius: new Float32Array(5), age: Float32Array.of(0.1, 400, 1, 1, 1), progenitor: Float32Array.of(36, 36, 0, 50, 16) }
    const found = cloudsOfBodies(frame, new Set(), 10)
    expect(found.map((d) => d.bodyId)).toEqual([1])
    expect(10 - found[0].born).toBeCloseTo(DEATH_INTRO_S, 5)
  })
})

describe('the size follows the data', () => {
  test('a cloud grows from its star to its whole size, always slower, and rests there', () => {
    for (const shape of DEATH_SHAPES) {
      expect(grownShare(shape, 0)).toBe(0)
      let step = Infinity
      for (let k = 1; k <= 14; k++) {
        const next = grownShare(shape, k / 2) - grownShare(shape, (k - 1) / 2)
        expect(next).toBeGreaterThan(0)
        expect(next).toBeLessThan(step)
        step = next
      }
      expect(grownShare(shape, GROWN_S)).toBe(1)
      expect(grownShare(shape, 500)).toBe(1)
      expect(step).toBeLessThan(0.01)
    }
  })

  test('its size in space comes from its star alone', () => {
    for (const shape of DEATH_SHAPES) {
      const sizes = Array.from({ length: 300 }, (_, id) => cloudSize(shape, deathSeed(id), 20 + (id % 40)))
      expect(new Set(sizes).size).toBe(300)
      expect(Math.min(...sizes)).toBeGreaterThan(SIZE.from * BLAST.light)
      expect(Math.max(...sizes)).toBeLessThan((SIZE.from + SIZE.span) * SIZE.large * BLAST.heavy)
    }
    expect(cloudSize('hole', 7, 60)).toBeGreaterThan(cloudSize('neutron', 7, 12) * 1.2)
  })

  test('the cloud stays round the body it left', () => {
    const fx = effects()
    fx.add(death('ring', { bodyId: 9 }))
    const cam = camera(4)
    const view = { count: 2, kind: Uint8Array.of(1, 1), id: Uint32Array.of(4, 9), x: Float64Array.of(0, 12), y: Float64Array.of(0, 0), radius: Float32Array.of(1, 1) }
    fx.update(2)
    const fb = new Framebuffer(W, H)
    fx.drawUnder(fb, cam, 2, { ...BRIEF, view })
    const xs = Array.from(fb.pixels, (v, i) => (v === 0 ? -1 : i % W)).filter((x) => x >= 0)
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(W / 2 + 48, -1)
  })

  test('standing still, a cloud does not change from frame to frame', () => {
    const fb = (cx: number): Framebuffer => {
      const out = new Framebuffer(W, H)
      const painting = shared.of('hole', 1)
      if (painting === null) {
        throw new Error('not painted')
      }
      const sheet = new DeathSheet()
      sheet.fit(painting, null, poseOf(3), 30)
      sheet.lay(out, cx, 80, { tone: 1, body: 1, worn: wornAt(1), cool: 0, glow: 1, under: 0, colours: coloursOf('hole', 3, 80) })
      return out
    }
    const here = fb(100)
    const moved = fb(103)
    for (let y = 40; y < 120; y++) {
      expect(Array.from(moved.pixels.subarray(y * W + 60, y * W + 150))).toEqual(Array.from(here.pixels.subarray(y * W + 57, y * W + 147)))
    }
  })
})

describe('the light never jumps', () => {
  test('one death comes and goes softly', () => {
    for (const shape of DEATH_SHAPES) {
      const fx = effects()
      fx.add(death(shape))
      const curve = lightCurve(fx, camera(3), 0, DEATH_S + 0.1)
      const peak = Math.max(...curve)
      expect(peak).toBeGreaterThan(0)
      expect(curve[0]).toBeLessThan(peak * 0.1)
      expect(curve[curve.length - 1]).toBe(0)
      expect(worstStep(curve)).toBeLessThan(peak * 0.25)
    }
  })

  test('a shell that sweeps over the whole view thins out instead of lighting it', () => {
    for (const zoom of [20, 30, 45, 110]) {
      const fx = effects()
      fx.add(death('neutron'))
      const curve = lightCurve(fx, camera(zoom), 0, DEATH_S)
      expect(Math.max(...curve)).toBeLessThan(0.35)
      expect(worstStep(curve)).toBeLessThan(0.05)
    }
  })

  test('ten deaths in one frame do not flash the screen', () => {
    const at = (n: number): number[] => {
      const fx = effects()
      for (let k = 0; k < n; k++) {
        fx.add(death('neutron', { seed: k, x: ((k % 5) - 2) * 14, y: (Math.floor(k / 5) - 0.5) * 24 }))
      }
      return lightCurve(fx, camera(3), 0, 1.6)
    }
    const one = at(1)
    const ten = at(10)
    expect(Math.max(...ten)).toBeLessThan(Math.max(...one) * 7)
    expect(worstStep(ten)).toBeLessThan(Math.max(...ten) * 0.25)
  })

  test('deaths at once share their light: ten give off no more than four', () => {
    const glowOf = (n: number): number => {
      const fx = effects()
      for (let k = 0; k < n; k++) {
        fx.add(death('neutron', { x: ((k % 5) - 2) * 14, y: (Math.floor(k / 5) - 0.5) * 24 }))
      }
      const fb = new Framebuffer(W, H)
      fx.update(0.3)
      fx.deaths.drawClouds(new Framebuffer(4, 4), camera(3), 0.3, BRIEF)
      fx.deaths.drawFlashes(fb, camera(3))
      return fb.emissive.reduce((sum, v) => sum + v, 0)
    }
    expect(glowOf(10)).toBeLessThan(glowOf(1) * 4.5)
  })

  test('a painting that comes late fades in', () => {
    expect(deathLift('neutron', 2, 0)).toBe(0)
    expect(deathLift('neutron', 2, 0.2)).toBeGreaterThan(0)
    expect(deathLift('neutron', 2.6, 0.6)).toBeCloseTo(deathLift('neutron', 2.6), 9)
  })
})

describe('a stopped clock', () => {
  test('a painting that comes late also comes in while the sim stands', () => {
    let ready = false
    const paintings = new (class extends DeathPaintings {
      override of(shape: DeathShape, painting: number): ReturnType<DeathPaintings['of']> {
        return ready ? shared.of(shape, painting) : null
      }
    })()
    const fx = new Effects(new DeathStore(paintings))
    const cam = camera(6)
    fx.add(death('eye', { born: -3 }))
    const at = (time: number): number => {
      const fb = new Framebuffer(W, H)
      fx.update(time, 100)
      fx.drawUnder(fb, cam, time, BRIEF)
      return light(fb)
    }
    for (let k = 0; k < 10; k++) {
      expect(at(k / 5)).toBe(0)
    }
    ready = true
    at(2)
    expect(at(3)).toBeGreaterThan(0.005)
  })

  test('the explosion plays out while the sim stands, and its shell then holds', () => {
    const fx = effects()
    fx.update(0, 5)
    fx.add(death('neutron'))
    const cam = camera(4)
    const at = (time: number): number[] => {
      fx.update(time, 5)
      const fb = new Framebuffer(W, H)
      fx.drawUnder(fb, cam, time, BRIEF)
      fx.draw(fb, cam, time)
      return Array.from(fb.pixels)
    }
    const shell = at(DEATH_INTRO_S)
    expect(shell.some((v) => v !== 0)).toBe(true)
    expect(at(60)).toEqual(shell)
  })
})

const LONG = Array.from({ length: 200 }, (_, seed) => seed).find((seed) => lifeOf(seed) > 200) ?? 0

function neutronView(count: number, age: number, x = (i: number) => i * 40): BodyView {
  const each = Array.from({ length: count }, (_, i) => i)
  return {
    count,
    kind: Uint8Array.from(each, () => Kind.NeutronStar),
    id: Uint32Array.from(each, (i) => i + 1),
    x: Float64Array.from(each, x),
    y: new Float64Array(count),
    radius: new Float32Array(count).fill(1),
    age: new Float32Array(count).fill(age),
    progenitor: new Float32Array(count).fill(16),
  }
}

function galaxyOf(uid: number, members: readonly number[], fields: Partial<Galaxy> = {}): Galaxy {
  return { uid, members: new Set(members), cx: 0, cy: 0, radius: 100, anchorId: members[0], ...fields } as Galaxy
}

/* Runs the page at 30 frames a second from `from` to `to`, the sim at `speed` times the wall clock, and draws the last frame. */
function run(fx: Effects, cam: Camera, scene: DeathScene, from: number, to: number, speed = 1, step = 1 / FPS): Framebuffer {
  const passing = new Framebuffer(W, H)
  for (let t = from; t < to; t += step) {
    fx.update(t, t * speed)
    fx.deaths.drawClouds(passing, cam, t, scene)
  }
  fx.update(to, to * speed)
  const fb = new Framebuffer(W, H)
  fx.drawUnder(fb, cam, to, scene)
  return fb
}

describe('a cloud settles and stays', () => {
  test('a life is one and a half to four minutes, and a quarter of them are long', () => {
    const lives = Array.from({ length: 400 }, (_, k) => lifeOf(deathSeed(k)))
    expect(Math.min(...lives)).toBeGreaterThanOrEqual(LIFE.from)
    expect(Math.max(...lives)).toBeLessThanOrEqual(LIFE_MAX_S)
    const large = lives.filter((s) => s >= LIFE.largeFrom).length / lives.length
    expect(large).toBeGreaterThan(0.15)
    expect(large).toBeLessThan(0.35)
  })

  test('settled, it is a shape on the map and holds still', () => {
    for (const shape of DEATH_SHAPES) {
      const fx = effects()
      fx.add(death(shape, { seed: LONG }))
      const cam = camera(1)
      const early = run(fx, cam, BARE_SCENE, 0, 20)
      const later = run(fx, cam, BARE_SCENE, 20, 40)
      expect(extent(early)).toBeGreaterThan(7)
      expect(extent(early)).toBeLessThan(17)
      expect(Array.from(later.pixels)).toEqual(Array.from(early.pixels))
      expect(fx.deaths.list[0].sheet.bakes).toBeLessThan(DEATH_S * FPS * 0.75)
      const bakes = fx.deaths.list[0].sheet.bakes
      run(fx, cam, BARE_SCENE, 40, 60)
      expect(fx.deaths.list[0].sheet.bakes).toBe(bakes)
    }
  })

  test('it thins away with no visible step', () => {
    for (const shape of DEATH_SHAPES) {
      const fx = effects()
      fx.add(death(shape, { seed: LONG }))
      const cam = camera(3)
      const life = lifeOf(LONG)
      const curve: number[] = []
      let counted = -1
      let worst = 0
      for (let t = 0; t <= life + 1; t += 1 / FPS) {
        fx.update(t)
        if (t < DEATH_S) {
          fx.drawUnder(new Framebuffer(4, 4), cam, t, BARE_SCENE)
          continue
        }
        const fb = new Framebuffer(W, H)
        fx.drawUnder(fb, cam, t, BARE_SCENE)
        const count = fb.pixels.reduce((n, v) => n + (v === 0 ? 0 : 1), 0)
        worst = Math.max(worst, counted < 0 ? 0 : Math.abs(count - counted))
        counted = count
        curve.push(light(fb))
      }
      const peak = Math.max(...curve)
      expect(peak).toBeGreaterThan(0)
      expect(curve[curve.length - 1]).toBe(0)
      expect(worstStep(curve)).toBeLessThan(peak * 0.06)
      expect(worst).toBeLessThan(24)
    }
  }, 30000)

  test('however it goes, it goes to the last pixels: at the end of its life, zoomed away, over the cap, and coming in', () => {
    const life = lifeOf(LONG)
    const count = (fx: Effects, cam: Camera, t: number): number => {
      fx.update(t)
      const fb = new Framebuffer(W, H)
      fx.drawUnder(fb, cam, t, BARE_SCENE)
      return fb.pixels.reduce((n, v) => n + (v === 0 ? 0 : 1), 0)
    }
    const check = (what: string, curve: readonly number[], step: number): void => {
      const peak = Math.max(...curve)
      const last = curve.filter((v) => v > 0).pop() ?? 0
      expect(peak, what).toBeGreaterThan(60)
      expect(curve[curve.length - 1], what).toBe(0)
      expect(last, what).toBeLessThanOrEqual(Math.max(2, peak * 0.01))
      expect(worstStep(curve), what).toBeLessThan(peak * step + 1)
    }
    for (const shape of DEATH_SHAPES) {
      shared.fineOf(shape, poseOf(LONG).painting)
      shared.pump(Infinity)
      for (const radiusPx of [7, 12, 36, 170]) {
        const zoom = radiusPx / cloudSize(shape, LONG, 16)
        const what = `${shape} at ${radiusPx} px`
        const old = (presence: number): Effects => {
          const fx = effects()
          fx.update(20)
          fx.deaths.add(death(shape, { seed: LONG, simAge: 20 }), presence)
          return fx
        }
        const aged: number[] = []
        const ageing = old(1)
        for (let t = 20; t <= life + 1; t += t < life - 1 ? 0.5 : 1 / FPS) {
          aged.push(count(ageing, camera(zoom), t))
        }
        check(`${what}, life`, aged, 0.05)

        const zoomed = old(1)
        check(`${what}, zoom`, Array.from({ length: 420 }, (_, k) => count(zoomed, camera(zoom * Math.pow(0.985, k)), 20 + k / FPS)), 0.15)

        const over = old(1)
        for (let k = 0; k < TOTAL_CAP; k++) {
          over.deaths.add(death('ia', { seed: 1000 + k, x: 1e6, simAge: 1 }))
        }
        expect(over.deaths.list[0].chosen).toBe(false)
        check(`${what}, cap`, Array.from({ length: 330 }, (_, k) => count(over, camera(zoom), 20 + k / FPS)), 0.04)

        const coming = old(0)
        check(`${what}, coming`, Array.from({ length: 120 }, (_, k) => count(coming, camera(zoom), 20 + k / FPS)).reverse(), 0.08)
      }
    }
  }, 60000)

  test('clouds that come back together do not dim each other, nor does a lively crowd dim an old one', () => {
    const n = 30
    const each = Array.from({ length: n }, (_, k) => k)
    const view: BodyView = { count: n, kind: new Uint8Array(n).fill(Kind.NeutronStar), id: Uint32Array.from(each, (k) => k + 1), x: Float64Array.from(each, (k) => k * 40), y: new Float64Array(n), radius: new Float32Array(n).fill(1), age: Float32Array.from(each, (k) => DEATH_S + k), progenitor: new Float32Array(n).fill(16) }
    const back = effects()
    back.update(0, 60)
    back.drawUnder(new Framebuffer(W, H), camera(1), 0, { ...BARE_SCENE, view })
    expect(back.deaths.list.map((s) => s.shellGain)).toEqual(each.map(() => 1))
    expect(back.deaths.list.map((s) => s.age)).toEqual(each.map((k) => DEATH_S + k))

    const crowd = effects()
    for (const k of each.slice(0, 20)) {
      crowd.add(death('neutron', { seed: k }))
    }
    crowd.add(death('neutron', { seed: 99, simAge: 40 }))
    crowd.add(death('neutron', { seed: 98 }))
    expect(crowd.deaths.list[20].shellGain).toBe(1)
    expect(crowd.deaths.list[21].shellGain).toBeLessThan(1)
  })

  test('it only takes empty pixels, so stars, borders and civilisation colours stay on top', () => {
    const fx = effects()
    fx.add(death('neutron', { seed: LONG }))
    const cam = camera(3)
    run(fx, cam, BARE_SCENE, 0, 20)
    const fb = new Framebuffer(W, H)
    for (let i = 0; i < fb.pixels.length; i += 2) {
      fb.pixels[i] = 9
    }
    fx.drawUnder(fb, cam, 20, BARE_SCENE)
    expect(fb.pixels.every((v, i) => i % 2 === 1 || v === 9)).toBe(true)
    expect(fb.pixels.some((v, i) => i % 2 === 1 && v !== 0)).toBe(true)
  })

  test('where galaxies are painted forms it is gone, and so it is once lively with nebulae off', () => {
    for (const scene of [{ ...BARE_SCENE, stars: 0 }, { ...BARE_SCENE, linger: 0 }]) {
      const fx = effects()
      fx.add(death('ring', { seed: LONG }))
      expect(light(run(fx, camera(3), scene, 0, 10))).toBe(0)
    }
  })

  test('a stopped sim holds it for as long as it stands', () => {
    const fx = effects()
    const cam = camera(3)
    fx.update(0, 50)
    fx.add(death('lobes', { seed: LONG, born: -20, simAge: 150 }))
    const at = (t: number): number[] => {
      fx.update(t, 50)
      const fb = new Framebuffer(W, H)
      fx.drawUnder(fb, cam, t, BARE_SCENE)
      return Array.from(fb.pixels)
    }
    at(1)
    const held = at(5)
    expect(held.some((v) => v !== 0)).toBe(true)
    expect(at(900)).toEqual(held)
    expect(fx.deaths.list[0].lived).toBe(150)
  })

  test('at the fastest clocks it is still seen for seconds', () => {
    for (const speed of [16, 64]) {
      const fx = effects()
      const cam = camera(3)
      fx.update(0, 0)
      fx.add(death('ring', { seed: LONG }))
      let seen = 0
      for (let t = 0; t < 40; t += 1 / FPS) {
        /* A new sim frame comes every third page frame. */
        fx.update(t, (Math.floor(t * FPS / 3) * 3 * speed) / FPS)
        const fb = new Framebuffer(W, H)
        fx.drawUnder(fb, cam, t, BARE_SCENE)
        seen += light(fb) > 0 ? 1 / FPS : 0
      }
      expect(seen).toBeGreaterThan(8)
      expect(seen).toBeLessThan(speed === 64 ? 14 : 20)
    }
  })
})

describe('the clouds of a reloaded universe', () => {
  test('come back from the bodies the same: shape, size and dimness, however old', () => {
    for (const age of [30, 95, 150]) {
      const seed = deathSeed(LONG_ID)
      const lone = { ...neutronView(1, age, () => 0), id: Uint32Array.of(LONG_ID) }
      const lived = effects()
      const cam = camera(3)
      lived.add(death('neutron', { seed, bodyId: LONG_ID }))
      const young = { ...lone, age: Float32Array.of(0) }
      const before = run(lived, cam, { ...BARE_SCENE, view: young }, 0, age, 1, 0.25)
      const opened = effects()
      opened.update(1000, age)
      opened.drawUnder(new Framebuffer(W, H), cam, 1000, { ...BARE_SCENE, view: lone })
      const after = ((): Framebuffer => {
        for (let t = 1000; t < 1003; t += 1 / FPS) {
          opened.update(t, age)
          opened.drawUnder(new Framebuffer(4, 4), cam, t, { ...BARE_SCENE, view: lone })
        }
        const fb = new Framebuffer(W, H)
        opened.drawUnder(fb, cam, 1003, { ...BARE_SCENE, view: lone })
        return fb
      })()
      expect(before.pixels.some((v) => v !== 0)).toBe(true)
      const differ = after.pixels.reduce((n, v, i) => n + (v === before.pixels[i] ? 0 : 1), 0)
      expect(differ).toBeLessThanOrEqual(2)
    }
  })

  test('need no speed, so a universe that opens held has them on its first frame', () => {
    const fx = effects()
    fx.update(0, 500)
    fx.drawUnder(new Framebuffer(W, H), camera(3), 0, { ...BARE_SCENE, view: neutronView(4, 60) })
    expect(fx.deaths.count).toBe(4)
    expect(fx.deaths.list.every((s) => s.lived === 60)).toBe(true)
  })

  test('a star that dies before the first tick has one cloud, not two', () => {
    const fx = effects()
    for (const e of effectsFor(starDied(1, 16, 'neutronStar', 0), 0)) {
      fx.add(e)
    }
    fx.update(0, 0)
    fx.drawUnder(new Framebuffer(W, H), camera(3), 0, { ...BARE_SCENE, view: neutronView(1, 0.1) })
    expect(fx.deaths.count).toBe(1)
    expect(fx.deaths.list[0].age).toBeLessThan(DEATH_INTRO_S)
  })
})

const LONG_ID = Array.from({ length: 200 }, (_, id) => id + 1).find((id) => lifeOf(deathSeed(id)) > 200) ?? 1

describe('a cloud belongs to its galaxy', () => {
  test('one whose star left no body moves with the drawn centre of its galaxy, never with the centre the tracker guesses anew', () => {
    const fx = effects()
    const view = neutronView(1, 9999)
    fx.add(death('ia', { x: 12, y: 5 }))
    const cam = camera(3)
    let t = 0
    for (; t < 1; t += 1 / FPS) {
      fx.update(t)
      fx.drawUnder(new Framebuffer(4, 4), cam, t, { ...BARE_SCENE, view, galaxies: [galaxyOf(3, [1])], anchorOf: () => ({ x: 0, y: 0 }) })
    }
    expect(fx.deaths.list[0]).toMatchObject({ x: 12, y: 5, home: { uid: 3 } })
    for (let k = 0; k < 300; k++, t += 1 / FPS) {
      const jitter = Math.floor(k / 40) % 2 === 0 ? 45 : -45
      fx.update(t)
      fx.drawUnder(new Framebuffer(4, 4), cam, t, { ...BARE_SCENE, view, galaxies: [galaxyOf(3, [1], { cx: jitter, cy: -jitter })], anchorOf: () => ({ x: k * 0.1, y: 0 }) })
      expect(fx.deaths.list[0].x).toBeCloseTo(12 + k * 0.1, 6)
      expect(fx.deaths.list[0].y).toBeCloseTo(5, 6)
    }
  })

  test('one whose body is swallowed goes on with the galaxy, from where it was', () => {
    const fx = effects()
    const cam = camera(3)
    fx.add(death('neutron', { bodyId: 2 }))
    run(fx, cam, { ...BARE_SCENE, view: neutronView(2, 9999, (i) => i * 10), galaxies: [galaxyOf(1, [1, 2])] }, 0, 1)
    expect(fx.deaths.list[0].x).toBe(10)
    const alone = { ...BARE_SCENE, view: neutronView(1, 9999, () => 4) }
    run(fx, cam, { ...alone, galaxies: [galaxyOf(1, [1])], anchorOf: () => ({ x: 0, y: 0 }) }, 1, 3)
    expect(fx.deaths.list[0]).toMatchObject({ x: 10, bodyId: -1 })
    run(fx, cam, { ...alone, galaxies: [galaxyOf(1, [1])], anchorOf: () => ({ x: 20, y: 0 }) }, 3, 4)
    expect(fx.deaths.list[0].x).toBeCloseTo(30, 1)
  })

  test('a galaxy shows a few and the universe a bounded number, the oldest going first', () => {
    const each = Array.from({ length: 90 }, (_, i) => ({ id: i, lived: i / 100, home: i % 9, standing: false }))
    const crowd = each.map((c) => ({ ...c, home: 0 }))
    expect([...chooseStanding(crowd)].sort((a, b) => a - b)).toEqual(Array.from({ length: GALAXY_CAP }, (_, i) => i))
    const all = [...chooseStanding(each)]
    expect(all.length).toBe(TOTAL_CAP)
    expect(Math.max(...all)).toBe(TOTAL_CAP - 1)
  })

  test('a cloud that stands keeps its place against one hardly fresher', () => {
    const near = Array.from({ length: GALAXY_CAP + 1 }, (_, i) => ({ id: i, lived: 0.5 + i * 0.001, home: 0, standing: i === GALAXY_CAP }))
    expect(chooseStanding(near).has(GALAXY_CAP)).toBe(true)
  })

  test('the caps hold on the page, and a cloud pushed out thins over seconds instead of vanishing', () => {
    const fx = effects()
    const cam = camera(0.6)
    const view = neutronView(GALAXY_CAP + 1, 9999, (i) => (i - 4) * 30)
    const galaxies = [galaxyOf(1, Array.from(view.id ?? []), { radius: 1000 })]
    const scene = { ...BARE_SCENE, view, galaxies }
    for (let i = 0; i < GALAXY_CAP; i++) {
      fx.add(death('neutron', { seed: LONG, bodyId: i + 1, simAge: 10 + i * 20 }))
    }
    run(fx, cam, scene, 0, 10)
    expect(fx.deaths.shown).toBe(GALAXY_CAP)
    fx.add(death('ring', { seed: LONG, bodyId: GALAXY_CAP + 1, born: 10 }))
    run(fx, cam, scene, 10, 10.2)
    expect(fx.deaths.shown).toBe(GALAXY_CAP)
    const out = fx.deaths.list.find((s) => !s.chosen)
    expect(out?.bodyId).toBe(GALAXY_CAP)
    expect(out?.presence).toBeGreaterThan(0.9)
    run(fx, cam, scene, 10.2, 13)
    expect(out?.presence).toBeGreaterThan(0.3)
    run(fx, cam, scene, 13, 16)
    expect(out?.presence).toBe(0)
  })

  test('no galaxy sizes it: found late, swelling or none, and wherever the camera looks from', () => {
    const own = cloudSize('ring', LONG, 16)
    const view = neutronView(1, 9999)
    const fx = effects()
    const cam = camera(3)
    cam.period = 1000
    fx.add(death('ring', { seed: LONG, bodyId: 1 }))
    expect(fx.deaths.list[0].size).toBe(own)
    for (const [k, radius] of [0, 300, 60, 500].entries()) {
      cam.place(k * 400, 0, 3)
      run(fx, cam, { ...BARE_SCENE, view, galaxies: radius === 0 ? [] : [galaxyOf(3, [1], { radius })] }, k, k + 1)
      expect(fx.deaths.list[0].size).toBe(own)
    }
  })

  test('its galaxy is found from the other side of the box, before the cloud has been moved to the camera', () => {
    const period = 1000
    const near = galaxyOf(1, [5], { cx: 990, cy: -995, radius: 100 })
    const far = galaxyOf(2, [6], { cx: 300, cy: 300, radius: 100 })
    for (const [x, y] of [[-20, 5], [980, -995], [1980, 1005]]) {
      expect(homeOf([far, near], { x, y, bodyId: -1 }, period)?.uid).toBe(1)
    }
    expect(homeOf([far, near], { x: 600, y: 0, bodyId: -1 }, period)).toBeNull()
    const fx = effects()
    const cam = camera(1)
    cam.period = period
    cam.place(990, -995, 1)
    fx.add(death('ia', { x: -20, y: 5 }))
    fx.deaths.drawClouds(new Framebuffer(W, H), cam, 0, { ...BARE_SCENE, galaxies: [far, near] })
    expect(fx.deaths.list[0]).toMatchObject({ x: 980, y: -995, home: { uid: 1 } })
  })
})

describe('the store is bounded', () => {
  test('a painting takes its budget of a frame and no more, and copies wait behind it', () => {
    const real = performance.now
    const paintings = new DeathPaintings()
    let clock = 0
    try {
      performance.now = () => (clock += 0.02)
      paintings.fineOf('ring', 1)
      paintings.of('ring', 1)
      let n = 0
      for (; paintings.sizes.paintings === 0; n++) {
        const from = clock
        paintings.pump()
        expect(clock - from).toBeLessThan(BAKE_BUDGET_MS + 0.05)
      }
      expect(n).toBeGreaterThan(1)
      expect(paintings.sizes.fine).toBe(0)
    } finally {
      performance.now = real
    }
  })

  test('hundreds of deaths keep a bounded list', () => {
    const fx = effects()
    for (let k = 0; k < 400; k++) {
      fx.add(death('ring', { seed: k }))
    }
    expect(fx.deaths.count).toBe(STORE_CAP)
    expect(fx.deaths.shown).toBe(TOTAL_CAP)
  })
})
