import { afterAll, beforeAll, expect, test } from 'bun:test'
import { BeltBook } from '../src/story/belt/kept'
import { hollow, mend, type Great, type Lode } from '../src/story/belt/family'
import { Greats } from '../src/story/belt/greats'
import { groundOf, standOn } from '../src/story/belt/rock/ground'
import { Pieces } from '../src/story/belt/rock/pieces'
import { PASSER } from '../src/story/belt/rock/rock.constants'
import type { BeltPost } from '../src/story/belt/beltPost'
import { rockCues } from '../src/story/belt/rock/rockCues'
import type { RockScene } from '../src/story/belt/rock/rockScene'
import type { Gear } from '../src/story/gear/gear'
import { PIECES, type GearRow } from '../src/story/gear/pieces.constants'
import { still, Walker } from '../src/story/station/walk/walker'
import { atBelt, beltOf, by, hung } from './helpers/beltRig'
import { begun, free, inside, stayOf, storyOf } from './helpers/postRig'
import { standInPage, type Rig } from './helpers/storyRig'

/* A whole star is made for each of them. */
const SLOW = 30_000

let left = (): void => undefined
beforeAll(() => { left = standInPage() })
afterAll(() => left())

const bookOf = (r: Rig): BeltBook => (inside(r.journey) as unknown as { belts: BeltBook }).belts

/* He is out on the rock she hangs on. */
function afoot(calm = false): { r: Rig; rock: RockScene } {
  const { r, belt } = hung(calm)
  r.press('KeyE')
  r.tick()
  return { r, rock: belt.rock as RockScene }
}

const wait = (r: Rig, s: number): void => {
  for (let k = 0; k < s * 60; k++) {
    r.tick()
  }
}

/* The pointer goes round the seam at so many cells a second, and says how long it took. */
function follow(r: Rig, rock: RockScene, lode: Lode, pace: number): number {
  const at = lode.x + (rock.walker.body.x < lode.x ? -20 : 20)
  rock.walker.put(at, Math.floor(rock.ground.roofAt(at)))
  const line = rock.walker.body.x < lode.x ? [...lode.line].reverse() : lode.line
  const point = (k: number): void => { Object.assign(r.input, { mx: rock.at.x + line[k].x, my: rock.at.y + line[k].y, seen: true, held: true }) }
  point(0)
  Object.assign(r.input, { clicked: true })
  let n = 0
  for (; n < 1200 && lode.there; n++) {
    const f = ((n / 60) * pace) / 2.4 / (line.length - 1)
    const back = f % 2
    point(Math.round((back > 1 ? 2 - back : back) * (line.length - 1)))
    r.tick()
  }
  r.input.held = false
  return n / 60
}

/* The pilot has freed the second lump, whole or broken, and it flies. */
function freed(pace = 26): { r: Rig; belt: BeltPost; rock: RockScene; lode: Lode } {
  const { r, rock } = afoot(true)
  const [, lode] = rock.rock.lodes
  follow(r, rock, lode, pace)
  expect([lode.there, rock.pieces.all.length]).toEqual([false, pace > 40 ? 3 : 1])
  return { r, belt: beltOf(r), rock, lode }
}

/* His hand has the first of what flies. */
function caught(r: Rig, { walker: { body }, pieces, carry }: RockScene): void {
  Object.assign(pieces.all[0], { x: body.x, y: body.y - 8, vx: 0, vy: 0, age: 2 })
  expect(r.until(() => carry.behind.length === 1, 60)).toBe(true)
}

/* What he tows goes into her. */
function stowed(r: Rig, { walker }: RockScene, ore: number): void {
  walker.start()
  r.press('KeyE')
  expect(r.until(() => bookOf(r).ore === ore, 200)).toBe(true)
}

/* A held Shift lets go of the rock. */
function shove(r: Rig, belt: ReturnType<typeof atBelt>['belt']): void {
  r.press('ShiftLeft')
  r.keys.add('ShiftLeft')
  expect(r.until(() => belt.mooring.state === 'free', 200)).toBe(true)
  r.keys.delete('ShiftLeft')
}

function letGo(r: Rig, belt: ReturnType<typeof atBelt>['belt'], rock: RockScene): void {
  rock.walker.put(rock.ground.plan.dock.out, rock.ground.plan.dock.sole)
  r.press('KeyE')
  expect(r.until(() => !rock.out, 60)).toBe(true)
  shove(r, belt)
  r.tick()
}

/* The same place read from a save: how the lump is there, what she has, what is out in space. */
function again(r: Rig, lode: Lode, rock: RockScene): { there: boolean; ore: number; strays: number; high: number } {
  const kept = JSON.parse(JSON.stringify(storyOf(r))) as ReturnType<typeof storyOf>
  expect(inside(r.journey).resume(kept, 0)).toBe(true)
  expect(r.until(() => free(r), 1500)).toBe(true)
  const { mooring: { family }, strays } = beltOf(r)
  const g = family[rock.rock.hue]
  const k = rock.rock.lodes.indexOf(lode)
  return { there: g.lodes[k].there, ore: bookOf(r).ore, strays: strays.all.length, high: g.line.top(lode.x) }
}

const speed = (r: Rig, g: Great): number => {
  const { ship } = stayOf(r).scene.flight
  return Math.hypot(ship.vx - g.vx, ship.vy - g.vy)
}

test('only a belt between the worlds has great rocks, and they are the same each time', () => {
  const { landings } = stayOf(begun())
  expect((landings as unknown as { ports: { belt: unknown } }).ports.belt).toBeNull()
  const line = (): string => JSON.stringify(atBelt().belt.mooring.family.map((g) => [g.r, g.hue, g.lodes.length, g.line.edge.length]))
  expect(line()).toBe(line())
}, SLOW)

test('slow and close her hooks take her; fast she is thrown back and is hurt', () => {
  const { r, belt } = hung()
  expect(belt.place).toBe('held')
  expect(speed(r, belt.mooring.by)).toBeLessThan(1)
  const other = atBelt()
  const g = other.belt.mooring.family[0]
  by(other.r, g, 3, 90)
  const { flight } = stayOf(other.r).scene
  const was = JSON.stringify(flight.needs.shown)
  other.r.tick()
  other.r.tick()
  for (let k = 0; k < 30; k++) {
    other.r.tick()
  }
  expect(other.belt.mooring.state).toBe('free')
  expect(JSON.stringify(flight.needs.shown)).not.toBe(was)
}, SLOW)

test('it is her belly piece that takes the rock: with a short one she passes it by', () => {
  const { r, belt } = atBelt()
  const { gear } = inside(r.journey) as unknown as { gear: Gear }
  const worn = gear as unknown as { table: Record<string, GearRow> }
  worn.table = { ...PIECES, hooks: { ...PIECES.hooks, reach: 0.5 } }
  by(r, belt.mooring.family.find((k) => k.lodes.length > 0) as Great, 4)
  wait(r, 2)
  expect(belt.mooring.state).toBe('free')
  worn.table = PIECES
  expect(r.until(() => belt.mooring.state === 'held', 500)).toBe(true)
}, SLOW)

test('the sky turns with the rock, and stands still for calm eyes', () => {
  for (const calm of [false, true]) {
    const { r, belt } = hung(calm)
    const { star } = belt.rock as RockScene
    for (let k = 0; k < 240; k++) {
      r.tick()
    }
    expect((belt.rock as RockScene).star === star).toBe(calm)
  }
}, SLOW)

test('out on the cord the torch frees a lump, his hand takes it, and she has it', () => {
  const { r, belt } = hung()
  r.press('KeyE')
  r.tick()
  const rock = belt.rock as RockScene
  expect([rock.out, belt.place]).toEqual([true, 'hull'])
  const { walker, ground, pieces, carry } = rock
  const [, lode] = rock.rock.lodes
  walker.put(lode.x - 20, Math.floor(ground.roofAt(lode.x - 20)))
  r.tick()
  expect(belt.cues().some((c) => c.act === 'melt' && c.far !== true)).toBe(true)
  r.keys.add('KeyF')
  r.press('KeyF')
  expect(r.until(() => !lode.there, 900)).toBe(true)
  r.keys.delete('KeyF')
  expect(pieces.all.length).toBe(1)
  Object.assign(pieces.all[0], { x: walker.body.x, y: walker.body.y - 8, vx: 0, vy: 0 })
  expect(r.until(() => carry.behind.length === 1, 200)).toBe(true)
  walker.put(ground.plan.dock.out, ground.plan.dock.sole)
  r.press('KeyE')
  expect(r.until(() => bookOf(r).ore === 3, 200)).toBe(true)
  r.press('KeyE')
  expect(r.until(() => !rock.out, 60)).toBe(true)
  shove(r, belt)
  expect(r.until(() => belt.mooring.state === 'free' && !belt.shows, 200)).toBe(true)
}, SLOW)

test('off into space he draws himself home along his cord, with no one to fetch him', () => {
  const { r, belt } = hung()
  r.press('KeyE')
  r.tick()
  const rock = belt.rock as RockScene
  const { walker, fetcher, ground } = rock
  Object.assign(walker.body, { mode: 'air', x: 120, y: ground.plan.box.top - 60, vx: 20, vy: -40 })
  r.tick()
  expect(belt.cues().some((c) => c.act === 'haul')).toBe(true)
  r.keys.add('KeyE')
  for (let k = 0; k < 900 && walker.body.mode !== 'stand'; k++) {
    r.tick()
    expect(fetcher.state).toBe('waits')
  }
  expect([walker.body.mode, rock.byShip]).toEqual(['stand', true])
  expect(rock.under(9999)).toBe(Infinity)
}, SLOW)

test('he finds his way to every place on every rock, however steep', () => {
  for (const g of atBelt().belt.mooring.family) {
    const ground = groundOf(g.line)
    for (const to of [-200, -100, 44, 153, 200]) {
      const w = new Walker(ground, false)
      const goal = standOn(g, to)
      w.go(goal.x, goal.y)
      for (let k = 0; k < 900; k++) {
        w.step(1 / 60, still())
      }
      expect([w.body.mode, Math.abs(w.body.x - to) < 6]).toEqual(['stand', true])
    }
  }
}, SLOW)

test('a press on a far lump that is held sends him there, and the torch burns when he comes to it', () => {
  const { r, belt } = hung()
  r.press('KeyE')
  r.tick()
  const rock = belt.rock as RockScene
  const [, lode] = rock.rock.lodes
  Object.assign(r.input, { mx: rock.at.x + lode.x + 8, my: rock.at.y + lode.y, seen: true, held: true, clicked: true })
  expect(r.until(() => rock.working.on !== null && rock.torch.flame !== null && Math.hypot(rock.torch.flame.x - lode.x, rock.torch.flame.y - lode.y) < 24, 600)).toBe(true)
  r.input.held = false
  r.tick()
  expect(rock.working.on).toBeNull()
}, SLOW)

test('a lump that is let go hangs about its rock; gently she has it, fast it breaks', () => {
  for (const [pace, won] of [[4, 3], [60, 0]] as const) {
    const { r, belt } = atBelt()
    const { flight } = stayOf(r).scene
    const g = belt.mooring.by
    belt.strays.add(g, { is: 'lump1', reach: 0, x: 0, y: -900, vx: 0, vy: 0, turn: 0, spin: 0, age: 0 })
    Object.assign(flight.ship, { x: g.x, y: g.y - 900 / 11.5 - 4, vx: g.vx, vy: g.vy + pace })
    r.until(() => belt.strays.all.length === 0, 90)
    expect([belt.strays.all.length, bookOf(r).ore]).toEqual([0, won])
  }
}, SLOW)

test('a flame led along the seam brings a whole lump out, a hasty one breaks it', () => {
  for (const [pace, is, n] of [[26, 'lump', 1], [60, 'ore', 3]] as const) {
    const { r, rock } = afoot(true)
    const s = follow(r, rock, rock.rock.lodes[1], pace)
    expect(s).toBeGreaterThan(1)
    expect(s).toBeLessThan(6)
    expect(rock.pieces.all.map((p) => p.is.startsWith(is))).toEqual(Array.from({ length: n }, () => true))
  }
}, SLOW)

test.each([['with the mouse still', null], ['with the pointer at rest on the lump', 0], ['with the pointer beside it', 40]] as const)('by the key the flame goes along the seam by itself, and leaves a whole lump: %s', (_, lies) => {
  const { r, rock } = afoot(true)
  const [, lode] = rock.rock.lodes
  rock.walker.put(lode.x - 20, Math.floor(rock.ground.roofAt(lode.x - 20)))
  r.keys.add('KeyF')
  r.press('KeyF')
  let n = 0
  for (; n < 900 && lode.there; n++) {
    if (lies !== null) {
      Object.assign(r.input, { mx: rock.at.x + lode.x + lies, my: rock.at.y + lode.y, seen: true, leads: true })
    }
    r.tick()
  }
  /* Lit in the middle of the seam it goes to one end and then all the way back. */
  expect(n / 60).toBeLessThan(lies === 0 ? 7 : 6)
  expect(rock.pieces.all[0].is).toBe(`lump${lode.form}`)
}, SLOW)

test('a lump nobody takes is gone in five to six seconds', () => {
  const pieces = new Pieces()
  const { rock } = afoot(true)
  const [lode] = rock.rock.lodes
  pieces.kick(lode, true, 1)
  const far = { ...rock.walker.body, x: 9999 }
  let n = 0
  for (; n < 900 && pieces.gone(-225 - 222, 450).length === 0; n++) {
    pieces.step(1 / 60, far)
  }
  expect(n / 60).toBeGreaterThan(4.5)
  expect(n / 60).toBeLessThan(6.2)
}, SLOW)

test('the first knock starts the loose hook, a flame sets it for good; the next one brings the slab down and bares a lump', () => {
  const { r, rock } = afoot()
  const { perils, rock: g } = rock
  const { tethers, shelf } = perils
  perils.knock()
  expect(tethers.state).toBe('slides')
  const { bad } = tethers
  const was = bad.x
  wait(r, 2)
  expect(Math.abs(bad.x - was)).toBeGreaterThan(2)
  const x = bad.x + bad.side * 14
  rock.walker.put(x, Math.floor(rock.ground.roofAt(x)))
  r.keys.add('KeyF')
  r.press('KeyF')
  expect(r.until(() => bad.set === 1, 200)).toBe(true)
  r.keys.delete('KeyF')
  expect(tethers.state).toBe('sits')
  const buried = g.lodes[3]
  expect([shelf?.state, buried.buried, rock.working.at(buried)]).toEqual(['whole', true, null])
  perils.knock()
  expect(shelf?.state).toBe('groans')
  const high = rock.ground.roofAt(buried.x)
  wait(r, 4)
  expect([shelf?.state, buried.buried]).toEqual(['gone', false])
  expect(rock.ground.roofAt(buried.x)).toBeGreaterThan(high + 5)
  expect(rock.working.at(buried)?.target.at.col).toBe(buried.x)
}, SLOW)

test('a hook that slips off lets her rise on the other one, and even so he gets in', () => {
  const { r, rock } = afoot()
  const { tethers } = rock.perils
  const y = rock.ground.plan.dock.y
  tethers.knock()
  expect(r.until(() => tethers.state === 'off', 900)).toBe(true)
  wait(r, 3)
  expect(rock.ground.plan.dock.y).toBeLessThan(y - 20)
  expect(Math.abs(tethers.lean)).toBeGreaterThan(0.1)
  rock.walker.put(rock.ground.plan.dock.out, rock.ground.plan.dock.sole)
  r.press('KeyE')
  expect(r.until(() => !rock.out, 60)).toBe(true)
}, SLOW)

test('the other rock is seen long before it touches; who holds on stays, who does not is thrown and gets home', () => {
  for (const clings of [true, false]) {
    const { r, rock } = afoot()
    const { perils: { passer }, walker: { body } } = rock
    expect(passer.at).toBeNull()
    expect(r.until(() => passer.due < PASSER.warnsS, 60 * PASSER.firstS)).toBe(true)
    expect(passer.at).not.toBeNull()
    r.tick()
    expect(rockCues(rock).map((k) => [k.act, k.need])).toEqual([['cling', 'now']])
    expect(stayOf(r).landings).toBeDefined()
    if (clings) {
      r.keys.add('KeyS')
    }
    expect(r.until(() => passer.due <= 0, 60 * 5)).toBe(true)
    expect(body.mode).toBe(clings ? 'stand' : 'air')
    r.keys.delete('KeyS')
    r.keys.add('KeyE')
    expect(r.until(() => body.mode === 'stand', 900)).toBe(true)
  }
}, SLOW)

test('ore, taken lumps, the set hook and the fallen slab are there again after a pause; at another star only the ore is', () => {
  const book = new BeltBook()
  const { r, rock } = afoot(true)
  const own = bookOf(r)
  expect(own.state).toBeUndefined()
  const g = rock.rock
  Object.assign(own.of(g), { taken: [1, 3], fell: true, set: true })
  own.ore = 10
  const kept = JSON.parse(JSON.stringify(own.state)) as NonNullable<BeltBook['state']>
  expect(kept.ore).toBe(10)
  book.restore(kept)
  const fresh = atBelt(true).belt.mooring.family
  const same = fresh[g.hue]
  const was = same.line.top(same.lodes[1].x)
  book.open(kept.sysId, fresh)
  expect(same.lodes.map((l) => [l.there, l.buried])).toEqual([[true, false], [false, false], [true, false], [false, false]])
  expect(same.line.top(same.lodes[1].x)).toBeGreaterThan(was + 4)
  expect([book.of(same).set, book.ore]).toEqual([true, 10])
  book.open(kept.sysId + 1, [])
  expect(book.state).toEqual({ ore: 10, sysId: kept.sysId + 1, rocks: {} })
}, SLOW)

test('a loose lump, or one on his cord, is in its seam again after a reload, and she has no ore of it', () => {
  for (const towed of [false, true]) {
    const { r, rock, lode } = freed()
    const dug = rock.rock.line.top(lode.x)
    if (towed) {
      caught(r, rock)
    }
    const { high, ...is } = again(r, lode, rock)
    expect(is).toEqual({ there: true, ore: 0, strays: 0 })
    expect(high).toBeLessThan(dug - 4)
  }
}, SLOW)

test('a stowed lump is hers after a reload, and not in its seam', () => {
  const { r, rock, lode } = freed()
  caught(r, rock)
  stowed(r, rock, 3)
  expect(again(r, lode, rock)).toMatchObject({ there: false, ore: 3 })
}, SLOW)

test('of a broken lump one piece is stowed: the lump is taken, and the other two are gone or drift by the rock', () => {
  const one = freed(60)
  caught(one.r, one.rock)
  stowed(one.r, one.rock, 1)
  expect(again(one.r, one.lode, one.rock)).toMatchObject({ there: false, ore: 1, strays: 0 })
  const two = freed(60)
  caught(two.r, two.rock)
  stowed(two.r, two.rock, 1)
  letGo(two.r, two.belt, two.rock)
  expect([two.lode.there, bookOf(two.r).ore, two.belt.strays.all.length]).toEqual([false, 1, 2])
}, SLOW)

test('when she lets go, a loose lump is in its seam again, uncut, in the ground and in the picture', () => {
  const { r, rock } = afoot(true)
  const [, lode] = rock.rock.lodes
  const high = rock.rock.line.ridge.slice()
  follow(r, rock, lode, 26)
  const belt = beltOf(r)
  letGo(r, belt, rock)
  expect([lode.there, belt.strays.all.length, bookOf(r).state?.rocks[rock.rock.hue]?.taken ?? []]).toEqual([true, 0, []])
  expect([...rock.rock.line.ridge].map(String)).toEqual([...high].map(String))
  expect(r.until(() => !belt.shows, 90)).toBe(true)
  ;(belt.mooring as unknown as { left: boolean }).left = false
  by(r, rock.rock, 2)
  expect(r.until(() => belt.rock !== null, 500)).toBe(true)
  r.press('KeyE')
  r.tick()
  const next = belt.rock as RockScene
  expect(follow(r, next, lode, 26)).toBeGreaterThan(1)
  expect(next.pieces.all.length).toBe(1)
}, SLOW)

test('the bowl in the picture is filled as it was', () => {
  const g = atBelt(true).belt.mooring.family.find((k) => k.lodes.length > 0) as Great
  const greats = new Greats([g], [255, 240, 220])
  greats.make(g, false, 5000)
  const m = greats.small(g)
  const was = m.cells.slice()
  g.lodes[1].there = false
  hollow(g, g.lodes[1])
  greats.turned(g, g.lodes[1])
  expect(m.cells).not.toEqual(was)
  mend(g, g.lodes[1])
  greats.turned(g, g.lodes[1])
  expect(m.cells).toEqual(was)
}, SLOW)

test('a lump that drifts away before his eyes is taken, and hangs about the rock; inside her he takes none', () => {
  const { r, belt, rock, lode } = freed()
  const { walker, pieces } = rock
  walker.start()
  r.press('KeyE')
  expect(r.until(() => !rock.out, 60)).toBe(true)
  Object.assign(pieces.all[0], { x: walker.body.x, y: walker.body.y - 8, vx: 0, vy: 0, age: 2 })
  wait(r, 0.5)
  expect([pieces.all.length, bookOf(r).took(rock.rock, lode)]).toEqual([1, false])
  expect(r.until(() => pieces.all.length === 0, 900)).toBe(true)
  expect([bookOf(r).took(rock.rock, lode), belt.strays.all.length]).toEqual([true, 1])
  expect(again(r, lode, rock)).toMatchObject({ there: false, ore: 0 })
}, SLOW)

test('one picture goes over into the other as she hangs on and as she lets go, each time', () => {
  const { r, belt } = hung()
  const over = belt as unknown as { fadeS: number }
  for (let k = 0; k < 2; k++) {
    r.tick()
    expect(over.fadeS).toBeGreaterThan(0.5)
    expect(r.until(() => over.fadeS === 0, 60)).toBe(true)
    const g = belt.mooring.by
    shove(r, belt)
    r.tick()
    expect([belt.rock, belt.shows, over.fadeS > 0.5]).toEqual([null, true, true])
    expect(r.until(() => !belt.shows, 60)).toBe(true)
    ;(belt.mooring as unknown as { left: boolean }).left = false
    by(r, g, 2)
    expect(r.until(() => belt.rock !== null, 500)).toBe(true)
  }
}, SLOW)

test('on every rock, with one hook off and at rest for ten seconds, the key takes him in from under her; the hook, if it is in his reach, comes first', () => {
  const n = atBelt().belt.mooring.family.length
  for (let i = 0; i < n; i++) {
    const { r, belt } = atBelt(true)
    by(r, belt.mooring.family[i], 2)
    expect(r.until(() => belt.rock !== null, 600)).toBe(true)
    r.press('KeyE')
    r.tick()
    const rock = belt.rock as RockScene
    const { walker, ground, perils: { tethers } } = rock
    tethers.knock()
    expect(r.until(() => tethers.state === 'off', 900)).toBe(true)
    wait(r, 10)
    for (const x of [ground.plan.dock.x, ground.plan.dock.out]) {
      walker.put(x, Math.floor(ground.roofAt(x)))
      expect([i, x, rock.byShip]).toEqual([i, x, true])
    }
    if (rock.slips !== null) {
      r.keys.add('KeyF')
      r.press('KeyF')
      expect([i, r.until(() => tethers.state === 'sits', 200)]).toEqual([i, true])
      r.keys.delete('KeyF')
      r.tick()
    }
    r.press('KeyE')
    expect([i, r.until(() => !rock.out, 60)]).toEqual([i, true])
  }
}, SLOW * 3)

test('with the whole system in view the way out only brings the view home, by key and by a click on her hatch; the next one is the way out', () => {
  const { r, belt } = hung()
  const { flight } = stayOf(r).scene
  for (const code of ['KeyE']) {
    r.wheel(10)
    expect(r.until(() => flight.whole.x > 0.9, 120)).toBe(true)
    r.press(code)
    expect(r.until(() => belt.out || flight.lens.all === 0, 200)).toBe(true)
    expect([code, belt.out, belt.mooring.state]).toEqual([code, false, 'held'])
  }
  r.wheel(1)
  expect(r.until(() => flight.lens.all > 0.02, 20)).toBe(true)
  expect(flight.whole.open).toBe(false)
  const { at, ground: { plan: { dock } } } = belt.rock as RockScene
  Object.assign(r.input, { mx: at.x + dock.x, my: at.y + dock.y, seen: true, clicked: true })
  r.tick()
  expect([belt.out, belt.mooring.state, flight.whole.leaves]).toEqual([false, 'held', true])
  expect(r.until(() => belt.out || flight.lens.all === 0, 200)).toBe(true)
  r.tick()
  expect(belt.out).toBe(false)
  r.press('KeyE')
  r.tick()
  expect(belt.out).toBe(true)
}, SLOW)
