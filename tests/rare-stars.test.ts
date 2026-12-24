import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { STAR_GROWTH } from '../src/config'
import { FrameSweep } from '../src/app/rare/frameSweep'
import { GasFlow } from '../src/app/rare/gasFlow'
import { RareReader, readMarks, type RareReaderDeps } from '../src/app/rareReader'
import { PEERS_LEAST } from '../src/app/rareReader.constants'
import { COMPANION_SALT } from '../src/render/pairs'
import { MarkBook, NO_MARKS, starMarks, type StarMarks } from '../src/render/rare/markBook'
import { stepNoiseSheet } from '../src/render/rare/noiseSheet'
import { setTwinkleStill, stepStarTime } from '../src/render/starTime'
import { Flag, Kind } from '../src/sim/bodies'
import { PAIR_STAGE_CODE } from '../src/systems/binary'
import { bowOf, breakupShare, impactDustOf, oblateAt, rankIn, sootOf, spinDiscOf } from '../src/systems/rareStars'
import { BOW, SOOT, SPIN_DISC } from '../src/systems/rareStars.constants'
import { breakupOmega } from '../src/systems/spin'
import { rareStarLines } from '../src/ui/rareWords'
import type { FrameData } from '../src/worker/protocol'

const SUN = 12
const HEAVY = 4 * SUN

describe('what makes a rare star', () => {
  test('a disc needs mass and spin, and no giant has one', () => {
    const fast = breakupOmega(Kind.Star, HEAVY) * 0.9
    expect(spinDiscOf(HEAVY, fast, false)).toBe(1)
    expect(spinDiscOf(HEAVY, fast, true)).toBe(0)
    expect(spinDiscOf(HEAVY, fast * 0.5, false)).toBe(0)
    expect(spinDiscOf(SUN, breakupOmega(Kind.Star, SUN) * 0.95, false)).toBe(0)
    expect(oblateAt(breakupShare(HEAVY, 1e9))).toBe(0.5)
  })

  test('only a giant of middling mass near the end of its fuel puffs soot, the sooner the fewer its metals', () => {
    expect(sootOf(2 * SUN, true, 0.99, 1)).toBe(1)
    expect(sootOf(2 * SUN, false, 0.99, 1)).toBe(0)
    expect(sootOf(2 * SUN, true, SOOT.from, 1)).toBe(0)
    expect(sootOf(5 * SUN, true, 0.99, 1)).toBe(0)
    expect(sootOf(1.4 * SUN, true, 0.99, 1)).toBe(0)
    expect(sootOf(1.4 * SUN, true, 0.99, 0.1)).toBe(1)
  })

  test('dust comes only of a world struck dead, and thins away', () => {
    const at = 100
    const killed = (at + 1) * 16 + 8
    expect(impactDustOf(killed, at + 1)).toBe(1)
    expect(impactDustOf(killed, at + 14)).toBeGreaterThan(0)
    expect(impactDustOf(killed, at + 14)).toBeLessThan(1)
    expect(impactDustOf(killed, at + 21)).toBe(0)
    expect(impactDustOf(killed, at - 1)).toBe(0)
    expect(impactDustOf((at + 1) * 16, at + 1)).toBe(0)
    expect(impactDustOf(0, 5)).toBe(0)
  })

  test('a bow needs a speed that stands out, starts from nothing and is let go later than it is taken', () => {
    expect(BOW.from * 17.6).toBeCloseTo(30, 0)
    expect(bowOf(20, BOW.on - 0.01, false)).toBe(0)
    expect(bowOf(20, BOW.on - 0.01, true)).toBeGreaterThan(0)
    expect(bowOf(20, BOW.off + 0.001, true)).toBeLessThan(0.02)
    expect(bowOf(20, BOW.off - 0.001, true)).toBe(0)
    expect(bowOf(20, 1, false)).toBe(1)
    expect(bowOf(BOW.from, 1, true)).toBe(0)
    expect(bowOf(BOW.from + 0.05, 1, false)).toBeLessThan(0.05)
  })

  test('a rank is the share that go slower', () => {
    expect([0, 1, 2.5, 9].map((v) => rankIn([1, 2, 3, 4], v))).toEqual([0, 0, 0.5, 1])
    expect(rankIn([], 3)).toBe(0)
  })
})

interface Row { kind?: number; id: number; x?: number; y?: number; vx?: number; vy?: number; mass?: number; age?: number; life?: number; flags?: number; hit?: number; pair?: [number, number]; stage?: number; spin?: number }

function frameOf(rows: Row[], time = 200, period = 0): FrameData {
  const col = (of: (r: Row) => number): Float64Array => Float64Array.from(rows, of)
  return {
    count: rows.length, time, period, kind: col((r) => r.kind ?? Kind.Star), id: col((r) => r.id), x: col((r) => r.x ?? 0), y: col((r) => r.y ?? 0), vx: col((r) => r.vx ?? 0), vy: col((r) => r.vy ?? 0),
    mass: col((r) => r.mass ?? SUN), age: col((r) => r.age ?? 400), life: col((r) => r.life ?? 0.2), flags: col((r) => r.flags ?? 0), sysHit: col((r) => r.hit ?? 0),
    rot: col((r) => r.spin ?? 0), rotAge: col(() => 0), z: col(() => 1), pairStage: col((r) => (r.pair === undefined ? 0 : r.stage ?? 1)), pairMassA: col((r) => r.pair?.[0] ?? 0), pairMassB: col((r) => r.pair?.[1] ?? 0), pairSep: col((r) => (r.pair === undefined ? 0 : 30)),
  } as unknown as FrameData
}

const gas = (vx: number, vy: number, x = 0): Row[] => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ kind: Kind.Dust, id: 900 + k, x: x + 2 * Math.cos(k), y: 2 * Math.sin(k), vx, vy, mass: 1 }))
/* The other stars of a galaxy, each a little faster than the last, up to `most`. */
const peers = (most: number, n = 40): Row[] => Array.from({ length: n }, (_, k) => ({ id: 100 + k, x: 1, vx: (most * (k + 1)) / n }))
const galaxyOf = (rows: readonly Row[]): RareReaderDeps['galaxies'] => {
  const all = [{ members: new Set(rows.filter((r) => r.kind === undefined).map((r) => r.id)) }]
  return () => all
}
const depsOf = (rows: readonly Row[], flung: readonly number[] = []): RareReaderDeps => ({ seed: 1, flung: (id) => flung.includes(id), galaxies: galaxyOf(rows) })
const read = (rows: Row[], flung: readonly number[] = [], bowed: readonly number[] = []): Map<number, StarMarks> => readMarks(depsOf(rows, flung), frameOf(rows), new Set(bowed))

describe('what the page reads of a frame', () => {
  test('a star goes against the gas about it, not against the screen, and across the edge of the box', () => {
    for (const [period, x, clouds] of [[0, 0, 0], [400, 199, -197]]) {
      const flow = new GasFlow(period)
      gas(10, 0, clouds).forEach((g) => flow.note({ x: g.x ?? 0, y: g.y ?? 0, vx: g.vx ?? 0, vy: g.vy ?? 0, mass: 1 }))
      const way = flow.through(x, 0, 10, 3)!
      expect([way.x, way.y, way.speed].map((v) => Math.round(v * 1e6) / 1e6 + 0)).toEqual([0, 1, 3])
    }
  })

  test('there is no way through gas that is not there', () => {
    const flow = new GasFlow(0)
    gas(0, 0).slice(0, 2).forEach((g) => flow.note({ x: g.x ?? 0, y: g.y ?? 0, vx: 0, vy: 0, mass: 1 }))
    expect(flow.through(0, 0, 9, 0)).toBeNull()
    gas(0, 0, 60).forEach((g) => flow.note({ x: g.x ?? 0, y: g.y ?? 0, vx: 0, vy: 0, mass: 1 }))
    expect(flow.through(0, 0, 9, 0)).toBeNull()
  })

  test('a star flung out that stands out among its galaxy has a bow, turned the way it goes', () => {
    const rows = [{ id: 5, vx: 12, vy: -16 }, ...peers(10), ...gas(0, 0)]
    const marks = read(rows, [5]).get(5)!
    expect(marks.bow).toBeGreaterThan(0.9)
    expect(marks.speed).toBeCloseTo(20, 9)
    expect([marks.bowX, marks.bowY].map((v) => Math.round(v * 1e6) / 1e6 + 0)).toEqual([0.6, -0.8])
  })

  test('none for a fast star that was never flung, one no faster than the rest, one with no gas, one of no galaxy or of too small a one', () => {
    const fast = { id: 5, vx: 20 }
    expect(read([fast, ...peers(10), ...gas(0, 0)]).size).toBe(0)
    expect(read([{ id: 5, vx: 8 }, ...peers(10), ...gas(0, 0)], [5]).size).toBe(0)
    expect(read([fast, ...peers(10)], [5]).size).toBe(0)
    expect(read([fast, ...peers(10, PEERS_LEAST - 5), ...gas(0, 0)], [5]).size).toBe(0)
    const rows = [fast, ...peers(10), ...gas(0, 0)]
    expect(readMarks({ ...depsOf(rows, [5]), galaxies: () => [] }, frameOf(rows)).size).toBe(0)
  })

  test('one that has a bow keeps it a little longer than another would get it', () => {
    const rows = [{ id: 5, vx: 8.9 }, ...peers(10), ...gas(0, 0)]
    expect(read(rows, [5]).size).toBe(0)
    expect(read(rows, [5], [5]).get(5)!.bow).toBeGreaterThan(0)
  })

  test('what the second star of a pair wears is told under its own id', () => {
    const spin = breakupOmega(Kind.Star, 5 * SUN)
    const marks = read([{ id: 7, mass: 9 * SUN, pair: [5 * SUN, 4 * SUN], spin, hit: 200 * 16 + 8 }])
    expect(marks.get(7)?.dust).toBe(1)
    const giant = read([{ id: 8, mass: 3.1 * SUN, pair: [0.6 * SUN, 2.5 * SUN], stage: PAIR_STAGE_CODE.wdStar, flags: Flag.Giant, life: 0.99 }, { id: 9, mass: 5 * SUN, pair: [2.5 * SUN, 1.1 * SUN], flags: Flag.Giant, life: 0.99 }])
    expect(giant.get(8)?.soot ?? 0).toBe(0)
    expect(giant.get(8 ^ COMPANION_SALT)?.soot).toBe(1)
    expect(giant.get(9)?.soot).toBe(1)
    expect(giant.has(9 ^ COMPANION_SALT)).toBe(false)
  })

  test('plain stars, protostars and remnants wear nothing', () => {
    const rows: Row[] = [{ id: 1 }, { id: 2, age: STAR_GROWTH.protostarAge / 2, hit: 200 * 16 + 8 }, { id: 3, kind: Kind.WhiteDwarf, hit: 200 * 16 + 8 }]
    expect(read(rows).size).toBe(0)
  })

  test('a struck world and the end of a giant show on their own stars', () => {
    const marks = read([{ id: 1, hit: 200 * 16 + 8 }, { id: 2, mass: 2 * SUN, flags: Flag.Giant, life: 0.99 }])
    expect(marks.get(1)).toMatchObject({ dust: 1, soot: 0 })
    expect(marks.get(2)).toMatchObject({ dust: 0, soot: 1 })
  })
})

describe('a walk over every body, a slice a frame', () => {
  test('sees each once, in as many frames as its time allows, and one that moved to a place already passed', () => {
    const f = { count: 100, id: Array.from({ length: 100 }, (_, i) => i) }
    const seen: number[] = []
    let clock = 0
    const sweep = new FrameSweep<typeof f>()
    sweep.begin()
    let frames = 1
    while (!sweep.step(f, (frame, i) => (seen.push(frame.id[i]), clock++, false), 1, () => clock)) {
      if (++frames === 3) {
        f.id[4] = f.id[--f.count]
      }
    }
    expect(frames).toBeGreaterThan(4)
    expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: 100 }, (_, i) => i))
  })

  test('looks at the clock at once after a body that was much work', () => {
    let clock = 0
    const sweep = new FrameSweep<{ count: number; id: number[] }>()
    sweep.begin()
    let looked = 0
    expect(sweep.step({ count: 9, id: [1, 2, 3, 4, 5, 6, 7, 8, 9] }, () => (looked++, clock++, true), 2, () => clock)).toBe(false)
    expect(looked).toBe(2)
  })
})

describe('the reader', () => {
  const rows = [{ id: 1, hit: 200 * 16 + 8 }, ...peers(10), ...gas(0, 0)]
  const run = (reader: RareReader, frame: FrameData, from: number, seconds: number, moves = true): void => {
    for (let t = from; t < from + seconds; t += 0.1) {
      stepStarTime(moves ? t : frame.time, t)
      reader.step(frame, t)
    }
  }
  beforeEach(() => {
    stepNoiseSheet(Infinity)
    starMarks.clear()
    stepStarTime(undefined, 0)
  })
  afterEach(() => {
    setTwinkleStill(false)
    starMarks.clear()
  })

  test('tells the book what there is, and what is new comes in over a few seconds', () => {
    const reader = new RareReader(depsOf(rows))
    run(reader, frameOf(rows), 0, 1)
    expect(starMarks.of(1)?.dust).toBe(1)
    const more = [...rows, { id: 2, hit: 201 * 16 + 8 }]
    run(reader, frameOf(more, 201), 1, 1.5)
    expect(starMarks.of(2)!.dust).toBeGreaterThan(0)
    expect(starMarks.of(2)!.dust).toBeLessThan(0.8)
    run(reader, frameOf(more, 202), 2.5, 5)
    expect(starMarks.of(2)?.dust).toBe(1)
  })

  test('with less motion each change shows at once, and what has ended goes', () => {
    setTwinkleStill(true)
    const reader = new RareReader(depsOf(rows))
    run(reader, frameOf([{ id: 3 }]), 0, 1)
    expect(starMarks.size).toBe(0)
    run(reader, frameOf(rows, 201), 1, 1.5)
    expect(starMarks.of(1)?.dust).toBe(1)
    run(reader, frameOf([{ id: 1 }], 230), 2.5, 1.5)
    expect(starMarks.size).toBe(0)
  })

  test('what was coming in is there in full once a player asks for less motion', () => {
    const reader = new RareReader(depsOf(rows))
    run(reader, frameOf([{ id: 3 }]), 0, 1)
    run(reader, frameOf(rows, 201), 1, 1.5)
    expect(starMarks.of(1)!.dust).toBeLessThan(0.8)
    setTwinkleStill(true)
    run(reader, frameOf(rows, 202), 2.5, 0.1)
    expect(starMarks.of(1)?.dust).toBe(1)
  })

  test('a bow turns with its star', () => {
    const reader = new RareReader(depsOf([{ id: 5 }, ...rows], [5]))
    run(reader, frameOf([{ id: 5, vx: 20 }, ...peers(10), ...gas(0, 0)]), 0, 1)
    expect(starMarks.of(5)?.bowX).toBeCloseTo(1, 9)
    run(reader, frameOf([{ id: 5, vx: 0, vy: 20 }, ...peers(10), ...gas(0, 0)], 201), 1, 20)
    expect(starMarks.of(5)!.bowX).toBeLessThan(0.05)
    expect(starMarks.of(5)!.bowY).toBeGreaterThan(0.95)
  })

  test('under a pause what is new shows at once too, and nothing else moves', () => {
    const reader = new RareReader(depsOf(rows))
    const f = frameOf([{ id: 3 }])
    run(reader, f, 0, 2)
    run(reader, f, 2, 2.5, false)
    run(reader, frameOf(rows), 4.5, 1.5, false)
    expect(starMarks.of(1)?.dust).toBe(1)
  })

  test('time that goes back starts the book again, and what is there then shows at once', () => {
    const reader = new RareReader(depsOf(rows))
    run(reader, frameOf([{ id: 2, hit: 240 * 16 + 8 }], 240), 0, 1)
    expect(starMarks.of(2)?.dust).toBe(1)
    stepStarTime(1, 1)
    reader.step(frameOf([{ id: 3 }], 100), 1)
    expect(starMarks.of(2)).toBeUndefined()
    run(reader, frameOf(rows), 1.1, 0.3)
    expect(starMarks.of(1)?.dust).toBe(1)
  })

  test('its look at a universe is spread over frames', () => {
    let clock = 0
    const reader = new RareReader(depsOf(rows), () => (clock += 0.2))
    let frames = 0
    while (starMarks.aims === was(frames)) {
      stepStarTime(frames + 1, frames / 60)
      reader.step(frameOf(rows), frames++ / 60)
    }
    expect(frames).toBeGreaterThan(2)
  })
  const start = { aims: 0 }
  const was = (frames: number): number => (frames === 0 ? (start.aims = starMarks.aims) : start.aims)
})

describe('the book of marks', () => {
  const soot = (v: number): Map<number, StarMarks> => new Map([[4, { ...NO_MARKS, soot: v }]])

  test('a reload shows at once what was there; what comes later eases in', () => {
    const book = new MarkBook()
    book.aim(soot(1))
    expect(book.of(4)?.soot).toBe(1)
    book.step(0)
    book.aim(new Map([...soot(1), [9, { ...NO_MARKS, dust: 1 }]]))
    expect(book.of(9)?.dust).toBe(0)
    book.step(1)
    expect(book.of(9)!.dust).toBeGreaterThan(0.2)
    expect(book.of(9)!.dust).toBeLessThan(0.5)
  })

  test('it stands while the clock stands, and lets a mark go when it has faded', () => {
    const book = new MarkBook()
    book.aim(soot(1))
    book.step(10)
    book.aim(new Map())
    book.step(10)
    expect(book.of(4)?.soot).toBe(1)
    book.step(11)
    expect(book.of(4)!.soot).toBeLessThan(1)
    book.step(20)
    expect(book.size).toBe(0)
  })
})

describe('the card of a rare star', () => {
  const plain = { title: 'Bo', kind: 'Blue-white star' } as Parameters<typeof rareStarLines>[0]
  const says = (marks: Partial<StarMarks>, paired = false) => rareStarLines(plain, { ...NO_MARKS, ...marks }, paired)

  test('says what it wears, and what winds or drives it', () => {
    expect(says({ soot: 1 }).kind).toBe('Carbon giant')
    expect(says({ soot: 1 }).remnant).not.toContain('partner')
    expect(says({ soot: 1 }, true).remnant).toContain('partner')
    expect(says({ bow: 1, speed: 5 })).toMatchObject({ kind: 'Blue-white star · runaway' })
    expect(says({ bow: 1, speed: 5 }).remnant).toContain('88 km')
    expect(says({ disc: 1, oblate: 0.41 }).remnant).toContain('1.4 times as wide')
    expect(says({ dust: 1 }).kind).toBe('Blue-white star · dusted')
  })

  test('names all it wears, as the finder counts it, and tells the story of the first', () => {
    const both = says({ bow: 1, speed: 5, disc: 1, oblate: 0.41 })
    expect(both.kind).toBe('Blue-white star · runaway · spun flat')
    expect(both.remnant).toContain('88 km')
    expect(says({ soot: 1, dust: 1 }).kind).toBe('Carbon giant · dusted')
  })

  test('and nothing of a plain star', () => {
    expect(rareStarLines(plain, undefined, false)).toBe(plain)
    expect(says({})).toBe(plain)
  })

  test('the limit of a disc is above a sun and more', () => {
    expect(SPIN_DISC.least / SUN).toBeGreaterThan(2)
  })
})
