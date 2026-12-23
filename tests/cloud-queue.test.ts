import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { DEATH_S, DEATH_SHAPES, FINE_CAP, PAINTING_CAP, PAINTINGS_PER_SHAPE, SHELL_IN, YOUNG_ROOM } from '../src/render/death.constants'
import { DeathPaintings } from '../src/render/deathPaintings'
import { poseOf, type DeathShape } from '../src/render/deathShape'
import { BARE_SCENE, DeathStore } from '../src/render/deathStore'
import { Effects } from '../src/render/effects'
import { Framebuffer } from '../src/render/framebuffer'
import { COME_S } from '../src/render/linger.constants'
import { ReadyPaintings } from './helpers/readyPaintings'

const W = 240
const H = 160
const FPS = 60
/* What a row of a painting takes on this test's own clock: some fifteen frames for a painting, twice what it takes in the game. */
const ROW_MS = 0.08
const real = performance.now
let clock = 0

beforeEach(() => {
  performance.now = () => (clock += ROW_MS)
})
afterEach(() => {
  performance.now = real
})

/* Every painting there is, one each. */
const ALL = Array.from({ length: DEATH_SHAPES.length * PAINTINGS_PER_SHAPE }, (_, k) => [DEATH_SHAPES[k % DEATH_SHAPES.length], Math.floor(k / DEATH_SHAPES.length)] as const)

const seedOf = (painting: number, from = 1): number => {
  let seed = from
  while (poseOf(seed).painting !== painting) {
    seed++
  }
  return seed
}

function camera(zoom: number): Camera {
  const cam = new Camera()
  cam.setView(W, H)
  cam.place(0, 0, zoom)
  return cam
}

const settled = (fx: Effects, shape: DeathShape, seed: number, x = 0, age = 20): void => fx.add({ kind: 'death', x, y: 0, born: -age, duration: DEATH_S, shape, seed, mass: 16, bodyId: -1, fast: false, simAge: age })
const dies = (fx: Effects, seed: number, born: number, x = 0): void => fx.add({ kind: 'death', x, y: 0, born, duration: DEATH_S, shape: 'neutron', seed, mass: 40, bodyId: -1, fast: false })

/* One frame of the page: the paintings get their share of it, as in the game. */
function frame(fx: Effects, cam: Camera, time: number): Framebuffer {
  fx.update(time, time)
  const fb = new Framebuffer(W, H)
  fx.drawUnder(fb, cam, time, BARE_SCENE)
  return fb
}

const litOf = (fb: Framebuffer): number => fb.pixels.reduce((n, v) => n + (v === 0 ? 0 : 1), 0)

describe('what is made first', () => {
  const framesTo = (paintings: DeathPaintings, others: () => void): number => {
    for (let n = 1; ; n++) {
      others()
      if (paintings.of('neutron', 3, true) !== null) {
        return n
      }
      paintings.pump()
    }
  }

  test('the shell of a star that has just died, however many clouds wait', () => {
    const alone = framesTo(new DeathPaintings(), () => {})
    const busy = new DeathPaintings()
    const crowd = ALL.filter(([shape]) => shape !== 'neutron').slice(0, PAINTING_CAP)
    const ask = (): void => crowd.forEach(([shape, painting]) => busy.of(shape, painting))
    ask()
    for (let k = 0; k < 5; k++) {
      busy.pump()
      ask()
    }
    expect(alone).toBeGreaterThan(8)
    expect(framesTo(busy, ask)).toBe(alone)
    expect(busy.sizes.waiting).toBeGreaterThan(PAINTING_CAP - 3)
  })

  test('then the clouds in view, then those that have left it, then the copies', () => {
    const paintings = new DeathPaintings()
    paintings.fineOf('ring', 0)
    paintings.of('eye', 0)
    for (let k = 0; k < 3; k++) {
      paintings.pump(0)
    }
    const made: string[] = []
    for (let k = 0; made.length < 3; k++) {
      if (!made.includes('seen') && paintings.of('ring', 0) !== null) {
        made.push('seen')
      }
      paintings.pump()
      if (!made.includes('copy') && paintings.sizes.fine === 1) {
        made.push('copy')
      }
      if (!made.includes('left') && paintings.sizes.paintings === 2) {
        made.push('left')
      }
    }
    expect(made).toEqual(['seen', 'left', 'copy'])
  })

  test('a star that dies while every place is taken by a cloud in view still gets its own, and the room goes back', () => {
    const paintings = new DeathPaintings()
    const crowd = ALL.filter(([shape]) => shape !== 'neutron').slice(0, PAINTING_CAP)
    const ask = (): void => crowd.forEach(([shape, painting]) => paintings.of(shape, painting))
    for (let k = 0; k < PAINTING_CAP + 2; k++) {
      ask()
      paintings.pump(Infinity)
    }
    ask()
    expect(paintings.of('neutron', 0)).toBeNull()
    expect(paintings.sizes).toMatchObject({ paintings: PAINTING_CAP, waiting: 0 })
    for (let k = 0; k < YOUNG_ROOM + 3; k++) {
      ask()
      paintings.of('neutron', k, true)
      paintings.pump(Infinity)
    }
    expect(paintings.sizes.paintings).toBeLessThanOrEqual(PAINTING_CAP + YOUNG_ROOM)
    expect(crowd.every(([shape, painting]) => paintings.of(shape, painting) !== null)).toBe(true)
    expect(paintings.of('neutron', YOUNG_ROOM + 2, true)).not.toBeNull()
    for (let k = 0; k < 3; k++) {
      paintings.pump(Infinity)
    }
    paintings.of('neutron', 15)
    expect(paintings.sizes.paintings).toBeLessThan(PAINTING_CAP)
  })

  test('fine copies stay few, and those there are do not take turns', () => {
    const paintings = new DeathPaintings()
    const asked = ALL.slice(0, FINE_CAP + 4)
    const got = (): boolean[] => {
      const there = asked.map(([shape, painting]) => paintings.fineOf(shape, painting) !== null)
      paintings.pump(Infinity)
      return there
    }
    for (let k = 0; k < FINE_CAP * 3; k++) {
      got()
      expect(paintings.sizes.fine).toBeLessThanOrEqual(FINE_CAP)
    }
    expect(paintings.sizes.fine).toBe(FINE_CAP)
    const first = got()
    for (let k = 0; k < 10; k++) {
      expect(got()).toEqual(first)
    }
  })
})

describe('clouds on the page, their paintings made as they are asked for', () => {
  test('a settled cloud whose painting comes late fades in, and ends as it would have been', () => {
    for (const shape of DEATH_SHAPES) {
      const fx = new Effects(new DeathStore())
      const cam = camera(4)
      const seed = 11
      settled(fx, shape, seed)
      const lit: number[] = []
      let waited = 0
      let time = 0
      for (; lit.length < (COME_S + 0.5) * FPS; time += 1 / FPS) {
        const n = litOf(frame(fx, cam, time))
        if (n === 0 && lit.length === 0) {
          waited++
        } else {
          lit.push(n)
        }
      }
      const ready = new Effects(new DeathStore(new ReadyPaintings()))
      settled(ready, shape, seed)
      const there = frame(ready, cam, time)
      const last = frame(fx, cam, time)
      const whole = litOf(last)
      expect(waited, shape).toBeGreaterThan(8)
      expect(waited, shape).toBeLessThan(40)
      expect(lit[0], shape).toBeLessThan(whole * 0.1)
      expect(Math.max(...lit.slice(1).map((n, k) => n - lit[k])), shape).toBeLessThan(whole * 0.09)
      expect(Math.min(...lit.slice(1).map((n, k) => n - lit[k])), shape).toBeGreaterThan(-whole * 0.02)
      expect(Array.from(last.pixels), shape).toEqual(Array.from(there.pixels))
    }
  })

  test('the shell of a star that dies among forty waiting clouds is there on time', () => {
    const shellAt = (crowd: number): number => {
      const fx = new Effects(new DeathStore())
      const cam = camera(3)
      ALL.slice(0, crowd).forEach(([shape, painting], k) => settled(fx, shape, seedOf(painting, 100 + k * 50), k % 2 === 0 ? 30 : -30, 10 + k * 0.1))
      let time = 0
      for (let k = 0; k < 10; k++, time += 1 / FPS) {
        frame(fx, cam, time)
      }
      const born = time
      dies(fx, 5, born)
      const [dying] = fx.deaths.list.slice(-1)
      for (; dying.sheet.bakes === 0 && time < born + DEATH_S; time += 1 / FPS) {
        frame(fx, cam, time)
      }
      return time - born
    }
    const alone = shellAt(0)
    expect(alone).toBeLessThan(SHELL_IN[1])
    expect(shellAt(40)).toBeLessThan(alone + 2 / FPS)
  })
})
