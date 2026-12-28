import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { Hurts } from '../src/story/hurt/hurts'
import { HullCues } from '../src/story/station/hullCues'
import { copyOf, newStation } from '../src/story/station/kept'
import { CHORES, HOMES } from '../src/story/station/keeper/homes.constants'
import { EYE, GRIP, HIDE, NOISE, ON_HIM, PASSES } from '../src/story/station/keeper/keeper.constants'
import { Space } from '../src/story/station/keeper/house/space'
import { Eye } from '../src/story/station/keeper/eye'
import { Guards } from '../src/story/station/keeper/kept'
import { KeeperPaint } from '../src/story/station/keeper/look/paintKeeper'
import { Noise } from '../src/story/station/keeper/noise'
import { Panes } from '../src/story/station/keeper/panes'
import { Round, tasksOf } from '../src/story/station/keeper/round'
import { inBox } from '../src/story/station/plans/plan'
import { PLANS } from '../src/story/station/plans/plans'
import { stands, withKeeper } from './helpers/keeperRig'
import { standInPage } from './helpers/storyRig'

let away: () => void
beforeAll(() => {
  away = standInPage()
})
afterAll(() => away())

const ROOM = new Space([{ x0: 0, x1: 100, y0: 0, y1: 60 }])
const KINDS = ['relay', 'watch'] as const

describe('its eye', () => {
  test('what is painted is what it sees, cell by cell', () => {
    for (const kind of KINDS) {
      const { keeper, f } = withKeeper(kind)
      const { box, at } = keeper.eye
      for (const [x, way] of [[40, 0.34], [60, 1.6], [35, Math.PI - 0.2], [50, -0.9]]) {
        const paint = new KeeperPaint(keeper, f.scene.sheets) as unknown as { falls(s: Screen, X: number, Y: number, open: number): void }
        keeper.eye.looks({ x, y: keeper.home.floor - 23 }, way)
        const s = new Screen()
        s.size(box.x1 - box.x0 + 40, box.y1 - box.y0 + 40, false)
        const none = s.px.slice()
        paint.falls(s, 20 - box.x0, 20 - box.y0, 1)
        let lit = 0
        for (let j = 0; j < s.h; j++) {
          for (let i = 0; i < s.w; i++) {
            const o = (j * s.w + i) * 4
            const [cx, cy] = [i - 20 + box.x0, j - 20 + box.y0]
            const shown = s.px[o] !== none[o] || s.px[o + 1] !== none[o + 1] || s.px[o + 2] !== none[o + 2]
            const seen = keeper.eye.lit(cx, cy)
            lit += seen ? 1 : 0
            if (shown !== seen) {
              throw new Error(`${kind} ${cx},${cy}: painted ${shown}, seen ${seen}`)
            }
          }
        }
        expect(lit).toBeGreaterThan(200)
        expect(Math.hypot(at.x - x, 0)).toBeLessThan(1)
      }
    }
  })

  test('it falls as far as its lamp goes, inside its room, and never into a doorway', () => {
    for (const kind of KINDS) {
      const plan = PLANS[kind]
      const eye = new Eye(plan, Space.of(plan, HOMES[kind]))
      const { box } = eye
      for (let way = -1.4; way < 4.4; way += 0.2) {
        eye.looks({ x: 50, y: HOMES[kind].floor - 23 }, way)
        for (let y = box.y0 - 12; y < box.y1 + 12; y += 2) {
          for (let x = box.x0 - 30; x < box.x1 + 30; x += 2) {
            if (eye.lit(x, y)) {
              expect(box.has(x, y) && !plan.doors.some((d) => inBox(d, x, y)) && Math.hypot(x - eye.at.x, y - eye.at.y) <= EYE.r).toBe(true)
            }
          }
        }
      }
    }
  })

  test('he is seen where the light is on him, and not a step beside it', () => {
    const { keeper: { eye } } = withKeeper()
    eye.looks({ x: 34, y: 3 }, 0.3)
    for (let x = 10; x < 82; x++) {
      const him = { x, y: 18 }
      const n = ON_HIM.filter(([dx, dy]) => eye.lit(x + dx, 18 + dy)).length
      expect(eye.sees(him)).toBe(n >= EYE.points)
    }
    expect(eye.sees({ x: 62, y: 14 })).toBe(true)
    expect(eye.sees({ x: 14, y: 14 })).toBe(false)
  })
})

describe('what it hears', () => {
  const loud = (reach: number, d: number): boolean => {
    const noise = new Noise(ROOM)
    noise.makes({ x: 0, y: 0 }, reach)
    for (let k = 0; k < 240; k++) {
      for (const r of noise.rings) {
        r.t += 1 / 120
      }
      if (noise.hears({ x: d, y: 0 }) !== null) {
        return true
      }
    }
    return false
  }

  test('a noise is heard as far as its ring goes, and no farther', () => {
    for (const reach of [NOISE.step, NOISE.land, NOISE.bump, NOISE.flame]) {
      expect(loud(reach, reach - 0.5)).toBe(true)
      expect(loud(reach, reach + 0.5)).toBe(false)
    }
  })

  test('boots are heard, who floats and touches nothing is not, nor who has no air about him', () => {
    const k = withKeeper()
    const { f, f: { scene: { walker, faults } }, keeper } = k
    stands(k, 60)
    f.go(0.3)
    keeper.noise.rings.length = 0
    f.go(0.8, ['KeyA'])
    expect(keeper.noise.rings.length).toBeGreaterThan(0)
    const quiet = new Noise(ROOM)
    for (let n = 0; n < 60; n++) {
      Object.assign(walker.body, { mode: 'air', x: 46, y: 0, vx: 4, vy: 1 })
      quiet.step(1 / 60, walker, faults, false)
    }
    expect(quiet.rings.length).toBe(0)
    const airless = new Noise(ROOM)
    const no = { ...faults, harms: { airless: () => ({}) }, torch: { flame: { x: 1, y: 1 } } } as unknown as typeof faults
    for (let n = 0; n < 60; n++) {
      Object.assign(walker.body, { mode: n % 2 === 0 ? 'air' : 'stand', vx: 40, vy: 40 })
      airless.step(1 / 60, walker, no, false)
    }
    expect(airless.rings.length).toBe(0)
  })

  test('whom it walks into it notices, though its light went over his head', () => {
    const k = withKeeper()
    stands(k, 46)
    k.f.go(8, [], () => k.keeper.mind.does === 'listens')
    expect(k.keeper.mind.does).toBe('listens')
    expect(Math.abs(k.keeper.mind.x - 46)).toBeLessThan(8)
  })

  test('it lays its palm on the wall and comes to look where that was', () => {
    const { keeper: { mind } } = withKeeper()
    mind.hears({ x: 62, y: 20 })
    expect([mind.does, mind.sight]).toEqual(['listens', 'wary'])
    for (let n = 0; n < 60 * 4; n++) {
      mind.step(1 / 60, { sees: false, him: { x: 0, y: 0 } })
    }
    expect(mind.does).toBe('looks')
    expect(Math.abs(mind.x - 62)).toBeLessThan(20)
    for (let n = 0; n < 60 * 12; n++) {
      mind.step(1 / 60, { sees: false, him: { x: 0, y: 0 } })
    }
    expect(mind.does).toBe('round')
  })
})

describe('its round', () => {
  test('is its own by the seed, of three or four different things, and all six are met somewhere', () => {
    const met = new Set<string>()
    for (let seed = 0; seed < 200; seed++) {
      for (const kind of KINDS) {
        const is = tasksOf(HOMES[kind], seed).map((k) => k.is)
        expect(is).toEqual(tasksOf(HOMES[kind], seed).map((k) => k.is))
        expect(new Set(is).size).toBe(HOMES[kind].slots.length)
        is.forEach((k) => met.add(k))
      }
    }
    expect(met.size).toBe(CHORES.length)
  })

  test('goes there and back, always the same way', () => {
    const round = new Round(HOMES.watch, 3)
    const seen: number[] = []
    for (let n = 0; n < 12; n++) {
      seen.push(round.tasks.indexOf(round.now))
      while (round.does(0.1)) { /* It is at it. */ }
    }
    expect(seen).toEqual([0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1])
  })

  test('it walks it, on its track and slowly', () => {
    const { f, keeper, keeper: { mind, home } } = withKeeper('watch')
    f.scene.walker.put(-90, -12)
    const done = new Set<string>()
    let last = mind.x
    f.go(70, [], () => {
      if (mind.round.doesS !== null) {
        done.add(mind.round.now.is)
      }
      expect(Math.abs(mind.x - last)).toBeLessThan(0.3)
      expect(mind.x >= home.track[0] && mind.x <= home.track[1]).toBe(true)
      last = mind.x
      return done.size === keeper.tasks.length
    })
    expect(done.size).toBe(4)
  }, 60000)
})

describe('to hide', () => {
  test('behind it he is not seen in the midst of its light; his legs are, until his hand draws them in', () => {
    const k = withKeeper()
    const { f, keeper, keeper: { hiding, eye, home } } = k
    const [, hide] = home.hides
    stands(k, hide.x)
    f.go(0.2)
    expect(f.scene.errands.reach).toBe('hide')
    f.go(0.05, ['KeyE'])
    expect(hiding.at).toBe(hide)
    const sees = (): boolean => (keeper as unknown as { sees: boolean }).sees
    eye.looks({ x: 46, y: 8 }, 0.15)
    expect(eye.sees(f.scene.walker.middle)).toBe(true)
    expect(sees()).toBe(false)
    hiding.step(HIDE.driftsS + 0.2, { draws: false, off: false })
    expect(hiding.legs).toBe(1)
    expect(new HullCues(f.scene).all().map((c) => [c.act, c.need])).toEqual([['take', 'now']])
    eye.looks({ x: 46, y: 8 }, 0.35)
    expect(sees()).toBe(true)
    f.go(0.1)
    f.go(0.02, ['KeyE'])
    expect(hiding.legs).toBeLessThan(0.1)
    expect(sees()).toBe(false)
    f.go(HIDE.driftsS * 0.6)
    f.click(hide.x, home.floor - 10)
    f.go(0.02)
    expect(hiding.legs).toBeLessThan(0.1)
    expect(hiding.at).toBe(hide)
    f.go(0.1, ['KeyA'])
    expect(hiding.at).toBeNull()
  })

  test('when the old one looks his way his hand gets behind it first, and that one key is drawn; else it takes what lies there', () => {
    const k = withKeeper()
    stands(k, k.keeper.home.hides[1].x)
    k.keeper.mind.left = false
    k.keeper.mind.way = 1
    k.f.go(0.2)
    k.f.scene.lying.all.push({ load: 'chart', is: 'chart', x: k.f.scene.walker.middle.x, y: k.f.scene.walker.middle.y, turn: 0 } as never)
    expect(k.f.scene.errands.reach).toBe('hide')
    const cues = new HullCues(k.f.scene).all()
    expect(cues.map((c) => [c.act, c.need, c.stays])).toEqual([['out', 'now', true]])
    k.keeper.mind.x = -200
    expect(k.f.scene.errands.reach).toBe('chart')
  })

  test('where nothing hunts, E means what it always has', () => {
    const k = withKeeper('relay', { hunts: false })
    stands(k, k.keeper.home.hides[1].x)
    k.f.go(0.2)
    expect(k.f.scene.errands.reach).toBeNull()
  })
})

describe('caught', () => {
  /* He stands before it until it has him and has set him out. */
  const caught = (kind: 'watch' | 'relay' = 'relay', hurts = new Hurts()): ReturnType<typeof withKeeper> & { hurts: Hurts } => {
    const k = withKeeper(kind, { hurts })
    stands(k, kind === 'relay' ? 50 : 60)
    k.f.scene.carry.take('iron', 50, 10, 0)
    k.f.go(60, [], () => k.guard.caught > 0)
    return { ...k, hurts }
  }

  test('it sets him out with one wound, and nothing he had is lost', () => {
    for (const kind of KINDS) {
      const { f, guard, hurts } = caught(kind)
      const { walker, carry, plan } = f.scene
      expect(guard.caught).toBe(1)
      expect(walker.inside).toBe(false)
      expect(Math.hypot(walker.body.x - plan.wayOut.x, walker.body.y - plan.wayOut.y)).toBeLessThan(2)
      expect(hurts.marks.sleeve).toBeGreaterThan(0)
      expect(hurts.down).toBe(false)
      expect(carry.has('iron')).toBe(true)
    }
  }, 60000)

  test('the door is shut for a short while, never on him, and then he can go in again', () => {
    const { f, keeper, keeper: { grip, home } } = caught()
    const { walker } = f.scene
    f.go(1)
    expect(grip.shut).toBe(1)
    f.go(GRIP.shut - 2.5, ['KeyD'])
    expect(walker.body.x).toBeLessThan(home.outs[0].door.x0)
    f.go(3, [])
    expect(grip.shut).toBe(0)
    f.go(6, ['KeyD'], () => walker.inside)
    expect(walker.inside).toBe(true)
    expect(keeper.has).toBe(false)
  }, 60000)

  test('from wherever it takes him he comes out, and it goes back to its round', () => {
    for (const x of [30, 44, 58, 72]) {
      const k = withKeeper()
      stands(k, x)
      k.keeper.mind.sure = 1
      Object.assign(k.keeper.mind.last, k.f.scene.walker.middle)
      k.f.go(30, [], () => k.guard.caught > 0)
      expect([x, k.guard.caught]).toEqual([x, 1])
      expect(k.keeper.mind.does).toBe('round')
      expect(k.keeper.still).toBe(false)
    }
  }, 60000)
})

describe('fair', () => {
  test('from the first light on him he has more than a second before it comes for him', () => {
    for (let x = 22; x < 80; x += 6) {
      const k = withKeeper()
      stands(k, x)
      let [first, sure, t] = [NaN, NaN, 0]
      k.f.go(40, [], () => {
        t += 1 / 120
        const { mind, eye } = k.keeper
        if (Number.isNaN(first) && eye.sees(k.f.scene.walker.middle)) {
          first = t
        }
        if (mind.sight === 'sure') {
          sure = t
        }
        return mind.sight === 'sure'
      })
      if (!(sure - first > 1)) {
        throw new Error(`at ${x}: lit ${first}, after him ${sure}`)
      }
    }
  }, 60000)

  test('by the lock, as he comes in, it does not see him', () => {
    for (const kind of KINDS) {
      const { keeper: { eye, home }, f } = withKeeper(kind)
      const { doors, wayIn } = { doors: f.scene.plan.doors, wayIn: f.scene.plan.wayOut }
      expect(wayIn.x).toBeLessThan(home.outs[0].door.x0)
      for (const d of doors) {
        for (let way = -1.4; way < 4.4; way += 0.1) {
          eye.looks({ x: 40, y: home.floor - 23 }, way)
          expect(eye.sees({ x: (d.x0 + d.x1) / 2, y: (d.y0 + d.y1) / 2 })).toBe(false)
        }
      }
    }
  })

  test('the first he comes to has none that hunts, and later not every one has one', () => {
    const later: (boolean | undefined)[] = []
    for (let seed = 0; seed < 300; seed++) {
      expect(Guards.of('watch', seed, false)).toEqual({ hunts: false, caught: 0 })
      expect(Guards.of('relay', seed, false)?.hunts).toBe(false)
      later.push(Guards.of('relay', seed, true)?.hunts)
      expect(Guards.of('relay', seed, true)).toEqual(Guards.of('relay', seed, true) as never)
    }
    expect(later).toContain(true)
    expect(later).toContain(undefined)
  })

  test('where none hunts nobody is met, and nothing of him is heard or seen', () => {
    const k = withKeeper('watch', { hunts: false })
    stands(k, 60)
    k.f.go(6, ['KeyD'])
    expect([k.guard.caught, k.keeper.noise.rings.length, k.keeper.still, k.keeper.comes]).toEqual([0, 0, false, false])
  })
})

describe('its light from outside', () => {
  test('goes from porthole to porthole, stops at the one by his ship, and goes out', () => {
    for (const kind of KINDS) {
      const { panes } = HOMES[kind]
      const { dock } = PLANS[kind]
      const p = new Panes(panes)
      const seen: number[] = []
      const lasts = panes.map(() => 0)
      for (let t = 0; t < 40; t += 0.05) {
        p.step(0.05, false)
        const k = p.now === null ? -1 : panes.findIndex((q) => q.x === p.now?.x)
        if (k >= 0 && seen.length < panes.length) {
          lasts[k] += 0.05
        }
        if (k !== -1 && seen.at(-1) !== k) {
          seen.push(k)
        }
      }
      expect(seen.slice(0, panes.length)).toEqual(panes.map((_, k) => k))
      const off = panes.map((q) => Math.abs(q.x - dock.x))
      expect(Math.min(...off)).toBe(off[off.length - 1])
    }
    expect(PASSES.last).toBeGreaterThan(PASSES.in)
  })

  test('once he is out there it ends what it began, and does not begin again', () => {
    const p = new Panes(HOMES.relay.panes)
    for (let t = 0; t < 4; t += 0.05) {
      p.step(0.05, false)
    }
    expect(p.now).not.toBeNull()
    for (let t = 0; t < 20; t += 0.05) {
      p.step(0.05, true)
    }
    for (let t = 0; t < 40; t += 0.05) {
      p.step(0.05, true)
      expect(p.now).toBeNull()
    }
  })
})

test('what it did to him is kept with the station', () => {
  const kept = { ...newStation(0, 'relay' as const), guard: { hunts: true, caught: 2 } }
  const copy = copyOf(kept)
  expect(copy.guard).toEqual({ hunts: true, caught: 2 })
  expect(copy.guard).not.toBe(kept.guard)
  expect(copyOf(newStation(0)).guard).toBeUndefined()
})
