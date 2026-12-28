import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { Screen } from '../src/story/base/screen'
import { Finds, noFinds } from '../src/story/hands/finds'
import { Lore } from '../src/story/lore/lore'
import { BERTH, REACH, SIGNS, YEARS_PER_UNIT } from '../src/story/map/map.constants'
import { breathOf, paintBare, paintClear, paintShut } from '../src/story/map/suns'
import { Draw } from '../src/story/map/draw'
import { firstOf } from '../src/story/map/stars/first'
import { berthOf, roomFor } from '../src/story/map/stars/room'
import { Chart, noMarks } from '../src/story/map/stars/chart'
import { noteOf, type Beheld } from '../src/story/map/stars/noted'
import { beforeNose, underPointer } from '../src/story/map/stars/pointed'
import { lightsRound, yearsOf, type Knows, type Light } from '../src/story/map/stars/reach'
import { Matter } from '../src/story/sky/matter'
import { starFactsAt } from '../src/story/system/starFacts'
import { firstStar, openAge600 } from './helpers/storyStar'

const { frame, seed } = openAge600()
const found = firstStar(frame, seed)
const home = found.cradle.hostId
const matter = new Matter()
matter.take(frame, 0)
const nobody = (): boolean => false
const worldsAt = (id: number): number => starFactsAt(frame, seed, frame.id.subarray(0, frame.count).indexOf(id)).planets.length
const knows = (more: Partial<Knows> = {}): Knows => ({ jumps: true, sights: false, been: nobody, worlds: (id) => worldsAt(id) > 0, ...more })

/* How far the third star with worlds is from this one. */
const third = (id: number): number => lightsRound(matter, id, knows()).filter((l) => l.kind === Kind.Star && l.open)[REACH.nearest - 1].units

const seen = (more: Partial<Beheld>): Beheld => ({
  cradle: found.cradle, since: found.since, turn: null, facts: found.facts, finds: new Finds(noFinds(null), new Lore()), dead: false, year: 5, on: -1, peopled: () => true, lakes: () => null, ...more,
})

describe('the stars in reach', () => {
  const lights = lightsRound(matter, home, knows())
  const stars = lights.filter((l) => l.kind === Kind.Star)

  test('are the real ones, the nearest first, and her own is none of them', () => {
    const shining = [Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar, Kind.BlackHole] as number[]
    expect(lights.length).toBe([...frame.kind.subarray(0, frame.count)].filter((k) => shining.includes(k)).length - 1)
    expect(lights.some((l) => l.id === home)).toBe(false)
    expect(lights.every((l, k) => k === 0 || l.units >= lights[k - 1].units)).toBe(true)
    const i = frame.id.subarray(0, frame.count).indexOf(stars[0].id)
    const j = frame.id.subarray(0, frame.count).indexOf(home)
    const over = (d: number): number => d - Math.round(d / frame.period) * frame.period
    expect(stars[0].units).toBeCloseTo(Math.hypot(over(frame.x[i] - frame.x[j]), over(frame.y[i] - frame.y[j])), 0)
  })

  test('open at first are those with worlds in reach, always the nearest three of them, never an empty or a dead one', () => {
    const peopled = stars.filter((l) => worldsAt(l.id) > 0)
    expect(peopled.length).toBeLessThan(stars.length)
    expect(stars.slice(0, 8).some((l) => worldsAt(l.id) === 0)).toBe(true)
    expect(stars.filter((l) => l.open)).toEqual(peopled.filter((l, k) => k < REACH.nearest || l.units <= REACH.units))
    expect(lights.some((l) => l.open && l.kind !== Kind.Star)).toBe(false)
  })

  test('from the loneliest star there are still three with worlds to go to', () => {
    const lone = stars.map((l) => l.id).sort((a, b) => third(b) - third(a))[0]
    expect(third(lone)).toBeGreaterThan(REACH.units)
    const open = lightsRound(matter, lone, knows()).filter((l) => l.open)
    expect(open.length).toBe(REACH.nearest)
    expect(open.every((l) => worldsAt(l.id) > 0)).toBe(true)
  })

  test('an empty star in reach is a sight to go to once she has leapt before, one out of reach never', () => {
    const later = lightsRound(matter, home, knows({ sights: true })).filter((l) => l.kind === Kind.Star && worldsAt(l.id) === 0)
    expect(later.some((l) => l.open)).toBe(true)
    expect(later.every((l) => l.open === l.units <= REACH.units)).toBe(true)
  })

  test('the way home is open from the farthest star, and to nowhere else so far', () => {
    const far = stars[stars.length - 1]
    expect(far.units).toBeGreaterThan(REACH.units * 3)
    const back = lightsRound(matter, far.id, knows({ been: (id) => id === home }))
    expect(back.find((l) => l.id === home)?.open).toBe(true)
    expect(lightsRound(matter, far.id, knows()).find((l) => l.id === home)?.open).toBe(false)
  })

  test('nothing is open before the ship can jump', () => {
    expect(lightsRound(matter, home, knows({ jumps: false, been: () => true })).some((l) => l.open)).toBe(false)
  })

  test('light sets the price', () => {
    expect(yearsOf(100)).toBe(100 * YEARS_PER_UNIT)
    expect(yearsOf(0)).toBe(1)
  })
})

describe('the picture', () => {
  const lights = lightsRound(matter, home, knows())

  test('is drawn back to at first so far that ten stars and more stand in it', () => {
    for (const id of [home, ...lights.filter((l) => l.kind === Kind.Star).slice(0, 40).map((l) => l.id)]) {
      const round = lightsRound(matter, id, knows())
      const { near, box, x, y } = firstOf(round, 720, 450)
      const seenThere = round.filter((l) => x + l.du * box > 30 && x + l.du * box < 690 && y + l.dv * box > 30 && y + l.dv * box < 370)
      expect(seenThere.length).toBeGreaterThanOrEqual(10)
      expect([x > 30, x < 690, y > 30, y < 370]).toEqual([true, true, true, true])
      expect(near).toBeGreaterThanOrEqual(box)
    }
  })

  test('gives her a berth away from the stars about her sun, and she stays there', () => {
    const ring = [0, 1, 2, 3, 4].map((k) => ({ x: Math.cos(k) * BERTH.gap, y: Math.sin(k) * BERTH.gap }))
    const a = berthOf(ring, null)
    const off = Math.min(...ring.map((s) => Math.hypot(s.x - Math.cos(a) * BERTH.gap, s.y - Math.sin(a) * BERTH.gap)))
    expect(off).toBeGreaterThan(BERTH.gap * 0.7)
    expect(berthOf(ring, a)).toBeCloseTo(a, 5)
  })

  test('signs stand off the star they belong to and off its neighbours', () => {
    for (const neighbour of [{ x: 30, y: 0 }, { x: -30, y: 2 }, { x: 0, y: 20 }]) {
      for (const many of [1, 2, 3]) {
        const { x, y } = roomFor([neighbour], many)
        const over = (px: number, py: number): boolean => Math.abs(px - x) < (many * SIGNS.apart) / 2 && Math.abs(py - y) < SIGNS.size / 2
        expect([over(0, 0), over(neighbour.x, neighbour.y)]).toEqual([false, false])
      }
    }
  })

  test('a star in reach breathes far slower than three times a second, and for calm eyes not at all', () => {
    const turns = (calm: boolean): number => {
      let way = 0
      let turned = 0
      for (let t = 0; t < 20; t += 1 / 60) {
        const d = breathOf(7, t + 1 / 60, calm) - breathOf(7, t, calm)
        turned += d * way < 0 ? 1 : 0
        way = d === 0 ? way : d
      }
      return turned
    }
    expect(turns(false)).toBeGreaterThan(4)
    expect(turns(false)).toBeLessThan(20)
    expect(turns(true)).toBe(0)
  })
})

describe('pointing', () => {
  const light = (id: number, du: number, dv: number, open: boolean): Light => ({ id, du, dv, units: Math.hypot(du, dv), suns: 1, kind: Kind.Star, open })
  const near = light(1, 10, 0, true)
  const shut = light(2, 12, 0, false)
  const onto = { x: (l: Light) => l.du, y: (l: Light) => l.dv }

  test('an open star answers before a shut one, empty space not at all', () => {
    expect(underPointer([shut, near], onto, 12, 0)).toBe(near)
    expect(underPointer([shut, near], onto, 60, 0)).toBeNull()
  })

  test('the nose finds only what is before it and open, and what is too far only where nothing else is', () => {
    expect(beforeNose([shut, near], 0.1)).toBe(near)
    expect(beforeNose([shut], 0)).toBe(shut)
    expect(beforeNose([near], Math.PI)).toBeNull()
  })
})

describe('what she knows of a star', () => {
  test('a people is told of the planet she stood on and of all she looked at, and of no other', () => {
    const asked: number[] = []
    const peopled = (slot: number): boolean => asked.push(slot) > 0
    expect(noteOf(seen({ peopled }), undefined).marks.people).toBe(false)
    const { slot } = found.facts.planets[0]
    const finds = new Finds(noFinds(null), new Lore())
    finds.scan(slot, -1)
    expect(asked).toEqual([])
    expect(noteOf(seen({ peopled, finds }), undefined).marks.people).toBe(true)
    expect(noteOf(seen({ peopled, on: slot }), undefined).marks.people).toBe(true)
    expect(new Set(asked)).toEqual(new Set([slot]))
    const other = found.facts.planets[1].slot
    expect(noteOf(seen({ peopled: (at) => at === other, finds, on: slot }), undefined).marks.people).toBe(false)
    finds.scan(other, -1)
    expect(noteOf(seen({ peopled: (at) => at === other, finds, on: slot }), undefined).marks.people).toBe(true)
  })

  test('nor water, nor the old ship', () => {
    expect(noteOf(seen({}), undefined).marks).toEqual(noMarks())
    const wet = noteOf(seen({ on: found.cradle.wet, peopled: () => false }), undefined)
    expect(wet.marks).toEqual({ ...noMarks(), water: found.cradle.wet >= 0 })
  })

  test('life, once her scanner has read the world it is on from space', () => {
    const { facts } = found
    const [first] = facts.planets
    const green = { ...facts, planets: [{ ...first, look: { ...first.look, life: 2 } }] }
    const finds = new Finds(noFinds(null), new Lore())
    expect(noteOf(seen({ facts: green, finds }), undefined).marks.leaf).toBe(false)
    finds.scan(first.slot, -1)
    expect(noteOf(seen({ facts: green, finds }), undefined).marks.leaf).toBe(true)
  })

  test('what she stood on stays known when she is in space again', () => {
    const { slot } = found.facts.planets[0]
    const was = noteOf(seen({ on: slot }), undefined)
    expect(noteOf(seen({}), was).marks.people).toBe(true)
    expect(noteOf(seen({ peopled: () => false }), was).marks.people).toBe(false)
  })

  test('nothing of it holds once another star has fallen into it and brought other worlds', () => {
    const { slot } = found.facts.planets[0]
    const was = noteOf(seen({ on: slot }), undefined)
    expect(was.stood).toEqual([slot])
    const other = noteOf(seen({ cradle: { ...found.cradle, sysId: found.cradle.sysId + 1 } }), was)
    expect([other.stood, other.marks.people]).toEqual([[], false])
  })

  test('light from afar tells the worlds and nothing more, and never writes over a star she was at', () => {
    const chart = new Chart()
    chart.read(9, [true, false], 3)
    expect(chart.of(9)).toEqual({ id: 9, year: 3, worlds: [true, false], marks: noMarks(), sure: true })
    expect(chart.been(9)).toBe(false)
    const own = noteOf(seen({}), undefined)
    chart.keep(own)
    chart.read(home, [], 9)
    expect(chart.of(home)).toEqual(own)
    expect(chart.been(home)).toBe(true)
    expect(chart.of(12345)).toBeUndefined()
  })
})

describe('a star read to have no worlds', () => {
  const lit = (paint: (s: Screen) => void): number => {
    const s = new Screen()
    s.size(60, 60, false)
    paint(s)
    return s.px32.reduce((sum, px) => sum + (px & 255) + ((px >> 8) & 255) + ((px >> 16) & 255), 0)
  }
  const star = { suns: 1, kind: Kind.Star }

  test('is there, stiller than one in reach and plainer than one out of it', () => {
    const none = lit(() => undefined)
    const bare = lit((s) => paintBare(s, 30, 30, star, 1)) - none
    expect(bare).toBeGreaterThan(lit((s) => paintShut(s, 30, 30, star, 1, 1)) - none)
    expect(bare).toBeLessThan((lit((s) => paintClear(s, 30, 30, star, 0, 1)) - none) * 0.8)
  })
})

describe('drawing back', () => {
  const wheel = { turned: 0, take: (): number => { const { turned } = wheel; wheel.turned = 0; return turned } }
  const keys = new Set<string>()
  const made = (cut: (() => void) | null = null): Draw => new Draw(wheel, { took: (code) => keys.delete(code) }, cut)
  const run = (draw: Draw, seconds: number, turned = 0): void => {
    wheel.turned = turned
    for (let k = 0; k < seconds * 60; k++) {
      draw.step(1 / 60, true)
    }
  }

  test('the wheel does not open the stars, their key and their button do', () => {
    const draw = made()
    wheel.turned = 9
    expect(draw.asked()).toBe(false)
    keys.add('KeyM')
    expect(draw.asked()).toBe(true)
    expect(draw.asked()).toBe(false)
    draw.press()
    expect(draw.asked()).toBe(true)
  })

  test('the wheel moves between the first view and the whole universe and never leads back to her', () => {
    const draw = made()
    draw.press()
    draw.asked()
    draw.aim(0.7)
    run(draw, 1)
    expect(draw.x).toBeCloseTo(0.7, 2)
    run(draw, 1, 40)
    expect(draw.x).toBeCloseTo(1, 2)
    run(draw, 1, -40)
    expect(draw.x).toBeCloseTo(0.5, 2)
    expect(draw.leaves).toBe(false)
  })

  test('its key, its button and Escape lead back, each way in about half a second', () => {
    for (const back of ['KeyM', 'Escape', null]) {
      const draw = made()
      draw.press()
      draw.asked()
      run(draw, 0.6)
      expect(draw.x).toBeGreaterThan(0.485)
      if (back === null) {
        draw.press()
      } else {
        keys.add(back)
      }
      run(draw, 0.6)
      expect(draw.done).toBe(true)
    }
  })

  test('where nothing may move it is there at once, and one picture goes over into the other', () => {
    let cuts = 0
    const draw = made(() => cuts++)
    draw.press()
    draw.asked()
    draw.step(1 / 60, true)
    expect(draw.x).toBe(0.5)
    keys.add('Escape')
    draw.step(1 / 60, true)
    expect(draw.done).toBe(true)
    expect(cuts).toBe(2)
  })
})
