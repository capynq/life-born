import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { CIV_HUES, fillInk, lineInk, routeInk, shadeInk } from '../src/render/civInk'
import { DEATH_S, DEATH_SHAPES, PAINTING_CAP, PAINTINGS_PER_SHAPE } from '../src/render/death.constants'
import { coloursOf } from '../src/render/deathColours'
import { GAS, MASSES, SHY, TRIO_ROOM, TRIOS } from '../src/render/deathColours.constants'
import { DeathPaintings, type PaintingLevel } from '../src/render/deathPaintings'
import { deathSeed, poseOf, type DeathShape } from '../src/render/deathShape'
import { BARE_SCENE, DeathStore } from '../src/render/deathStore'
import { Effects } from '../src/render/effects'
import { Framebuffer } from '../src/render/framebuffer'
import { C, PALETTE_RGB } from '../src/render/palette'
import { ReadyPaintings } from './helpers/readyPaintings'

const paintings = new ReadyPaintings()

function labOf(ink: number): [number, number, number] {
  const [r, g, b] = [0, 1, 2].map((k) => {
    const v = PALETTE_RGB[ink * 3 + k] / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505)
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b)
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

function apart(a: number, b: number): number {
  const p = labOf(a)
  const q = labOf(b)
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
}

/* How alike two paintings are, 0 to 1, in the most alike of 24 turns and their mirrors: all one star's pose could do to pass one off as the other. */
function likeness(a: PaintingLevel, b: PaintingLevel): number {
  const { size } = a
  const mid = size / 2 - 0.5
  const value = (l: PaintingLevel, x: number, y: number): number => {
    const i = Math.round(x + mid)
    const j = Math.round(y + mid)
    return i < 0 || j < 0 || i >= size || j >= size ? 0 : l.texels[j * size + i] & 255
  }
  let most = 0
  for (let turn = 0; turn < 24; turn++) {
    const cos = Math.cos((turn * Math.PI) / 12)
    const sin = Math.sin((turn * Math.PI) / 12)
    for (const mirror of [1, -1]) {
      let [n, sa, sb, aa, bb, ab] = [0, 0, 0, 0, 0, 0]
      for (let y = -mid; y <= mid; y++) {
        for (let x = -mid; x <= mid; x++) {
          const p = value(a, x, y)
          const q = value(b, mirror * (x * cos - y * sin), x * sin + y * cos)
          n++
          sa += p
          sb += q
          aa += p * p
          bb += q * q
          ab += p * q
        }
      }
      most = Math.max(most, (n * ab - sa * sb) / Math.sqrt((n * aa - sa * sa) * (n * bb - sb * sb)))
    }
  }
  return most
}

function drawnCloud(shape: DeathShape, seed: number, mass: number, zoom: number): Framebuffer {
  const fx = new Effects(new DeathStore(paintings))
  fx.update(100, 100)
  fx.add({ kind: 'death', x: 0, y: 0, born: 40, duration: DEATH_S, shape, seed, mass, bodyId: -1, fast: false, simAge: 60 })
  const cam = new Camera()
  cam.setView(240, 160)
  cam.place(0, 0, zoom)
  const fb = new Framebuffer(240, 160)
  fx.drawUnder(fb, cam, 100, BARE_SCENE)
  return fb
}

describe('no two clouds are copies', () => {
  test('the paintings of a kind differ in more than their turn', () => {
    for (const shape of DEATH_SHAPES) {
      const small = Array.from({ length: PAINTINGS_PER_SHAPE }, (_, k) => paintings.of(shape, k)?.[2] as PaintingLevel)
      const pairs = small.flatMap((a, i) => small.slice(i + 1).map((b) => likeness(a, b)))
      expect(Math.max(...pairs), shape).toBeLessThan(0.93)
    }
  }, 60000)

  test('two stars of a galaxy almost never share kind, painting and colours', () => {
    const seen = new Map<string, number>()
    const stars = 4000
    for (let id = 1; id <= stars; id++) {
      const seed = deathSeed(id)
      const key = `${poseOf(seed).painting},${coloursOf('ring', seed, 1 + (34 * (id % 97)) / 97).id}`
      seen.set(key, (seen.get(key) ?? 0) + 1)
    }
    const twins = [...seen.values()].reduce((sum, n) => sum + (n / stars) ** 2, 0)
    expect(twins).toBeLessThan(0.02)
  })
})

describe('the colours of a cloud', () => {
  test('are the star\'s own: the same from the event and after a reload, all of them met, and leaning with its mass', () => {
    for (const shape of DEATH_SHAPES) {
      const [least, most] = MASSES[shape]
      const middle = (mass: number): number => {
        let sum = 0
        for (let id = 0; id < 400; id++) {
          const own = coloursOf(shape, deathSeed(id), mass)
          expect(coloursOf(shape, deathSeed(id), Math.fround(mass))).toBe(own)
          sum += own.id % TRIO_ROOM
        }
        return sum / 400
      }
      expect(middle(most) - middle(least), shape).toBeGreaterThan(0.6)
      const met = new Set(Array.from({ length: 200 }, (_, id) => coloursOf(shape, deathSeed(id), (least + most) / 2).id))
      expect(met.size, shape).toBe(TRIOS[shape].length)
    }
  })

  test('a settled cloud is never near the ink of a people, and dimmer than the stars', () => {
    const worn = [fillInk, routeInk, lineInk, shadeInk]
    const off = (ink: number): number => Math.min(...Array.from({ length: CIV_HUES }, (_, k) => worn.map((of) => apart(ink, of(k)))).flat())
    for (const [name, ramp] of Object.entries(GAS)) {
      for (const ink of ramp.slice(0, 4)) {
        expect(off(ink), `${name} ${ink}`).toBeGreaterThan(SHY.some((shy) => shy === name) ? 10 : 16)
      }
    }
    expect(TRIOS.ia.flat().some((gas) => SHY.includes(gas))).toBe(false)
    for (const [wall, , third] of Object.values(TRIOS).flat()) {
      expect(SHY).not.toContain(wall)
      expect(SHY).not.toContain(third)
    }
    const star = labOf(C.starYellow)[0]
    for (const shape of DEATH_SHAPES) {
      for (let id = 0; id < 12; id++) {
        for (const zoom of [1.3, 3, 9]) {
          for (const ink of new Set(drawnCloud(shape, deathSeed(id), MASSES[shape][id % 2], zoom).pixels)) {
            expect(labOf(ink)[0], `${shape} ${id} ${zoom} ${ink}`).toBeLessThan(star)
          }
        }
      }
    }
  })
})

describe('paintings are made when a star needs them', () => {
  test('and no more are held than clouds can stand', () => {
    const some = new DeathPaintings()
    for (const shape of DEATH_SHAPES) {
      for (let k = 0; k < PAINTINGS_PER_SHAPE; k++) {
        some.of(shape, k)
      }
    }
    for (let k = 0; k < 200; k++) {
      some.pump(Infinity)
    }
    expect(some.sizes).toEqual({ paintings: PAINTING_CAP, fine: 0, large: 0, waiting: 0 })
    expect(some.of('eye', 15)).toBeNull()
    some.pump(Infinity)
    expect(some.of('eye', 15)).not.toBeNull()
    expect(some.sizes.paintings).toBe(PAINTING_CAP)
  })
})
