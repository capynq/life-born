import { describe, expect, test } from 'bun:test'
import { Gear } from '../src/story/gear/gear'
import { HURT } from '../src/story/force/force.constants'
import { Drift } from '../src/story/land/line/heavy/drift'
import { reachOf } from '../src/story/hands/press/reach'
import { MOUNT } from '../src/story/beasts/ride/ride.constants'
import { BOLT, CHARGE, LEAPS, ROD, ROD_PLACE, SEEK, STUNS } from '../src/story/rod/rod.constants'
import { lampsOf, rodThing } from '../src/story/rod/storm/site'
import { Storm } from '../src/story/rod/storm/storm'
import { SITE, STRIKES, TRUNK, WAKES } from '../src/story/rod/storm/storm.constants'
import type { Cell } from '../src/story/land/here'
import { apart, offBy } from '../src/story/village/lay/lie'
import { blinks } from '../src/story/rod/paint/paintArcs'
import { DT, madeGround } from './helpers/storyAfoot'
import { amongBeasts, MEADOW } from './helpers/storyBeasts'
import { felled, sparked } from './helpers/storyRod'

type Rig = ReturnType<typeof sparked>
const WET = 60
/* Water from so many cells beside the middle on. */
const shore = (from: number): typeof MEADOW => ({ ...MEADOW, ...madeGround((col) => ({ wet: col > MEADOW.w / 2 + from ? WET : 0 })), bears: true, airless: false })
/* The ground of a storm that is made by hand. */
const HERE = 5
const lampAt = (r: Rig, at: { col: number; row: number }) => {
  const lamp = { ...at, high: 25, seed: 1, lit: 0, of: HERE }
  r.currents.lamps.push(lamp)
  return lamp
}
const logAt = (r: Rig, at: { col: number; row: number }): Drift => {
  const log = new Drift(at.col, at.row, 'log', 5, 7)
  r.line.drifts.all.push(log)
  return log
}
const bears = (r: Rig): void => void r.works.hands.held.raise({ kind: 'iron', shape: 1, id: -1 }, r.pilot.col, 0)

describe('its light', () => {
  test('a tap takes little, a blow much, and with too little left it does nothing', () => {
    const r = sparked()
    const at = r.alone()
    const to = offBy(at, 60, 0)
    r.crack(to, 0.05)
    expect(r.rod.full).toBeCloseTo(1 - CHARGE.tap, 1)
    r.rod.full = 1
    r.crack(to)
    expect(r.rod.full).toBeCloseTo(1 - CHARGE.full, 1)
    r.rod.full = CHARGE.tap / 2
    const n = r.rod.arcs.n
    r.crack(to)
    expect([r.rod.arcs.n, r.rod.full < CHARGE.tap]).toEqual([n, true])
  })

  test('with too little left he keeps what he bears; with enough he lays it down for the blow', () => {
    for (const [full, keeps] of [[CHARGE.tap - 0.05, true], [1, false]] as const) {
      const r = sparked()
      r.alone()
      bears(r)
      r.rod.full = full
      r.run(0.3, true)
      expect([full, r.works.hands.held.item !== null, r.rod.gather !== null]).toEqual([full, keeps, !keeps])
      expect(r.pilot.nay > 0).toBe(keeps)
    }
  })

  test('it comes back by itself, faster by a sun and fastest in a storm', () => {
    const gains = (sunny: boolean, storm: boolean): number => {
      const r = sparked(MEADOW, sunny)
      const at = r.alone()
      if (storm) {
        r.currents.storms = [new Storm(at, 5)]
      }
      r.rod.full = 0
      r.run(1)
      return r.rod.full
    }
    const [dark, sun, storm] = [gains(false, false), gains(true, false), gains(false, true)]
    expect(dark).toBeCloseTo(1 / CHARGE.dark, 2)
    expect(sun).toBeCloseTo(1 / CHARGE.sun, 2)
    expect(storm).toBeCloseTo(1 / CHARGE.storm, 1)
  })
})

describe('what it strikes', () => {
  const three = (r: Rig): { col: number; row: number } => {
    const at = r.alone()
    r.herded([offBy(at, 40, 0), offBy(at, 75, 0), offBy(at, 150, 0)])
    return offBy(at, 40, 0)
  }

  test('a tap frightens the herd and fells none', () => {
    const r = sparked()
    r.crack(three(r), 0.1)
    const { beasts } = r.herd
    r.run(0.3)
    expect([r.rod.arcs.n > 0, beasts.some((k) => k.down), r.herd.runs]).toEqual([true, false, true])
  })

  test('a tap goes past the living to iron, and whoever grazes near hears it', () => {
    const r = sparked()
    const at = three(r)
    const lamp = lampAt(r, offBy(at, 21, 0))
    expect(r.herd.runs).toBe(false)
    r.crack(at, 0.1)
    expect([r.rod.arcs.bolts[0].to.x, r.herd.runs]).toEqual([lamp.col, true])
  })

  test('a whole one fells a beast and leaps on, weaker, to the next; the far one runs, and the first is less his friend', () => {
    const r = sparked()
    const to = three(r)
    r.herd.beasts[0].fed = 2
    const [first, second, far] = r.herd.beasts
    r.crack(to)
    r.run(LEAPS.s * 3)
    expect([first.down, second.down, far.down]).toEqual([true, true, false])
    expect(first.hurt!.pain).toBe(0)
    const [a, b] = r.rod.arcs.bolts
    expect(b.much).toBeCloseTo(a.much * LEAPS.left, 5)
    expect(b.much).toBeGreaterThan(STUNS)
    expect(first.fed).toBeLessThan(2)
    /* On its feet, it does not know at once where it is. */
    r.run(HURT.down + 0.4)
    expect([first.down, first.led !== null]).toEqual([false, true])
    r.run(2)
    expect([first.down, first.led, first.dead]).toEqual([false, null, false])
  })

  test('it rings a beast only when it would strike it: not before the blow is whole, nor with too little left for one', () => {
    const r = sparked()
    const at = three(r)
    const [first] = r.herd.beasts
    r.look(at)
    r.run(0.1, true)
    expect(r.rod.aimed?.at).not.toBe(first)
    r.run(0.7, true)
    expect(r.rod.aimed?.at).toBe(first)
    r.rod.drop()
    r.run(0.5)
    r.rod.full = 0.4
    r.run(0.9, true)
    expect(r.rod.gather).not.toBeNull()
    expect(r.rod.aimed?.at).not.toBe(first)
  })

  test('iron before a beast that is nearer, a beast before wood', () => {
    const r = sparked()
    const at = r.alone()
    const wood = logAt(r, offBy(at, 24, 4))
    r.look(offBy(at, 60, 0))
    r.run(0.7, true)
    expect(r.rod.aimed?.at).toBe(wood)
    const [beast] = r.herded([offBy(at, 40, 0)])
    r.step(true)
    expect(r.rod.aimed?.at).toBe(beast)
    const lamp = lampAt(r, offBy(at, 46, 0))
    r.step(true)
    expect(r.rod.aimed?.at).toBe(lamp)
  })

  test('nothing behind him, and nothing out of reach', () => {
    const r = sparked()
    const at = r.alone()
    lampAt(r, offBy(at, -40, 0))
    lampAt(r, offBy(at, SEEK.reach + SEEK.draws + 9, 0))
    r.look(offBy(at, 60, 0))
    r.run(0.7, true)
    expect([r.rod.gather !== null, r.rod.aimed]).toEqual([true, null])
  })

  test('a dead lamp wakes, and dies again', () => {
    const r = sparked()
    const at = r.alone()
    const lamp = lampAt(r, offBy(at, 40, 0))
    r.crack(lamp, 0.1)
    expect(lamp.lit).toBeCloseTo(WAKES.hand, 0)
    expect(r.currents.lights.length).toBeGreaterThan(0)
    for (let k = 0; k < WAKES.hand + 1; k++) {
      r.currents.step(1, false)
    }
    expect(lamp.lit).toBe(0)
  })

  test('a dry trunk burns to char and wakes no more; a tap leaves it, and so does water', () => {
    const r = sparked()
    const at = r.alone()
    const log = logAt(r, offBy(at, 40, 0))
    r.crack(log, 0.05)
    expect(r.currents.burns.brands).toEqual([])
    r.rod.full = 1
    r.crack(log)
    expect(r.currents.burns.brands.map((k) => k.at)).toEqual([log])
    r.run(TRUNK.s + 1)
    expect([log.char, r.currents.burns.brands.length]).toEqual([1, 0])
    r.rod.full = 1
    r.crack(log)
    expect(r.currents.burns.brands).toEqual([])
    const wet = sparked(shore(20))
    const floats = logAt(wet, { col: MEADOW.w / 2 + 40, row: wet.pilot.row })
    wet.crack(floats)
    expect(wet.currents.burns.brands).toEqual([])
  })
})

describe('water and iron', () => {
  test('water bears it to a beast that stands in it, and to none on the shore', () => {
    const r = sparked(shore(20))
    const { pilot } = r
    pilot.put({ col: MEADOW.w / 2 - 10, row: MEADOW.rows / 2 }, null)
    const [wades, dry] = r.herded([{ col: pilot.col + 85, row: pilot.row }, { col: pilot.col + 5, row: pilot.row + 24 }])
    const hold = (): void => void [wades, dry].forEach((k) => Object.assign(k, k === wades ? { col: pilot.col + 85, row: pilot.row } : { col: pilot.col + 5, row: pilot.row + 24 }))
    r.look({ col: pilot.col + 60, row: pilot.row })
    r.run(0.8, true, hold)
    r.run(1.2, false, hold)
    expect([wades.down, dry.down, pilot.down]).toEqual([true, false, 0])
  })

  test('and to him if he stands in it: he falls, and what he bears falls from his arms', () => {
    const r = sparked(shore(-30))
    const { pilot } = r
    const { held } = r.works.hands
    r.herded([{ col: 40, row: 40 }])
    pilot.put({ col: MEADOW.w / 2, row: MEADOW.rows / 2 }, null)
    r.crack({ col: pilot.col + 60, row: pilot.row })
    bears(r)
    r.run(0.6)
    expect([pilot.down > 0, held.item]).toEqual([true, null])
    const at = { col: pilot.col, row: pilot.row }
    r.run(3)
    expect([pilot.down, apart(pilot, at) < 2]).toEqual([0, true])
  })

  test.each([[LEAPS.back - 3, true], [LEAPS.back + 12, false]])('iron %d cells from him gives it back: %p', (off, falls) => {
    const r = sparked()
    const at = r.alone()
    r.crack(lampAt(r, offBy(at, off, 0)))
    expect(r.pilot.down > 0).toBe(falls)
  })

  test('it does not throw him from the saddle', () => {
    const r = sparked()
    r.who.fed = r.who.needs
    r.stand(offBy(r.who, -12, 0))
    r.hand()
    for (let s = 0; s < MOUNT.s + 0.1; s += DT) {
      r.step()
    }
    expect(r.pilot.sits).toBeTruthy()
    felled(r.works.hands, 1)
    expect(r.pilot.down).toBe(0)
  })
})

describe('the storm it stands in', () => {
  const open = (): boolean => true
  const lined = (): Gear => {
    const gear = new Gear()
    gear.wear('line', 'belt2')
    return gear
  }

  test('it stands only where there is air, for him who has the line and not yet the rod', () => {
    const at = rodThing(MEADOW, 5, lined(), open)
    expect(at.map((k) => [k.kind, k.id])).toEqual([[ROD, SITE.id]])
    expect(rodThing(MEADOW, 5, lined(), open)).toEqual(at)
    expect(rodThing(MEADOW, 6, lined(), open)).not.toEqual(at)
    expect(rodThing(MEADOW, 5, new Gear(), open)).toEqual([])
    expect(rodThing({ ...MEADOW, airless: true }, 5, lined(), open)).toEqual([])
    const has = lined()
    has.wear(ROD, ROD_PLACE)
    expect(rodThing(MEADOW, 5, has, open)).toEqual([])
    expect(lampsOf(at[0], 5, open).length).toBeGreaterThan(3)
  })

  test('by E he has it in hand, and the ground has given it for good', () => {
    const r = amongBeasts()
    const { works: { hands, bench: { yard, finds } }, gear, pilot } = r
    r.stand(offBy(r.herd.home, -260, 0))
    yard.things = [{ kind: ROD, col: Math.round(pilot.col + 6), row: Math.round(pilot.row), id: SITE.id, shape: 0, air: null }]
    r.step()
    expect(reachOf(hands)).toBeTruthy()
    r.hand()
    r.run(1.5)
    expect([yard.things.length, finds.gone(yard.key!, SITE.id), gear.chosen]).toEqual([0, true, ROD])
  })

  const strikes = (r: Rig, s: number, each: (storm: Storm) => void): Storm => {
    const storm = new Storm(r.alone(), 5)
    r.currents.storms = [storm]
    r.run(s, false, () => each(storm))
    return storm
  }

  test('its lightning gives itself away before it comes, and goes where it said', () => {
    const r = sparked()
    let told = 0
    let least = Infinity
    let was = 0
    const storm = strikes(r, 30, (k) => {
      told = k.coming === null ? told : told + DT
      if (k.n > was) {
        least = Math.min(least, told)
        told = 0
        was = k.n
      }
    })
    expect(storm.n).toBeGreaterThan(2)
    expect(least).toBeGreaterThan(STRIKES.tells - 0.1)
  })

  test('it comes the same twice, and now and then into the rod he bears, which is full then', () => {
    const all = (): [number[], boolean] => {
      const r = sparked()
      const at: number[] = []
      let drank = false
      r.rod.full = 0
      strikes(r, 90, (k) => {
        const { coming } = k
        if (coming !== null && coming.s < DT * 1.5) {
          at.push(Math.round(coming.at.col), Math.round(coming.at.row))
        }
        drank ||= r.rod.recoil === 1 && r.rod.full > 0.9
        r.rod.full = Math.min(r.rod.full, 0.3)
      })
      return [at, drank]
    }
    const [a, drank] = all()
    expect(drank).toBe(true)
    expect(all()).toEqual([a, drank])
  })

  test.each([1, 2, 3, 4, 5])('into the rod he bears it does him nothing in the water either, only what stands there with him: storm %d', (seed) => {
    const r = sparked(shore(-30))
    const { pilot, rod } = r
    pilot.put({ col: MEADOW.w / 2, row: MEADOW.rows / 2 }, null)
    const [by] = r.herded([offBy(pilot, 24, 0)])
    r.step()
    rod.full = 0.1
    const storm = new Storm({ col: pilot.col, row: pilot.row }, seed)
    storm.coming = { to: null, at: { col: pilot.col, row: pilot.row }, him: true, s: DT / 2 }
    r.currents.storms = [storm]
    let waves = 0
    let down = 0
    r.run(1.2, false, () => {
      waves = Math.max(waves, rod.arcs.waves.length)
      down = Math.max(down, pilot.down)
    })
    expect([storm.n, waves, down, by.down, rod.full]).toEqual([1, 1, 0, true, 1])
  })
})

test('for calm eyes its light is there longer', () => {
  const lasts = (calm: boolean): number => {
    const r = sparked(MEADOW, false, calm)
    const at = r.alone()
    r.crack(offBy(at, 60, 0))
    let s = 0
    for (; r.rod.arcs.bolts.length > 0 && s < 5; s += DT) {
      r.step()
    }
    return s
  }
  expect(lasts(true)).toBeGreaterThan(lasts(false) * 2)
})

test('what lifts the dark is a flash, and for calm eyes a breath: slow, dim, and not brighter where there are many', () => {
  const most = (calm: boolean): { peak: number; leap: number; wide: number } => {
    const { rod: { arcs }, works: { bench: { here } } } = sparked(MEADOW, false, calm)
    const out = { peak: 0, leap: 0, wide: 0 }
    let was = 0
    for (let s = 0; s < 5; s += DT) {
      if (s < DT * 12 && Math.round(s / DT) % 3 === 0) {
        arcs.flash({ x: 100, y: 60 }, { x: 100, y: 100 }, 1)
      }
      const all = blinks(arcs, here)
      const now = Math.min(1, all.reduce((sum, k) => sum + k.much, 0))
      out.peak = Math.max(out.peak, now)
      out.leap = Math.max(out.leap, Math.abs(now - was))
      out.wide = Math.max(out.wide, ...all.map((k) => k.r))
      was = now
      arcs.step(DT)
    }
    expect(was).toBe(0)
    return out
  }
  const [flash, breath] = [most(false), most(true)]
  expect([flash.peak, flash.leap]).toEqual([1, 1])
  expect(breath.peak).toBeLessThan(BOLT.calmMuch + 1e-6)
  expect(breath.peak).toBeGreaterThan(BOLT.calmMuch * 0.6)
  expect(breath.leap).toBeLessThan(0.05)
  expect(breath.wide).toBeLessThan(flash.wide * 0.6)
})

describe('when she flies on to the ground beside', () => {
  const BY = { col: 40, row: -24 }
  const lag = ({ col, row }: Cell): Cell => ({ col: col - BY.col, row: row - BY.row })
  /* The same land from there. */
  const beside = (r: Rig): void => {
    const { here } = r
    const g = here.ground!
    here.ground = { ...g, trees: g.trees.map((k) => ({ ...k, ...lag(k) })) }
    r.currents.crossed(BY)
  }

  test('a storm, its lamps and what it is about to strike stay where they are', () => {
    const r = sparked()
    const lamp = lampAt(r, offBy(r.herd.home, -260, 0))
    const storm = new Storm(r.alone(), HERE)
    r.currents.storms = [storm]
    r.run(20, false, () => { if (storm.coming !== null) lamp.lit = Math.max(lamp.lit, 0.01) })
    const [home, at, where] = [{ ...storm.home }, storm.at, { col: lamp.col, row: lamp.row }]
    storm.coming = { to: null, at: { col: 300, row: 200 }, him: false, s: 1 }
    beside(r)
    expect(r.currents.storms).toContain(storm)
    expect(storm.home).toEqual(lag(home))
    expect(storm.at.col).toBeCloseTo(at.col - BY.col, 6)
    expect(storm.coming.at).toEqual(lag({ col: 300, row: 200 }))
    expect({ col: lamp.col, row: lamp.row }).toEqual(lag(where))
    r.currents.crossed({ col: 3000, row: 0 })
    expect([r.currents.storms.includes(storm), r.currents.lamps.includes(lamp)]).toEqual([false, false])
  })

  test('so do the light, what runs on the water, and a tree that burns', () => {
    const r = sparked({ ...MEADOW, trees: [{ col: 500, row: 320, high: 14, kind: 0 }] })
    r.here.wet = () => WET
    const { arcs } = r.rod
    const at = r.alone()
    arcs.cast({ x: at.col, y: at.row - 60 }, at, 1, 'world')
    r.run(0.05)
    const [bolt, light, { flood }] = [arcs.bolts[0], arcs.lights[0], arcs.waves[0]]
    const was = { x: bolt.to.x, y: light.y, drop: { ...flood.drops[9] }, to: flood.to(flood.drops[9]) }
    const tree = r.here.ground!.trees[0]
    r.currents.burns.brands = [{ at: tree, half: 4, high: 9, t: 1, lasts: 6, seed: 1, by: 'world', log: null }]
    r.currents.burns.scars = [{ at: tree, s: 50 }]
    beside(r)
    expect([bolt.to.x, light.y]).toEqual([was.x - BY.col, was.y - BY.row])
    expect({ ...flood.drops[9] }).toEqual({ ...was.drop, ...lag(was.drop) })
    expect(flood.to(flood.drops[9])).toBe(was.to)
    const mine = r.here.ground!.trees[0]
    expect(r.currents.burns.brands[0].at).toBe(mine)
    expect(r.currents.burns.scars[0].at).toBe(mine)
  })
})
