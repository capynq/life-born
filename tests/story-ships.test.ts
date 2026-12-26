import { describe, expect, test } from 'bun:test'
import { Plate, type Frame } from '../src/story/station/look/plate'
import { dyesOf } from '../src/story/station/look/yard/inks'
import { yardPlan } from '../src/story/station/plans/yard'
import { SHIP_BOX } from '../src/story/station/plans/yard.constants'
import { shipOf, wayOf } from '../src/story/station/ships/shipwright'
import { Solid } from '../src/story/station/walk/solid'
import { still, Walker } from '../src/story/station/walk/walker'
import { BODY } from '../src/story/station/walk/walk.constants'
import { changed, grownTo, openSeats } from '../src/story/station/yard/growth'
import { middleOf } from '../src/story/station/yard/plates'
import { PLATE } from '../src/story/station/yard/yard.constants'
import { YardSheets } from '../src/story/station/yard/yardSheets'
import type { Make } from '../src/story/station/ships/make'
import type { Shipwrights } from '../src/story/station/ships/people'
import { EVERY_WAY, fleet, peopleOf } from './helpers/shipRig'

const RIGHT = SHIP_BOX.left + SHIP_BOX.w
const FOOT = SHIP_BOX.top + SHIP_BOX.h
/* On the roof of the bridge, where he sets out from. */
const ROOF = { x: 470, y: -239 }
/* So much a step along her back may rise or fall: what he walks over is 6. */
const STEP = 6
/* He is there by then, or he is lost, in seconds. */
const WALK_S = 90
const SUN = { x: 0.4, y: -0.7 }
const lookOf = (who: Shipwrights, make: Make, grown: number) => ({ make, hull: grownTo(make, 0, grown), dyes: dyesOf(who.dye), sign: who.sign })
const run = (g: Generator<void>): void => { while (g.next().done !== true); }
const bytes = (a: Uint32Array): Buffer => Buffer.from(a.buffer, a.byteOffset, a.byteLength)

describe('ships of every way of building', () => {
  test('lie in the box of the slip, with plates that are all there once', () => {
    for (const { name, make } of fleet(30)) {
      const wrong: string[] = []
      if (make.x0 < SHIP_BOX.left || make.x1 > RIGHT || make.bays < 8 || make.bays > 63) { wrong.push('length') }
      if (new Set(make.order).size !== make.order.length || make.order.length < 40) { wrong.push('order') }
      for (let x = make.x0; x < make.x1; x++) {
        if (!(make.ridge(x) >= SHIP_BOX.top)) { wrong.push(`back at ${x}`) }
      }
      if (make.feet.length !== 4 || make.feet.some(({ x, y }) => x < make.x0 || x > make.x1 || y < make.ridge(x) || y > FOOT)) { wrong.push('feet') }
      for (const { x, y, w, h } of make.panes(grownTo(make, 0, 0.9999))) {
        if (x - w < SHIP_BOX.left || x + w > RIGHT || y - h < SHIP_BOX.top || y + h > FOOT) { wrong.push(`window at ${x}, ${y}`) }
      }
      expect({ name, wrong }).toEqual({ name, wrong: [] })
    }
  }, 60000)

  test('have a back without a gap or a wall, from before the first seat to behind the last', () => {
    for (const { name, make } of fleet(30)) {
      const hull = grownTo(make, 0, 0.9999)
      const [back] = make.hard(() => hull)
      const seats = make.order.filter(make.isBack).map(make.seat)
      const wrong: string[] = []
      if (seats.length < 5) { wrong.push('seats') }
      if (back.x0 > 640 || back.x0 > Math.min(...seats.map(({ x0 }) => x0))) { wrong.push(`begins at ${back.x0}`) }
      for (let x = back.x0 + 1; x < back.x1; x++) {
        if (!(Math.abs(make.ridge(x) - make.ridge(x - 1)) <= STEP)) { wrong.push(`step at ${x}`) }
      }
      expect({ name, wrong }).toEqual({ name, wrong: [] })
    }
  }, 60000)

  test('always have a seat open for him on ribs that stand, until they are done', () => {
    for (const { name, make } of fleet(6)) {
      for (let k = 0; k < 99; k += 3) {
        const hull = grownTo(make, 0, k / 100)
        const open = openSeats(make, hull, 8)
        expect({ name, k, open: open.length > 0, stands: open.every((s) => make.isBack(s) && make.bayOf(s) < hull.bays && !hull.on.has(s)) }).toEqual({ name, k, open: true, stands: true })
      }
    }
  }, 60000)

  /* Where he comes to a stand when he is sent there from the roof of the bridge, or null if he never does. */
  const sent = (on: Solid, x: number, y: number): { x: number; y: number } | null => {
    const w = new Walker(on, false)
    w.put(ROOF.x, ROOF.y)
    w.go(x, y)
    for (let k = 0; k < WALK_S * 60 && (w.bound || w.body.mode !== 'stand'); k++) {
      w.step(1 / 60, still())
    }
    return w.bound || w.body.mode !== 'stand' ? null : { x: w.body.x, y: w.body.y }
  }

  test('can be reached on foot from the bridge, every seat that is open', () => {
    for (const { name, make } of fleet(2, 40)) {
      for (const grown of [0.3, 0.97]) {
        const hull = grownTo(make, 0, grown)
        const on = Solid.of(yardPlan(() => make, () => hull))
        const lost = openSeats(make, hull, 8).filter((seat) => {
          const middle = middleOf(make, seat)
          const at = sent(on, middle.x, make.ridge(middle.x))
          return at === null || Math.hypot(at.x - middle.x, at.y - BODY.middle - middle.y) >= PLATE.seat
        })
        expect({ name, grown, lost: lost.map((seat) => make.seat(seat).x0) }).toEqual({ name, grown, lost: [] })
      }
    }
  }, 240000)

  test('are no way to a place in the open sky', () => {
    const [{ make }] = fleet(1, 40)
    const hull = grownTo(make, 0, 0.97)
    const at = sent(Solid.of(yardPlan(() => make, () => hull)), 1100, SHIP_BOX.top - 150)
    expect(at === null || Math.abs(at.y - (SHIP_BOX.top - 150)) > STEP).toBe(true)
  }, 60000)

  test('are the same for the same people, and others for another one', () => {
    const print = (who: Shipwrights, no = 0): string => EVERY_WAY.map((way) => {
      const make = shipOf(who, 'colony', no, way)
      return JSON.stringify([make.order, make.moments, make.panes(grownTo(make, 0, 0.9999)), Array.from({ length: 90 }, (_, k) => make.ridge(make.x0 + k * 10))])
    }).join()
    for (let seed = 1; seed < 9; seed++) {
      expect(print(peopleOf(seed))).toBe(print(peopleOf(seed)))
      expect(print(peopleOf(seed))).not.toBe(print(peopleOf(seed + 50)))
      expect(print(peopleOf(seed))).not.toBe(print(peopleOf(seed), 1))
    }
  })

  test('carry another load in another place, four freighters in a row', () => {
    for (const way of EVERY_WAY) {
      for (let seed = 1; seed < 6; seed++) {
        const row = [0, 1, 2, 3].map((no) => shipOf(peopleOf(seed), 'freighter', no, way))
        expect({ way, seed, shapes: new Set(row.map((make) => JSON.stringify([make.feet, make.x1, make.order.length]))).size }).toEqual({ way, seed, shapes: 4 })
      }
    }
  }, 60000)

  test('are all built somewhere', () => {
    expect(new Set(Array.from({ length: 200 }, (_, k) => wayOf(peopleOf(k)))).size).toBe(EVERY_WAY.length)
  })
})

describe('a ship on the picture', () => {
  const lay = (make: Make, grown: number, box: Frame): Plate => {
    const plate = new Plate(box)
    run(make.lay(plate, grownTo(make, 0, grown)))
    return plate
  }

  const alike = (a: Plate, i: number, b: Plate, j: number): boolean =>
    a.there[i] === b.there[j] && (a.there[i] === 0 || [0, 1, 2].every((k) => a.ink[i * 3 + k] === b.ink[j * 3 + k] && a.lean[i * 3 + k] === b.lean[j * 3 + k]))

  test('has no seam where two tiles meet: each thing knows how far it reaches', () => {
    const [w, h] = [94, 92]
    for (const { name, make } of fleet(1, 7)) {
      const whole = lay(make, 0.93, SHIP_BOX)
      let other = 0
      for (let ty = 0; ty < SHIP_BOX.h; ty += h) {
        for (let tx = 0; tx < SHIP_BOX.w; tx += w) {
          const box = { left: SHIP_BOX.left + tx, top: SHIP_BOX.top + ty, w: Math.min(w, SHIP_BOX.w - tx), h: Math.min(h, SHIP_BOX.h - ty) }
          const tile = lay(make, 0.93, box)
          for (let k = 0; k < box.w * box.h; k++) {
            other += alike(tile, k, whole, (ty + Math.floor(k / box.w)) * SHIP_BOX.w + tx + (k % box.w)) ? 0 : 1
          }
        }
      }
      expect({ name, other }).toEqual({ name, other: 0 })
    }
  }, 240000)

  test('has nothing outside the box of the slip', () => {
    const [more, seen]: [number, string[]] = [40, []]
    const wide = { left: SHIP_BOX.left - more, top: SHIP_BOX.top - more, w: SHIP_BOX.w + 2 * more, h: SHIP_BOX.h + 2 * more }
    for (const { name, make } of fleet(3, 60)) {
      const p = lay(make, 0.9999, wide)
      let out = 0
      p.there.forEach((is, k) => {
        const [x, y] = [wide.left + (k % wide.w), wide.top + Math.floor(k / wide.w)]
        out += is === 1 && (x < SHIP_BOX.left || x >= RIGHT || y < SHIP_BOX.top || y >= FOOT) ? 1 : 0
      })
      if (out > 0) {
        seen.push(`${name}: ${out}`)
      }
    }
    expect(seen).toEqual([])
  }, 120000)

  test('comes out the same whether she grew there or was always so', () => {
    for (const { name, who, make } of fleet(1, 12)) {
      let hull = grownTo(make, 0, 0.1)
      const plan = yardPlan(() => make, () => hull)
      const look = () => ({ ...lookOf(who, make, 0), hull })
      const grew = new YardSheets(plan, look)
      run(grew.make(SUN))
      for (const grown of [0.35, 0.62, 0.95]) {
        const next = grownTo(make, 0, grown)
        const where = changed(make, hull, next)!
        hull = next
        grew.renew({ ...SHIP_BOX, left: where.x0 - 4, w: where.x1 - where.x0 + 8 })
        while (grew.due) {
          grew.mend(1000, () => undefined)
        }
      }
      const fresh = new YardSheets(plan, look)
      run(fresh.make(SUN))
      expect({ name, same: Buffer.compare(bytes(grew.closed), bytes(fresh.closed)) }).toEqual({ name, same: 0 })
    }
  }, 240000)
})
