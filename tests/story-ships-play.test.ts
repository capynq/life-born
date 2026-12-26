import { describe, expect, test } from 'bun:test'
import { Plate, type Frame } from '../src/story/station/look/plate'
import type { Spot } from '../src/story/station/plans/plan'
import { SHIP_BOX } from '../src/story/station/plans/yard.constants'
import { yardPlan } from '../src/story/station/plans/yard'
import type { Make } from '../src/story/station/ships/make'
import { PURPOSES } from '../src/story/station/ships/people'
import { shipOf } from '../src/story/station/ships/shipwright'
import { Solid } from '../src/story/station/walk/solid'
import { still, Walker } from '../src/story/station/walk/walker'
import { grownTo, type Hull } from '../src/story/station/yard/growth'
import { answerOf, Rim } from '../src/story/station/yard/rim'
import { TORCH } from '../src/story/station/yard/yard.constants'
import { EVERY_WAY, fleet, peopleOf } from './helpers/shipRig'
import { BY_KEYS, canBeLost, withoutWay } from './helpers/wayHome'

const STAGES = [0.05, 0.12, 0.25, 0.5, 0.9999]
const KEYS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const
/* Left of here is the house, with ledges of its own. */
const SLIPWAY = 545

/* Each way of building at each of the stages, every purpose and number in turn. The sheets of one are given back before the next: on a busy machine they grew to gigabytes. */
function* yards(from: number): Generator<{ name: string; make: Make; hull: Hull }> {
  for (const [n, grown] of STAGES.entries()) {
    for (const [k, way] of EVERY_WAY.entries()) {
      const seed = from + n * 8 + k
      const purpose = PURPOSES[(k + n) % 4]
      const make = shipOf(peopleOf(seed), purpose, seed % 7, way)
      yield { name: `${way} ${purpose} of ${seed} at ${grown}`, make, hull: grownTo(make, 0, grown) }
      Bun.gc(true)
    }
  }
}

function paintedIn(make: Make, hull: Hull, box: Frame): Plate {
  const p = new Plate(box)
  for (const g = make.lay(p, hull); g.next().done !== true;);
  return p
}

/* Every place the keys can take a flame that was lit there once, and all of them hot. */
function sweeps(rim: Rim, from: Spot): void {
  const seen = new Set<string>()
  const all = [from]
  answerOf(rim, 'heat', from)
  for (let k = 0; k < all.length && rim.left > 0; k++) {
    for (const [x, y] of KEYS) {
      const to = rim.along(all[k], x, y, TORCH.push / 60)
      const key = `${Math.round(to.x * 4)},${Math.round(to.y * 4)}`
      if (!seen.has(key)) {
        seen.add(key)
        all.push(to)
        answerOf(rim, 'heat', to)
      }
    }
  }
}

describe('a pilot on a ship of any people', () => {
  test('welds a plate on any of her seats in one go', () => {
    const open: string[] = []
    for (const { name, make } of fleet(6, 100)) {
      for (const seat of make.order.filter(make.isBack)) {
        const rim = new Rim(make, seat)
        sweeps(rim, rim.nearest(rim.way[0].x, rim.way[0].y, true))
        if (rim.left > 0) {
          open.push(`${name} at ${make.seat(seat).x0}: ${rim.left} of ${rim.way.length}`)
        }
      }
    }
    expect(open).toEqual([])
  }, 60000)

  test('gets home from every place on her and under her by the keys alone, however far she is', () => {
    for (const { name, make, hull } of yards(200)) {
      const on = Solid.of(yardPlan(() => make, () => hull))
      const left = withoutWay(on, BY_KEYS)
      expect({ name, left: left.filter(({ x }) => x > SLIPWAY), stuck: left.filter((p) => !canBeLost(on, p)) }).toEqual({ name, left: [], stuck: [] })
    }
  }, 120000)

  test('comes back up when he has leapt off the last of her ribs', () => {
    for (const { name, make, hull } of yards(300)) {
      const walker = new Walker(Solid.of(yardPlan(() => make, () => hull)), false)
      const x = make.tail(hull.bays) - 12
      walker.put(x, make.ridge(x))
      walker.step(1 / 60, { ...still(), side: 1, spring: true })
      const goes = (seconds: number, side: (s: number) => number, till: () => boolean): void => {
        for (let k = 0; k < seconds * 60 && !(k > 60 && till()); k++) {
          walker.step(1 / 60, { ...still(), side: side(k / 60) })
        }
      }
      goes(40, (s) => (s < 1 ? 1 : 0), () => walker.body.mode !== 'air')
      if (walker.body.mode === 'stand') {
        walker.go(470, -239)
        goes(90, () => 0, () => !walker.bound && walker.body.mode === 'stand')
        expect({ name, off: Math.hypot(walker.body.x - 470, walker.body.y + 239) < 62 }).toEqual({ name, off: true })
      }
    }
  }, 60000)

  test('stands on what he sees at every stage, and what he sees of her back bears him', () => {
    for (const { name, make, hull } of yards(400)) {
      const [back] = make.hard(() => hull)
      const end = make.tail(hull.bays)
      const p = paintedIn(make, hull, SHIP_BOX)
      const there = (x: number, y: number): boolean => y >= SHIP_BOX.top && y < SHIP_BOX.top + SHIP_BOX.h && p.there[(y - SHIP_BOX.top) * SHIP_BOX.w + x - SHIP_BOX.left] === 1
      const nothing: number[] = []
      for (let x = back.x0; x < Math.min(back.x1, end); x++) {
        const y = Math.floor(make.ridge(x))
        if (!Array.from({ length: 11 }, (_, k) => y - 3 + k).some((v) => there(x, v))) {
          nothing.push(x)
        }
      }
      const plates = [...hull.on].filter((s) => make.isBack(s) && make.bayOf(s) >= hull.bays)
      expect({ name, nothing, plates, reaches: back.x1 >= Math.min(end, make.x1) - 2 }).toEqual({ name, nothing: [], plates: [], reaches: true })
    }
  }, 60000)

  test('sees every plate he puts on: nothing of her hides it', () => {
    const hidden: string[] = []
    for (const { name, make } of fleet(1, 500)) {
      const on = new Set(make.order)
      for (const seat of make.order.filter(make.isBack)) {
        const { x0, x1, top, foot } = make.seat(seat)
        const least = Math.floor(Math.min(top(x0), top(x1 - 1)))
        const box = { left: x0, top: least, w: x1 - x0, h: Math.ceil(Math.max(foot(x0), foot(x1 - 1))) - least + 1 }
        const [a, b] = [on, new Set([...on].filter((s) => s !== seat))].map((plates) => paintedIn(make, { ship: 0, grown: 1, bays: make.bays, on: plates }, box))
        let [all, seen] = [0, 0]
        for (let k = 0; k < box.w * box.h; k++) {
          const [x, y] = [x0 + (k % box.w), least + Math.floor(k / box.w)]
          if (y >= top(x) && y < foot(x)) {
            all++
            seen += a.there[k] !== b.there[k] || [0, 1, 2].some((c) => a.ink[k * 3 + c] !== b.ink[k * 3 + c]) ? 1 : 0
          }
        }
        if (seen < all * 0.5) {
          hidden.push(`${name} at ${x0}: ${seen} of ${all}`)
        }
      }
    }
    expect(hidden).toEqual([])
  }, 60000)
})
