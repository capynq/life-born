import { describe, expect, test } from 'bun:test'
import type { RigPrep } from '../src/render/closeBodyRig'
import { Needs, type Part } from '../src/story/flight/needs'
import { Input } from '../src/story/flight/input'
import { seenAt } from '../src/story/hands/bench'
import { Finds, noFinds, type FindsState, type GroundKey } from '../src/story/hands/finds'
import type { Reach } from '../src/story/hands/weld/seam'
import { Seam } from '../src/story/hands/weld/seam'
import { Works } from '../src/story/hands/works'
import { lumpsOf } from '../src/story/hands/yard/lumps'
import { furnish, noYard } from '../src/story/hands/yard/yard'
import { Afoot } from '../src/story/land/afoot'
import { Puffs } from '../src/story/land/craft/puffs'
import { Shuttle } from '../src/story/land/craft/shuttle'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { Here } from '../src/story/land/here'
import { Pilot } from '../src/story/land/pilot/pilot'
import { MAP } from '../src/story/land/spot'
import { Tracks } from '../src/story/land/view/tracks'
import { Scan } from '../src/story/scan/scan'
import { TELLS } from '../src/story/scan/scan.constants'
import { samplePlanet } from '../src/surface'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { METAL_POOR_Z, METAL_RICH_Z } from '../src/systems/metallicity'

const DT = 1 / 60
const PREP: RigPrep = { planet: samplePlanet('barren', 77), cls: 'barren', starSeed: 77, seedIndex: 1, tempK: 300, look: { ...NEUTRAL_LOOK } }
const GROUND = bakeGround({ prep: PREP, cell: 30 * MAP.cols + 60, find: true, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0 })
const KEY: GroundKey = { sysId: 5, slot: 2, moon: -1, spot: GROUND.spot }

function scene(kept: FindsState = noFinds({ slot: 2, moon: -1, spot: -1 }), key = KEY) {
  const here = new Here()
  here.ground = GROUND
  const ship = new Shuttle()
  ship.z.put(0)
  const pilot = new Pilot()
  pilot.put({ col: ship.col, row: ship.row + 16 }, null)
  const needs = new Needs()
  const finds = new Finds(kept)
  const works = new Works({ here, ship, pilot, needs, finds, puffs: new Puffs(), tracks: new Tracks(), yard: noYard(), water: () => null, sow: () => undefined, oldWorld: () => null })
  works.arrive(GROUND, PREP, key)
  const still: Reach = { x: -999, y: -999, held: false, key: false, pressed: false, wx: 0, wy: 0 }
  const run = (s: number, r: Partial<Reach> = {}): void => {
    for (let k = 0; k < s / DT; k++) {
      works.hands.step(DT, { ...still, ...r, pressed: k === 0 && r.pressed === true })
      if (!works.hands.busy) {
        pilot.step(DT, 0, 0, here, works.blocked)
      }
      works.hands.rest(DT)
    }
  }
  return { here, ship, pilot, needs, finds, works, run, hands: works.hands, yard: works.bench.yard }
}

const near = (s: ReturnType<typeof scene>, k = s.yard.things[0]): { x: number; y: number } => ({ x: k.col, y: seenAt(s.here, k) - 2 })

/* He takes the first plate: a click on it, and he walks there. */
function takeOne(s: ReturnType<typeof scene>): void {
  const at = near(s)
  s.pilot.put({ col: s.yard.things[0].col - 14, row: s.yard.things[0].row }, null)
  s.hands.press(at.x, at.y, false)
  s.run(0.1, at)
}

describe('what lies on a ground', () => {
  test('the old ship and her plates lie on the first ground of her world, and always there', () => {
    const { yard, finds } = scene()
    expect(yard.wreck).not.toBeNull()
    expect(yard.things.length).toBeGreaterThan(2)
    expect(finds.wreckSpot(2, -1)).toBe(KEY.spot)
    expect(scene(finds.state, { ...KEY, spot: KEY.spot + 9 }).yard.wreck).toBeNull()
    expect(scene(finds.state).yard).toEqual(yard)
  })

  test('elsewhere there is as much iron as her star had metal', () => {
    const at = (metals: number, airless: boolean): number => lumpsOf({ look: { ...NEUTRAL_LOOK, metals } }, airless)
    expect(at(0.00001, false)).toBe(0)
    expect(at(0.00001, true)).toBe(1)
    expect(at(METAL_RICH_Z, false)).toBeGreaterThan(at(METAL_POOR_Z, false))
    const { things, wreck } = furnish(GROUND, PREP, { ...KEY, slot: 3 }, new Finds(noFinds(null)), new Needs().grown)
    expect(wreck).toBeNull()
    expect(things.length).toBeLessThanOrEqual(lumpsOf(PREP, GROUND.airless))
  })
})

describe('taking and putting', () => {
  test('nothing comes to him while he only stands there', () => {
    const s = scene()
    s.pilot.put({ col: s.yard.things[0].col - 8, row: s.yard.things[0].row }, null)
    s.run(3)
    expect(s.hands.held.item).toBeNull()
  })

  test('a click takes a plate, and it stays taken', () => {
    const s = scene()
    const n = s.yard.things.length
    takeOne(s)
    expect(s.hands.held.item?.kind).toBe('iron')
    expect(s.yard.things.length).toBe(n - 1)
    expect(scene(s.finds.state).yard.things.length).toBe(n - 1)
  })

  test('the key takes and lays down again, and the ground has it back', () => {
    const s = scene()
    s.pilot.put({ col: s.yard.things[0].col - 8, row: s.yard.things[0].row }, null)
    s.run(0.1)
    s.run(0.1, { key: true, pressed: true })
    expect(s.hands.held.item).not.toBeNull()
    s.run(0.1, { key: true, pressed: true })
    s.run(2)
    expect(s.hands.held.item).toBeNull()
    expect(s.finds.state.taken).toEqual([])
  })

  test('what he bears goes aboard with him, and no plate is lost on the way', () => {
    const s = scene()
    takeOne(s)
    expect(s.hands.plates.length).toBe(1)
    s.hands.stow()
    expect(s.needs.hold.length).toBe(1)
    s.hands.hold.unload()
    expect(s.needs.hold.length).toBe(0)
    expect(s.hands.plates.length).toBe(1)
    s.run(1)
    s.works.leave()
    expect(s.needs.hold.length).toBe(1)
  })

  test('another ground gives back the plate of an open seam, and not one that is welded', () => {
    const s = scene()
    const [open, shut] = [2, 3].map((shape) => new Seam('fins', { kind: 'iron', shape, id: -1 }))
    shut.left = 0
    s.hands.spots.seams.push(open, shut)
    expect(s.hands.plates).toEqual([2])
    s.works.leave()
    expect(s.needs.hold).toEqual([2])
    expect(s.hands.plates).toEqual([2])
  })

  /* Water begins `far` cells to the right of him, and he clicks into it and holds the button so long. */
  function bathe(far: number, held: number) {
    const { here, ship, works: { bench } } = scene()
    const afoot = new Afoot(here, ship, bench.puffs, bench.tracks, () => false)
    const { pilot } = afoot
    pilot.put({ col: ship.col + 50, row: ship.row + 40 }, null)
    const edge = pilot.col + far
    const works = new Works({ ...bench, water: ({ col }) => (col > edge ? 'water' : null), pilot })
    bench.yard.things.length = 0
    const [mx, my] = [here.x(edge + 6), here.y(pilot.row, edge + 6)]
    const input: Input = Object.assign(Object.create(Input.prototype), { mx, my, held: true, down: () => 0, took: () => false })
    for (let k = 0; k < 6 / DT; k++) {
      input.held = k * DT < held
      afoot.step(DT, { x: 0, y: 0, keys: false, click: k === 0 ? { x: mx, y: my } : null, held: input.held, rise: false, act: false, rest: false }, input, works, () => false)
    }
    return { holds: works.hands.held.item?.kind ?? null, walked: pilot.col - ship.col - 50 }
  }

  test('one click on far water walks there and lifts some; a button that stays down only leads him', () => {
    const one = bathe(70, 0.05)
    expect(one.holds).toBe('water')
    expect(one.walked).toBeGreaterThan(50)
    expect(bathe(70, 5).holds).toBeNull()
  })
})

describe('mending', () => {
  test('a plate set on the window holds only when its seam was drawn all round', () => {
    const s = scene()
    takeOne(s)
    s.pilot.put(s.hands.spots.stand('window'), null)
    const at = s.hands.spots.at('window')
    s.hands.press(at.x, at.y, false)
    s.run(1.5, at)
    const [seam] = s.hands.spots.seams
    expect(seam.part).toBe('window')
    expect(s.needs.parts.window).toBeCloseTo(0.7)
    s.hands.press(at.x, at.y, false)
    s.run(0.3, { ...at, held: true })
    expect(s.hands.busy).toBe(true)
    for (let turn = 0; turn < 2; turn++) {
      for (let k = 0; k < 40; k++) {
        const a = (k / 40) * Math.PI * 2
        s.run(0.09, { x: at.x + Math.cos(a) * 9, y: at.y + Math.sin(a) * 5, held: true })
      }
    }
    expect(seam.left).toBe(0)
    expect(s.needs.parts.window).toBe(1)
  })
})

describe('the way home', () => {
  /* A click on her middle, `held` seconds long, with a plate on her that was not welded yet. */
  function click(part: Part, heading: number, held: number): { home: boolean; busy: boolean } {
    const { here, ship, works: { bench } } = scene()
    ship.heading = heading
    const afoot = new Afoot(here, ship, bench.puffs, bench.tracks, () => false)
    const works = new Works({ ...bench, pilot: afoot.pilot })
    afoot.pilot.put({ col: ship.col + 26, row: ship.row + 22 }, null)
    works.hands.spots.seams.push(new Seam(part, { kind: 'iron', shape: 1, id: -1 }))
    const input: Input = Object.assign(Object.create(Input.prototype), { mx: here.x(ship.col), my: here.y(ship.row, ship.col) - 15, held: true, down: () => 0, took: () => false })
    let busy = false
    for (let k = 0; k < 8 / DT; k++) {
      input.held = k * DT < held
      const at = k === 0 ? { x: input.mx, y: input.my } : null
      if (afoot.step(DT, { x: 0, y: 0, keys: false, click: at, held: input.held, rise: false, act: false, rest: false }, input, works, () => true)) {
        return { home: true, busy }
      }
      busy ||= works.hands.busy
    }
    return { home: false, busy }
  }

  test('Space and a press on himself leave him where he is', () => {
    const { here, ship, works: { bench } } = scene()
    const afoot = new Afoot(here, ship, bench.puffs, bench.tracks, () => false)
    const works = new Works({ ...bench, pilot: afoot.pilot })
    const { pilot } = afoot
    pilot.put({ col: ship.col + 60, row: ship.row + 40 }, null)
    bench.yard.things.length = 0
    const input: Input = Object.assign(Object.create(Input.prototype), { mx: here.x(pilot.col), my: here.y(pilot.row, pilot.col) - 9, held: true, down: () => 0, took: () => false })
    for (let k = 0; k < 90; k++) {
      afoot.step(DT, { x: 0, y: 0, keys: false, click: k === 0 ? { x: input.mx, y: input.my } : null, held: true, rise: false, act: true, rest: true }, input, works, () => false)
    }
    expect([pilot.col, pilot.row, pilot.goal]).toEqual([ship.col + 60, ship.row + 40, null])
  })

  test('a press on himself is one on her when he stands behind her, and one into the water when he stands in it', () => {
    const { here, ship, works: { bench } } = scene()
    const pressOn = (at: { col: number; row: number }, ship: Shuttle, water: () => 'water' | null) => {
      const afoot = new Afoot(here, ship, bench.puffs, bench.tracks, () => false)
      const works = new Works({ ...bench, water, pilot: afoot.pilot })
      const { pilot } = afoot
      works.hands.spots.seams.length = 0
      bench.yard.things.length = 0
      pilot.put(at, null)
      const input: Input = Object.assign(Object.create(Input.prototype), { mx: here.x(pilot.col), my: here.y(pilot.row, pilot.col) - 9, held: false, down: () => 0, took: () => false })
      const onShip = (x: number, y: number): boolean => Math.abs(x - here.x(ship.col)) < 30 && Math.abs(y - here.y(ship.row, ship.col)) < 45
      let home = false
      for (let k = 0; k < 8 / DT && !home; k++) {
        home = afoot.step(DT, { x: 0, y: 0, keys: false, click: k === 0 ? { x: input.mx, y: input.my } : null, held: false, rise: false, act: false, rest: false }, input, works, onShip)
      }
      return { home, holds: works.hands.held.item?.kind ?? null }
    }
    expect(pressOn({ col: ship.col - 4, row: ship.row - 15 }, ship, () => null)).toEqual({ home: true, holds: null })
    expect(pressOn({ col: ship.col + 70, row: ship.row + 40 }, ship, () => 'water')).toEqual({ home: false, holds: 'water' })
  })

  test('one short click on her brings him aboard, wherever a plate waits to be welded', () => {
    for (const part of ['window', 'engine', 'fins', 'legs'] as const) {
      for (let k = 0; k < 8; k++) {
        expect({ part, k, ...click(part, k * 0.8 - 3, 0) }).toEqual({ part, k, home: true, busy: false })
      }
    }
  })

  test('a button that stays down welds instead', () => {
    expect(click('window', 0.4, 4)).toEqual({ home: false, busy: true })
  })
})

describe('the scan of the old ship', () => {
  const parts = ['old-nose', 'old-window', 'old-engine']

  function looker(kept?: FindsState) {
    const s = scene(kept)
    const { wreck } = s.yard
    if (wreck === null) {
      throw new Error('no wreck')
    }
    const scan = new Scan(s.works)
    scan.arrive(GROUND, PREP)
    const from = { x: wreck.col, y: seenAt(s.here, wreck) + 34 }
    const at = (id: string, seconds: number): void => {
      const [u, up] = id === 'old-nose' ? [0.74, 9] : id === 'old-window' ? [0.3, 15] : [-0.62, 8]
      const aim = { x: wreck.col + u * Math.cos(wreck.heading) * 40, y: seenAt(s.here, wreck) + u * Math.sin(wreck.heading) * 30 - up }
      for (let k = 0; k < seconds / DT; k++) {
        scan.step(DT, { ...from, dir: 0, aim, reach: 120 })
      }
    }
    return { ...s, scan, at }
  }

  test('she tells part by part, and only then stands there whole', () => {
    const { at, scan, finds } = looker()
    for (const id of parts) {
      expect(scan.whole).toBe(0)
      at(id, TELLS.part + 0.2)
      expect(scan.sight?.id).toBe(id)
    }
    expect([...finds.told].sort()).toEqual([...parts].sort())
    at(parts[2], 1.5)
    expect(scan.whole).toBeGreaterThan(0)
    expect(finds.known).toBe(false)
  })

  test('the first time it lasts though the glass goes down, and a save remembers it', () => {
    const { at, scan, finds } = looker()
    for (const id of parts) {
      at(id, TELLS.whole + 0.3)
    }
    for (let k = 0; k < (TELLS.first + 1) / DT; k++) {
      scan.step(DT, null)
      if (k * DT < 2) {
        expect(scan.whole).toBeGreaterThan(0)
      }
    }
    expect(scan.whole).toBe(0)
    expect(new Finds(finds.state).known).toBe(true)
  })
})
