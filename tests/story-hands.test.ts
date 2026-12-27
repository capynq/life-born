import { describe, expect, test } from 'bun:test'
import type { RigPrep } from '../src/render/closeBodyRig'
import { Needs, type Part } from '../src/story/flight/needs'
import { Input } from '../src/story/flight/input'
import { seenAt } from '../src/story/hands/bench'
import { Finds, noFinds, type FindsState, type GroundKey } from '../src/story/hands/finds'
import type { Reach } from '../src/story/hands/weld/seam'
import { Seam } from '../src/story/hands/weld/seam'
import { GROWTHS } from '../src/story/grow/grow.constants'
import { HandTable } from '../src/story/hands/table'
import { GIVEN, NO_ID, type Thing } from '../src/story/hands/things/load'
import { Works } from '../src/story/hands/works'
import { lumpsOf } from '../src/story/hands/yard/lumps'
import { furnish, noYard } from '../src/story/hands/yard/yard'
import { Afoot } from '../src/story/land/afoot'
import { NAY } from '../src/story/land/pilot/pilot.constants'
import { Puffs } from '../src/story/land/craft/puffs'
import { Shuttle } from '../src/story/land/craft/shuttle'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { Here } from '../src/story/land/here'
import { Pilot } from '../src/story/land/pilot/pilot'
import { MAP } from '../src/story/land/spot'
import { Tracks } from '../src/story/land/view/tracks'
import { Scan } from '../src/story/scan/scan'
import { TELLS } from '../src/story/scan/scan.constants'
import { FORE, MIDDLE, WET } from '../src/story/land/ground/ground.constants'
import { samplePlanet } from '../src/surface'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { METAL_POOR_Z, METAL_RICH_Z } from '../src/systems/metallicity'
import { apart } from '../src/story/village/lay/lie'
import { HAND } from '../src/story/village/roles/roles.constants'
import { afootOn, madeGround } from './helpers/storyAfoot'
import { noFolk } from './helpers/storyFolk'

const DT = 1 / 60
const PREP: RigPrep = { planet: samplePlanet('barren', 77), cls: 'barren', starSeed: 77, seedIndex: 1, tempK: 300, look: { ...NEUTRAL_LOOK } }
const GROUND = bakeGround({ prep: PREP, cell: 30 * MAP.cols + 60, find: true, people: null, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0 })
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
  const works = new Works({ here, ship, pilot, needs, finds, puffs: new Puffs(), tracks: new Tracks(), yard: noYard(), water: () => null, sow: () => undefined, worldOf: () => null, folk: noFolk() })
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

describe('a ball given back to him', () => {
  test('lies whole, green even wakes no life, and none of them comes for it again', () => {
    for (const kind of ['water', 'green'] as const) {
      const s = scene()
      let sown = 0
      Object.assign(s.works.bench, { sow: () => sown++, folk: { at: () => null, owed: () => null, ask: () => undefined, refuse: () => undefined, among: () => true, beside: () => false } })
      s.pilot.put({ col: s.yard.things[0].col - 14, row: s.yard.things[0].row }, null)
      Object.assign(s.ship, { col: 60, row: 60 })
      const n = s.yard.things.length
      const table = new HandTable(s.works.bench, s.hands.loose)
      table.give({ kind, shape: 0, id: NO_ID, given: true }, { col: s.pilot.col, row: s.pilot.row })
      s.run(2)
      expect(s.yard.things.length).toBe(n + 1)
      expect(s.yard.things[n]).toMatchObject({ kind, air: null })
      expect(sown).toBe(0)
      expect(table.laid).toEqual([])
      table.forget()
      expect(s.yard.things.length).toBe(n)
    }
  })
})

describe('what lies on a ground', () => {
  test('the old ship and her plates lie on the first ground of her world, and always there', () => {
    const { yard, finds } = scene()
    expect(yard.wreck).not.toBeNull()
    expect(yard.things.length).toBeGreaterThan(2)
    expect(finds.spotOn(2, -1)).toBe(KEY.spot)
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
    /* Beside his ship it would go into her hold. */
    const [far] = s.yard.things.filter((k) => k.kind === 'iron').sort((a, b) => apart(b, s.ship) - apart(a, s.ship))
    s.pilot.put({ col: far.col - 8, row: far.row }, null)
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

  /* Water begins `far` cells to the right of him, and he clicks into it, `out` from the shore, and holds the button so long. */
  function bathe(far: number, held: number, out = 6, deep = false) {
    const { here, ship, works: { bench } } = scene()
    const afoot = new Afoot(here, ship, bench.puffs, bench.tracks, () => false)
    const { pilot } = afoot
    pilot.put({ col: ship.col + 50, row: ship.row + 40 }, null)
    const edge = pilot.col + far
    const works = new Works({ ...bench, water: ({ col }) => (col > edge ? 'water' : null), pilot })
    bench.yard.things.length = 0
    const g = here.ground
    if (deep && g !== null) {
      here.ground = { ...g, wet: g.wet.map((w, o) => (o % g.w > edge ? WET.deep : w)) }
    }
    const [mx, my] = [here.x(edge + out), here.y(pilot.row, edge + out)]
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

  test('one click far out on deep water lifts some where the dry land ends', () => {
    const one = bathe(70, 0.05, 60, true)
    expect(one.holds).toBe('water')
    expect(one.walked).toBeLessThan(71)
  })
})

describe('those who live here', () => {
  const lies = (over: Partial<Thing>): Thing => ({ kind: 'iron', shape: 1, id: NO_ID, air: null, laid: true, col: 0, row: 0, ...over })

  function met() {
    const s = scene()
    const { bench } = s.works
    const table = new HandTable(bench, s.hands.loose)
    const far = { col: s.ship.col + 200, row: s.ship.row }
    const folk = { at: { ...far, col: far.col + 30 }, asked: 0, refused: 0, owes: false, takes: null as boolean | null, got: [] as string[] }
    const near = (x: number): { at: typeof folk.at; near: number } | null => (Math.abs(x - folk.at.col) < 8 ? { at: folk.at, near: 26 } : null)
    bench.folk = { at: near, owed: (x) => (folk.owes ? near(x) : null), ask: () => void folk.asked++, refuse: () => void folk.refused++, among: () => true, beside: () => false, owedBy: () => null, waiting: () => null, take: ({ kind }, at) => {
      if (folk.takes === true && apart(at, folk.at) < HAND.reach) {
        folk.got.push(kind)
      }
      return folk.takes
    }, flying: () => [] }
    s.yard.things.length = 0
    s.pilot.put(far, null)
    return { ...s, table, far, folk, bench }
  }

  test('want the water he sets down, and leave all iron and whatever lies about her', () => {
    const { table, yard, far, ship } = met()
    const water = lies({ kind: 'water', ...far })
    yard.things.push(lies({ ...far }), lies({ ...far, id: 4 }), lies({ ...far, laid: false, id: 5 }), water, lies({ kind: 'water', col: ship.col + 30, row: ship.row }))
    expect(table.laid).toEqual([water])
  })

  test('who are shy get what he gives them by a click, iron too, and a click asks for it again', () => {
    const { table, yard, hands, run, folk, far, needs } = met()
    hands.held.raise({ kind: 'iron', shape: 2, id: NO_ID }, far.col, far.row)
    expect(hands.press(folk.at.col, seenAt(scene().here, folk.at) - 7, false)).toBe(true)
    run(3)
    expect(hands.held.item).toBeNull()
    expect(table.laid.map((k) => [k.kind, k.given])).toEqual([['iron', true]])
    hands.hold.gather()
    run(3)
    expect(needs.hold).toEqual([])
    expect(table.take(yard.things[0])).toEqual({ kind: 'iron', shape: 2, id: NO_ID, given: true })
    hands.press(folk.at.col, far.row, false)
    run(1)
    expect(folk.asked).toBe(0)
    folk.owes = true
    hands.press(folk.at.col, far.row, false)
    run(1)
    expect(folk.asked).toBe(1)
  })

  test('have it from his arms at once, by one key or one click, and nothing lies on the ground', () => {
    for (const how of ['key', 'click', 'click from afar'] as const) {
      const { yard, hands, run, folk, far, pilot } = met()
      folk.takes = true
      pilot.put({ col: folk.at.col - (how === 'click from afar' ? 120 : 24), row: far.row }, null)
      hands.held.raise({ kind: 'iron', shape: 2, id: 4 }, pilot.col, pilot.row - 24)
      if (how === 'key') {
        run(0.02, { pressed: true })
      } else {
        hands.press(folk.at.col, seenAt(scene().here, folk.at) - 7, false)
      }
      run(how === 'click from afar' ? 3 : 0.05)
      expect([how, ...folk.got]).toEqual([how, 'iron'])
      expect(hands.held.item).toBeNull()
      expect(yard.things).toEqual([])
      expect(hands.errand).toBeNull()
    }
  })

  test('who will not have it leave it in his arms', () => {
    const { yard, hands, run, folk, far, pilot } = met()
    folk.takes = false
    pilot.put({ col: folk.at.col - 24, row: far.row }, null)
    hands.held.raise({ kind: 'iron', shape: 2, id: 4 }, pilot.col, pilot.row - 24)
    run(0.5, { pressed: true })
    expect(hands.held.item?.kind).toBe('iron')
    expect(yard.things).toEqual([])
  })

  test('take none of the pieces she grows by, not even as a gift: he keeps it in his arms', () => {
    const { table, yard, hands, run, folk, far } = met()
    for (const { piece } of Object.values(GROWTHS)) {
      hands.held.empty()
      hands.held.raise({ kind: piece, shape: 0, id: NO_ID }, far.col, far.row)
      expect(hands.press(folk.at.col, far.row, false)).toBe(true)
      run(3)
      expect(hands.held.item?.kind).toBe(piece)
    }
    expect(folk.refused).toBe(Object.keys(GROWTHS).length)
    expect(yard.things).toEqual([])
    expect(table.laid).toEqual([])
  })

  test('hand it back as it was, and iron that was not given comes home with him', () => {
    const { table, yard, hands, run, far, needs } = met()
    table.give({ kind: 'iron', shape: 2, id: NO_ID, given: true }, far)
    run(2)
    expect(yard.things[0]).toMatchObject({ kind: 'iron', shape: 2, id: NO_ID })
    expect(table.laid).toEqual([])
    hands.hold.gather()
    run(3)
    expect(needs.hold).toEqual([2])
  })

  test('what they took is gone from this ground for good, and ages bury the rest', () => {
    const { table, yard, finds, far } = met()
    yard.things.push(lies({ ...far, id: 4, given: true }))
    table.take(yard.things[0])
    expect(yard.things).toEqual([])
    expect(new Finds(finds.state).gone(KEY, 4)).toBe(true)
    const iron = lies({ ...far })
    yard.things.push(lies({ kind: 'jar', id: GIVEN, laid: false, ...far }), lies({ kind: 'water', ...far }), iron)
    table.forget()
    expect(yard.things).toEqual([iron])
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

describe('one who lives here', () => {
  /* He bears a jar and has pressed one of them, who stands `off` from him; `moat`: with deep water all round. */
  function visit(moat: boolean) {
    const g = madeGround((col, row) => ({ wet: moat && Math.abs(Math.hypot(col - MIDDLE.col - 130, row - MIDDLE.row - 40) - 30) < 8 ? WET.deep : WET.land }))
    const s = afootOn(g, { col: MIDDLE.col + 40, row: MIDDLE.row + 40 })
    const { hands, bench } = s.works
    const who = { col: MIDDLE.col + 130, row: MIDDLE.row + 40 }
    const asked: unknown[] = []
    Object.assign(bench.folk, { at: () => ({ at: who, near: 26 }), owed: () => ({ at: who, near: 26 }), ask: (at: unknown) => asked.push(at) })
    const press = (laden: boolean): void => {
      if (laden) {
        hands.held.raise({ kind: 'jar', shape: 0, id: 990 }, s.pilot.col, s.pilot.row - 24)
        s.run(0.8)
      }
      s.step({ click: { x: s.here.x(who.col), y: s.here.y(who.row, who.col) } })
    }
    let shook = 0
    const run = (seconds: number, each: () => void = () => undefined): void => {
      for (let t = 0; t < seconds; t += DT) {
        each()
        s.step()
        shook += s.pilot.nay > 0 ? DT : 0
      }
    }
    return { ...s, hands, who, asked, press, run, home: s.run, shook: () => shook }
  }

  test('gets what is brought, and is followed when he walks on', () => {
    const s = visit(false)
    s.press(true)
    let far = Infinity
    s.run(12, () => {
      if (s.hands.held.item !== null) {
        s.who.row += 14 * DT
        far = Math.hypot(s.pilot.col - s.who.col, (s.pilot.row - s.who.row) / FORE)
      }
    })
    expect([s.hands.held.item, s.shook()]).toEqual([null, 0])
    expect(s.who.row).toBeGreaterThan(MIDDLE.row + 50)
    expect(far).toBeLessThan(28)
  })

  test('and waits for it a little way off is gone to at one press of the key', () => {
    const s = visit(false)
    let taken: number | null = null
    Object.assign(s.works.bench.folk, { waiting: () => ({ at: s.who, near: 26 }), take: (_: unknown, pilot: { col: number }) => {
      taken = s.who.col - pilot.col
      return true
    } })
    s.hands.held.raise({ kind: 'jar', shape: 0, id: 990 }, s.pilot.col, s.pilot.row - 24)
    s.home(0.8)
    expect(s.who.col - s.pilot.col).toBeGreaterThan(40)
    s.input.took = (key) => key === 'KeyE'
    s.step()
    s.input.took = () => false
    expect(s.hands.held.item).not.toBeNull()
    s.home(5)
    expect(s.hands.held.item).toBeNull()
    expect(taken).toBeLessThan(27)
  })

  test('and waits for it takes it though the thing hangs before him, and also by a click on the thing', () => {
    for (const away of [16, 0]) {
      const s = visit(false)
      let taken = 0
      Object.assign(s.who, { col: s.pilot.col + 16, row: s.pilot.row })
      const at = { at: s.who, near: 26 }
      Object.assign(s.works.bench.folk, { at: () => (away > 0 ? at : null), waiting: () => at, take: () => (taken += 1) > 0 })
      s.hands.held.raise({ kind: 'jar', shape: 0, id: 990 }, s.pilot.col, s.pilot.row - 24)
      s.home(0.8)
      const things = s.works.bench.yard.things.length
      const [x, y] = [s.here.x(s.hands.held.at.x), s.here.flat(s.hands.held.at.y)]
      Object.assign(s.input, { mx: x, my: y, held: true })
      s.step({ click: { x, y } })
      s.input.held = false
      s.home(1)
      expect([s.hands.held.item, taken, s.works.bench.yard.things.length]).toEqual([null, 1, things])
    }
  })

  test('beyond deep water is given up on the shore with one shake of the head, standing or walking about', () => {
    for (const laden of [true, false]) {
      for (const pace of [0, 7]) {
        const s = visit(true)
        s.press(laden)
        let t = 0
        s.run(9, () => { s.who.col += Math.cos((t += DT) * 1.3) * pace * DT })
        expect(s.shook()).toBeCloseTo(NAY.s, 1)
        expect([s.pilot.goal, s.hands.held.item?.kind, s.asked.length]).toEqual([null, laden ? 'jar' : undefined, 0])
        const { col } = s.pilot
        s.run(2)
        expect(s.pilot.col).toBe(col)
      }
    }
  })

  test('is forgotten when he is sent home by the smoke, or elsewhere', () => {
    for (const laden of [true, false]) {
      const s = visit(false)
      s.press(laden)
      s.run(0.4)
      s.afoot.send(null)
      expect(s.home(20)).toBe(true)
      expect([s.hands.held.item?.kind, s.asked.length]).toEqual([laden ? 'jar' : undefined, 0])
      const far = visit(false)
      far.press(laden)
      far.run(0.4)
      const to = { col: MIDDLE.col - 90, row: MIDDLE.row + 60 }
      far.afoot.send(to)
      far.run(12)
      expect(Math.hypot(far.pilot.col - to.col, far.pilot.row - to.row)).toBeLessThan(6)
      expect(far.shook()).toBe(0)
    }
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

  test('to a place beyond deep water ends on the shore, where he shakes his head until he is sent on', () => {
    const { here, ship, works: { bench } } = scene()
    const afoot = new Afoot(here, ship, bench.puffs, bench.tracks, () => false)
    const works = new Works({ ...bench, pilot: afoot.pilot })
    const { pilot } = afoot
    bench.yard.things.length = 0
    pilot.put({ col: ship.col + 40, row: ship.row + 40 }, null)
    const to = { col: ship.col + 130, row: ship.row + 40 }
    const g = here.ground!
    here.ground = { ...g, wet: g.wet.map((w, o) => (Math.abs(Math.hypot((o % g.w) - to.col, Math.floor(o / g.w) - to.row) - 30) < 8 ? 3 : w)) }
    const input: Input = Object.assign(Object.create(Input.prototype), { mx: 0, my: 0, held: false, down: () => 0, took: () => false })
    let shook = 0
    const run = (seconds: number, click: { x: number; y: number } | null, y = 0): void => {
      for (let k = 0; k < seconds / DT; k++) {
        afoot.step(DT, { x: 0, y, keys: y !== 0, click: k === 0 ? click : null, held: false, rise: false, act: false, rest: false }, input, works, () => false)
        shook += pilot.nay > 0 ? DT : 0
      }
    }
    run(5, { x: here.x(to.col), y: here.y(to.row, to.col) })
    expect(shook).toBeCloseTo(NAY.s, 1)
    expect(Math.hypot(pilot.col - to.col, pilot.row - to.row)).toBeLessThan(60)
    run(3.4, { x: here.x(to.col), y: here.y(to.row, to.col) })
    pilot.nay = NAY.s
    run(DT, null, 1)
    expect(pilot.nay).toBe(0)
  })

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

  test('one click on her with something in his arms brings both aboard', () => {
    for (const kind of ['water', 'iron'] as const) {
      const { here, ship, needs, works: { bench } } = scene()
      const afoot = new Afoot(here, ship, bench.puffs, bench.tracks, () => false)
      const works = new Works({ ...bench, pilot: afoot.pilot })
      afoot.pilot.put({ col: ship.col + 30, row: ship.row + 24 }, null)
      works.hands.held.raise({ kind, shape: 2, id: -1 }, ship.col + 30, ship.row)
      const input: Input = Object.assign(Object.create(Input.prototype), { mx: here.x(ship.col), my: here.y(ship.row, ship.col) - 15, held: false, down: () => 0, took: () => false })
      let home = false
      for (let k = 0; k < 8 / DT && !home; k++) {
        const at = k === 0 ? { x: input.mx, y: input.my } : null
        home = afoot.step(DT, { x: 0, y: 0, keys: false, click: at, held: false, rise: false, act: false, rest: false }, input, works, () => true)
      }
      expect({ kind, home, bears: works.hands.held.item?.kind }).toEqual({ kind, home: true, bears: kind })
      const air = needs.air
      works.hands.stow()
      expect(works.hands.held.item).toBeNull()
      expect(kind === 'iron' ? needs.hold.length : Number(needs.air >= air)).toBe(1)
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
