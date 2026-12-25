import { describe, expect, test } from 'bun:test'
import type { RigPrep } from '../src/render/closeBodyRig'
import { hash } from '../src/story/base/math'
import { bedsOf } from '../src/story/grow/places'
import { nearestEven, type Blocked } from '../src/story/land/footing'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import type { Ground } from '../src/story/land/ground/ground'
import { WET } from '../src/story/land/ground/ground.constants'
import { groundWorldOf } from '../src/story/land/ground/groundWorld'
import { Here, type Cell } from '../src/story/land/here'
import { Pilot } from '../src/story/land/pilot/pilot'
import { CLIMB } from '../src/story/land/pilot/pilot.constants'
import { Floor } from '../src/story/land/way/floor'
import { Search } from '../src/story/land/way/search'
import { Way } from '../src/story/land/way/way'
import { apart as farOf } from '../src/story/village/lay/lie'
import { samplePlanet } from '../src/surface'
import { NEUTRAL_LOOK } from '../src/surface/look'

const DT = 1 / 60
const OPEN: Blocked = () => false
const LEGS = { wet: WET.knee, step: CLIMB.up }

/* A made ground of 400 by 300: how deep the water and how high the land is at each place. */
function drawn(wet: (col: number, row: number) => number, top: (col: number, row: number) => number = () => 0): Here {
  const [w, h] = [400, 300]
  const here = new Here()
  const cells = Array.from({ length: w * h }, (_, o) => [o % w, Math.floor(o / w)] as const)
  const floor = Int16Array.from(cells, ([c, r]) => top(c, r))
  here.ground = { w, h, rows: h, wet: Uint8Array.from(cells, ([c, r]) => wet(c, r)), top: floor, floor, cell: Uint32Array.from(cells, (_, o) => o) } as unknown as Ground
  return here
}

const within = (v: number, from: number, to: number): boolean => v >= from && v <= to
/* Deep water about a bay that is open to the left; home lies behind it. */
const bay = (c: number, r: number): number => (within(c, 100, 260) && within(r, 90, 210) && !(c < 240 && within(r, 110, 190)) ? WET.deep : WET.land)
const isle = (c: number, r: number): number => (within(Math.hypot(c - 300, r - 150), 20, 60) ? WET.deep : WET.land)

const drawnBay = drawn(bay)

function walker(here: Here, at: Cell, blocked: Blocked = OPEN) {
  const pilot = new Pilot()
  pilot.put(at, null)
  const way = new Way(new Floor(here, LEGS))
  const track: Cell[] = []
  let shakes = 0
  const run = (seconds: number, each: () => void = () => undefined): void => {
    for (let t = 0; t < seconds; t += DT) {
      each()
      shakes += way.lead(DT, pilot, blocked) ? 1 : 0
      pilot.step(DT, 0, 0, here, blocked)
      track.push({ col: pilot.col, row: pilot.row })
    }
  }
  return { pilot, track, run, go: (to: Cell, seconds: number) => { pilot.goal = to; run(seconds) }, shakes: () => shakes }
}

const long = (track: readonly Cell[]): number => track.slice(1).reduce((n, at, k) => n + farOf(track[k], at), 0)

describe('a way round', () => {
  const from = { col: 220, row: 150 }
  const home = { col: 330, row: 150 }

  test('leads him out of a bay where the straight line only holds him, and by the short side', () => {
    const plain = new Pilot()
    plain.put(from, home)
    for (let k = 0; k < 30 / DT; k++) {
      plain.step(DT, 0, 0, drawnBay, OPEN)
    }
    expect(farOf(plain, home)).toBeGreaterThan(60)
    const { pilot, track, go, shakes } = walker(drawnBay, from)
    go(home, 16)
    expect(farOf(pilot, home)).toBeLessThan(4)
    expect(pilot.goal).toBeNull()
    expect(track.every((k) => drawnBay.wet(k.col, k.row) < WET.deep)).toBe(true)
    expect(long(track)).toBeLessThan(1.12 * (farOf(from, { col: 100, row: 90 }) + farOf({ col: 100, row: 90 }, { col: 260, row: 90 }) + farOf({ col: 260, row: 90 }, home)))
    expect(shakes()).toBe(0)
  })

  test('is looked for once for each goal, and not at all where the straight line will do', () => {
    const { begin } = Search.prototype
    let n = 0
    Search.prototype.begin = function (...a) {
      n++
      begin.apply(this, a)
    }
    try {
      const { go } = walker(drawnBay, from)
      go({ col: 150, row: 160 }, 3)
      expect(n).toBe(0)
      go(home, 20)
      expect(n).toBe(1)
      go(from, 20)
      expect(n).toBe(2)
    } finally {
      Search.prototype.begin = begin
    }
  })

  test('is found again when the ground turns into another under him', () => {
    const here = drawn(() => WET.land)
    const { pilot, run } = walker(here, { col: 180, row: 150 })
    pilot.goal = home
    run(0.5)
    here.ground = drawnBay.ground
    run(18)
    expect(farOf(pilot, home)).toBeLessThan(4)
  })

  test('goes up where the land is low enough to climb', () => {
    const wall = drawn(() => WET.land, (c, r) => (c < 200 ? 0 : r > 250 ? Math.min(40, (c - 200) * 0.5) : 40))
    const { pilot, go } = walker(wall, { col: 150, row: 100 })
    go({ col: 330, row: 100 }, 20)
    expect(farOf(pilot, { col: 330, row: 100 })).toBeLessThan(4)
  })

  test('leads him round a cleft, and neither a click nor a key takes him over its brink', () => {
    const torn = drawn(() => WET.land, (c, r) => (within(c, 190, 215) && r > 60 ? -40 : 0))
    const from = { col: 150, row: 200 }
    const { pilot, track, go } = walker(torn, from)
    go({ col: 260, row: 200 }, 14)
    expect(farOf(pilot, { col: 260, row: 200 })).toBeLessThan(4)
    expect(track.some((k) => torn.lost(k.col, k.row))).toBe(false)
    pilot.put(from, null)
    for (let t = 0; t < 4; t += DT) {
      pilot.step(DT, 1, 0, torn, OPEN)
    }
    expect(within(pilot.col, 185, 190)).toBe(true)
  })
})

describe('where there is no way', () => {
  test('he stands still on the shore that is nearest and shakes his head once', () => {
    const here = drawn(isle)
    const { pilot, track, go, run, shakes } = walker(here, { col: 60, row: 150 })
    go({ col: 300, row: 150 }, 8)
    expect(within(farOf(pilot, { col: 300, row: 150 }), 59, 90)).toBe(true)
    expect([pilot.goal, shakes()]).toEqual([null, 1])
    const { length } = track
    run(3)
    expect(long(track.slice(length))).toBe(0)
    expect(shakes()).toBe(1)
  })

  test('a place in a rock means the ground beside it, and he shakes nothing', () => {
    const rock = (c: number, r: number): boolean => farOf({ col: c, row: r }, { col: 250, row: 150 }) < 9
    const { pilot, go, shakes } = walker(drawn(() => WET.land), { col: 60, row: 150 }, rock)
    go({ col: 250, row: 150 }, 8)
    expect(farOf(pilot, { col: 250, row: 150 })).toBeLessThan(14)
    expect([pilot.goal, shakes()]).toEqual([null, 0])
  })
})

test('one who is led by a held button over the far shore walks on without turning to and fro', () => {
  const { pilot, track, run } = walker(drawnBay, { col: 220, row: 150 })
  let t = 0
  run(6, () => {
    t += DT
    pilot.goal = { col: 320 + 20 * Math.sin(t), row: 150 + 12 * Math.cos(t * 1.7) }
  })
  const back = track.slice(1).filter((at, k) => k > 60 && within(at.row, 112, 188) && at.col - track[k].col > 0.1).length
  expect(back).toBe(0)
  expect(long(track)).toBeGreaterThan(200)
})

describe('while he still looks for a way', () => {
  const [from, home, other] = [{ col: 220, row: 150 }, { col: 330, row: 150 }, { col: 180, row: 40 }]

  test('a second click is not lost, however soon it comes', () => {
    for (const gap of [DT, 0.05, 0.1, 0.15, 0.25]) {
      const { pilot, run, go } = walker(drawnBay, from)
      run(1)
      go(home, gap)
      go(other, 20)
      expect([gap, farOf(pilot, other) < 4]).toEqual([gap, true])
    }
  })

  /* A search that takes `frames`, as on a great ground, however small this one is. */
  function slowly(frames: number, act: () => void): void {
    const { begin, work } = Search.prototype
    let left = frames
    Search.prototype.begin = function (...a) {
      left = frames
      begin.apply(this, a)
    }
    Search.prototype.work = function (n) {
      return --left <= 0 && work.call(this, n * frames)
    }
    try {
      act()
    } finally {
      Object.assign(Search.prototype, { begin, work })
    }
  }

  test('a goal that moves in every frame does not make him begin anew for ever', () => {
    slowly(24, () => {
      const { pilot, track, run } = walker(drawnBay, from)
      let t = 0
      run(12, () => {
        t += DT
        pilot.goal = { col: home.col + 1.5 * Math.sin(t * 9), row: home.row }
      })
      expect(long(track)).toBeGreaterThan(200)
    })
  })

  test('nor does he tremble on the shore while it moves beyond the water', () => {
    slowly(24, () => {
      const { pilot, track, run } = walker(drawn(isle), { col: 200, row: 150 })
      let t = 0
      const led = (): void => {
        t += DT
        pilot.goal = { col: 300 + 1.5 * Math.sin(t * 9), row: 150 }
      }
      run(4, led)
      const { length } = track
      run(4, led)
      expect(long(track.slice(length))).toBeLessThan(6)
    })
  })
})

test('home from everywhere on real shores', () => {
  let n = 0
  for (const [cls, seed] of [['ocean', 2], ['temperate', 3]] as const) {
    const prep: RigPrep = { planet: samplePlanet(cls, seed), cls, starSeed: seed, seedIndex: 1, tempK: 290, look: { ...NEUTRAL_LOOK } }
    const here = new Here()
    here.ground = bakeGround({ prep, cell: bedsOf(groundWorldOf(prep, 0))[1], find: false, people: null, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0 })
    const { w, rows } = here.ground
    const home = nearestEven(here, { col: w / 2, row: rows / 2 }, [{ x: 0, y: 0 }], OPEN)
    const floor = new Floor(here, LEGS)
    floor.renew(OPEN)
    const o = floor.near(home)
    while (!floor.spread(o, 50000)) {
      continue
    }
    for (let k = 0; k < 30; k++) {
      const at = { col: home.col + (hash(k, seed) - 0.5) * 420, row: home.row + (hash(k, seed + 9) - 0.5) * 260 }
      const start = floor.free(at.col, at.row) ? floor.near(at) : -1
      if (start < 0 || floor.part[start] !== floor.part[o]) {
        continue
      }
      n++
      const { pilot, go } = walker(here, at)
      go(home, 40)
      expect([k, farOf(pilot, home) < 3]).toEqual([k, true])
    }
  }
  expect(n).toBeGreaterThan(20)
})
