import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { canLand } from '../src/story/land/ground/groundWorld'
import { LINES } from '../src/story/hints/hints.constants'
import { HullCues } from '../src/story/station/hullCues'
import { middleOf } from '../src/story/station/yard/plates'
import { Rim } from '../src/story/station/yard/rim'
import { hung } from './helpers/beltRig'
import { alongside, begun, free, inside, postOf, stayOf } from './helpers/postRig'
import { landing, withWorker } from './helpers/storyGround'
import { keptAt, standInPage, storyRig, type Rig } from './helpers/storyRig'
import { FIRST, MAKERS, onYard, TAKES } from './helpers/yardRig'
import { YARD } from '../src/story/station/yard/growth.constants'

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

const ticks = (r: Rig, n: number): void => {
  for (let k = 0; k < n; k++) {
    r.tick()
  }
}

function down(r: Rig, code: string): void {
  r.keys.add(code)
  r.press(code)
}

const up = (r: Rig, code: string): void => void r.keys.delete(code)

function tap(r: Rig, code: string): void {
  down(r, code)
  r.tick()
  up(r, code)
}

const PARTLY: readonly [string, (r: Rig) => void][] = [
  ['W then E', (r) => { down(r, 'KeyW'); r.tick(); tap(r, 'KeyE'); up(r, 'KeyW') }],
  ['W and E in one frame', (r) => { down(r, 'KeyW'); tap(r, 'KeyE'); up(r, 'KeyW') }],
  ['Shift held in part, then E', (r) => { down(r, 'ShiftLeft'); ticks(r, 15); tap(r, 'KeyE'); up(r, 'ShiftLeft') }],
]

interface Ring { share: number; pulse: number }

describe('the ring of one who leaves ends as he steps out', () => {
  test.each(PARTLY)('at a station, %s', (_, run) => {
    const r = begun()
    const post = alongside(r)
    r.tick()
    run(r)
    ticks(r, 60)
    expect(post.out).toBe(true)
    expect((post as unknown as { leaving: Ring }).leaving).toMatchObject({ share: 0, pulse: 0 })
  }, 60000)

  test.each(PARTLY)('at a rock, %s', (_, run) => {
    const { r, belt } = hung()
    ticks(r, 30)
    run(r)
    ticks(r, 60)
    expect(belt.rock?.out).toBe(true)
    expect((belt as unknown as { leave: Ring }).leave).toMatchObject({ share: 0, pulse: 0 })
  }, 60000)
})

function over(): Rig {
  const r = storyRig()
  expect(inside(r.journey).resume(keptAt(r), 0)).toBe(true)
  expect(r.until(() => free(r))).toBe(true)
  const { scene: { flight } } = stayOf(r)
  const preps = rigPrepsOf(flight.system)
  const w = flight.system.worlds.find((k) => k.moon < 0 && canLand(preps[k.id].prep))!
  flight.put(w, { u: 0.3, v: 0 }, 0)
  ticks(r, 90)
  flight.put(w, { u: 0.3, v: 0 }, 0)
  r.tick()
  return r
}

interface Ground { land: { phase: string }; touch: { ringed: unknown } }

const groundOf = (r: Rig): Ground => stayOf(r).landings as unknown as Ground

describe('on a world', () => {
  test('the ring of the landing is gone once she comes down by a click', () => {
    const r = over()
    const { scene: { flight } } = stayOf(r)
    const preps = rigPrepsOf(flight.system)
    const w = flight.system.worlds.find((k) => k.moon < 0 && canLand(preps[k.id].prep))!
    Object.assign(r.input, { mx: flight.lens.x(w.x) + 0.2 * w.r * flight.lens.z, my: flight.lens.y(w.y), seen: true, held: true, clicked: true })
    r.tick()
    r.input.held = false
    ticks(r, 600)
    expect(groundOf(r).land.phase).not.toBe('none')
    expect(groundOf(r).touch.ringed).toBeNull()
  }, 120000)

  test.each([['KeyE', 'set'], ['ShiftLeft', 'up']])('just boarded with a walking key still down, a fresh %s counts', (code, next) => {
    withWorker((worker) => {
      const { scene, go, input } = landing(worker)
      const hands = input as unknown as { fresh: Set<string>; keys: Set<string> }
      const press = (key: string): void => {
        hands.fresh.add(key)
        hands.keys.add(key)
      }
      go(60, () => scene.phase === 'foot')
      go(1)
      press('KeyE')
      go(0.1)
      hands.keys.clear()
      go(20, () => scene.phase === 'in')
      press('KeyA')
      go(20, () => scene.phase === 'aboard')
      expect(scene.phase).toBe('aboard')
      go(1)
      press(code)
      go(3, () => scene.phase === next)
      expect(scene.phase).toBe(next as typeof scene.phase)
    })
  }, 120000)

  test('the line of keys tells of the fire low over it, and of lifting her aboard', () => {
    expect(LINES.low.map((k) => k.key)).toContain('f')
    expect(LINES.aboard.map((k) => k.key)).toContain('wasd')
  })
})

function atYard(): Rig {
  const r = storyRig()
  r.journey.makersOf = () => ({ ...MAKERS, risen: -(YARD.after + TAKES * 0.6) })
  expect(inside(r.journey).resume(keptAt(r), 0)).toBe(true)
  expect(r.until(() => free(r))).toBe(true)
  return r
}

describe('stepping out is at once, while the picture may still close in', () => {
  test.each([['yard', atYard], ['dark station', begun]] as const)('at the %s he is out and walks within a second of E', (kind, make) => {
    const r = make()
    const post = alongside(r)
    tap(r, 'KeyE')
    expect(r.until(() => post.out, 60)).toBe(true)
    expect(post.berth.zoom.rests).toBe(kind !== 'yard')
    const from = post.station.walker.body.x
    down(r, 'KeyD')
    ticks(r, 45)
    up(r, 'KeyD')
    expect(post.station.walker.body.x).toBeGreaterThan(from + 4)
    expect(r.until(() => postOf(r)!.berth.zoom.rests, 1200)).toBe(true)
  }, 60000)
})

describe('at a gap of the yard he is free as soon as he can be, and nothing is ringed before', () => {
  function atGap(): ReturnType<typeof onYard> {
    const r = onYard(0.6)
    const [seat] = r.yard.seats
    const { x } = middleOf(FIRST, seat)
    r.scene.walker.put(x - 30, FIRST.ridge(x - 30))
    r.go(0.5)
    r.yard.plates.rim = new Rim(FIRST, seat)
    return r
  }

  test('a tap of the tool leaves him free the next moment', () => {
    const r = atGap()
    r.yard.weld.light(r.yard.plates.rim!, r.scene.walker, null)
    expect(r.yard.weld.busy).toBe(true)
    r.go(1 / 120)
    expect(r.yard.weld.busy).toBe(false)
  })

  test('nothing is ringed while the cord draws him back, and it is again once he is back', () => {
    const r = atGap()
    const cues = new HullCues(r.scene)
    r.go(1, ['KeyF'])
    expect(r.yard.weld.busy).toBe(true)
    let ringed = 0
    r.go(3, [], () => {
      ringed += r.yard.weld.busy ? cues.all().length : 0
      return !r.yard.weld.busy
    })
    expect(r.yard.weld.busy).toBe(false)
    expect(ringed).toBe(0)
    r.go(0.5)
    expect(cues.all().length).toBeGreaterThan(0)
  })
})
