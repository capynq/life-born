import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { setInto } from '../src/story/station/ofStar'
import { Needs } from '../src/story/flight/needs'
import { copyOf, newStation, type StationKept } from '../src/story/station/kept'
import { brokenOf, FED, PRIZES, type Broken, type Fault } from '../src/story/station/faults/faultPlan'
import { CABLE, DOOR, DRIVE, FLAME, LEAK, LIVES, SOCKET } from '../src/story/station/faults/faults.constants'
import { PLACES } from '../src/story/station/faults/places.constants'
import { cableAt, driveAt, glowOf } from '../src/story/station/faults/rhythm'
import type { Faults } from '../src/story/station/faults/faults'
import { inRoom, type Spot, type StillPlan } from '../src/story/station/plans/plan'
import { PLANS } from '../src/story/station/plans/plans'
import { Solid } from '../src/story/station/walk/solid'
import { onFoot, type OnFoot } from './helpers/stationRig'
import { standInPage } from './helpers/storyRig'

const SEEDS = 500
const KINDS = ['watch', 'relay'] as const
type Dead = (typeof KINDS)[number]

const all = (kind: Dead): Broken[] => Array.from({ length: SEEDS }, (_, n) => brokenOf(PLANS[kind], n * 7919 + 3))
const broken = (kind: Dead, seed: number): StationKept => ({ ...newStation(0, kind), broken: { seed, mended: [], used: [] } })
const seedWith = (kind: Dead, fits: (b: Broken) => boolean): number => {
  for (let n = 0; n < 4000; n++) {
    if (fits(brokenOf(PLANS[kind], n))) {
      return n
    }
  }
  throw new Error('none')
}
const faultsOf = ({ scene: { faults } }: OnFoot): Faults => {
  if (faults === null) {
    throw new Error('whole')
  }
  return faults
}
const of = (f: Faults, is: Fault['is']): Fault => f.broken.faults.find((k) => k.is === is) as Fault

/* The number of the room a place is in, -1 outside. */
const roomOf = ({ rooms }: StillPlan, { x, y }: Spot): number => rooms.findIndex((r) => inRoom(r, x, y))

let away: () => void
beforeAll(() => {
  away = standInPage()
})
afterAll(() => away())

describe('what is wrong with a dead station', () => {
  test('comes from its number, and two stations differ', () => {
    for (const kind of KINDS) {
      expect(all(kind)).toEqual(all(kind))
      const kinds = new Set(all(kind).map((b) => JSON.stringify(b)))
      expect(kinds.size).toBeGreaterThan(kind === 'watch' ? 200 : 20)
    }
    const seen = new Set(all('watch').flatMap((b) => b.faults.map((k) => k.is)))
    expect([...seen].sort()).toEqual(['air', 'cable', 'door', 'lamp', 'weight'])
    expect(new Set(all('watch').map((b) => b.lock.holds)).size).toBe(PRIZES.length)
  })

  test('can be mended to its end, whatever he does with the cells and without his line', () => {
    for (const kind of KINDS) {
      for (const b of all(kind)) {
        const plan = PLANS[kind]
        const door = b.faults.find((k) => k.is === 'door')
        const open = (at: Spot): boolean => door === undefined || roomOf(plan, at) < door.room
        const fed = b.faults.filter((k) => FED.has(k.is))
        const [near, wants] = [b.cells.filter((c) => open(c)).length, fed.filter((k) => k === door || open(k.at)).length]
        /* On this side of the door there are as many as this side can swallow, the door among them. */
        expect(near).toBeGreaterThanOrEqual(wants)
        expect(b.cells.length).toBe(fed.length)
      }
    }
  })

  test('every place for a hand can be come to, and nothing spits in his way to a shut door', () => {
    for (const kind of KINDS) {
      const plan = PLANS[kind]
      const on = Solid.of(plan)
      const stands = (at: Spot, r: number): boolean => {
        for (let y = -r; y <= r; y += 2) {
          for (let x = -r; x <= r; x += 2) {
            const [px, py] = [at.x + x, at.y + y]
            const floor = on.floorUnder(px, py + 4, 24)
            if (floor !== null && on.free(px, floor) && Math.hypot(px - at.x, floor - 8 - at.y) < r) {
              return true
            }
          }
        }
        return false
      }
      for (const part of PLACES[kind].cells) {
        expect(on.hard(part.at.x, part.at.y), `${kind} ${part.at.x}`).toBe(false)
      }
      for (const b of all(kind)) {
        for (const k of b.faults) {
          expect(stands(k.at, FED.has(k.is) ? SOCKET.reach : FLAME.reach), `${kind} ${k.is} ${k.at.x}`).toBe(true)
        }
        expect(stands(b.lock.at, 24)).toBe(true)
        const [cable, door] = [b.faults.find((k) => k.is === 'cable'), b.faults.find((k) => k.is === 'door')]
        expect(cable !== undefined && door !== undefined && cable.room < door.room && Math.abs(cable.at.x - door.box.x0) < 40).toBe(false)
      }
    }
  })

  test('a cable tells before it spits, and leaves time to pass and to close it', () => {
    let [was, warned] = ['quiet', 0]
    for (let t = 0; t < 40; t += 1 / 120) {
      const { is } = cableAt(t)
      warned = is === 'warns' ? warned + 1 / 120 : is === 'spits' ? warned : 0
      if (is === 'spits' && was !== 'spits') {
        expect(warned).toBeGreaterThan(CABLE.warns - 0.1)
      }
      was = is
    }
    expect(CABLE.quiet + CABLE.warns).toBeGreaterThan(((CABLE.wide * 2 + 6) / 44) * 3)
    expect(CABLE.quiet + CABLE.warns).toBeGreaterThan(FLAME.cable)
  })

  test('its light never flashes', () => {
    for (let t = 0; t < 20; t += 1 / 60) {
      expect(Math.abs(glowOf(cableAt(t + 1 / 60)) - glowOf(cableAt(t)))).toBeLessThan(0.2)
    }
  })

  test('the drive hums before the weight comes', () => {
    let hummed = 0
    for (let t = 0; t < 40; t += 1 / 120) {
      const { now, hums } = driveAt(t)
      hummed = now === 'full' ? hummed : hums > 0 ? hummed + 1 / 120 : 0
      if (now === 'full') {
        expect(hummed).toBeGreaterThan(DRIVE.warns - 0.1)
      }
    }
  })
})

describe('in it', () => {
  const put = (f: OnFoot, x: number, y: number): void => {
    const { on } = f.scene.walker
    f.scene.walker.put(x, on.floorUnder(x, y, 90) ?? y)
    f.go(0.2)
  }
  test('a lamp gets its cell by hand, and its room lives, one lamp after the other', () => {
    const f = onFoot(broken('watch', seedWith('watch', (b) => b.faults.some((k) => k.is === 'lamp' && k.room === 1) && b.faults[0].room === 2)))
    const faults = faultsOf(f)
    const lamp = of(faults, 'lamp')
    const [cell] = faults.broken.cells
    faults.cells.takes(0)
    f.scene.carry.take('cell', cell.x, cell.y, 0)
    put(f, lamp.at.x + 6, lamp.at.y)
    expect(faults.livesIn(1)).toBeNull()
    f.go(0.1, ['KeyE'])
    expect(f.did).toContain('set')
    f.go(1.2)
    const life = faults.livesIn(1)
    expect(life?.lamps.length).toBe(1)
    f.go(4)
    expect(life?.lamps.length).toBe(3)
    expect(f.kept.broken).toEqual({ seed: f.kept.broken?.seed ?? 0, mended: [faults.broken.faults.indexOf(lamp)], used: [0] })
    expect(f.scene.plan.gloom?.length).toBe(1)
    expect(f.given).toEqual([])
  })

  test('without a cell he shakes his head and the box tells', () => {
    const f = onFoot(broken('watch', seedWith('watch', (b) => b.faults.some((k) => k.is === 'lamp' && k.room === 1))))
    const faults = faultsOf(f)
    const { at } = of(faults, 'lamp')
    put(f, at.x - 14, at.y)
    const floats = faults.cells.lies.some((k) => Math.hypot(k.x - at.x + 14, k.y - at.y) < 30)
    f.go(0.1, ['KeyE'])
    expect(floats || (faults.cells.askedS > 0 && f.scene.walker.nay > 0)).toBe(true)
  })

  test('a stuck door goes up on his line, or with a cell, and stays', () => {
    for (const by of ['line', 'cell'] as const) {
      const f = onFoot(broken('watch', seedWith('watch', (b) => b.faults[0].room === 2)), false, { gear: { wears: () => true } as never })
      const faults = faultsOf(f)
      const { door } = faults
      const box = of(faults, 'door')
      expect(f.scene.walker.on.hard(119, 0)).toBe(true)
      put(f, 70, 30)
      f.go(0.3, ['KeyD'])
      if (by === 'line') {
        f.go(0.5)
        expect(f.scene.line.ringed?.is).toBe('grip')
        f.go(DOOR.drags * 0.5, ['KeyF'])
        expect(door?.f).toBeGreaterThan(0.1)
        f.go(0.5)
        expect(f.scene.line.hauls).toBe(false)
        f.go(2.5, ['KeyF'])
        f.go(1)
        f.go(DOOR.drags + 1, ['KeyF', 'KeyW'])
      } else {
        faults.cells.takes(0)
        f.scene.carry.take('cell', 90, 20, 0)
        put(f, box.at.x, box.at.y)
        f.go(0.1, ['KeyE'])
        f.go(1 + DOOR.slides + 0.6)
      }
      expect(door?.open).toBe(true)
      expect(f.scene.walker.on.hard(119, 0)).toBe(false)
      expect(f.kept.broken?.mended).toContain(0)
      const again = onFoot(copyOf(f.kept))
      expect(again.scene.walker.on.hard(119, 0)).toBe(false)
      expect(Solid.of(PLANS.watch).hard(119, 0)).toBe(false)
    }
  })

  test('a door that has its cell is mended at once, for one who comes again while it still slides', () => {
    const f = onFoot(broken('watch', seedWith('watch', (b) => b.faults[0].room === 2)))
    const faults = faultsOf(f)
    const box = of(faults, 'door')
    faults.cells.takes(0)
    f.scene.carry.take('cell', 90, 20, 0)
    put(f, box.at.x, box.at.y)
    f.go(0.1, ['KeyE'])
    f.go(3, [], () => (f.kept.broken?.used.length ?? 0) > 0)
    expect(faults.door?.open).toBe(false)
    const again = onFoot(copyOf(f.kept))
    expect(again.kept.broken).toEqual({ seed: f.kept.broken?.seed ?? 0, mended: [0], used: [0] })
    expect(again.scene.walker.on.hard(119, 0)).toBe(false)
    /* Here it goes on, and opens as it would have. */
    expect(f.scene.walker.on.hard(119, 0)).toBe(true)
    f.go(DOOR.slides + 0.2)
    expect(faults.door?.open).toBe(true)
    expect(f.scene.walker.on.hard(119, 0)).toBe(false)
  })

  test('a cable strikes who stands in it as it spits, never else; F closes it from beside', () => {
    const f = onFoot(broken('relay', seedWith('relay', (b) => b.faults[0].is === 'cable')))
    const faults = faultsOf(f)
    const cable = of(faults, 'cable')
    let strikes = 0
    let was = 0
    put(f, cable.at.x + 20, cable.at.y)
    f.go(12, [], () => {
      if (cableAt(faults.t).is === 'spits') {
        Object.assign(f.scene.walker.body, { mode: 'air', x: cable.at.x, y: cable.at.y + 8 })
      }
      const { dimS } = faults.harms
      if (dimS > was) {
        strikes++
        expect(cableAt(faults.t).is).toBe('spits')
      }
      was = dimS
      return strikes > 0
    })
    expect(strikes).toBe(1)
    expect(f.scene.walker.body.mode).toBe('air')
    f.go(1.5)
    put(f, cable.at.x - 14, cable.at.y)
    for (let k = 0; k < 8 && !faults.mended(cable); k++) {
      f.go(6, [], () => cableAt(faults.t).is === 'quiet')
      f.go(CABLE.quiet + CABLE.warns * 0.7, ['KeyF'], () => faults.mended(cable))
      f.go(0.1)
    }
    expect(faults.mended(cable)).toBe(true)
    expect(f.did).toContain('weld')
  })

  test('a cable rooms away does not strike him who welds the crack', () => {
    const seed = seedWith('watch', (b) => b.faults.some((k) => k.is === 'cable') && b.faults.some((k) => k.is === 'air'))
    for (let late = 0; late < CABLE.quiet + CABLE.warns + CABLE.spits; late += 0.5) {
      const f = onFoot(broken('watch', seed))
      const faults = faultsOf(f)
      const crack = of(faults, 'air')
      f.go(late)
      put(f, crack.at.x + 12, crack.at.y)
      let spat = 0
      f.go(FLAME.air + 0.6, ['KeyF'], () => {
        spat += faults.torch.flame !== null && cableAt(faults.t).is === 'spits' ? 1 : 0
        expect(faults.harms.dimS).toBe(0)
        return faults.mended(crack)
      })
      expect(faults.mended(crack), `${late} ${spat}`).toBe(true)
    }
  })

  test('without air his own runs down there, until the crack is closed', () => {
    const f = onFoot(broken('relay', seedWith('relay', (b) => b.faults[0].is === 'air')))
    const faults = faultsOf(f)
    const crack = of(faults, 'air')
    expect(faults.harms.breath).toBe(1)
    put(f, crack.at.x + 12, crack.at.y)
    expect(faults.harms.breath).toBe(LEAK.breath)
    f.go(FLAME.air + 0.5, ['KeyF'], () => faults.mended(crack))
    expect(faults.mended(crack)).toBe(true)
    expect(faults.harms.breath).toBe(1)
  })

  test('the weight of a room comes and goes, and with a cell it stays', () => {
    const f = onFoot(broken('relay', seedWith('relay', (b) => b.faults[0].is === 'weight')))
    const faults = faultsOf(f)
    const drive = of(faults, 'weight')
    const { on } = f.scene.walker
    const seen = new Set<string>()
    put(f, drive.at.x + 10, drive.at.y)
    f.go(DRIVE.none + DRIVE.warns + DRIVE.full, [], () => {
      seen.add(on.weightAt(40, 0))
      return false
    })
    expect([...seen].sort()).toEqual(['full', 'none'])
    faults.mend(drive)
    f.go(LIVES.fullS + 0.1)
    f.go(12, [], () => on.weightAt(40, 0) !== 'full')
    expect(on.weightAt(40, 0)).toBe('full')
  })

  test('when the last room lives its lock opens, and what is in it is his', () => {
    for (const kind of KINDS) {
      const f = onFoot(broken(kind, 5))
      const faults = faultsOf(f)
      const { lock } = faults.broken
      expect(faults.cells.lies.every((k) => k.load === 'cell')).toBe(true)
      faults.broken.faults.forEach(faults.mend.bind(faults))
      f.go(8)
      expect(faults.cells.lies.at(-1)?.load).toBe(lock.holds)
      put(f, lock.at.x - 8, lock.at.y)
      f.go(0.1, ['KeyE'])
      expect(f.scene.carry.has(lock.holds)).toBe(true)
      const { dock } = f.scene.plan
      f.scene.walker.put(dock.out, dock.sole)
      f.go(0.2)
      f.go(0.1, ['KeyE'])
      f.go(3)
      expect(f.given).toContain(lock.holds)
      expect(faults.cells.lies.some((k) => k.load === lock.holds)).toBe(false)
    }
  })

  test('a spark that falls near a hungry box does what a cell does', () => {
    const f = onFoot(broken('watch', seedWith('watch', (b) => b.faults.some((k) => k.is === 'lamp'))))
    const faults = faultsOf(f)
    const { at } = of(faults, 'lamp')
    expect(faults.cells.wake({ x: at.x, y: at.y - 200 })).toBe(false)
    expect(faults.cells.wake(at)).toBe(true)
    expect(faults.mended(of(faults, 'lamp'))).toBe(true)
  })

  test('what lies in the lock is worth it', () => {
    const tells = { learn: () => undefined, hear: () => undefined }
    const needs = new Needs(false)
    Object.assign(needs, { fuel: 0.1, air: 0.1 })
    setInto('heart', needs, tells)
    expect([needs.fuel, needs.air]).toEqual([1, 1])
    const had = needs.hold.length
    setInto('rich', needs, tells)
    expect(needs.hold.length).toBe(had + 3)
    setInto('kit', needs, tells)
    expect(Object.values(needs.parts).every((v) => v === 1)).toBe(true)
  })

  test('what is kept is a copy of its own', () => {
    const k = broken('watch', 3)
    const c = copyOf(k)
    c.broken?.mended.push(1)
    expect(k.broken?.mended).toEqual([])
  })
})

describe('all of it by hand', () => {
  /* He is set down by what comes next, as if he had gone there; hands, tool and line do the rest. */
  const plays = (kind: 'watch' | 'relay', seed: number): OnFoot => {
    const f = onFoot(broken(kind, seed), false, { gear: { wears: () => true } as never })
    const faults = faultsOf(f)
    const { walker, carry } = f.scene
    const by = ({ x, y }: Spot): void => {
      walker.put(x, walker.on.floorUnder(x, y, 90) ?? y)
      f.go(0.1)
    }
    for (const k of [...faults.broken.faults].sort((a, b) => a.room - b.room || (a.is === 'door' ? -1 : 1))) {
      const [thing] = faults.cells.lies
      if (FED.has(k.is)) {
        walker.put(thing.x, thing.y + 8)
        f.scene.lying.take('cell', thing)
        f.go(2, [], () => carry.has('cell'))
        expect(carry.has('cell')).toBe(true)
        by({ x: k.at.x - (k.is === 'door' ? 8 : 12), y: k.at.y })
        f.go(0.1, ['KeyE'])
        f.go(3, [], () => faults.mended(k))
      } else {
        const sill = k.is === 'cable' ? faults.laid.plan.doors.find((d) => Math.abs((d.x0 + d.x1) / 2 - k.at.x) < 30) : undefined
        by({ x: sill === undefined ? k.at.x - 14 : (Math.max(sill.x0, sill.x1 - 6) + sill.x1) / 2, y: k.at.y })
        for (let n = 0; n < 12 && !faults.mended(k); n++) {
          f.go(6, [], () => k.is !== 'cable' || cableAt(faults.t).is === 'quiet')
          f.go(3, ['KeyF', 'KeyW'], () => faults.mended(k))
          f.go(0.1)
        }
      }
      expect(faults.mended(k), `${kind} ${seed} ${k.is} ${k.room}`).toBe(true)
      f.go(k.is === 'door' ? 3 : 0.5)
    }
    f.go(9, [], () => faults.lid === 1)
    return f
  }

  for (const kind of ['watch', 'relay'] as const) {
    test(`${kind}: every kind of night ends with the lock open`, () => {
      const seen = new Set<string>()
      for (let seed = 1; seed < 400; seed++) {
        const is = brokenOf(PLANS[kind], seed).faults.map((k) => `${k.is}${k.room}`).join()
        if (!seen.has(is)) {
          seen.add(is)
          const f = plays(kind, seed)
          expect(faultsOf(f).lid).toBe(1)
          expect(faultsOf(f).cells.lies.some((k) => k.load === faultsOf(f).broken.lock.holds)).toBe(true)
        }
      }
      expect(seen.size).toBeGreaterThan(kind === 'watch' ? 14 : 3)
    })
  }
})
