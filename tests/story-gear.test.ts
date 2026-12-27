import { describe, expect, test } from 'bun:test'
import type { RigPrep } from '../src/render/closeBodyRig'
import { Answerers } from '../src/story/force/answerers'
import type { Blow, Target } from '../src/story/force/force'
import { BLOWS } from '../src/story/force/force.constants'
import { Needs } from '../src/story/flight/needs'
import type { Input } from '../src/story/flight/input'
import { fromShip, strokeOf } from '../src/story/gear/aboard'
import { Gear } from '../src/story/gear/gear'
import { PIECES, STAGES, type GearRow } from '../src/story/gear/pieces.constants'
import { seenAt } from '../src/story/hands/bench'
import type { Hands } from '../src/story/hands/hands'
import { ARM, TORCH } from '../src/story/hands/hands.constants'
import { Finds, noFinds } from '../src/story/hands/finds'
import { NO_ID, type Thing } from '../src/story/hands/things/load'
import { Seam, type Reach } from '../src/story/hands/weld/seam'
import { Works } from '../src/story/hands/works'
import { pass, quit } from '../src/story/hands/things/parting'
import { Melting } from '../src/story/hands/weld/melting'
import { noYard } from '../src/story/hands/yard/yard'
import { Puffs } from '../src/story/land/craft/puffs'
import { Shuttle } from '../src/story/land/craft/shuttle'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { FORE, MIDDLE } from '../src/story/land/ground/ground.constants'
import { Here, type Cell } from '../src/story/land/here'
import { LADDER } from '../src/story/land/land.constants'
import { Pilot } from '../src/story/land/pilot/pilot'
import { MAP } from '../src/story/land/spot'
import { Tracks } from '../src/story/land/view/tracks'
import { samplePlanet } from '../src/surface'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { afootOn, madeGround } from './helpers/storyAfoot'

const DT = 1 / 60
const PREP: RigPrep = { planet: samplePlanet('barren', 77), cls: 'barren', starSeed: 77, seedIndex: 1, tempK: 300, look: { ...NEUTRAL_LOOK } }
const GROUND = bakeGround({ prep: PREP, cell: 30 * MAP.cols + 60, find: true, people: null, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0 })

/* A piece that only a test has: one row. */
const BAR: GearRow = { forces: ['push'], reach: 4, strength: 60 }
const TABLE = { ...PIECES, bar: BAR }
const bar = (): Gear => {
  const gear = new Gear(TABLE)
  gear.wear('bar', 'belt1')
  return gear
}
const aims = (some: Partial<Record<string, Partial<Target>>>) => (force: string): Target | null => {
  const t = some[force]
  return t === undefined ? null : (t as Target)
}

describe('what he wears', () => {
  test('answers with the piece for the nearest thing, and with the one in hand if that answers at all', () => {
    const gear = new Gear({ ...TABLE, saw: { forces: ['cut'], reach: 4, strength: 1 }, pick: { forces: ['pull'], reach: 4, strength: 1 } })
    gear.wear('bar', 'belt1')
    gear.wear('saw', 'belt2')
    gear.wear('pick', 'belt3')
    expect(gear.pick(aims({ cut: { off: 5 }, push: { off: 2 } }))?.use.piece).toBe('bar')
    expect(gear.pick(aims({ cut: { off: 1 }, push: { off: 2 } }))?.use.piece).toBe('saw')
    gear.choose(1)
    expect(gear.pick(aims({ cut: { off: 1 }, push: { off: 2 } }))?.use.piece).toBe('bar')
    expect(gear.pick(aims({ cut: { off: 1 } }))?.use.piece).toBe('saw')
    expect(gear.pick(aims({}))).toBeNull()
  })

  test('something is always in his hand: the torch at first, then what he found last, until he takes another', () => {
    const gear = new Gear(TABLE)
    expect(gear.chosen).toBe('torch')
    gear.choose(1)
    expect(gear.chosen).toBe('torch')
    gear.wear('bar', 'belt1')
    expect(gear.chosen).toBe('bar')
    gear.choose(1)
    gear.choose(3)
    expect(gear.chosen).toBe('bar')
    gear.wear('bar', 'belt2')
    expect(gear.chosen).toBe('bar')
    gear.choose(0)
    gear.wear('bar', 'belt2')
    expect(gear.chosen).toBe('torch')
    gear.choose(2)
    gear.wear('bar', 'back')
    expect(gear.chosen).toBe('torch')
  })

  test('what is in his hand is kept with the rest', () => {
    const gear = bar()
    for (const [n, piece] of [[1, 'bar'], [0, 'torch']] as const) {
      gear.choose(n)
      const again = new Gear(TABLE)
      again.restore(structuredClone(gear.state))
      expect(again.chosen).toBe(piece)
      expect(again.state).toEqual(gear.state)
    }
    const other = new Gear(TABLE)
    other.restore({ worn: {}, stage: {}, hatch: [], inHand: 'belt1' })
    expect(other.chosen).toBe('torch')
  })

  test('the torch is not turned on the living, nor does one of them stand in its way', () => {
    const all = new Answerers()
    const at = { col: 0, row: 0 }
    const [who, seam] = [{ at, off: 0, stand: at, near: () => true, hit: () => undefined, harms: true }, { at, off: 5, stand: at, near: () => true, hit: () => undefined }]
    all.add({ aim: () => who })
    const pick = (gear: Gear): Target | undefined => gear.pick((force, spare) => all.aim(force, 0, 0, spare))?.target
    expect(pick(new Gear())).toBeUndefined()
    const gear = bar()
    gear.choose(0)
    expect(pick(gear)).toBeUndefined()
    gear.choose(1)
    expect(pick(gear)).toBe(who)
    all.add({ aim: (force) => (force === 'heat' ? seam : null) })
    expect(pick(new Gear())).toBe(seam)
  })

  test('goes on and comes off by place, and is kept once it is not what he began with', () => {
    const gear = new Gear({ ...TABLE, saw: { forces: ['cut'], reach: 4, strength: 1 } })
    expect(gear.state).toBeUndefined()
    expect([gear.at('hand'), gear.wear('ball', 'belt1'), gear.wear('torch', 'belt2'), gear.wear('bar', 'hand'), gear.wear('nothing', 'belt1')]).toEqual(['torch', false, false, false, false])
    expect(gear.wear('bar', 'belt1')).toBe(true)
    expect(gear.wear('saw', 'belt1')).toBe(true)
    expect([gear.at('belt1'), gear.hung]).toEqual(['saw', ['bar']])
    expect(gear.wear('bar', 'belt2')).toBe(true)
    expect(gear.hung).toEqual([])
    for (let k = 0; k < STAGES + 2; k++) {
      gear.advance('bar')
    }
    expect([gear.stageOf('bar'), gear.stageOf('saw')]).toEqual([STAGES, 1])
    const again = new Gear()
    again.restore(structuredClone(gear.state))
    expect(again.state).toEqual(gear.state as NonNullable<Gear['state']>)
    again.restore(undefined)
    expect([again.state, again.at('hand'), again.at('belt1')]).toEqual([undefined, 'torch', null])
  })
})

describe('her pieces', () => {
  const row = PIECES.hooks
  const from = { col: 0, row: 0 }
  const got: Blow[] = []
  const thing = (more: Partial<Target> = {}): Target => ({ at: { col: 3, row: 4 }, off: 0, stand: from, near: () => true, hit: (blow) => { got.push(blow) }, ...more })

  test('take hold of what lies by her with no hand, by the row’s reach and strength, and of none that lives', () => {
    const gear = new Gear()
    const all = new Answerers()
    const asked: number[] = []
    let lies = thing()
    all.add({ aim: (force, _x, _y, reach) => (asked.push(reach), force === 'pull' ? lies : null) })
    const turn = (place: 'belly' | 'nose' = 'belly'): boolean => fromShip(gear, place, (force, spare, reach) => all.aim(force, 0, 0, spare, reach), from, DT)
    expect([turn('nose'), turn()]).toEqual([false, true])
    expect(asked).toEqual([row.reach])
    expect(got).toEqual([{ force: 'pull', at: { col: 3, row: 4 }, dir: { x: 0.6, y: 0.8 }, reach: row.reach, strength: row.strength, by: 'ship' }])
    lies = thing({ near: () => false })
    expect(turn()).toBe(false)
    lies = thing({ harms: true })
    expect([turn(), fromShip(gear, 'belly', () => lies, from, DT), got.length]).toEqual([false, false, 1])
    expect([strokeOf(gear, 'belly', 'heat'), strokeOf(gear, 'nose', 'pull')]).toEqual([null, null])
  })

  test('that are built into her are worn and not written down', () => {
    const gear = new Gear()
    gear.advance('hooks')
    expect(gear.state).toEqual({ worn: { hand: 'torch' }, stage: { hooks: 2 }, hatch: [] })
    const again = new Gear()
    again.restore(structuredClone(gear.state))
    expect(again.at('belly')).toBe('hooks')
  })
})

function scene(gear?: Gear) {
  const here = new Here()
  here.ground = GROUND
  const ship = new Shuttle()
  ship.z.put(0)
  const pilot = new Pilot()
  pilot.put({ col: ship.col, row: ship.row + 40 }, null)
  const works = new Works({ here, ship, pilot, needs: new Needs(), finds: new Finds(noFinds(null)), puffs: new Puffs(), tracks: new Tracks(), yard: noYard(), gear, water: () => null, sow: () => undefined, worldOf: () => null, folk: { at: () => null, owed: () => null, ask: () => undefined, owedBy: () => null, waiting: () => null, take: () => null, flying: () => [], refuse: () => undefined, among: () => false, beside: () => false } })
  works.arrive(GROUND, PREP, { sysId: 5, slot: 3, moon: -1, spot: GROUND.spot })
  const { hands } = works
  const { things } = works.bench.yard
  things.length = 0
  const still: Reach = { x: -999, y: -999, held: false, key: false, pressed: false, wx: 0, wy: 0 }
  const run = (s: number, r: Partial<Reach> = {}): void => {
    for (let k = 0; k < s / DT; k++) {
      hands.step(DT, { ...still, ...r, pressed: k === 0 && r.pressed === true, tooled: k === 0 && r.tooled === true, pick: k === 0 ? r.pick : -1 })
      if (!hands.busy) {
        pilot.step(DT, 0, 0, here, works.blocked)
      }
      hands.rest(DT)
    }
  }
  const iron = (dx: number, dy = 0): Thing => {
    const k: Thing = { kind: 'iron', shape: 0, id: NO_ID, col: pilot.col + dx, row: pilot.row + dy, air: null }
    things.push(k)
    return k
  }
  const press = (k: Thing): { x: number; y: number } => {
    const at = { x: k.col, y: seenAt(here, k) - 2 }
    hands.press(at.x, at.y, false)
    return at
  }
  return { here, ship, pilot, works, hands, run, iron, press }
}

describe('gear in the hands', () => {
  test('nothing that gear answers is taken as before; with a piece for it he walks up and uses it while the button is down', () => {
    const bare = scene()
    bare.iron(20)
    bare.press(bare.works.bench.yard.things[0])
    expect(bare.hands.held.item?.kind).toBe('iron')

    const s = scene(bar())
    const k = s.iron(90)
    const from = k.col
    const at = s.press(k)
    s.run(0.1, { ...at, held: true })
    expect(k.col).toBe(from)
    s.run(3, { ...at, held: true })
    expect(s.hands.held.item).toBeNull()
    expect(k.col).toBeGreaterThan(from + 8)
  })

  test('a short press on what can be taken anyway takes it, near or far, and drawn away it is carried', () => {
    const s = scene(bar())
    const k = s.iron(20)
    const at = s.press(k)
    s.run(0.1, { ...at, held: true })
    expect(s.hands.held.item).toBeNull()
    s.run(0.05, at)
    expect(s.hands.held.item?.kind).toBe('iron')

    const far = scene(bar())
    const off = far.iron(90)
    far.run(0.05, far.press(off))
    far.run(5)
    expect(far.hands.held.item?.kind).toBe('iron')

    const pull = scene(bar())
    const drawn = pull.iron(20)
    const from = pull.press(drawn)
    pull.run(0.05, { x: from.x, y: from.y - ARM.still - 2, held: true })
    expect([pull.hands.held.item?.kind, pull.hands.held.grip]).toEqual(['iron', true])
  })

  test('held on what can be taken anyway, it is worked on and never taken', () => {
    const s = scene(bar())
    const k = s.iron(20)
    const at = s.press(k)
    let taken = false
    for (let i = 0; i < 60; i++) {
      s.run(DT, { ...at, held: true })
      taken ||= s.hands.held.item !== null
    }
    s.run(0.1)
    expect(taken).toBe(false)
    expect(k.col).toBeGreaterThan(s.pilot.col)
    expect(s.hands.held.item).toBeNull()
  })

  test('what gets away while the button is down is gone after', () => {
    const s = scene(bar())
    const k = s.iron(20)
    const from = { col: s.pilot.col, iron: k.col }
    s.run(6, { ...s.press(k), held: true })
    expect(k.col).toBeGreaterThan(from.iron + ARM.reach * 2)
    expect(s.pilot.col).toBeGreaterThan(from.col + ARM.reach)

    const key = scene(bar())
    const near = key.iron(14)
    key.run(0.2)
    key.pilot.look = 0
    const stood = key.pilot.col
    key.run(4, { key: true, tooled: true })
    expect([key.pilot.col, key.hands.busy, near.col > stood + ARM.reach]).toEqual([stood, false, true])
  })

  test('what moves while he walks to it is followed', () => {
    const s = scene(bar())
    const at = { col: s.pilot.col + 60, row: s.pilot.row }
    let began = 0
    s.hands.answerers.add({ aim: (force) => (force === 'push' ? { at, off: 0, get stand() { return { col: at.col, row: at.row } }, near: (from) => Math.hypot(from.col - at.col, from.row - at.row) < 12, begin: () => began++, hit: () => undefined } : null) })
    s.hands.press(at.col, seenAt(s.here, at), false)
    s.run(0.5, { held: true })
    at.col += 60
    s.run(5, { held: true })
    expect([began, s.pilot.col > at.col - 20]).toEqual([1, true])
  })

  test('a short click from afar only brings him there', () => {
    const s = scene(bar())
    const at = { col: s.pilot.col + 90, row: s.pilot.row }
    let began = 0
    s.hands.answerers.add({ aim: (force) => (force === 'push' ? { at, off: 0, stand: at, near: (from) => from.col > at.col - 20, begin: () => began++, hit: () => undefined } : null) })
    s.hands.press(at.col, seenAt(s.here, at), false)
    s.run(4)
    expect(s.pilot.col).toBeGreaterThan(at.col - 20)
    expect([began, s.hands.busy]).toEqual([0, false])
  })

  test('a seam pressed from afar is walked to and welded, and only iron answers a push', () => {
    const s = scene(bar())
    const ball: Thing = { kind: 'water', shape: 0, id: NO_ID, col: s.pilot.col + 20, row: s.pilot.row, air: null }
    s.works.bench.yard.things.push(ball)
    expect(s.hands.pickAt(ball.col, seenAt(s.here, ball) - 2)).toBeNull()
    s.hands.spots.seams.push(new Seam('window', { kind: 'iron', shape: 0, id: NO_ID }))
    const at = s.hands.spots.at('window')
    const stand = s.hands.spots.stand('window')
    s.pilot.put({ col: stand.col + 60, row: stand.row + 20 }, null)
    s.hands.press(at.x, at.y, false)
    s.run(5, { ...at, held: true })
    expect(s.hands.busy).toBe(true)
    expect(Math.hypot(s.pilot.col - stand.col, s.pilot.row - stand.row)).toBeLessThan(30)
  })

  test('toward where he looks the hand\'s key takes and the tool\'s key uses gear', () => {
    const s = scene(bar())
    const k = s.iron(14)
    const from = k.col
    s.run(0.2)
    s.pilot.look = 0
    s.run(0.5, { key: true, tooled: true })
    expect(s.hands.held.item).toBeNull()
    expect(k.col).toBeGreaterThan(from + 8)

    const hand = scene(bar())
    hand.iron(14)
    hand.run(0.2)
    hand.pilot.look = 0
    hand.run(0.15, { pressed: true })
    expect(hand.hands.held.item?.kind).toBe('iron')
  })

  test('a villager who is owed a thing is asked by a short press, and gear is turned on him only held and taken in hand', () => {
    const s = scene(bar())
    const who = { col: s.pilot.col + 20, row: s.pilot.row }
    const at = { x: who.col, y: seenAt(s.here, who) }
    let asked = 0
    let struck = 0
    Object.assign(s.works.bench.folk, { owed: () => ({ at: who, near: 40 }), ask: () => asked++ })
    s.hands.answerers.add({ aim: (force) => (force === 'push' ? { at: who, off: 0, stand: who, near: () => true, harms: true, hit: () => struck++ } : null) })
    const press = (held: number, taken: boolean): number[] => {
      s.hands.gear.choose(taken ? 1 : 0)
      asked = 0
      struck = 0
      s.hands.press(at.x, at.y, false)
      s.run(held, { ...at, held: true })
      s.run(1)
      return [asked, Math.sign(struck)]
    }
    expect(press(2, false)).toEqual([1, 0])
    expect(press(0.1, true)).toEqual([1, 0])
    expect(press(2, true)).toEqual([0, 1])
  })

  test('where a press means nothing without gear it answers at once, and on water or on her the short press keeps its own', () => {
    let began = 0
    const spot = (s: ReturnType<typeof scene>) => {
      const at = { col: s.pilot.col + 90, row: s.pilot.row }
      s.hands.answerers.add({ aim: (force) => (force === 'push' ? { at, off: 0, stand: at, near: () => true, begin: () => began++, hit: () => undefined } : null) })
      return { x: at.col, y: seenAt(s.here, at) }
    }
    const dry = scene(bar())
    const p = spot(dry)
    dry.hands.press(p.x, p.y, false)
    dry.run(DT, { ...p, held: true })
    expect(began).toBe(1)

    const wet = scene(bar())
    Object.assign(wet.works.bench, { water: () => 'water' })
    const q = spot(wet)
    expect(wet.hands.press(q.x, q.y, false)).toBe(true)
    wet.run(0.05)
    expect([began, wet.pilot.goal === null]).toEqual([1, false])

    const home = scene(bar())
    const r = spot(home)
    home.hands.press(r.x, r.y, true)
    home.run(0.05)
    expect([began, home.hands.homeward]).toEqual([1, true])
  })

  test('a seam is welded from the press on, with no wait to see whether it is held', () => {
    const s = scene()
    s.hands.spots.seams.push(new Seam('window', { kind: 'iron', shape: 0, id: NO_ID }))
    const at = s.hands.spots.at('window')
    s.pilot.put(s.hands.spots.stand('window'), null)
    s.hands.press(at.x, at.y, true)
    s.run(DT, { ...at, held: true })
    expect(s.hands.busy).toBe(true)
  })

  test('with the torch in hand the tool\'s key welds what empty hands would', () => {
    const run = (taken: boolean): { busy: boolean; held: string | null; reach: number } => {
      const s = scene()
      s.hands.spots.seams.push(new Seam('window', { kind: 'iron', shape: 0, id: NO_ID }))
      const h = s.hands.spots.at('window')
      const stand = s.hands.spots.stand('window')
      const reach = (): number => Math.hypot(h.x - s.pilot.col, h.y - seenAt(s.here, s.pilot) + ARM.breast)
      for (let row = stand.row - 30; row < stand.row + 60 && !(reach() > TORCH.near + 1 && reach() < TORCH.key - 2); row++) {
        s.pilot.put({ col: h.x + 34, row }, null)
      }
      const off = reach()
      s.iron(-12)
      s.run(0.2)
      s.pilot.look = Math.PI
      s.run(0.1, { pick: taken ? 0 : -1 })
      s.run(0.5, { key: true, tooled: true })
      return { busy: s.hands.busy, held: s.hands.held.item?.kind ?? null, reach: off }
    }
    const bare = run(false)
    expect(bare.reach).toBeGreaterThan(TORCH.near)
    expect(bare.reach).toBeLessThan(TORCH.key)
    expect([bare.busy, bare.held]).toEqual([true, null])
    expect(run(true)).toEqual(bare)
  })

  test('a seam by him is welded by the tool\'s key at once, with the torch in hand or not', () => {
    for (const pick of [-1, 0]) {
      const s = scene()
      s.hands.spots.seams.push(new Seam('window', { kind: 'iron', shape: 0, id: NO_ID }))
      s.pilot.put(s.hands.spots.stand('window'), null)
      const at = s.hands.spots.at('window')
      s.pilot.look = Math.atan2((at.y - seenAt(s.here, s.pilot) + ARM.breast / 2) / FORE, at.x - s.pilot.col)
      s.run(DT, { pick })
      s.run(DT, { key: true, tooled: true })
      expect(s.hands.busy).toBe(true)
    }
  })

  test('with another thing in hand that answers a seam by him is welded unless that thing is at hand', () => {
    const run = (near: boolean, held: number): { seam: boolean; used: boolean } => {
      const s = scene(bar())
      s.hands.spots.seams.push(new Seam('window', { kind: 'iron', shape: 0, id: NO_ID }))
      s.pilot.put(s.hands.spots.stand('window'), null)
      const at = { col: s.pilot.col + 20, row: s.pilot.row }
      let used = false
      s.hands.answerers.add({ aim: (force) => (force === 'push' ? { at, off: 0, stand: at, near: () => near, hit: () => (used = true) } : null) })
      s.run(DT, { pick: 1 })
      s.run(DT, { key: true, tooled: true })
      const first = s.hands.use.target instanceof Melting
      s.run(held, { key: true })
      return { seam: first || s.hands.use.target instanceof Melting, used }
    }
    expect(run(true, 1)).toEqual({ seam: false, used: true })
    expect(run(false, 1)).toEqual({ seam: true, used: false })
  })

  test('the hand\'s key forgets a press still waiting, so what it lifts is not lost under another', () => {
    const s = scene(bar())
    const k = s.iron(26)
    const other = s.iron(-12)
    other.kind = 'water'
    s.run(0.2)
    s.pilot.look = Math.PI
    const at = s.press(k)
    s.run(0.05, { ...at, held: true })
    s.run(DT, { ...at, held: true, pressed: true })
    s.run(0.5, at)
    expect([s.hands.held.item?.kind, s.works.bench.yard.things]).toEqual(['water', [k]])
  })

  const working = (hands: Hands, at: Cell): void => {
    hands.wield({ use: { piece: 'torch', force: 'heat' }, target: { at, off: 0, stand: at, near: () => true, hit: () => undefined } }, null)
    expect(hands.busy).toBe(true)
  }

  test('what he works at is let go when his hands are taken up otherwise', () => {
    for (const end of [(h: Hands) => h.drop(), (h: Hands) => h.stow(), quit, pass, (h: Hands) => h.halt()]) {
      const s = scene()
      working(s.hands, { col: s.pilot.col, row: s.pilot.row })
      end(s.hands)
      expect(s.hands.busy).toBe(false)
    }
    const loaded = scene()
    working(loaded.hands, { col: loaded.pilot.col, row: loaded.pilot.row })
    loaded.hands.held.raise({ kind: 'iron', shape: 0, id: NO_ID }, loaded.pilot.col, loaded.pilot.row)
    loaded.run(DT, { key: true })
    expect(loaded.hands.busy).toBe(false)
  })

  test('a press not yet told short from held is forgotten with the rest', () => {
    const s = scene(bar())
    const k = s.iron(20)
    const at = s.press(k)
    s.hands.drop()
    s.run(1, { ...at, held: true })
    s.run(0.1)
    expect([s.hands.held.item, s.hands.busy, k.air]).toEqual([null, false, null])
  })

  test('he lets go of it when he goes aboard', () => {
    const { step, works, pilot, ship, input } = afootOn(madeGround(() => ({})), { col: MIDDLE.col, row: MIDDLE.row })
    const door = { col: ship.col, row: ship.row + LADDER.row }
    pilot.put(door, null)
    Object.assign(input, { held: true })
    works.hands.wield({ use: { piece: 'torch', force: 'heat' }, target: { at: door, off: 0, stand: door, near: () => true, hit: () => undefined } }, { x: 0, y: 0 })
    step()
    expect(works.hands.busy).toBe(true)
    expect(step({ y: -1 })).toBe(true)
    expect(works.hands.busy).toBe(false)
  })

  test('a number takes a piece in hand, and it stays there through a load in his arms and when he leaves', () => {
    const s = scene(bar())
    s.run(0.1, { pick: 0 })
    expect(s.hands.gear.chosen).toBe('torch')
    s.run(0.1, { pick: 1 })
    s.run(0.1, { pick: 1 })
    expect(s.hands.gear.chosen).toBe('bar')
    const k = s.iron(20)
    s.run(0.1, s.press(k))
    s.run(0.1)
    expect(s.hands.held.item?.kind).toBe('iron')
    expect(s.hands.gear.chosen).toBe('bar')
    quit(s.hands)
    expect(s.hands.gear.chosen).toBe('bar')
  })

  test('the keys 1 to 4 are read as numbers from 0', () => {
    const { works } = scene()
    const reach = (code: string): number | undefined => works.reach({ mx: 0, my: 0, held: false, down: () => 0, took: (k: string) => k === code } as unknown as Input, 0, 0).pick
    expect(['Digit1', 'Digit4', 'KeyF'].map(reach)).toEqual([0, 3, -1])
  })
})

describe('a piece is one row in truth', () => {
  test('the ball bursts with its own row, and the torch burns with its', () => {
    const row: GearRow = { forces: ['water', 'grow'], load: true, reach: 33, strength: 7 }
    const s = scene(new Gear({ ...TABLE, ball: row, torch: { ...PIECES.torch, reach: 9, strength: 5 } }))
    const got: Blow[] = []
    s.hands.answerers.add({ aim: () => null, around: (_, at) => [{ at, off: 0, stand: at, near: () => true, hit: (b) => got.push(b) }] })
    s.hands.loose.toss({ kind: 'water', shape: 0, id: NO_ID }, { col: s.pilot.col + 30, row: s.pilot.row }, { z: 20, vc: 0, vr: 0, vz: 0 })
    s.run(2)
    expect(got.map((b) => [b.force, b.reach, b.strength])).toEqual([['water', 33, 7], ['grow', 33, 7]])

    const strokes: number[][] = []
    s.hands.use.begin = (_, stroke) => void strokes.push([stroke.reach, stroke.strength])
    s.hands.spots.seams.push(new Seam('window', { kind: 'iron', shape: 0, id: NO_ID }))
    s.hands.torch.light(s.hands.spots.seams[0], null)
    expect(strokes).toEqual([[9, 5]])
  })
})

describe('a blow of the world', () => {
  test('a ball of water sends water where it bursts', () => {
    const s = scene()
    const got: Blow[] = []
    s.hands.answerers.add({ aim: () => null, around: (_, at, reach) => [{ at, off: 0, stand: at, near: () => true, hit: (b) => got.push({ ...b, reach }) }] })
    s.hands.loose.toss({ kind: 'water', shape: 0, id: NO_ID }, { col: s.pilot.col + 30, row: s.pilot.row }, { z: 20, vc: 0, vr: 0, vz: 0 })
    s.run(2)
    expect(got.length).toBe(1)
    expect(got[0]).toMatchObject({ force: 'water', by: 'pilot', reach: PIECES.ball.reach, at: { col: s.pilot.col + 30, row: s.pilot.row } })
  })

  test('a push throws loose iron away from where it came', () => {
    const s = scene()
    const left = s.iron(-10, 20)
    const right = s.iron(10, 20)
    const far = s.iron(200, 20)
    const were = [left.col, right.col, far.col]
    s.hands.answerers.send({ force: 'push', at: { col: s.pilot.col, row: s.pilot.row + 20 }, dir: { x: 0, y: 0 }, reach: 20, strength: 60, by: 'world' })
    s.run(BLOWS.moment + 3)
    expect(left.col).toBeLessThan(were[0] - 8)
    expect(right.col).toBeGreaterThan(were[1] + 8)
    expect(far.col).toBe(were[2])
  })
})
