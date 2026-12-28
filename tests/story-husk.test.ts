import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { hash } from '../src/story/base/math'
import { Screen } from '../src/story/base/screen'
import { noFinds } from '../src/story/hands/finds'
import { HullCues } from '../src/story/station/hullCues'
import { FOUNDED, GATE, HEAD, HOLD, LID, SILL } from '../src/story/station/husk/husk.constants'
import { huskPlan } from '../src/story/station/husk/husk'
import { Husks } from '../src/story/station/husk/husks'
import { Space } from '../src/story/station/keeper/house/space'
import { HOMES } from '../src/story/station/keeper/homes.constants'
import { GRIP, NOISE } from '../src/story/station/keeper/keeper.constants'
import { KeeperPaint } from '../src/story/station/keeper/look/paintKeeper'
import { Noise } from '../src/story/station/keeper/noise'
import { tasksOf } from '../src/story/station/keeper/round'
import { newStation } from '../src/story/station/kept'
import { ARM } from '../src/story/station/loads/carry.constants'
import { withStation, type Stations } from '../src/story/station/ofStar'
import { inBox } from '../src/story/station/plans/plan'
import { BRIDGE_ROOM, LIVING, WAYS, WELL } from '../src/story/station/plans/yardRooms.constants'
import type { StorySystem, World } from '../src/story/system/storySystem'
import { stands, withKeeper } from './helpers/keeperRig'
import { DOCK, onFoot } from './helpers/stationRig'
import { standInPage } from './helpers/storyRig'

let away: () => void
beforeAll(() => {
  away = standInPage()
})
afterAll(() => away())

const HOME = HOMES.husk
const space = Space.of(huskPlan(7), HOME)
const SEEDS = Array.from({ length: 40 }, (_, k) => k * 7919 + 3)
/* A place in each of its four rooms. */
const PLACES = [90, 206, 330, 438]

describe('where it stands', () => {
  const at = (grown: Stations, star: number, empty: boolean, fresh = true): string | undefined => {
    const planets = [0, 1].map((planet) => ({ x: 0, y: 0, r: 10, moon: -1, planet, parent: null }) as unknown as World)
    const system = { facts: { starId: star, sysId: star + 100, planets: planets.map((_, slot) => ({ slot })) }, planets, moons: [], worlds: planets } as unknown as StorySystem
    return withStation(grown, system, noFinds(null), { fresh, stands: () => true, empty }).station?.kind
  }

  test('never first, never where a people lives, and at about as many empty stars as said', () => {
    for (const first of [1, 40, 900]) {
      const grown: Stations = {}
      expect(at(grown, first, true)).toBe('watch')
      expect(at(grown, first + 1, true)).toBe('relay')
      const stars = Array.from({ length: 300 }, (_, k) => first + 2 + k)
      const found = stars.filter((s) => at(grown, s, true) === 'husk')
      expect(Math.abs(found.length / stars.length - FOUNDED.share)).toBeLessThan(0.1)
      expect(stars.filter((s) => at(grown, s, true) === 'husk')).toEqual(found)
      expect(stars.some((s) => at(grown, s, false) !== undefined)).toBe(false)
      expect(stars.some((s) => at(grown, s, true, false) !== undefined)).toBe(false)
    }
  })

  test('one good thing lies in the lock at its far end, not always the same', () => {
    const finds = new Set(SEEDS.map((seed) => {
      const { loads } = huskPlan(seed)
      const [[is, at]] = Object.entries(loads)
      expect(Object.keys(loads).length).toBe(1)
      expect(at.x > HOLD.x0 && at.x < HOLD.x1 && at.y < HOLD.y1).toBe(true)
      return is
    }))
    expect(finds.size).toBeGreaterThan(1)
    expect(Husks.at(5, false)).toBe(false)
  })
})

describe('its round', () => {
  test('is in all of its rooms, and hardly two are alike', () => {
    const rounds = SEEDS.map((seed) => tasksOf(HOME, seed))
    for (const own of rounds) {
      expect(new Set(own.map((k) => k.room)).size).toBe(HOME.rooms.length)
      expect(own.length).toBe(HOME.most ?? 0)
      for (const { stands: x } of own) {
        expect(x >= HOME.track[0] && x <= HOME.track[1]).toBe(true)
      }
    }
    expect(new Set(rounds.map((own) => own.map((k) => `${k.is}${k.x}`).join())).size).toBeGreaterThan(SEEDS.length * 0.8)
  })

  test('it gets to every one of them, there and back', () => {
    const k = withKeeper('husk', { seed: 11 })
    k.f.scene.walker.put(-30, 26)
    const { mind, mind: { round } } = k.keeper
    const met = new Set<number>()
    k.f.go(150, [], () => {
      if (round.doesS !== null) {
        met.add(round.now.x)
      }
      return met.size === round.tasks.length
    })
    expect(met.size).toBe(round.tasks.length)
    expect(mind.does).toBe('round')
  }, 60000)
})

describe('from room to room', () => {
  test('what is painted of its light is what it sees, in every room and by the doorways', () => {
    const { keeper, f } = withKeeper('husk')
    const { box } = keeper.eye
    const paint = new KeeperPaint(keeper, f.scene.sheets) as unknown as { falls(s: Screen, X: number, Y: number, open: number): void }
    const s = new Screen()
    s.size(box.x1 - box.x0 + 40, box.y1 - box.y0 + 40, false)
    const none = s.px.slice()
    for (const [x, way] of [[90, 0.34], [168, 0.3], [190, Math.PI - 0.3], [206, -1.2], [228, 0.2], [330, 0.34], [404, 0.2], [436, Math.PI - 0.2]]) {
      s.px.set(none)
      keeper.eye.looks({ x, y: HOME.floor - 23 }, way)
      paint.falls(s, 20 - box.x0, 20 - box.y0, 1)
      let [lit, wrong] = [0, 0]
      for (let o = 0; o < s.w * s.h; o++) {
        const seen = keeper.eye.lit((o % s.w) - 20 + box.x0, Math.floor(o / s.w) - 20 + box.y0)
        lit += seen ? 1 : 0
        wrong += seen !== [0, 1, 2].some((c) => s.px[o * 4 + c] !== none[o * 4 + c]) ? 1 : 0
      }
      expect([x, wrong]).toEqual([x, 0])
      expect(lit).toBeGreaterThan(200)
    }
  })

  test('it goes through an open doorway, and by no other way into the next room', () => {
    const { keeper: { eye } } = withKeeper('husk')
    const [first] = WAYS
    const lamp = { x: 160, y: HOME.floor - 23 }
    eye.looks(lamp, 0.2)
    let through = 0
    for (let x = first.x1; x < WELL.x1; x++) {
      for (let y = WELL.y0; y < WELL.y1; y++) {
        if (eye.lit(x, y)) {
          through++
          const cut = lamp.y + ((y - lamp.y) * (first.x0 - lamp.x)) / (x - lamp.x)
          expect(cut >= first.y0 - 1 && cut < first.y1).toBe(true)
        }
      }
    }
    expect(through).toBeGreaterThan(40)
    /* Over the door is a wall. */
    eye.looks(lamp, -0.4)
    for (let y = WELL.y0; y < first.y0 - 4; y++) {
      expect(eye.lit(190, y)).toBe(false)
    }
  })

  test('nobody is seen through a wall', () => {
    const { keeper: { eye } } = withKeeper('husk')
    for (let x = 100; x < LIVING.x1; x += 6) {
      for (let way = -1.4; way < 1.4; way += 0.1) {
        eye.looks({ x, y: HOME.floor - 23 }, way)
        expect(eye.sees({ x: 208, y: -30 })).toBe(false)
      }
    }
  })

  test('a noise runs on into the next room, and is weaker there', () => {
    const heard = (from: number, to: number): boolean => {
      const noise = new Noise(space)
      noise.makes({ x: from, y: 20 }, NOISE.bump)
      for (let k = 0; k < 240; k++) {
        for (const r of noise.rings) {
          r.t += 1 / 120
        }
        if (noise.hears({ x: to, y: 20 }) !== null) {
          return true
        }
      }
      return false
    }
    const [{ x0 }] = WAYS
    const reach = NOISE.bump
    expect(heard(100, 100 + reach - 1)).toBe(true)
    expect(heard(x0 - 5, x0 - 5 + reach - NOISE.wall - 1)).toBe(true)
    expect(heard(x0 - 5, x0 - 5 + reach - NOISE.wall + 1)).toBe(false)
    expect(space.far(100, 0, 330, 0)).toBe(230 + 2 * NOISE.wall)
  })
})

describe('fair', () => {
  test('from the first light on him he has more than a second, in every room', () => {
    for (const x of [70, 118, 160, 206, 250, 300, 352, 400, 440]) {
      const k = withKeeper('husk', { seed: x })
      stands(k, x)
      const { mind, eye } = k.keeper
      let [lit, t] = [NaN, 0]
      k.f.go(120, [], () => {
        t += 1 / 120
        lit = Number.isNaN(lit) && eye.sees(k.f.scene.walker.middle) ? t : lit
        return mind.sight === 'sure'
      })
      expect([x, mind.sight, t - lit > 1]).toEqual([x, 'sure', true])
    }
  }, 120000)

  test('as he comes in, by the clamp or from above, it does not see him', () => {
    const { keeper: { eye }, f: { scene: { plan } } } = withKeeper('husk')
    const [x0, x1] = HOME.track
    for (let x = x0; x <= x1; x += 10) {
      for (let way = -1.4; way < 4.4; way += 0.2) {
        eye.looks({ x, y: HOME.floor - 23 }, way)
        for (const d of [...plan.doors.slice(0, 2), LID]) {
          expect(eye.sees({ x: (d.x0 + d.x1) / 2, y: (d.y0 + d.y1) / 2 })).toBe(false)
        }
      }
    }
  })

  test('from every room it sets him out, by the nearer way, and that opens again', () => {
    for (const [n, x] of PLACES.entries()) {
      for (const seed of [3, 8, 21]) {
        const k = withKeeper('husk', { seed })
        const { keeper: { mind, grip }, f, guard } = k
        const { walker } = f.scene
        mind.x = x
        stands(k, x + (seed % 2 === 0 ? 6 : -6))
        grip.takes(walker)
        mind.begins('bears')
        let s = 0
        f.go(30, [], () => { s += 1 / 120; return guard.caught > 0 })
        expect([x, guard.caught, walker.inside]).toEqual([x, 1, false])
        expect(s).toBeLessThan(8)
        const { exit } = grip
        expect(exit).toBe(HOME.outs[n === 0 ? 0 : 1])
        f.go(GRIP.shut + 1)
        expect(grip.shut).toBe(0)
        expect(walker.body.mode).not.toBe('lost')
      }
    }
  }, 120000)
})

test('the lock at the end is a room of the rounds, by a doorway like the others', () => {
  expect(space.open(BRIDGE_ROOM.x1 - 10, 30, HOLD.x0 + 6, 30)).toBe(true)
  expect(space.open(BRIDGE_ROOM.x1 - 10, 0, HOLD.x0 + 6, 0)).toBe(false)
  expect(space.has(GATE.x0 + 2, GATE.y0 + 4)).toBe(true)
})

describe('the shaft', () => {
  const sole = (f: ReturnType<typeof onFoot>, x: number): number => f.scene.walker.on.roofAt(x)

  test('over its rim he sinks to its floor, from either side, by his side keys or by the key that says down', () => {
    for (const [from, key] of [[LID.x0 - 12, 'KeyD'], [LID.x1 + 12, 'KeyA'], [LID.x0 - 12, 'KeyS'], [LID.x1 + 12, 'KeyS']] as const) {
      const f = onFoot({ ...newStation(0, 'husk'), seed: 7 })
      const { walker, walker: { body } } = f.scene
      walker.put(from, sole(f, from))
      f.go(6, [key], () => body.mode === 'air')
      let lost = false
      f.go(20, [], () => {
        lost ||= body.mode === 'lost'
        return body.mode === 'stand'
      })
      expect([body.y, body.mode, lost]).toEqual([HOME.floor, 'stand', false])
    }
  })

  test('however he leaps up it, he ends on his feet at its rim', () => {
    for (const x of [193, 208, 222]) {
      for (const s of [0.1, 14]) {
        for (const side of [null, 'KeyA', 'KeyD']) {
          const f = onFoot({ ...newStation(0, 'husk'), seed: 7 })
          const { walker, walker: { body } } = f.scene
          walker.put(x, HOME.floor)
          f.go(1)
          let lost = false
          const until = (there: () => boolean) => () => {
            lost ||= body.mode === 'lost'
            return there()
          }
          const up = (): boolean => body.mode === 'stand' && body.y < LID.y0 + 20
          f.go(s, ['Space'], until(() => body.y < WELL.y0 - 20))
          f.go(14, [], until(() => body.y < WELL.y0 - 20))
          f.go(30, side === null ? [] : [side], until(up))
          expect([x, s, side, up(), lost]).toEqual([x, s, side, true, false])
        }
      }
    }
  }, 120000)

  test('a click finds the way down it from every part of the roof', () => {
    for (const from of [40, 90, 120, 178, 238, 266, 300, 330]) {
      for (const to of [90, 446]) {
        const f = onFoot({ ...newStation(0, 'husk'), seed: 7 })
        const { walker, walker: { body } } = f.scene
        walker.put(from, sole(f, from))
        walker.go(to, HOME.floor)
        const there = (): boolean => walker.inside && body.mode === 'stand' && Math.abs(body.x - to) < 20
        f.go(60, [], there)
        expect([from, to, there()]).toEqual([from, to, true])
      }
    }
  }, 120000)

  test('all the way up and down it he is in the picture', () => {
    const f = onFoot({ ...newStation(0, 'husk'), seed: 7 })
    const { scene: { eyes, walker, walker: { body } } } = f
    const from = LID.x0 - 12
    walker.put(from, sole(f, from))
    const lost: number[] = []
    const seen = (): void => {
      if (!eyes.sees(walker.middle.x, walker.middle.y, -20, f.scene.w, f.scene.h)) {
        lost.push(Math.round(body.y))
      }
    }
    f.go(6, ['KeyS'], () => body.mode === 'air')
    f.go(20, [], () => { seen(); return body.mode === 'stand' })
    f.go(0.7, ['Space'], () => { seen(); return false })
    f.go(30, [], () => { seen(); return body.mode === 'stand' })
    expect(body.y).toBeLessThan(LID.y0 + 20)
    expect(lost).toEqual([])
  })

  test('at its rim the key that says down is drawn, and none beside it; a step farther there is a leap', () => {
    const f = onFoot({ ...newStation(0, 'husk'), seed: 7 })
    const cues = new HullCues(f.scene)
    const acts = (x: number): string[] => {
      f.scene.walker.put(x, sole(f, x))
      f.go(0.3)
      return cues.all().map((c) => c.first?.sign ?? c.act)
    }
    expect(acts(LID.x0 - 4)).toEqual(['down'])
    expect(acts(LID.x1 + 6)).toEqual(['down'])
    expect(acts(LID.x0 - 60)).toEqual(['spring'])
  })
})

describe('the good thing at the far end', () => {
  const none = (seed: number) => onFoot({ ...newStation(0, 'husk'), seed })

  test('no hand reaches it through the shut hatch, and no key is shown to it from there', () => {
    const f = none(7)
    const { scene, scene: { walker, errands, lying } } = f
    const cues = new HullCues(scene)
    f.go(1)
    walker.put(SILL.x0 + 4, SILL.y0)
    f.go(0.5)
    const [find] = lying.all
    expect(Math.hypot(find.x - walker.middle.x, find.y - walker.middle.y)).toBeLessThan(ARM.reach)
    expect(errands.reach).not.toBe(find.load)
    expect(cues.all().some((c) => c.bears === find.load)).toBe(false)
    walker.put(HOLD.x1 - 12, HOLD.y1)
    f.go(0.5)
    expect(scene.errands.reach).toBe(find.load)
    expect(cues.all().some((c) => c.bears === find.load)).toBe(true)
  })

  test('he comes to it by the rooms, and from the roof by the shaft, past the first one', () => {
    for (const [x, y, living] of [[DOCK.out + 4, DOCK.sole, true], [LID.x0 - 12, NaN, false]] as const) {
      const f = none(7)
      const { walker } = f.scene
      walker.put(x, Number.isNaN(y) ? walker.on.roofAt(x) : y)
      const [find] = f.scene.lying.all
      const been = new Set<string>()
      let s = 0
      walker.go(find.x, HOLD.y1)
      f.go(90, [], () => {
        s += 1 / 120
        const { x: a, y: b } = walker.middle
        for (const [name, room] of Object.entries({ LIVING, HEAD, HOLD })) {
          if (inBox(room, a, b)) {
            been.add(name)
          }
        }
        if (walker.body.mode === 'lost') {
          been.add('lost')
        }
        return Math.abs(walker.body.x - find.x) < 6 && been.has('HOLD')
      })
      expect([living, been.has('HOLD'), been.has('LIVING'), been.has('HEAD'), been.has('lost')]).toEqual([living, true, living, !living, false])
      expect(s).toBeLessThan(60)
    }
  }, 60000)
})

test('whatever he does in there, it never holds him for good, nor stands still for ever at one thing', () => {
  for (const seed of SEEDS.slice(0, 16)) {
    const k = withKeeper('husk', { seed })
    const { keeper: { mind, grip, noise }, f } = k
    let [n, heldS, stillS, was, about] = [seed, 0, 0, mind.x, mind.does]
    let [worstHeld, worstStill] = [0, 0]
    f.go(90, [], () => {
      n++
      if (n % 480 === 0 && !grip.has) {
        const x = PLACES[Math.floor(hash(n, seed) * PLACES.length)] + (hash(n, seed + 1) - 0.5) * 30
        stands(k, x)
        noise.makes({ x, y: HOME.floor }, NOISE.bump)
      }
      heldS = grip.has ? heldS + 1 / 120 : 0
      stillS = Math.abs(mind.x - was) > 0.5 || mind.does !== about ? 0 : stillS + 1 / 120
      about = mind.does
      was = stillS === 0 ? mind.x : was
      worstHeld = Math.max(worstHeld, heldS)
      worstStill = Math.max(worstStill, stillS)
      return false
    })
    expect([seed, worstHeld < 8, worstStill < 25]).toEqual([seed, true, true])
  }
}, 240000)
