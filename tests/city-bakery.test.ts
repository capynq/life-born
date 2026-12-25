import { describe, expect, test } from 'bun:test'
import { BakeDesk, type Delivery, type Order } from '../src/render/closer/bake/desk'
import { makePlate } from '../src/render/closer/bake/plate'
import { TownBake } from '../src/render/closer/bake/townBake'
import { BAKERS_MOST, LOOKS_MOST, WatchedLine, type Baker } from '../src/render/closer/bake/watchedLine'
import type { Taker } from '../src/render/closer/bake/line'
import { CORE_FRAME, type CloserFrame } from '../src/render/closer/frame'
import { sampleCity } from '../src/render/closer/sample'
import { fairLight, townHere } from '../src/render/closer/scene/townHere'
import { townKeyOf } from '../src/render/closer/scene/townKey'
import { TownScene } from '../src/render/closer/scene/townScene'
import { CityScenes } from '../src/app/cityScenes'
import { BAKE_FAILED, SCENES_KEPT } from '../src/app/citySurface.constants'
import type { CloserCity } from '../src/render/closer/types'
import { ERA, PURPOSE } from '../src/systems/world/config'
import { HandLine } from './helpers/city/handLine'

/* A bake may fail, hang or never begin (LB-149): the town then shows a plain map that is true, the next town is made, and nobody waits for ever. */
const DAY = fairLight(0)
const NIGHT = fairLight(1)
const town = sampleCity(0, ERA.kingdoms, PURPOSE.farming)
const planOrder = (id: number, city: CloserCity = town): Order => ({ town: id, key: townKeyOf(city), ask: null, plate: null })
const apart = (a: Uint32Array, b: Uint32Array): number => a.filter((v, i) => v !== b[i]).length
const lumaOf = (px: Uint32Array): number => px.reduce((sum, v) => sum + (v & 255) * 0.3 + ((v >> 8) & 255) * 0.59 + ((v >> 16) & 255) * 0.11, 0) / px.length

describe('the desk', () => {
  test('a town that throws is answered with its fault and its plate, and the next is baked', () => {
    let tries = 0
    const desk = new BakeDesk((key) => {
      if (key.seed === 1) {
        tries++
        throw new Error('no ground')
      }
      return new TownBake(key)
    })
    const plate = makePlate(CORE_FRAME)
    const d = desk.fill({ ...planOrder(1, { ...town, seed: 1 }), plate })
    expect(d.fault).toMatchObject({ kind: 'threw', why: expect.stringContaining('no ground') })
    expect(d.guide).toBeNull()
    expect(d.plate).toBe(plate)
    expect(tries).toBe(2)
    const next = desk.fill(planOrder(2))
    expect(next.fault).toBeNull()
    expect(next.guide?.count).toBeGreaterThan(0)
  })

  test('a fault that comes once is mended from the key, unseen', () => {
    let made = 0
    const desk = new BakeDesk((key) => {
      if (++made === 1) {
        throw new Error('once')
      }
      return new TownBake(key)
    })
    expect(desk.fill(planOrder(1)).fault).toBeNull()
  })
})

/* Bakers of the test, who answer only when told, and a clock turned by hand. */
function watched(refuse = false) {
  const bakers: { took: Taker; broke: (why: string) => void; orders: Order[]; stopped: boolean }[] = []
  const later: (() => void)[] = []
  const got: Delivery[] = []
  const line = new WatchedLine(
    (took, broke): Baker => {
      const me = { took, broke, orders: [] as Order[], stopped: false }
      bakers.push(me)
      if (refuse) {
        throw new Error('no threads here')
      }
      return { bake: (o) => me.orders.push(o), stop: () => (me.stopped = true) }
    },
    (work) => later.push(work),
  )
  line.deliver((d) => got.push(d))
  const pass = (looks: number): void => {
    for (let k = 0; k < looks; k++) {
      later.splice(0).forEach((work) => work())
    }
  }
  return { line, bakers, got, pass }
}
const done = (id: number): Delivery => ({ town: id, guide: null, plate: null, clouds: null, fault: null, ms: 1 })

describe('the line to the baker', () => {
  test('a silent baker is let go after his looks: his order fails, a new one gets the rest with whole plates', () => {
    const { line, bakers, got, pass } = watched()
    line.send(planOrder(1))
    const ask = { town: {}, frame: CORE_FRAME, light: DAY } as unknown as Order['ask']
    line.send({ ...planOrder(2), ask, plate: null })
    pass(LOOKS_MOST - 1)
    expect(got).toEqual([])
    pass(1)
    expect(bakers.length).toBe(2)
    expect(bakers[0].stopped).toBe(true)
    expect(got.map((d) => [d.town, d.fault?.kind])).toEqual([[1, 'silent']])
    expect(bakers[1].orders.map((o) => o.town)).toEqual([2])
    expect(bakers[1].orders[0].plate?.frame).toEqual(CORE_FRAME)
    bakers[0].took(done(2))
    expect(got.length).toBe(1)
    bakers[1].took(done(2))
    expect(got[1]).toEqual(done(2))
  })

  test('a busy baker who delivers is never let go, however long his line', () => {
    const { line, bakers, pass } = watched()
    for (let id = 1; id <= 4; id++) {
      line.send(planOrder(id))
    }
    for (let id = 1; id <= 4; id++) {
      pass(LOOKS_MOST - 1)
      bakers[0].took(done(id))
    }
    pass(LOOKS_MOST * 2)
    expect(bakers.length).toBe(1)
  })

  test('bakers who all break down are begun so many times and no more; then every order is refused', () => {
    const { line, bakers, got, pass } = watched()
    for (let id = 1; id <= BAKERS_MOST + 3; id++) {
      line.send(planOrder(id))
    }
    for (let k = 0; k < BAKERS_MOST; k++) {
      bakers[k].broke('gone')
    }
    expect(bakers.length).toBe(BAKERS_MOST)
    expect(got.map((d) => d.town).sort()).toEqual(Array.from({ length: BAKERS_MOST + 3 }, (_, k) => k + 1))
    expect(got.map((d) => d.fault?.kind).sort()).toEqual([...Array(BAKERS_MOST - 1).fill('broke'), ...Array(4).fill('none')])
    line.send(planOrder(99))
    pass(1)
    expect(got.at(-1)).toMatchObject({ town: 99, fault: { kind: 'none', why: 'no baker is left: gone' } })
  })

  test('a delivery between two break-downs gives the full number of bakers again', () => {
    const { line, bakers } = watched()
    for (let k = 0; k < BAKERS_MOST * 2; k++) {
      line.send(planOrder(k))
      line.send(planOrder(100 + k))
      bakers[k].broke('gone')
      bakers[k + 1].took(done(100 + k))
    }
    expect(bakers.length).toBe(BAKERS_MOST * 2 + 1)
  })

  test('where no thread can begin at all the first order is answered too', () => {
    const { line, got, pass } = watched(true)
    line.send(planOrder(1))
    expect(got).toEqual([])
    pass(1)
    expect(got.map((d) => [d.town, d.fault?.kind])).toEqual([[1, 'none']])
  })
})

/* Towns of the page before real bakers, of whom some hang, break down or throw over the towns named; an hour of looking takes no time. */
function pageWith(bad: Map<number, 'silent' | 'broke' | 'threw'>) {
  const later: { at: number; work: () => void }[] = []
  const told: string[] = []
  let [clock, hired] = [0, 0]
  const hire = (took: Taker, broke: (why: string) => void): Baker => {
    hired++
    let stuck = false
    const desk = new BakeDesk((key) => {
      if (bad.get(key.seed) === 'threw') {
        throw new Error('no ground')
      }
      return new TownBake(key)
    })
    return {
      bake: (o) => {
        const how = bad.get(o.key.seed)
        stuck ||= how === 'silent'
        if (!stuck) {
          later.push({ at: clock, work: how === 'broke' ? () => broke('out of memory') : () => took(desk.fill(o)) })
        }
      },
      stop: () => undefined,
    }
  }
  const scenes = new CityScenes(() => new WatchedLine(hire, (work, ms) => later.push({ at: clock + ms / 1000, work })), (f) => told.push(f.message))
  const watch = (city: CloserCity, seconds: number): TownScene => {
    let scene = scenes.of(city)
    for (const until = clock + seconds; clock < until; clock += 0.5) {
      later.splice(0).forEach((l) => (l.at <= clock ? l.work() : later.push(l)))
      scene = scenes.of(city)
      scene.plan(clock)
      scene.follow(city, null, CORE_FRAME, DAY, clock)
    }
    return scene
  }
  return { scenes, watch, told, hired: () => hired }
}

describe('one bad town and the others', () => {
  const bad = { ...town, seed: 666 }
  const good = (k: number): CloserCity => ({ ...town, seed: 700 + k })

  test('a town that hangs, watched alone for an hour, costs one baker: it stays a plain map, also when it is looked at again, and the next town is made', () => {
    const { watch, told, hired } = pageWith(new Map([[666, 'silent']]))
    const scene = watch(bad, 3600)
    expect(hired()).toBe(2)
    expect(scene.lost).toBe(true)
    expect(scene.paint(0, 0, null, 0, new Uint32Array(CORE_FRAME.w * CORE_FRAME.h))).toBe(true)
    for (let k = 0; k < SCENES_KEPT; k++) {
      expect(watch(good(k), 5).plate).not.toBeNull()
    }
    const again = watch(bad, 3600)
    expect(again).not.toBe(scene)
    expect(again.lost).toBe(true)
    expect(again.paint(0, 0, null, 0, new Uint32Array(CORE_FRAME.w * CORE_FRAME.h))).toBe(true)
    expect(hired()).toBe(2)
    expect(told).toEqual([BAKE_FAILED.lost])
  })

  test('a town whose baker breaks down is tried once more, and the next town is made', () => {
    const { watch, told, hired } = pageWith(new Map([[666, 'broke']]))
    expect(watch(bad, 3600).lost).toBe(true)
    expect(hired()).toBe(3)
    expect(watch(good(1), 5).plate).not.toBeNull()
    expect(told).toEqual([BAKE_FAILED.again, BAKE_FAILED.lost])
  })

  test('a town that throws costs no baker, is tried again, and is made once it can be', () => {
    const faults = new Map<number, 'threw'>([[666, 'threw']])
    const { watch, told, hired } = pageWith(faults)
    expect(watch(bad, 1000).lost).toBe(false)
    faults.clear()
    expect(watch(bad, 330).plate).not.toBeNull()
    expect(hired()).toBe(1)
    expect(new Set(told)).toEqual(new Set([BAKE_FAILED.again]))
  })

  test('when no baker is left the page says so, and every town is a plain map', () => {
    const { watch, told, hired } = pageWith(new Map(Array.from({ length: 9 }, (_, k) => [700 + k, 'silent'])))
    for (let k = 0; k <= BAKERS_MOST; k++) {
      expect(watch(good(k), 60).lost).toBe(true)
    }
    expect(hired()).toBe(BAKERS_MOST)
    expect(new Set(told)).toEqual(new Set([BAKE_FAILED.lost, BAKE_FAILED.none]))
  })
})

/* One town and a baker in the test's hands. */
function hand(city: CloserCity = town) {
  const line = new HandLine()
  const scene = new TownScene(1, townKeyOf(city), line)
  line.deliver((d) => scene.take(d))
  const follow = (c: CloserCity, light = DAY, now = 0, frame: CloserFrame = CORE_FRAME): void => {
    scene.plan(now)
    scene.follow(c, null, frame, light, now)
  }
  const shot = (frame: CloserFrame = CORE_FRAME): Uint32Array | null => {
    const out = new Uint32Array(frame.w * frame.h)
    return scene.paint(0, 0, null, 0, out) ? out : null
  }
  return { line, scene, follow, shot }
}

describe('the scene of a town', () => {
  test('a town that has not changed is ordered once; one more house, or one fallen to ruin, orders a new picture', () => {
    const { line, follow } = hand()
    follow(town)
    line.fill()
    follow(town)
    line.fill()
    const before = line.sent.length
    follow(town, DAY, 1)
    follow({ ...town }, DAY, 2)
    expect(line.sent.length).toBe(before)
    follow({ ...town, size: town.size * 1.3, peak: town.peak * 1.3 }, DAY, 3)
    expect(line.sent.length).toBe(before + 1)
    line.fill()
    follow({ ...town, size: town.size * 0.6, peak: town.peak * 1.3 }, DAY, 4)
    expect(line.sent.length).toBe(before + 2)
  })

  test('a plan that fails shows a plain map, is asked for again after waits that grow, and gives way to the picture', () => {
    const { line, scene, follow, shot } = hand()
    follow(town)
    expect(shot()).toBeNull()
    line.fail()
    const plain = shot()
    expect(scene.frame).toEqual(CORE_FRAME)
    expect(new Set(plain ?? []).size).toBeGreaterThan(4)
    const asked: number[] = []
    for (let now = 0; now < 2000; now++) {
      follow(town, DAY, now)
      if (line.waiting > 0) {
        asked.push(now)
        line.fail()
      }
    }
    expect(asked.slice(0, 5).map((t, k) => t - (asked[k - 1] ?? 0))).toEqual([5, 20 + 1, 80 + 1, 320 + 1, 320 + 1])
    follow(town, DAY, 5000)
    follow(town, DAY, 5400)
    line.fill()
    follow(town, DAY, 5401)
    line.fill()
    expect(apart(shot() as Uint32Array, plain as Uint32Array)).toBeGreaterThan(1000)
    expect(scene.life).not.toBeNull()
  })

  test('a picture that fails for a new light alone leaves the last one; for a changed town the plain map stands in', () => {
    const { line, follow, shot } = hand()
    follow(town)
    line.fill()
    follow(town)
    line.fill()
    const good = shot() as Uint32Array
    follow(town, NIGHT, 100)
    line.fail()
    expect(apart(shot() as Uint32Array, good)).toBe(0)
    const grown = { ...town, size: town.size * 2, peak: town.peak * 2 }
    follow(grown, NIGHT, 101)
    follow(grown, NIGHT, 200)
    line.fail()
    expect(apart(shot() as Uint32Array, good)).toBeGreaterThan(1000)
  })

  test('the plain map is true: the sea lies where the sea is, a bigger town has more houses, a ruin none lived in, and night is dark', () => {
    const plain = (city: CloserCity, light = DAY): Uint32Array => {
      const h = hand(city)
      h.follow(city, light)
      h.line.fail()
      h.follow(city, light, 1)
      return h.shot() as Uint32Array
    }
    const port = sampleCity(3, ERA.kingdoms, PURPOSE.port)
    const small = plain(port)
    const wide = plain({ ...port, size: port.size * 4, peak: port.peak * 4 })
    const none = plain({ ...port, size: 0, peak: 0 })
    expect(apart(small, none)).toBeGreaterThan(20)
    expect(apart(wide, none)).toBeGreaterThan(apart(small, none) * 1.3)
    const dead = plain({ ...port, size: 0, cause: 1, ruinAge: 1000 })
    expect(apart(dead, small)).toBeGreaterThan(20)
    expect(apart(dead, none)).toBeGreaterThan(20)
    expect(lumaOf(plain(port, NIGHT))).toBeLessThan(lumaOf(small) * 0.6)
    const dry = { ...port, site: { ...port.site, water: new Float32Array(port.site.water.length) } }
    expect(apart(plain({ ...dry, size: 0, peak: 0 }), none)).toBeGreaterThan(1000)
  })

  test('while a new size of the window is baked the old picture stays', () => {
    const { line, scene, follow, shot } = hand()
    follow(town)
    line.fill()
    follow(town)
    line.fill()
    const good = shot() as Uint32Array
    const wider: CloserFrame = { ...CORE_FRAME, w: CORE_FRAME.w + 40, ox: CORE_FRAME.ox + 20 }
    follow(town, DAY, 1, wider)
    expect(scene.frame).toEqual(CORE_FRAME)
    expect(apart(shot() as Uint32Array, good)).toBe(0)
    line.fill()
    expect(scene.frame).toEqual(wider)
    expect(shot(wider)).not.toBeNull()
  })

  test('with little motion two moments look the same, and the people are still there', () => {
    const city = sampleCity(0, ERA.industrial, PURPOSE.port)
    const scene = townHere(city)
    const at = (light: typeof DAY, dt: number, time: number): Uint32Array => {
      scene.follow(city, null, CORE_FRAME, light, time)
      const out = new Uint32Array(CORE_FRAME.w * CORE_FRAME.h)
      scene.paint(0, 0, null, 0, out)
      scene.live(dt, time, city, light, null, true, out)
      return out
    }
    const first = at(DAY, 0.05, 1)
    for (let k = 1; k <= 20; k++) {
      expect(apart(at(DAY, 0.05, 1 + k * 0.05), first)).toBe(0)
    }
    expect(scene.life?.crowd.out).toBeGreaterThan(80)
    const bare = new Uint32Array(first.length)
    scene.paint(0, 0, null, 0, bare)
    expect(apart(bare, first)).toBeGreaterThan(100)
    at(NIGHT, 0.05, 60)
    expect(scene.life?.crowd.out).toBeLessThan(80)
  })
})
