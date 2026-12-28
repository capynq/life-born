import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { ASK } from '../src/story/dash/answer/answer.constants'
import { SHEET } from '../src/story/hints/film/film.constants'
import { placeOf } from '../src/story/hints/film/reel'
import type { Cue } from '../src/story/hints/cue'
import { HATCH } from '../src/story/hints/hints.constants'
import { keyWay, mouseWay } from '../src/story/hints/manner'
import type { Body } from '../src/story/hints/near/clear'
import type { SkyCues } from '../src/story/hints/skyCues'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { canLand } from '../src/story/land/ground/groundWorld'
import type { Post } from '../src/story/station/post'
import { hung } from './helpers/beltRig'
import { alongside, begun, beside, outside, postOf, stayOf } from './helpers/postRig'
import { standInPage, type Rig } from './helpers/storyRig'

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

const waits = (r: Rig, frames: number): void => {
  for (let k = 0; k < frames; k++) {
    r.tick()
  }
}
/* Shift pressed afresh and held till its ring has filled. */
const leaves = (r: Rig): void => {
  r.press('ShiftLeft')
  r.keys.add('ShiftLeft')
  waits(r, 45)
  r.keys.delete('ShiftLeft')
}
const click = (r: Rig, x: number, y: number): void => {
  Object.assign(r.input, { mx: x, my: y, seen: true, clicked: true })
  r.tick()
  Object.assign(r.input, { clicked: false })
}

describe('the wheel at a station', () => {
  test.each([false, true])('out: %p, from him to all of it, to the whole system and back, and never off', (out) => {
    const { r, post } = out ? outside() : ((k) => ({ r: k, post: alongside(k) }))(begun())
    const { flight } = stayOf(r).scene
    const { zoom } = post.berth
    waits(r, 90)
    expect(zoom.z).toBe(1)
    const seen: number[] = []
    for (let k = 0; k < 6; k++) {
      r.wheel(-3)
      let was = zoom.z
      for (let n = 0; n < 70; n++) {
        r.tick()
        expect(zoom.z / was).toBeLessThan(1.2)
        expect(zoom.z / was).toBeGreaterThan(0.98)
        was = zoom.z
      }
      seen.push(zoom.z)
    }
    expect(seen.at(-1)).toBe(3)
    expect([post.berth.state, post.out, flight.whole.away]).toEqual(['held', out, false])
    for (let k = 0; k < 14 && !zoom.whole(false); k++) {
      r.wheel(3)
      waits(r, 70)
      expect(flight.whole.away).toBe(false)
    }
    expect(zoom.z).toBe(0.5)
    r.wheel(12)
    waits(r, 160)
    expect(flight.whole.open).toBe(true)
    expect([post.berth.state, post.out, zoom.z]).toEqual(['held', out, 0.5])
    r.wheel(-30)
    waits(r, 300)
    expect([flight.whole.away, zoom.z, post.out]).toEqual([false, 0.5, out])
    r.press('Escape')
    waits(r, 120)
    expect([zoom.z, post.berth.state]).toEqual([1, 'held'])
  }, 60000)

  test('from inside a room it leads on in one piece: she lies where she lay, as large as she was', () => {
    const { r, post } = outside()
    const { flight } = stayOf(r).scene
    const { station, berth } = post
    const { dock } = (station as unknown as { plan: { dock: { x: number; y: number } } }).plan
    waits(r, 30)
    station.walker.put(60, 30)
    waits(r, 120)
    expect(station.walker.inside).toBe(true)
    let last = { ...station.onPicture(dock.x, dock.y), z: station.eyes.z }
    for (let k = 0; k < 20 && !flight.whole.away; k++) {
      r.wheel(1)
      for (let n = 0; n < 40 && flight.lens.all === 0; n++) {
        last = { ...station.onPicture(dock.x, dock.y), z: station.eyes.z }
        r.tick()
      }
    }
    expect(flight.lens.all).toBeGreaterThan(0)
    expect(berth.size(flight.lens.z) / last.z).toBeCloseTo(1, 1)
    expect(Math.hypot(flight.lens.px - last.x, flight.lens.py - last.y)).toBeLessThan(6)
    r.press('Escape')
    waits(r, 200)
    expect([flight.whole.away, post.out, station.eyes.z]).toEqual([false, true, 0.5])
  }, 60000)

  test('a click and a held click leave it as near as it was', () => {
    const { r, post } = outside()
    waits(r, 60)
    r.wheel(-6)
    waits(r, 90)
    const { z } = post.berth.zoom
    expect(z).toBeGreaterThan(1)
    click(r, 500, 200)
    waits(r, 60)
    Object.assign(r.input, { held: true })
    waits(r, 60)
    Object.assign(r.input, { held: false })
    waits(r, 30)
    expect(post.berth.zoom.z).toBe(z)
  }, 60000)
})

describe('a click that misses', () => {
  test('does not cast her off from a station, a held Shift does, also from nearer than the flight has it', () => {
    const r = begun()
    const post = alongside(r)
    const { lens } = stayOf(r).scene.flight
    waits(r, 5)
    for (const [x, y] of [[lens.px + 150, lens.py + 20], [lens.px + 260, lens.py - 90], [30, 40]]) {
      click(r, x, y)
      waits(r, 20)
      expect([post.berth.state, post.out]).toEqual(['held', false])
    }
    r.wheel(-6)
    waits(r, 90)
    expect(post.shows).toBe(true)
    click(r, 30, 40)
    waits(r, 20)
    expect([post.berth.state, post.out]).toEqual(['held', false])
    r.press('KeyW')
    waits(r, 60)
    expect(post.berth.state).toBe('held')
    leaves(r)
    expect(r.until(() => post.berth.state === 'free', 200)).toBe(true)
    expect(post.shows).toBe(false)
  }, 60000)

  test('nor from a rock', () => {
    const { r, belt } = hung()
    waits(r, 60)
    click(r, 40, 60)
    waits(r, 20)
    expect([belt.mooring.state, belt.out]).toEqual(['held', false])
    r.press('KeyW')
    waits(r, 30)
    expect(belt.mooring.state).toBe('held')
    leaves(r)
    expect(belt.mooring.state).toBe('free')
  }, 60000)
})

describe('a station in her reach', () => {
  const hints = (r: Rig): string[] => stayOf(r).landings.cues().map((k) => k.act)

  test('is ringed, E brings her in, and E lets him out and back, each told by one hint with that key', () => {
    const r = begun()
    const post = beside(r, 1.6)
    expect(r.until(() => post.offer !== null, 600)).toBe(true)
    expect(hints(r)[0]).toBe('dock')
    expect(stayOf(r).landings.place).toBe('by')
    r.press('KeyE')
    waits(r, 2)
    expect(hints(r)).not.toContain('dock')
    expect(r.until(() => post.berth.state === 'held', 900)).toBe(true)
    expect(r.until(() => post.cues().length > 0, 600)).toBe(true)
    r.tick()
    expect(post.offer).toBeNull()
    expect(r.done.filter((k) => k === 'dock')).toEqual(['dock'])
    const [out, ...more] = stayOf(r).landings.cues()
    expect([out.act, more.length, keyWay(out), mouseWay(out)]).toEqual(['out', 0, HATCH, HATCH])
    r.press('KeyE')
    expect(r.until(() => post.out, 60)).toBe(true)
    waits(r, 30)
    r.press('KeyE')
    expect(r.until(() => !post.out, 300)).toBe(true)
  }, 60000)

  test('over a world with a ground, no landing is told while E still means the station', () => {
    const r = begun()
    const { landings, scene } = stayOf(r)
    const { system } = scene.flight
    const world = system.worlds.filter((w) => w.moon < 0 && canLand(rigPrepsOf(system)[w.id].prep)).sort((p, q) => q.r - p.r)[0]
    Object.assign((postOf(r) as Post).berth, { world })
    waits(r, 1)
    const post = beside(r, 0.6)
    expect(r.until(() => post.offer !== null, 600)).toBe(true)
    r.press('KeyE')
    let quiet = 0
    r.until(() => {
      if (post.calls.lit && post.offer === null && post.berth.state === 'free') {
        quiet++
        expect(hints(r)).not.toContain('land')
        expect(landings.place).not.toBe('over')
      }
      return post.berth.state !== 'free'
    }, 900)
    expect(quiet).toBeGreaterThan(5)
    expect(Math.hypot(scene.flight.ship.x - world.x, scene.flight.ship.y - world.y)).toBeLessThan(world.r * 2.5)
  }, 60000)

  test('and out of its reach, at its own star, E still lands her on the world under her', () => {
    const r = begun()
    const post = beside(r, 40)
    const { landings, scene } = stayOf(r)
    ;(landings as unknown as { touch: { globes: { turnOf(): number } } }).touch.globes.turnOf = () => 0
    const preps = rigPrepsOf(scene.flight.system)
    const world = scene.flight.system.worlds.filter((w) => canLand(preps[w.id].prep)).sort((a, b) => b.r - a.r)[0]
    scene.flight.put(world, { u: 0.3, v: 0 }, 0)
    waits(r, 60)
    scene.flight.put(world, { u: 0.3, v: 0 }, 0)
    waits(r, 1)
    expect(post.offer).toBeNull()
    r.press('KeyE')
    waits(r, 1)
    expect(landings.down).toBe(true)
  }, 60000)

  test('and from far off, or just after she left, it is not, and E does nothing', () => {
    const r = begun()
    const post = beside(r, 6)
    waits(r, 200)
    expect(post.offer).toBeNull()
    r.press('KeyE')
    waits(r, 2)
    expect(stayOf(r).scene.flight.pilot.goal).toBeNull()
  }, 60000)

  test('and once a held Shift has freed her and she stands there still, it is ringed again and E docks her', () => {
    const r = begun()
    const post = alongside(r)
    waits(r, 30)
    leaves(r)
    expect(post.berth.state).toBe('free')
    waits(r, 300)
    expect([post.berth.state, hints(r)[0], stayOf(r).landings.place]).toEqual(['free', 'dock', 'by'])
    r.press('KeyE')
    expect(r.until(() => post.berth.state === 'held', 200)).toBe(true)
  }, 60000)

  test('but she is not told to dock while W takes her away', () => {
    const r = begun()
    const post = alongside(r)
    waits(r, 30)
    leaves(r)
    r.press('KeyW')
    r.keys.add('KeyW')
    r.tick()
    let off = 0
    for (let k = 0; k < 240 && off < 0.17; k++) {
      r.tick()
      const { ship } = stayOf(r).scene.flight
      off = Math.hypot(ship.x - post.berth.x, ship.y - post.berth.y) / post.berth.world.r
      if (k > 6 && off < 0.17) {
        expect(post.offer).toBeNull()
      }
    }
    expect(off).toBeGreaterThanOrEqual(0.17)
  }, 60000)

  test('is ringed no more while he comes down on its world', () => {
    const r = begun()
    const post = beside(r, 1.6)
    expect(r.until(() => post.offer !== null, 600)).toBe(true)
    const { landings } = stayOf(r)
    landings.begin(post.berth.world, 0.4, 0.5)
    waits(r, 2)
    expect([landings.down, post.offer]).toEqual([true, null])
  }, 60000)

  test('is told of while her card is open too, and the two never lie over each other', () => {
    const r = begun()
    const post = beside(r, 1.6)
    expect(r.until(() => post.offer !== null, 600)).toBe(true)
    const { scene } = stayOf(r)
    const { lens } = scene.flight
    const cards = new Map<string, Body>()
    for (let k = 0; k < 9; k++) {
      r.press(ASK)
      waits(r, 3)
      const { of } = scene.voice?.answers ?? { of: null }
      if (of !== null) {
        cards.set(of, scene.voice?.stands as Body)
      }
      /* The same key shuts it, and soon after that goes on to the next. */
      r.press(ASK)
      waits(r, 0.2)
    }
    expect(cards.size).toBe(4)
    r.press(ASK)
    waits(r, 3)
    const open = scene.voice?.stands as Body
    const lies = (cue: Cue, card: Body): boolean => {
      const at = placeOf(lens, cue)
      return at.x < card.x + card.half && at.x + SHEET.w > card.x - card.half && at.y < card.y && at.y + SHEET.h > card.y - card.high
    }
    const told = stayOf(r).landings.cues()
    expect(told[0].act).toBe('dock')
    expect(told.filter((cue) => lies(cue, open)).map((cue) => cue.act)).toEqual([])
    const sky = (stayOf(r).landings as unknown as { told: { sky: SkyCues } }).told.sky
    for (const card of cards.values()) {
      for (let y = 40; y < lens.h - 30; y += 15) {
        for (let x = 60; x < lens.w - 60; x += 30) {
          expect(lies(sky.cues({ act: 'dock', x, y }, card)[0], card)).toBe(false)
        }
      }
    }
  }, 60000)

  test('a press made too far off does nothing once she comes into reach', () => {
    const r = begun()
    const post = beside(r, 8)
    waits(r, 200)
    r.press('KeyE')
    waits(r, 60)
    beside(r, 1.6)
    expect(r.until(() => post.offer !== null, 600)).toBe(true)
    waits(r, 60)
    expect([stayOf(r).scene.flight.pilot.goal, post.berth.state]).toEqual([null, 'free'])
  }, 60000)
})

describe('a press that did nothing where it was made', () => {
  test('out on a hull does not bring him back from the view of the whole system', () => {
    const { r, post } = outside()
    const { whole } = stayOf(r).scene.flight
    waits(r, 60)
    for (const code of ['KeyD', 'KeyW', 'Space']) {
      r.press(code)
    }
    waits(r, 60)
    for (let k = 0; k < 14 && !post.berth.zoom.whole(false); k++) {
      r.wheel(3)
      waits(r, 70)
    }
    expect(whole.away).toBe(false)
    r.wheel(12)
    waits(r, 160)
    expect([whole.open, post.out]).toEqual([true, true])
    r.press('KeyD')
    waits(r, 160)
    expect([whole.away, post.out]).toEqual([false, true])
  }, 60000)

  test('out on a rock does not take him aboard as he comes by, and at a rock E is his whatever else is near', () => {
    const { r, belt } = hung()
    waits(r, 60)
    r.press('KeyE')
    waits(r, 2)
    expect(belt.out).toBe(true)
    const { walker } = belt.rock as NonNullable<typeof belt.rock>
    const from = walker.body.x
    walker.body.x += 60
    r.press('KeyE')
    waits(r, 3)
    walker.body.x = from
    waits(r, 60)
    expect(belt.out).toBe(true)
    r.press('KeyE')
    waits(r, 2)
    expect(belt.out).toBe(false)
  }, 60000)
})
