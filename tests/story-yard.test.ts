import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import { CIV_FLAG, CIV_ROW_COLUMNS } from '../src/features/civs/frame'
import { SHEET } from '../src/story/hints/film/film.constants'
import { placeOf } from '../src/story/hints/film/reel'
import { HullCues } from '../src/story/station/hullCues'
import { copyOf } from '../src/story/station/kept'
import { makersAt, standsAt } from '../src/story/station/ofPeople'
import { yardPlan } from '../src/story/station/plans/yard'
import { SHIP_BOX } from '../src/story/station/plans/yard.constants'
import { Roads } from '../src/story/station/walk/roads'
import { Solid } from '../src/story/station/walk/solid'
import { changed, hullOf, newYard, openSeats, workOf, type Hull } from '../src/story/station/yard/growth'
import { WORTH, YARD } from '../src/story/station/yard/growth.constants'
import { middleOf } from '../src/story/station/yard/plates'
import { answerOf, Rim } from '../src/story/station/yard/rim'
import { LEAVES } from '../src/story/station/yard/yard.constants'
import { YardSheets } from '../src/story/station/yard/yardSheets'
import { STAGE } from '../src/systems/civ/config'
import type { StorySystem } from '../src/story/system/storySystem'
import { beside, free, inside, postOf, stayOf } from './helpers/postRig'
import { keptAt, standInPage, storyRig, type Rig } from './helpers/storyRig'
import { asFirst, FIRST, MAKERS, onYard, TAKES, yardOf, type OnYard } from './helpers/yardRig'

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

const SUN = { x: 0.4, y: -0.7 }
const at = (grown: number): number => YARD.after + TAKES * grown
const run = (g: Generator<void>): void => { while (g.next().done !== true); }

/* He stands still, with nothing left to do that he was sent for. */
function settle(r: OnYard, s = 40): void {
  let q = 0
  r.go(s, [], () => { q = r.scene.walker.bound || r.scene.walker.body.mode !== 'stand' ? 0 : q + 1; return q > 20 })
}

/* From where he stands: a plate from the stack, to the seat, and fast. */
function weldsOne(r: OnYard, from: 'pile' | 'hook' = 'pile'): void {
  const near = (job: string): { x: number; y: number } => r.yard.jobs.find((k) => k.job === job)!
  const { x, y } = near(from)
  r.click(x, y)
  settle(r)
  expect(r.yard.plates.towed).not.toBeNull()
  const seat = near('seat')
  r.click(seat.x, seat.y)
  settle(r)
  r.go(1.2)
  const { rim } = r.yard.plates
  expect(rim).not.toBeNull()
  r.lead(() => rim!.way[Math.max(0, rim!.bead.findIndex((h) => h === 0))], 15, () => rim!.left === 0)
}

describe('the ship in the slip', () => {
  test('grows with the years, by his plates too, and the next one is begun when she is done', () => {
    const kept = newYard(MAKERS.civ, 5e8)
    expect(workOf(kept, 5e8)).toBe(0)
    let last: Hull = hullOf(kept, 5e8, asFirst)
    for (let k = 1; k <= 60; k++) {
      const now = hullOf(kept, 5e8 + at(k / 50), asFirst)
      expect(now.ship + now.grown).toBeGreaterThan(last.ship + last.grown)
      expect(now.ship > last.ship || (now.bays >= last.bays && now.on.size >= last.on.size)).toBe(true)
      last = now
    }
    expect(last.ship).toBe(1)
    const own = newYard(MAKERS.civ, 0)
    const before = hullOf(own, at(0.5), asFirst)
    const [seat] = openSeats(FIRST, before, 8)
    own.own++
    own.set.push(seat)
    const after = hullOf(own, at(0.5), asFirst)
    expect(after.grown - before.grown).toBeCloseTo(WORTH, 9)
    expect(after.on.has(seat)).toBe(true)
    expect(openSeats(FIRST, after, 99)).not.toContain(seat)
    hullOf(own, at(0.97), asFirst)
    expect(own.set).toEqual([])
  })

  test('always has a seat open for him until she is done, and only between ribs that stand', () => {
    for (let k = 0; k < 100; k++) {
      const hull = hullOf(newYard(MAKERS.civ, 0), at(k / 100), asFirst)
      const open = openSeats(FIRST, hull, 8)
      expect(open.length).toBeGreaterThan(0)
      open.forEach((s) => { expect(FIRST.bayOf(s)).toBeLessThan(hull.bays); expect(hull.on.has(s)).toBe(false) })
    }
    expect(new Set(FIRST.order).size).toBe(FIRST.order.length)
  })

  test('is painted, stood on and walked over the same whether she grew there or was always so', () => {
    const steps = [0.1, 0.17, 0.4, 0.44, 0.58, 0.99].map((g) => hullOf(newYard(MAKERS.civ, 0), at(g), asFirst))
    let hull = steps[0]
    const look = { ...yardOf(0.1).yard.look }
    const plan = yardPlan(asFirst, () => hull)
    const grew = { sheets: new YardSheets(plan, () => ({ ...look, hull })), solid: Solid.of(plan) }
    const roads = new Roads(grew.solid)
    run(grew.sheets.make(SUN))
    for (const next of steps.slice(1)) {
      const where = changed(FIRST, hull, next)!
      hull = next
      grew.sheets.renew({ ...SHIP_BOX, left: where.x0 - 4, w: where.x1 - where.x0 + 8 })
      while (grew.sheets.due) {
        grew.sheets.mend(1000, () => undefined)
      }
      grew.solid.renew(where.x0, where.x1)
      roads.renew(where.x0, where.x1)
    }
    const fresh = new YardSheets(plan, () => ({ ...look, hull }))
    run(fresh.make(SUN))
    expect(Buffer.compare(Buffer.from(grew.sheets.closed.buffer), Buffer.from(fresh.closed.buffer))).toBe(0)
    const solid = Solid.of(yardPlan(asFirst, () => hull))
    const others = new Roads(solid)
    roads.toward(470, -239)
    others.toward(470, -239)
    for (let x = SHIP_BOX.left - 40; x < SHIP_BOX.left + SHIP_BOX.w; x += 3) {
      for (let y = -300; y < 200; y += 3) {
        if (grew.solid.hard(x, y) !== solid.hard(x, y) || roads.farFrom(x, y) !== others.farFrom(x, y)) {
          throw new Error(`other at ${x}, ${y}`)
        }
      }
    }
  }, 60000)
})

describe('a pilot at the yard', () => {
  test('fetches a plate by pointing at it, sets it and welds it on, and the ship is a step further', () => {
    const r = onYard(0.6)
    const { yard } = r
    const [on, grown] = [yard.hull.on.size, yard.hull.grown]
    weldsOne(r)
    expect(yard.hull.grown - grown).toBeCloseTo(WORTH, 9)
    expect(yard.hull.on.size).toBeGreaterThan(on)
    expect(r.kept.yard).toMatchObject({ own: 1, ship: 0 })
    expect(yard.folk.all.some((one) => one.hop > 0)).toBe(true)
    r.go(2)
    expect(r.scene.walker.body.mode).toBe('stand')
    expect(yard.jobs.map((k) => k.job)).toContain('hook')
    weldsOne(r, 'hook')
    expect(r.kept.yard!.own).toBe(2)
  }, 60000)

  test('sees his own ship past the first hint, low in the picture as he stands there', () => {
    const { scene, go } = onYard(0.6)
    go(2)
    const { dock } = scene.plan
    const cue = new HullCues(scene).all().find((k) => k.act === 'spring')!
    const at = placeOf({ w: 720, h: 450 }, cue)
    const ship = scene.onPicture(dock.x, dock.y)
    expect(at.x > ship.x + 25 || at.y > ship.y + dock.len / 2).toBe(true)
    expect(at.y + SHEET.h).toBeLessThan(450)
    expect(cue.to ?? cue.hang).toBeDefined()
  })

  test('climbs to her back when her side is pointed at, from her nose too', () => {
    const r = onYard(0.6)
    const { walker } = r.scene
    walker.put(613, Math.floor(FIRST.ridge(613)))
    r.go(0.5)
    r.click(900, FIRST.ridge(900) + 20)
    expect(walker.bound).toBe(true)
    r.go(14)
    expect(Math.abs(walker.body.x - 900)).toBeLessThan(8)
    expect(Math.abs(walker.body.y - FIRST.ridge(900))).toBeLessThan(4)
  })

  test('comes to an open gap from afar and welds at once if the button is still held', () => {
    const r = onYard(0.6)
    const { yard, scene: { walker } } = r
    const [seat] = yard.seats
    const { x } = middleOf(FIRST, seat)
    walker.put(x - 150, FIRST.ridge(x - 150))
    r.go(0.5)
    yard.plates.rim = new Rim(FIRST, seat)
    const left = yard.plates.rim.left
    r.lead(() => ({ x: x - 23, y: middleOf(FIRST, seat).y }), 12, () => yard.weld.flame !== null)
    expect(yard.weld.busy).toBe(true)
    expect(left).toBeGreaterThan(yard.plates.rim?.left ?? 0)
  })

  test('closes a gap with heat and with nothing else, only where the heat is', () => {
    const rim = new Rim(FIRST, openSeats(FIRST, hullOf(newYard(MAKERS.civ, 0), at(0.6), asFirst), 1)[0])
    const [first] = rim.way
    for (const force of ['cut', 'push', 'pull', 'water', 'grow', 'shock', 'ward'] as const) {
      expect(answerOf(rim, force, first)).toBe(false)
    }
    expect(rim.left).toBe(rim.way.length)
    expect(answerOf(rim, 'heat', { x: first.x - 40, y: first.y })).toBe(false)
    expect(answerOf(rim, 'heat', first)).toBe(true)
    expect(rim.left).toBeLessThan(rim.way.length)
    expect(rim.left).toBeGreaterThan(rim.way.length - 9)
    expect(answerOf(rim, 'heat', first)).toBe(false)
    rim.cool(1e4)
    expect(rim.bead[0]).toBeGreaterThan(0)
  })

  test('puts on her last plate: she lets go, leaves before his eyes, and he is never caught in anything', () => {
    const r = onYard(0.965)
    const { yard, scene: { walker } } = r
    run(yard.make(SUN))
    weldsOne(r)
    expect(yard.leaving?.t).not.toBeNull()
    expect(yard.jobs).toEqual([])
    const all = LEAVES.waits + LEAVES.backs + LEAVES.goes
    let away = 0
    for (let k = 0; k < (all + 8) * 60 && yard.leaving !== null; k++) {
      yard.paints(1000)
      r.go(1 / 60)
      away = Math.max(away, yard.leaving?.at.x ?? 0)
      expect(yard.weld.busy || walker.on.free(walker.body.x, walker.body.y)).toBe(true)
    }
    expect(yard.leaving).toBeNull()
    expect(away).toBeGreaterThan(FIRST.x1)
    expect(yard.hull.ship).toBe(1)
    expect(yard.hull.grown).toBeLessThan(0.1)
    expect(r.kept.yard).toMatchObject({ ship: 1, set: [] })
    settle(r)
    expect(walker.body.mode).toBe('stand')
    expect(walker.on.floorUnder(walker.body.x, walker.body.y - 1, 3)).not.toBeNull()
    const tail = yard.how.tail(yard.hull.bays) + 4
    const beyond = yard.folk.all.filter((one) => one.cord !== null || one.arc).filter((one) => one.x > tail)
    expect(beyond).toEqual([])
    expect(yard.jobs.length).toBeGreaterThan(0)
  }, 60000)
})

describe('whose yard it is', () => {
  const row = (civ: number, home: number, stage: number): number[] => {
    const out = new Array<number>(CIV_ROW_COLUMNS).fill(0)
    Object.assign(out, { 0: civ, 1: -1, 3: 2, 6: stage, 7: 9e8, 8: 5e8, 25: home })
    return out
  }
  const rows = (...of: number[][]): { civRows: Float64Array } => ({ civRows: Float64Array.from(of.flat()) })
  const system = { facts: { planets: [{ slot: 1 }, { slot: 2 }] } } as unknown as StorySystem

  test('is that of the people whose first world is here, once it has reached the stars and while it lives', () => {
    expect(CIV_FLAG.ice).toBeGreaterThan(0)
    const of = (...all: number[][]): number | null => makersAt(rows(...all) as never, 7, 40)?.civ ?? null
    expect(of(row(3, 40, STAGE.spacefaring))).toBe(3)
    expect(of(row(3, 41, STAGE.spacefaring))).toBeNull()
    expect(of(row(3, 40, STAGE.spacefaring - 1))).toBeNull()
    expect(of(row(3, 40, STAGE.ended))).toBeNull()
    expect(of(row(1, 41, STAGE.spacefaring), row(5, 40, STAGE.spacefaring))).toBe(5)
    expect(makersAt(rows(row(3, 40, STAGE.spacefaring)) as never, 7, 40)).toEqual(makersAt(rows(row(3, 40, STAGE.spacefaring)) as never, 7, 40))
  })

  test('stands once and stays, where nothing stood before', () => {
    const makers = { ...MAKERS, slot: 2, risen: 9e8 }
    const stands = standsAt(undefined, makers, system)!
    expect(stands).toMatchObject({ kind: 'yard', slot: 2, yard: { civ: MAKERS.civ, risen: 9e8, own: 0 } })
    expect(standsAt(stands, null, system)).toBe(stands)
    expect(standsAt(undefined, null, system)).toBeUndefined()
    const copy = copyOf(stands)
    copy.yard!.set.push(5)
    copy.yard!.own++
    expect(stands.yard).toMatchObject({ own: 0, set: [] })
  })
})

describe('she comes to a yard', () => {
  /* At the first star a people has a yard, its ship `grown` so far. */
  function there(grown: number): Rig {
    const r = storyRig()
    const now = (r.journey as unknown as { ports: { link: { frame: { worldYear: number } } } }).ports.link.frame?.worldYear ?? 0
    r.journey.makersOf = () => ({ ...MAKERS, risen: now - at(grown) })
    expect(inside(r.journey).resume(keptAt(r), 0)).toBe(true)
    expect(r.until(() => free(r))).toBe(true)
    return r
  }

  /* A yard is painted a few milliseconds a frame, which on a busy machine is many frames: with the clock stopped it is all there after one. */
  function paintsAtOnce(r: Rig): void {
    const clock = spyOn(performance, 'now').mockReturnValue(0)
    r.tick()
    clock.mockRestore()
    expect((postOf(r) as unknown as { whole: boolean }).whole).toBe(true)
  }

  test('sees all of it small, steps out at once while it closes in behind him, back in and away, and nothing ever jumps', () => {
    const r = there(0.6)
    const post = beside(r, 0.02)
    paintsAtOnce(r)
    const { scene: { flight } } = stayOf(r)
    const { dock } = yardPlan(asFirst, () => post.yard!.hull)
    /* Where the clamp stands in the picture, and how large all of it is. */
    const seen = (): number[] => {
      if (post.out) {
        const { x, y } = post.station.onPicture(dock.x, dock.y)
        return [x, y, post.station.eyes.z * 100]
      }
      const { lens } = flight
      return [lens.x(post.berth.x), lens.y(post.berth.y), post.berth.size(lens.z) * 100]
    }
    expect(r.until(() => post.berth.state === 'held', 300)).toBe(true)
    expect(post.berth.size(flight.lens.z)).toBeLessThan(0.4)
    /* A click beside it while the picture is still closing in does not let her go. */
    Object.assign(r.input, { mx: 5, my: 5, seen: true, clicked: true })
    r.tick()
    expect(post.berth.state).toBe('held')
    r.press('KeyE')
    let last: number[] | null = null
    let most = 0
    const watch = (): void => {
      const now = seen()
      most = Math.max(most, ...now.map((v, k) => Math.abs(v - (last ?? now)[k])))
      last = now
    }
    expect(r.until(() => { watch(); return post.out }, 60)).toBe(true)
    expect(post.berth.zoom.z).toBeLessThan(1)
    expect(r.until(() => { watch(); return post.berth.zoom.rests }, 600)).toBe(true)
    for (let k = 0; k < 60; k++) {
      r.tick()
      watch()
    }
    expect(seen()[2]).toBe(100)
    r.press('KeyE')
    expect(r.until(() => { watch(); return !post.out }, 600)).toBe(true)
    for (let k = 0; k < 120; k++) {
      r.tick()
      watch()
    }
    expect(most).toBeLessThan(12)
  }, 60000)

  test('and whose it is stays with what she has found', () => {
    const r = there(0.6)
    expect(postOf(r)?.yard).not.toBeNull()
    const { finds } = stayOf(r)
    expect(finds.station).toMatchObject({ kind: 'yard', yard: { civ: MAKERS.civ } })
  })
})
