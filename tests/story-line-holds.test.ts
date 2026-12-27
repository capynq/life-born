import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { hash } from '../src/story/base/math'
import type { RockScene } from '../src/story/belt/rock/rockScene'
import type { Gear } from '../src/story/gear/gear'
import { LINE, WINDS } from '../src/story/line/line.constants'
import { met, Wrap } from '../src/story/line/wrap'
import { newStation } from '../src/story/station/kept'
import { KINDS, SCRAP } from '../src/story/station/line/line.constants'
import type { Piece } from '../src/story/station/line/scrap'
import { openSeats } from '../src/story/station/yard/growth'
import { hung } from './helpers/beltRig'
import { begun, free, inside, outside, postOf, stayOf, storyOf } from './helpers/postRig'
import { onFoot, type OnFoot } from './helpers/stationRig'
import { standInPage, type Rig } from './helpers/storyRig'
import { onYard } from './helpers/yardRig'

let leavePage = (): void => undefined
beforeAll(() => { leavePage = standInPage() })
afterAll(() => leavePage())

const WORN = { gear: { wears: (piece: string) => piece === 'line', wear: () => true } }
const [F, W] = ['KeyF', 'KeyW']
const SLOW = 100_000

const gearOf = (r: Rig): Gear => (inside(r.journey) as unknown as { gear: Gear }).gear
const loose = (is: Piece['is'], x: number, y: number, home = { x, y }): Piece => ({ is, ...KINDS[is], x, y, z: 0, vx: 0, vy: 0, vz: 0, turn: 0, spin: 0, home, broken: false, open: 0, owed: 0 })

/* In the air beside the mast of the watch post, with nothing floating about but what is given. */
function flung(vx: number, vy: number, off: { x: number; y: number }, ...all: Piece[]): OnFoot {
  const r = onFoot(newStation(0), true, WORN)
  const { walker, line } = r.scene
  const m = walker.on.plan.mast
  if (m === null) {
    throw new Error('no mast')
  }
  Object.assign(walker.body, { mode: 'air', x: m.x1 + off.x, y: m.y1 + off.y, vx, vy, edge: NaN })
  line.scrap.all.splice(0, Infinity, ...all)
  line.aim.look(0, 0)
  return r
}

/* He stands on the roof and has a crate on his line. */
function hooked(home?: { x: number; y: number }): { r: OnFoot; crate: Piece } {
  const r = onFoot(newStation(0), true, WORN)
  const { walker, line } = r.scene
  const crate = loose('crate', 90, -120, home)
  walker.put(20, -58)
  line.scrap.all.splice(0, Infinity, crate)
  r.go(0.3)
  walker.left = false
  line.aim.look(0, 0)
  r.go(0.5, [F])
  expect(line.held?.prey).toBe(crate)
  return { r, crate }
}

describe('the rope lies about the hull', () => {
  /* Those that once had hull across the rope for half a second or more, and some others. */
  test.each([5, 14, 24, 38, 49, 56, 57, 62, 73, 85, 89, 105, 123, 141])('whatever he presses, never across it (%d)', (seed) => {
    const r = onFoot({ ...newStation(0), kind: seed % 3 === 0 ? 'relay' : 'watch' }, true, WORN)
    const { walker, walker: { on }, line } = r.scene
    const keys = [W, 'KeyA', 'KeyS', 'KeyD', 'Space', F, F, F]
    let [across, worst] = [0, 0]
    for (let k = 0; k < 70; k++) {
      const down = [...new Set(keys.filter((_, n) => hash(seed * 1000 + k, n) > 0.62))]
      r.go(0.15 + hash(seed, k) * 0.8, down, () => {
        const wrap = line.held?.wrap ?? null
        across = wrap !== null && met((x, y) => on.hard(x, y), wrap.last, walker.middle) !== null ? across + 1 : 0
        worst = Math.max(worst, across)
        return false
      })
    }
    expect(worst / 120).toBeLessThan(0.1)
  })

  test('about a corner right beside the hook it turns too', () => {
    const wall = (x: number, y: number): boolean => x > 0 && x < 40 && y > 0
    const wrap = new Wrap(wall, { x: 38, y: -1 }, { x: 60, y: -40 })
    let laid = 0
    for (let y = -40; y < 40; y++) {
      laid += wrap.step({ x: 60 - Math.max(0, y) * 0.4, y }, 1 / 120)
    }
    expect(wrap.bends.length).toBeGreaterThan(0)
    expect(laid).toBeGreaterThan(0)
    expect(met(wall, wrap.last, { x: 44.4, y: 39 })).toBeNull()
    for (let y = 39; y > -40; y--) {
      laid += wrap.step({ x: 60 - Math.max(0, y) * 0.4, y }, 1 / 120)
    }
    expect(wrap.bends).toEqual([])
    expect(laid).toBeCloseTo(0, 6)
  })

  test('with no way round it the hook comes off', () => {
    const wrap = new Wrap((x) => x > 20 && x < 60, { x: 0, y: 0 }, { x: 10, y: 0 })
    wrap.step({ x: 80, y: 0 }, 0.1)
    expect(wrap.slips).toBe(false)
    wrap.step({ x: 80, y: 0 }, 0.15)
    expect(wrap.slips).toBe(true)
  })
})

describe('what floats', () => {
  test('on his line it stays with him, however far it is from its place', () => {
    const { r, crate } = hooked({ x: 90 + SCRAP.far * 2, y: -120 })
    const { body } = r.scene.walker
    let most = 0
    let was = { x: crate.x, y: crate.y, bx: body.x, by: body.y }
    r.go(3, [F, W], () => {
      most = Math.max(most, Math.hypot(crate.x - was.x, crate.y - was.y), Math.hypot(body.x - was.bx, body.y - was.by))
      was = { x: crate.x, y: crate.y, bx: body.x, by: body.y }
      return false
    })
    expect(r.scene.line.held?.prey).toBe(crate)
    expect(most).toBeLessThan(4)
  })

  test('held out of the picture it stays too', () => {
    const { r, crate } = hooked({ x: 90 + SCRAP.far * 2, y: -120 })
    const { scrap } = r.scene.line
    const him = { x: 0, y: 0, vx: 0, vy: 0, braced: true }
    const x = crate.x
    scrap.step(1 / 120, him, { held: crate, sees: () => false })
    expect(Math.abs(crate.x - x)).toBeLessThan(4)
    scrap.step(1 / 120, him, { held: null, sees: () => false })
    expect(crate.x).toBeCloseTo(crate.home.x, 0)
  })

  test('it goes home only where neither it nor its place is in the picture', () => {
    const r = onFoot(newStation(0), true, WORN)
    const { eyes, line: { scrap } } = r.scene
    const far = eyes.x + SCRAP.far * 2
    const seen = loose('panel', eyes.x + 100, eyes.y - 100, { x: far, y: -100 })
    const homeSeen = loose('panel', far, -300, { x: eyes.x - 100, y: eyes.y - 100 })
    const neither = loose('drum', far, -500, { x: far + SCRAP.far * 2, y: -500 })
    scrap.all.splice(0, Infinity, seen, homeSeen, neither)
    r.go(0.2)
    expect(Math.abs(seen.x - eyes.x)).toBeLessThan(140)
    expect(Math.abs(homeSeen.x - far)).toBeLessThan(40)
    expect(neither.x).toBeCloseTo(neither.home.x, 0)
  })

  test('a crate that broke is on his line no more', () => {
    const { r, crate } = hooked()
    crate.broken = true
    r.go(0.02, [F])
    expect(r.scene.line.held).toBeNull()
    expect(r.scene.walker.leans).toBe(0)
  })
})

describe('whoever helps him, and his line', () => {
  test('the drone waits while his line may still save him, and comes after that', () => {
    const r = flung(30, -26, { x: 60, y: -150 })
    const { fetcher, line, walker } = r.scene
    let [saved, early] = [0, false]
    r.go(40, [], () => {
      const waits = line.saves
      saved = waits ? Math.max(saved, walker.lostS) : saved
      early ||= waits && fetcher.state !== 'waits'
      return fetcher.has
    })
    /* Longer than the drone would wait for one without a line. */
    expect(saved).toBeGreaterThan(2.5)
    expect(early).toBe(false)
    expect(fetcher.has).toBe(true)
  })

  test('on her cord the reel goes on winding at its own pace', () => {
    const r = flung(150, -120, { x: 60, y: -40 })
    const { fetcher, line: { shot } } = r.scene
    r.go(25, [], () => fetcher.has)
    shot.winds({ x: r.scene.walker.body.x + 60, y: r.scene.walker.body.y })
    r.go(WINDS.miss / 2)
    expect(shot.full).toBeCloseTo(0.5, 1)
    r.go(WINDS.miss / 2 + 0.05)
    expect(shot.ready).toBe(true)
  })

  const rimmed = (): ReturnType<typeof onYard> => {
    const r = onYard(0.5, true, WORN)
    const { yard, scene: { walker, line } } = r
    const { plates } = yard
    line.scrap.all.length = 0
    plates.take(walker.middle)
    plates.set(openSeats(yard.how, yard.hull, 1)[0])
    r.go(2)
    expect(plates.rim).not.toBeNull()
    return r
  }

  test('welding, he lets go and the reel winds on', () => {
    const r = rimmed()
    const { yard, scene: { walker, line, line: { shot } } } = r
    const { x, y } = yard.plates.rim!.middle
    Object.assign(walker.body, { mode: 'air', x, y: y - 50, vx: 0, vy: 0 })
    shot.winds({ x, y })
    r.go(0.3, [F])
    expect(yard.weld.busy).toBe(true)
    expect([line.held, line.ringed]).toEqual([null, null])
    expect(shot.full).toBeGreaterThan(0.1)
    expect(shot.full).toBeLessThan(0.4)
  })

  test('adrift beside a plate the key is his line\'s, and else the flame\'s', () => {
    for (const lostS of [0, 1]) {
      const r = rimmed()
      const { yard, scene: { walker, line } } = r
      const { x, y } = yard.plates.rim!.middle
      Object.assign(walker.body, { mode: 'air', x, y: y - 50, vx: 0, vy: 0 })
      /* Something to shoot at, in the open. */
      line.scrap.all.splice(0, Infinity, loose('drum', x + 60, y - 80))
      walker.lostS = lostS
      line.aim.look(0, 0)
      expect(line.ringed === null).toBe(lostS === 0)
      r.go(1 / 120, [F])
      expect([yard.weld.busy, line.shot.is]).toEqual(lostS === 0 ? [true, 'rests'] : [false, 'flies'])
    }
  })
})

describe('in the whole of the story', () => {
  /* Out on the station, his line in the hull and he on the rope. */
  function swinging(): { r: Rig; scene: NonNullable<ReturnType<typeof postOf>>['station'] } {
    const { r, post: { station: scene } } = outside()
    expect(gearOf(r).wear(LINE, 'belt2')).toBe(true)
    const { mast } = scene.plan
    Object.assign(scene.walker.body, { mode: 'air', x: (mast?.x1 ?? 0) - 70, y: (mast?.y1 ?? 0) + 20, vx: 90, vy: 0, edge: NaN })
    scene.line.scrap.all.length = 0
    scene.line.aim.look(0, 0)
    r.press(F)
    r.keys.add(F)
    expect(r.until(() => scene.line.held !== null, 60)).toBe(true)
    return { r, scene }
  }

  const fine = ({ walker: { body: b } }: ReturnType<typeof swinging>['scene']): boolean => Number.isFinite(b.x + b.y + b.vx + b.vy)

  test('a held Shift does nothing to one on the rope, and she stays', () => {
    const { r, scene } = swinging()
    r.press('ShiftLeft')
    r.keys.add('ShiftLeft')
    for (let k = 0; k < 90; k++) {
      r.tick()
    }
    expect(scene.line.held).not.toBeNull()
    expect([postOf(r)?.berth.state, postOf(r)?.out]).toEqual(['held', true])
    r.keys.clear()
  }, SLOW)

  test('the key of the map does nothing out here, and with the whole system in view he hangs where he was', () => {
    const { r, scene } = swinging()
    const { body } = scene.walker
    const { whole } = stayOf(r).scene.flight
    r.press('KeyM')
    r.tick()
    expect(free(r)).toBe(true)
    expect(scene.line.held).not.toBeNull()
    for (let k = 0; k < 14 && !whole.away; k++) {
      r.wheel(3)
      r.until(() => whole.away, 70)
    }
    expect([whole.away, scene.line.held === null]).toEqual([true, false])
    r.tick()
    const at = { ...body }
    for (let k = 0; k < 120; k++) {
      r.tick()
    }
    expect([body.x, body.y]).toEqual([at.x, at.y])
    r.press('Escape')
    expect(r.until(() => !whole.away, 300)).toBe(true)
    r.keys.clear()
    r.tick()
    expect(scene.line.held).toBeNull()
    expect(Math.hypot(body.x - at.x, body.y - at.y)).toBeLessThan(12)
    expect(r.until(() => scene.line.shot.ready, 90)).toBe(true)
    expect(fine(scene)).toBe(true)
  }, SLOW)

  test('the page hidden and shown again: one long step, and nothing flies apart', () => {
    const { r, scene } = swinging()
    const { body } = scene.walker
    const at = { ...body }
    r.keys.clear()
    r.tick(0.05)
    expect(scene.line.held).toBeNull()
    expect(Math.hypot(body.x - at.x, body.y - at.y)).toBeLessThan(20)
    expect(fine(scene)).toBe(true)
  }, SLOW)

  test('found and saved, he wears it after, and it lies there no more', () => {
    const { r, scene } = (({ r: rig, post }) => ({ r: rig, scene: post.station }))(outside())
    expect(scene.line.find.here).toBe(true)
    scene.line.takes()
    expect(scene.line.worn).toBe(true)
    const kept = JSON.parse(JSON.stringify(storyOf(r))) as ReturnType<typeof storyOf>
    const other = begun()
    expect(gearOf(other).wears(LINE)).toBe(false)
    expect(inside(other.journey).resume(kept, 0)).toBe(true)
    expect(other.until(() => free(other), 1500)).toBe(true)
    expect(gearOf(other).wears(LINE)).toBe(true)
    const { line } = outside(other).post.station
    expect([line.worn, line.find.here]).toEqual([true, false])
  }, SLOW)

  test('on a rock of a belt it keeps out of the way: a click on her still brings him in', () => {
    const { r, belt } = hung(true)
    gearOf(r).wear(LINE, 'belt2')
    r.press('KeyE')
    r.tick()
    const { walker, ground: { plan: { dock } }, at } = belt.rock as RockScene
    Object.assign(walker.body, { mode: 'air', x: dock.out + 30, y: dock.sole - 40, vx: 0, vy: -4 })
    r.tick()
    Object.assign(r.input, { mx: at.x + dock.x, my: at.y + dock.y, seen: true, held: true, clicked: true })
    r.tick()
    r.input.held = false
    expect(r.until(() => !(belt.rock as RockScene).out, 1800)).toBe(true)
  }, SLOW)
})
