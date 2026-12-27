import { describe, expect, test } from 'bun:test'
import type { Blow } from '../src/story/force/force'
import { FOOTING, HABITS } from '../src/story/beasts/herd/herd.constants'
import { BLOWN, GOURDS } from '../src/story/beasts/tools/tools.constants'
import { Finds } from '../src/story/hands/finds'
import { reachOf } from '../src/story/hands/press/reach'
import { MOUNT } from '../src/story/beasts/ride/ride.constants'
import { stands } from '../src/story/beasts/herd/footing'
import { FORE } from '../src/story/land/ground/ground.constants'
import { PACE } from '../src/story/land/pilot/pilot.constants'
import { apart, offBy } from '../src/story/village/lay/lie'
import { amongBeasts, MEADOW } from './helpers/storyBeasts'
import { DT, madeGround } from './helpers/storyAfoot'

type Rig = ReturnType<typeof amongBeasts>
const things = (r: Rig) => r.works.bench.yard.things
const gourdsOf = (r: Rig) => things(r).filter((k) => k.kind === 'gourd')
const lay = (r: Rig, at: { col: number; row: number }, id: number): void => {
  things(r).push({ kind: 'gourd', shape: 0, id, col: Math.round(at.col), row: Math.round(at.row), air: null, laid: true })
}
const blow = (r: Rig, force: Blow['force'], strength: number): Blow => ({ force, at: { col: r.who.col - 10, row: r.who.row }, dir: { x: 1, y: 0 }, reach: 60, strength, by: 'pilot' })
const hit = (r: Rig, force: Blow['force'], strength: number): void => {
  r.works.hands.answerers.around(force, r.who, 1).forEach((k) => k.hit(blow(r, force, strength), 1))
}
const tamed = (ground = MEADOW): Rig => {
  const r = amongBeasts(ground)
  things(r).length = 0
  r.who.fed = r.who.needs
  r.stand(offBy(r.who, -12, 0))
  return r
}
const mounted = (ground = MEADOW): Rig => {
  const r = tamed(ground)
  r.hand()
  r.run(MOUNT.s + 0.1)
  return r
}

describe('food', () => {
  test('one comes to what he laid down and eats it, and after some it knows him and runs from him no more', () => {
    const r = amongBeasts()
    r.stand(offBy(r.herd.home, -200, 0))
    let id = 900
    const tame = (): boolean => r.herd.beasts.some((k) => k.tame)
    for (let k = 0; k < 9 && !tame(); k++) {
      things(r).length = 0
      const best = [...r.herd.beasts].sort((a, b) => b.fed - a.fed)[0]
      lay(r, offBy(best, 20, 0), id++)
      const was = r.herd.beasts.reduce((n, b) => n + b.fed, 0)
      r.run(30, {}, false, () => gourdsOf(r).length === 0)
      expect(gourdsOf(r)).toEqual([])
      expect(r.herd.beasts.reduce((n, b) => n + b.fed, 0)).toBe(was + 1)
    }
    const [who] = r.herd.beasts.filter((k) => k.tame)
    expect(who.fed).toBe(who.needs)
    who.led = null
    r.stand(offBy(who, -9, 0))
    const at = { col: who.col, row: who.row }
    r.herd.scare(r.pilot, 6, true)
    r.run(2)
    expect(r.herd.runs).toBe(true)
    expect(who.does).not.toBe('flee')
    expect(apart(who, at)).toBeLessThan(20)
  })

  test('a herd that knows him does not start when he walks in among it, one that does not runs', () => {
    const runs = (fed: boolean): boolean => {
      const r = amongBeasts()
      things(r).length = 0
      r.herd.beasts.forEach((k) => Object.assign(k, { fed: fed ? k.needs : 0 }))
      r.stand(offBy(r.who, -10, 0))
      r.run(1)
      return r.herd.runs
    }
    expect([runs(true), runs(false)]).toEqual([false, true])
  })

  test('it waits while he stands by the food, until he goes', () => {
    const r = amongBeasts()
    things(r).length = 0
    const food = offBy(r.who, 45, 0)
    lay(r, food, 900)
    r.stand(offBy(food, 14, 0))
    r.herd.used = 1
    r.run(12)
    expect(gourdsOf(r)).toHaveLength(1)
    r.stand(offBy(food, 200, 0))
    r.run(25, {}, false, () => gourdsOf(r).length === 0)
    expect(gourdsOf(r)).toEqual([])
  })

  test('with food in his arms he may stand where else they would run, and one comes to him', () => {
    const near = (food: boolean): { runs: boolean; far: number } => {
      const r = amongBeasts()
      things(r).length = 0
      if (food) {
        r.works.hands.held.item = { kind: 'gourd', shape: 0, id: 900 }
      }
      const edge = r.herd.beasts.reduce((a, b) => (a.col < b.col ? a : b))
      r.stand(offBy(edge, -19, 0))
      let runs = false
      r.run(1, {}, false, () => void (runs ||= r.herd.runs))
      r.run(14)
      return { runs, far: Math.min(...r.herd.beasts.map((k) => apart(k, r.pilot))) }
    }
    const [food, none] = [near(true), near(false)]
    expect([food.runs, none.runs]).toEqual([false, true])
    expect(food.far).toBeLessThan(30)
    expect(none.far).toBeGreaterThan(30)
  })

  test('what grew by a herd grows again while he sleeps, and not before', () => {
    const r = amongBeasts()
    const many = gourdsOf(r).length
    expect(many).toBeGreaterThan(2)
    const [one] = gourdsOf(r)
    expect(gourdsOf(r).every((k) => stands(r.beasts.land, k))).toBe(true)
    r.works.bench.yard.things = things(r).filter((k) => k !== one)
    r.works.bench.finds.take(r.works.bench.yard.key!, one.id)
    r.run(1)
    r.dealings.settles()
    expect(gourdsOf(r)).toHaveLength(many - 1)
    r.time.year += GOURDS.ripens * 2
    r.dealings.step(DT, true)
    expect(gourdsOf(r)).toHaveLength(many - 1)
    r.dealings.step(DT)
    expect(gourdsOf(r)).toHaveLength(many)
  })
})

describe('what grew by a herd', () => {
  const eaten = (): { r: Rig; one: number; key: NonNullable<Rig['works']['bench']['yard']['key']> } => {
    const r = amongBeasts()
    const [{ id }] = gourdsOf(r)
    const key = r.works.bench.yard.key!
    r.works.bench.yard.things = things(r).filter((k) => k.id !== id)
    r.works.bench.finds.take(key, id)
    return { r, one: id, key }
  }
  const has = (r: Rig, id: number): number => things(r).filter((k) => k.id === id).length

  test('is not there again because the ground was made anew, and is when he comes back after long', () => {
    const { r, one } = eaten()
    r.time.year += 40
    r.dealings.settles()
    r.run(1)
    expect(has(r, one)).toBe(0)
    r.time.year += GOURDS.ripens * 2
    r.dealings.settles()
    expect(has(r, one)).toBe(1)
  })

  test('is kept with the year it grew in', () => {
    const { r, one, key } = eaten()
    const kept = new Finds(structuredClone(r.works.bench.finds.state))
    expect(kept.gone(key, one)).toBe(true)
    expect(kept.ripens(key, r.time.year + GOURDS.ripens - 1, GOURDS.ripens)).toBe(false)
    expect(kept.ripens(key, r.time.year + GOURDS.ripens + 1, GOURDS.ripens)).toBe(true)
    expect(kept.ripens(key, r.time.year + GOURDS.ripens + 2, GOURDS.ripens)).toBe(false)
  })

  test('has no twin while he bears it, nor when he has laid it down', () => {
    const { r, one } = eaten()
    r.works.hands.held.item = { kind: 'gourd', shape: 0, id: one }
    r.time.year += GOURDS.ripens * 2
    r.dealings.settles()
    expect(has(r, one)).toBe(0)
    r.works.hands.held.item = null
    lay(r, offBy(r.herd.home, -150, 0), one)
    r.time.year += GOURDS.ripens * 2
    r.dealings.settles()
    expect(has(r, one)).toBe(1)
  })
})

describe('what E is for with a beast beside him that knows him', () => {
  const lake = { ...madeGround((col) => ({ wet: col < MEADOW.w / 2 - 20 ? 1 : 0 })), bears: true, airless: false }
  /* It stands to his right, and what else there is to his left. */
  const between = (ground = MEADOW): Rig => {
    const r = amongBeasts(ground)
    things(r).length = 0
    r.who.fed = r.who.needs
    Object.assign(r.who, { col: ground.w / 2 + 2, row: ground.rows / 2 })
    r.stand({ col: ground.w / 2 - 10, row: ground.rows / 2 })
    return r
  }
  const looks = (r: Rig, way: number): boolean => {
    r.pilot.look = way
    r.works.hands.nearby.clear()
    r.works.hands.nearby.step(1, true)
    const deed = reachOf(r.works.hands)
    deed?.run()
    const up = r.dealings.riding.who !== null
    r.dealings.leave()
    return up
  }

  test('water: he scoops it up unless he has turned to the beast', () => {
    const r = between(lake)
    r.works.bench.water = () => 'water'
    expect(looks(r, Math.PI)).toBe(false)
    expect(r.works.hands.held.item?.kind).toBe('water')
    for (const [way, up] of [[Math.PI / 2, false], [0, true]] as const) {
      const again = between(lake)
      again.works.bench.water = () => 'water'
      expect(looks(again, way)).toBe(up)
    }
  })

  test('water on all sides, as at a shore: he gets up where he looks at the beast, and scoops where he looks past it', () => {
    for (const [way, up] of [[0, true], [0.3, true], [1, false], [Math.PI, false]] as const) {
      const r = between(lake)
      r.works.bench.water = () => 'water'
      Object.assign(r.works.hands.nearby, { water: () => ({ col: r.pilot.col + Math.cos(way) * 7, row: r.pilot.row + Math.sin(way) * 7 * FORE }) })
      expect(looks(r, way)).toBe(up)
    }
  })

  test('one who has something of his: he asks for it unless he has turned to the beast', () => {
    for (const [way, up] of [[Math.PI, false], [Math.PI / 2, false], [0, true]] as const) {
      const r = between()
      const owed = { at: { col: r.pilot.col - 14, row: r.pilot.row }, near: 9 }
      Object.assign(r.works.bench.folk, { owedBy: () => owed })
      expect(looks(r, way)).toBe(up)
      expect(r.works.hands.errand?.what).toBe(up ? undefined : 'ask')
    }
  })

  test('her ladder: it takes him aboard unless he has turned to the beast', () => {
    for (const [way, up] of [[-Math.PI / 2, false], [Math.PI, false], [0, true]] as const) {
      const r = between()
      Object.assign(r.ship, { col: r.pilot.col - 6, row: r.pilot.row - 15 })
      expect(looks(r, way)).toBe(up)
      expect(r.works.hands.homeward).toBe(!up)
    }
  })

  test('what lies there: the nearer, and what he looks at counts as nearer', () => {
    const takes = (far: number, way: number): boolean => {
      const r = between()
      things(r).push({ kind: 'gourd', shape: 0, id: 900, col: r.pilot.col - far, row: r.pilot.row, air: null })
      return looks(r, way)
    }
    expect([takes(8, Math.PI), takes(14, Math.PI), takes(14, 0), takes(25, Math.PI)]).toEqual([false, false, true, true])
  })
})

describe('what his things do to them', () => {
  test('a push throws one off its feet, it gets up again, and it trusts him less', () => {
    const r = amongBeasts()
    r.who.fed = 2
    const at = { col: r.who.col, row: r.who.row }
    hit(r, 'push', 165)
    expect(r.who.down).toBe(true)
    r.run(1.5)
    expect(apart(r.who, at)).toBeGreaterThan(15)
    expect(r.herd.runs).toBe(true)
    r.run(6)
    expect(r.who.down).toBe(false)
    expect(r.who.dead).toBe(false)
    expect(r.who.fed).toBe(1)
  })

  test('thrown over, it is up again for the last of it, before it is its own', () => {
    const r = amongBeasts()
    hit(r, 'push', 165)
    const { who } = r
    let up = 0
    r.run(9, {}, false, () => {
      up += who.led?.is === 'blow' && !who.down ? DT : 0
      return who.led?.is !== 'blow'
    })
    expect(up).toBeCloseTo(BLOWN.rises, 1)
    expect([who.down, who.led?.is === 'blow']).toEqual([false, false])
  })

  test('the nearest village that lives by them minds one he killed, one far off does not', () => {
    const minds = (far: readonly number[]) => {
      const r = amongBeasts()
      r.works.homes = far.map((k) => ({ hearth: offBy(r.who, k, 0) })) as never
      hit(r, 'heat', 3)
      expect(r.who.dead).toBe(true)
      return r.minded.map((k) => [Math.round(k.at.col - r.who.col), k.by])
    }
    expect([minds([-240, 90]), minds([400])]).toEqual([[[90, 'pilot']], []])
  })

  test('one burned to death stays dead when he comes back; the herd flees, and is as large as he left it', () => {
    const r = amongBeasts()
    const many = r.herd.beasts.length
    hit(r, 'heat', 3)
    expect(r.who.dead).toBe(true)
    expect(r.herd.runs).toBe(true)
    r.beasts.arrive(23, 5, r.ship)
    expect(r.beasts.herds[0].beasts).toHaveLength(many)
    r.dealings.settles()
    expect(r.beasts.herds[0].beasts).toHaveLength(many - 1)
    expect(r.beasts.herds[0].beasts.some((k) => k.id === r.who.id)).toBe(false)
  })

  test('the ground may be made anew where a whole herd is dead, also if its home is under water then', () => {
    const r = amongBeasts()
    ;[...r.herd.beasts].forEach((k) => r.herd.loses(k, true))
    r.here.ground = { ...madeGround(() => ({ wet: 3 })), bears: true, airless: false }
    r.herd.renews(r.beasts.land)
    r.run(1)
    expect(r.herd.beasts).toEqual([])
  })

  test('one that knows him still does so when he comes back', () => {
    const r = amongBeasts()
    things(r).length = 0
    lay(r, offBy(r.who, 20, 0), 900)
    r.stand(offBy(r.who, -220, 0))
    r.run(30, {}, false, () => gourdsOf(r).length === 0)
    const [fed] = r.herd.beasts.filter((k) => k.fed === 1)
    r.beasts.arrive(23, 5, r.ship)
    r.dealings.settles()
    expect(r.beasts.herds[0].beasts.filter((k) => k.fed > 0).map((k) => k.id)).toEqual([fed.id])
  })

  test('water ends their fright and heals a burn', () => {
    const r = amongBeasts()
    hit(r, 'heat', 0.8)
    const { pain } = r.who.hurt!
    expect(pain).toBeGreaterThan(0)
    expect(r.herd.runs).toBe(true)
    for (let k = 0; k < 3; k++) {
      hit(r, 'water', 1)
    }
    expect(r.who.hurt!.pain).toBeLessThan(pain)
    expect(r.herd.runs).toBe(false)
  })
})

describe('one on his line', () => {
  test('it runs and draws him after it, tires, and then stands by him and has been good to him once', () => {
    const r = amongBeasts()
    things(r).length = 0
    r.stand(offBy(r.who, -30, 0))
    r.pilot.look = 0
    const { line } = r
    line.aim.look({ x: 0, y: 0 }, false, 90)
    const [mine] = [...r.dealings.ropes.all()].filter((k) => line.aim.now?.is === 'haul' && line.aim.now.haul.what === k.haul.what)
    expect(mine).toBeDefined()
    const who = r.herd.beasts.find((k) => k === mine.haul.what)!
    const at = { col: r.pilot.col, row: r.pilot.row }
    r.run(1.2, {}, true)
    expect(who.led?.is).toBe('rope')
    expect(who.wind).toBeLessThan(1)
    r.run(14, {}, true, () => who.led?.is === 'rest')
    expect(who.led?.is).toBe('rest')
    expect(apart(r.pilot, at)).toBeGreaterThan(25)
    expect(who.fed).toBe(1)
    expect(apart(who, r.pilot)).toBeLessThan(40)
  })

  test('tired out again it counts only once its breath is back', () => {
    const r = amongBeasts()
    things(r).length = 0
    const who = r.herd.beasts.filter((k) => !k.young).sort((a, b) => b.needs - a.needs)[0]
    const tires = (rests: number): number => {
      const haul = [...r.dealings.ropes.all()].map((k) => k.haul).find((k) => k.what === who)!
      haul.begins()
      for (let k = 0; k < 60 / DT && haul.strives!(DT, r.pilot, false) !== null; k++) {}
      expect(haul.comes()).toBe(true)
      expect(who.led?.is).toBe('rest')
      haul.ends(0, 0)
      r.stand(offBy(who, -300, 0))
      r.run(rests)
      return who.fed
    }
    expect(who.needs).toBeGreaterThan(1)
    expect([tires(1.5), tires(1.5), tires(20), tires(0)]).toEqual([1, 1, 1, 2])
  })

  test('let go, it runs on and is no one\'s', () => {
    const r = amongBeasts()
    things(r).length = 0
    r.stand(offBy(r.who, -30, 0))
    r.pilot.look = 0
    r.run(1.2, {}, true)
    expect(r.herd.beasts.some((k) => k.led?.is === 'rope')).toBe(true)
    r.run(0.4)
    expect(r.herd.beasts.some((k) => k.led?.is === 'rope')).toBe(false)
    expect(r.herd.beasts.every((k) => k.fed === 0)).toBe(true)
  })
})

describe('riding', () => {
  test('only one that knows him lets him up, and what lies nearer goes first', () => {
    const wild = tamed()
    wild.who.fed = 0
    wild.hand()
    expect(wild.dealings.riding.who).toBeNull()
    const by = tamed()
    things(by).push({ kind: 'gourd', shape: 0, id: 900, col: Math.round(by.pilot.col), row: Math.round(by.pilot.row), air: null })
    by.step()
    by.hand()
    expect(by.dealings.riding.who).toBeNull()
    const r = tamed()
    r.hand()
    expect(r.dealings.riding.who).toBe(r.who)
  })

  test('it goes where he steers it, faster than he walks, and he sits on it all the way', () => {
    const r = mounted()
    r.run(1, { x: 1 })
    const from = r.who.col
    r.run(1, { x: 1 }, false, () => {
      expect(Math.abs(r.pilot.col - r.who.col)).toBeLessThan(5)
      expect(r.pilot.climb).toBeGreaterThan(3)
    })
    expect(r.who.col - from).toBeGreaterThan(PACE.land * 1.2)
    expect(r.who.col - from).toBeGreaterThan(HABITS[r.who.kind.plan].run)
    r.run(2.5, { x: -1 })
    expect(Math.cos(r.who.yaw)).toBeLessThan(-0.9)
  })

  test('it carries him no farther than he could walk: neither at a run nor in a leap over the end of the ground', () => {
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const r = mounted()
      const { w, h } = r.here.ground!
      r.run(1, { x, y })
      for (let k = 0; k < 60; k++) {
        r.run(0.5, { x, y, act: k % 3 === 0 })
        const { col, row } = r.who
        expect(col > FOOTING.rim && col < w - FOOTING.rim && row > FOOTING.top && row < h - FOOTING.rim).toBe(true)
      }
      const { col, row } = r.who
      expect(Math.min(...(x === 0 ? [row - FOOTING.top, h - FOOTING.rim - row] : [col - FOOTING.rim, w - FOOTING.rim - col]))).toBeLessThan(30)
    }
  })

  test('it leaps over deep water that it will not walk into', () => {
    const mid = MEADOW.w / 2
    const [from, to] = [mid + 500, mid + 522]
    const cut = { ...madeGround((col) => ({ wet: col > from && col < to ? 3 : 0 })), bears: true, airless: false }
    const at = (r: Rig): void => {
      Object.assign(r.who, { col: from - 40, row: cut.rows / 2, yaw: 0 })
    }
    const walks = mounted(cut)
    at(walks)
    walks.run(2, { x: 1 })
    expect(walks.who.col).toBeLessThan(from + 1)
    const leaps = mounted(cut)
    at(leaps)
    leaps.run(3, { x: 1 }, false, () => leaps.who.col > from - 9)
    leaps.step({ x: 1, act: true })
    expect(leaps.who.aloft).toBe(true)
    leaps.run(1.2, { x: 1 })
    expect(leaps.who.col).toBeGreaterThan(to)
  })

  test('his hands bring him down beside it on firm ground, and it stays by him', () => {
    const r = mounted()
    r.run(1, { x: 1 })
    r.hand()
    expect(r.dealings.riding.who).toBeNull()
    expect(r.pilot.sits).toBe(false)
    expect(r.pilot.climb).toBe(0)
    expect(stands(r.beasts.land, r.pilot)).toBe(true)
    expect(apart(r.pilot, r.who)).toBeGreaterThan(5)
    r.run(3)
    expect(r.herd.runs && r.who.does === 'flee').toBe(false)
    expect(apart(r.pilot, r.who)).toBeLessThan(40)
  })

  test('once he is off it leads the herd no more: they eat what he lays down for them', () => {
    const r = mounted()
    expect(r.herd.leader).toBe(r.who)
    r.run(1, { x: 1 })
    r.hand()
    things(r).length = 0
    r.herd.beasts.forEach((k) => Object.assign(k, { fed: k.needs }))
    const [other] = r.herd.beasts.filter((k) => k !== r.who)
    lay(r, offBy(other, 20, 0), 900)
    r.stand(offBy(other, 0, -200))
    r.run(30, {}, false, () => gourdsOf(r).length === 0)
    expect(gourdsOf(r)).toEqual([])
  })

  test('the ground made anew under them leaves him in the saddle, also when it was the last of its herd', () => {
    const r = mounted()
    r.herd.beasts.splice(0, Infinity, ...r.herd.beasts.filter((k) => k === r.who))
    r.here.ground = { ...r.here.ground! }
    r.beasts.rebuilt(r.ship)
    r.run(1, { x: 1 })
    expect([r.dealings.riding.who, r.pilot.sits]).toEqual([r.who, true])
    r.herd.loses(r.who, true)
    r.beasts.rebuilt(r.ship)
    r.run(1)
    expect([r.herd.beasts.length, r.pilot.sits]).toEqual([0, false])
  })

  test('nothing beside them is ringed while he is up there', () => {
    const r = tamed()
    things(r).push({ kind: 'gourd', shape: 0, id: 900, col: Math.round(r.pilot.col) - 25, row: Math.round(r.pilot.row), air: null })
    r.pilot.look = 0
    r.run(0.3)
    expect(r.works.hands.ringed).not.toBeNull()
    r.hand()
    expect([r.dealings.riding.who, r.works.hands.ringed]).toEqual([r.who, null])
    r.run(1, { x: 1 })
    expect(r.works.hands.ringed).toBeNull()
  })

  test('thrown off in a leap over the deep sea he swims ashore', () => {
    const mid = MEADOW.w / 2
    const sea = { ...madeGround((col) => ({ wet: col > mid + 200 && col < mid + 600 ? 3 : 0 })), bears: true, airless: false }
    const r = mounted(sea)
    Object.assign(r.ship, { col: mid, row: sea.rows / 2 })
    Object.assign(r.who, { col: mid + 300, row: sea.rows / 2 })
    r.dealings.riding.sits(DT)
    r.herd.loses(r.who, true)
    r.step()
    r.step()
    expect([r.dealings.riding.who, r.pilot.sits, r.afoot.springs.wash.on]).toEqual([null, false, true])
    r.run(12, {}, false, () => !r.afoot.springs.wash.on)
    expect(r.here.wet(r.pilot.col, r.pilot.row)).toBeLessThan(3)
    expect(r.afoot.springs.wash.on).toBe(false)
  })

  test('he is off it when he leaves the ground, and when it dies under him', () => {
    const r = mounted()
    r.dealings.leave()
    expect(r.pilot.sits).toBe(false)
    const dies = mounted()
    hit(dies, 'heat', 3)
    dies.step()
    dies.step()
    expect(dies.dealings.riding.who).toBeNull()
    expect(dies.pilot.sits).toBe(false)
  })
})
