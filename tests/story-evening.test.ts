import { describe, expect, test } from 'bun:test'
import { Evening } from '../src/story/evening/evening'
import { SPIN_SHARE } from '../src/story/system/system.constants'
import { DAY, FADES, HOURS, NIGHT, RING } from '../src/story/evening/evening.constants'
import { paintEvening } from '../src/story/evening/paintEvening'
import { Screen } from '../src/story/base/screen'
import { NearScreen } from '../src/story/land/near/nearScreen'

const DUE = { runs: true, asleep: false }
const FIRST = { time: 0, runs: true, first: true }
const passes = (e: Evening, s: number, due = DUE): string[] => {
  const seen: string[] = [e.hour]
  for (let k = 0; k < s * 4; k++) {
    e.step(0.25, due)
    if (seen.at(-1) !== e.hour) {
      seen.push(e.hour)
    }
  }
  return seen
}

describe('the hours of a world', () => {
  test('he comes by day; dusk, night and dawn follow, and then a day that is far longer', () => {
    const e = new Evening()
    e.arrive(7, FIRST)
    expect([e.hour, e.dark, e.tint]).toEqual(['day', 0, DAY])
    expect(e.lasts).toBeGreaterThanOrEqual(HOURS.day[0])
    expect(passes(e, HOURS.day[1] + HOURS.dusk + HOURS.night + HOURS.dawn)).toEqual(['day', 'dusk', 'night', 'dawn', 'day'])
    expect([e.nights, e.lasts]).toEqual([1, HOURS.long])
  })

  test('the first day of each world is as long each time, and of two worlds not the same', () => {
    const lasts = (world: number): number => {
      const e = new Evening()
      e.arrive(world, FIRST)
      return e.lasts
    }
    expect(lasts(7)).toBe(lasts(7))
    expect(new Set([1, 2, 3, 4, 5].map(lasts)).size).toBe(5)
  })

  test('while nothing may come it stays day, but a night that has begun goes on to its morning', () => {
    const e = new Evening()
    e.arrive(7, FIRST)
    expect(passes(e, 900, { runs: false, asleep: false })).toEqual(['day'])
    passes(e, HOURS.day[1] + HOURS.dusk)
    expect(e.hour).toBe('night')
    expect(passes(e, HOURS.night + HOURS.dawn + 900, { runs: false, asleep: false })).toEqual(['night', 'dawn', 'day'])
  })

  test('a ground of the same world where no evening comes leaves the hour as it was', () => {
    const e = new Evening()
    e.arrive(7, FIRST)
    passes(e, HOURS.day[1] + HOURS.dusk)
    expect(e.hour).toBe('night')
    e.arrive(7, { time: 0, runs: false, first: false })
    expect(e.hour).toBe('day')
    e.arrive(7, { time: 0, runs: true, first: false })
    expect(e.hour).toBe('night')
  })

  test('he sleeps it away', () => {
    const e = new Evening()
    e.arrive(7, FIRST)
    passes(e, HOURS.day[1] + HOURS.dusk)
    e.step(0.1, { runs: true, asleep: true })
    expect([e.hour, e.dark, e.lasts]).toEqual(['day', 0, HOURS.long])
  })

  test('his first landing of all is by day; after it a world he comes to is at an hour of its own', () => {
    const at = (world: number, first: boolean, time = 0): string => {
      const e = new Evening()
      e.arrive(world, { time, runs: true, first })
      return e.hour
    }
    const worlds = Array.from({ length: 60 }, (_, k) => k + 1)
    expect(new Set(worlds.map((k) => at(k, true)))).toEqual(new Set(['day']))
    expect(new Set(worlds.map((k) => at(k, false)))).toEqual(new Set(['day', 'dusk', 'night', 'dawn']))
    expect(new Set(Array.from({ length: 30 }, (_, k) => at(3, false, k * 7)))).toContain('night')
  })

  test('short visits add up: the hours go on where he left them, and by the time he was away', () => {
    const e = new Evening()
    e.arrive(7, FIRST)
    const seen: string[] = []
    let time = 0
    for (let n = 0; n < 9; n++) {
      passes(e, 40)
      const was = { hour: e.hour, s: e.s, nights: e.nights }
      e.leave()
      e.arrive(7, { time, runs: true, first: false })
      expect(e).toMatchObject(was)
      e.leave()
      time += 5 * SPIN_SHARE
      e.arrive(7, { time, runs: true, first: false })
      seen.push(e.hour)
    }
    expect(seen).toContain('night')
    expect(e.nights).toBe(1)
    e.leave()
    e.arrive(7, { time: time + RING * SPIN_SHARE * 2, runs: true, first: false })
    expect(e.nights).toBe(3)
  })

  test('where no evening may come it is day when he lands, whatever the hour', () => {
    const e = new Evening()
    for (let world = 1; world < 30; world++) {
      e.arrive(world, { time: 0, runs: false, first: false })
      expect(e.hour).toBe('day')
    }
  })

  test('the light goes and comes without a jump', () => {
    const e = new Evening()
    e.arrive(7, FIRST)
    let was = e.tint
    let most = 0
    let darkest = 1
    for (let k = 0; k < 12_000; k++) {
      e.step(1 / 20, DUE)
      most = Math.max(most, ...e.tint.map((v, n) => Math.abs(v - was[n])))
      was = e.tint
      darkest = Math.min(darkest, was[2])
    }
    expect(most).toBeLessThan(0.01)
    expect(darkest).toBeCloseTo(NIGHT[2], 5)
  })
})

describe('the night in the picture', () => {
  const GREY = 0xff808080
  type Lamp = ReturnType<typeof lampAt>
  const lampAt = (x: number, y: number, r = 20, much = 1) => ({ x, y, r, much })
  const red = (p: Screen, x: number, y: number): number => p.px32[y * p.w * p.fine + x] & 255
  const grey = (w = 120, h = 80): Screen => {
    const p = new Screen()
    p.size(w, h, false)
    p.px32.fill(GREY)
    return p
  }

  test('by day nothing is done to it', () => {
    const p = grey()
    paintEvening(p, DAY, [lampAt(60, 40)])
    expect(p.px32.every((c) => c === GREY)).toBe(true)
  })

  test('each colour goes by its own share, to the last cell of each row', () => {
    for (const w of [120, 121, 122, 123]) {
      const p = grey(w)
      paintEvening(p, [0.5, 0.25, 0.75], [])
      expect(new Set(p.px32)).toEqual(new Set([(0xff000000 | (96 << 16) | (32 << 8) | 64) >>> 0]))
    }
  })

  test('a lamp keeps the dark off where it shines, less to its rim, and nowhere else', () => {
    const p = grey()
    paintEvening(p, NIGHT, [lampAt(60, 40)])
    const night = red(p, 5, 5)
    expect(red(p, 60, 40)).toBeGreaterThan(0x78)
    expect(red(p, 70, 40)).toBeLessThan(red(p, 60, 40))
    expect([red(p, 60 + 21, 40), red(p, 60 - 21, 40), red(p, 60, 40 + 15), red(p, 60, 40 - 15)]).toEqual([night, night, night, night])
  })

  test('two lamps together are never brighter than the day, and one past the picture\'s end does no harm', () => {
    const p = grey()
    paintEvening(p, NIGHT, [lampAt(60, 40), lampAt(62, 40), lampAt(-6, 40), lampAt(125, 2), lampAt(400, 40), lampAt(60, 84)])
    expect(p.px32.every((c) => (c & 255) <= 0x80 && (c >>> 24) === 255)).toBe(true)
    expect(red(p, 0, 40)).toBeGreaterThan(red(p, 30, 5))
  })

  test('many lamps, in whatever order, far apart or over one another: each cell has its share, and between them it is night', () => {
    const all = [lampAt(150, 40, 18, 0.7), lampAt(20, 38, 14), lampAt(60, 30, 30, 0.5), lampAt(95, 44, 12, 0.6), lampAt(75.4, 42.7, 25, 0.8), lampAt(196, 70, 30), lampAt(150.5, 41, 12, 0.4)]
    for (const [w, lamps] of [[200, all], [201, [...all].reverse()], [203, [...all.slice(3), ...all.slice(0, 3)]]] as [number, Lamp[]][]) {
      const p = grey(w, 90)
      p.px32.fill(0xffffffff)
      paintEvening(p, NIGHT, lamps)
      const night = Math.round(NIGHT[0] * 255)
      let [worst, spared] = [0, 0]
      for (let y = 0; y < 90; y++) {
        for (let x = 0; x < w; x++) {
          const much = Math.min(1, lamps.reduce((sum: number, k: Lamp) => sum + k.much * Math.max(0, 1 - Math.hypot(x - k.x, (y - k.y) / FADES.flat) / k.r) ** FADES.power, 0))
          const due = night + (255 - night) * much
          worst = Math.max(worst, Math.abs(red(p, x, y) - due))
          spared += much > 0.05 ? 1 : 0
        }
      }
      expect(spared).toBeGreaterThan(3000)
      expect(worst).toBeLessThan((3 * (255 - night)) / FADES.steps)
      expect([red(p, 120, 40), red(p, 38, 60), red(p, 4, 4)]).toEqual([night, night, night])
    }
  })

  test('a hundred lamps in one place leave it as bright as the day', () => {
    const p = grey()
    paintEvening(p, NIGHT, Array.from({ length: 100 }, () => lampAt(60, 40)))
    expect(red(p, 60, 40)).toBe(0x80)
  })

  test('from near a cell is lit as one, however many points it has, and as it is from afar', () => {
    const afar = grey(60, 40)
    paintEvening(afar, NIGHT, [lampAt(30, 20, 18)])
    for (const many of [2, 3]) {
      const p = new NearScreen()
      p.open(60, 40, many)
      p.px32.fill(GREY)
      paintEvening(p, NIGHT, [lampAt(30, 20, 18)])
      const { px32, w, h, fine } = p
      expect(fine).toBe(many)
      for (let y = 0; y < h * fine; y++) {
        for (let x = 0; x < w * fine; x++) {
          expect(px32[y * w * fine + x]).toBe(afar.px32[Math.floor(y / fine) * w + Math.floor(x / fine)])
        }
      }
    }
  })
})
