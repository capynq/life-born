import { describe, expect, test } from 'bun:test'
import { Finds, noFinds } from '../src/story/hands/finds'
import { SEAM } from '../src/story/hands/hands.constants'
import { layWay, Seam } from '../src/story/hands/weld/seam'
import { knobPlace } from '../src/story/knob/knobPlace'
import { knobOf, knobSeed, knobSpot } from '../src/story/knob/knobSpot'
import { Knobs, type Knob } from '../src/story/knob/knobs'
import { Lore } from '../src/story/lore/lore'
import { hash } from '../src/story/base/math'
import { PARTS } from '../src/story/flight/ship.constants'
import { Screen } from '../src/story/base/screen'
import { SHIP } from '../src/story/land/land.constants'
import { paintLander } from '../src/story/land/view/ship/lander'
import { newWear } from '../src/story/paint/shipWear'
import { MIDDLE } from '../src/story/land/ground/ground.constants'
import { afootOn, DT, madeGround } from './helpers/storyAfoot'

const FLAT = madeGround(() => ({}))
const WAYS = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]] as const

/* A player who welds with the keys: from a side of her, and pushing round the seam one way or the other, a little early or late at each bend. `lies`: his pointer rests so far from the plate's middle, and leads his tools. */
function weld(who: number, lies?: number): Knob | null {
  const s = afootOn(FLAT, { col: MIDDLE.col + (hash(who, 1) - 0.5) * 34, row: MIDDLE.row + 16 + hash(who, 2) * 10 })
  const { hands } = s.works
  const seam = new Seam('window', { kind: 'iron', shape: who % 4, id: -1 })
  hands.spots.seams.push(seam)
  s.pilot.turn(hash(who, 3) - 0.5, -hash(who, 4))
  const turn = hash(who, 5) < 0.5 ? 1 : -1
  let way = Math.floor(hash(who, 6) * 8)
  let shut = 0
  const at = hands.spots.at('window')
  const hand = lies === undefined ? { x: -999, y: -999 } : { x: at.x + lies, y: at.y, leads: true }
  for (let k = 0; k < 60 / DT && seam.left > 0; k++) {
    const left = seam.left
    const [x, y] = WAYS[way]
    hands.step(DT, { ...hand, held: false, key: true, pressed: false, tooled: !hands.busy, wx: x, wy: y })
    shut = seam.left < left ? 0 : shut + DT
    if (shut > 0.12 + 0.2 * hash(who + k, 7)) {
      way = (way + turn + 8) % 8
      shut = 0
    }
  }
  return s.works.bench.finds.lore.knobs.list[0] ?? null
}

test('the keys lead the flame round the plate, though the pointer lies on it or beside it', () => {
  for (const lies of [0, 5, 30]) {
    for (let who = 0; who < 6; who++) {
      expect([lies, who, weld(who, lies) !== null]).toEqual([lies, who, true])
    }
  }
})

describe('the knob a seam ends in', () => {
  test('is where this hand closed it: forty who weld with the keys leave it all round the plate', () => {
    const all = Array.from({ length: 40 }, (_, k) => weld(k)).filter((k) => k !== null)
    expect(all.length).toBeGreaterThan(35)
    const places = new Map<number, number>()
    for (const { at } of all) {
      const eighth = Math.floor(at * 16)
      places.set(eighth, (places.get(eighth) ?? 0) + 1)
    }
    expect(places.size).toBeGreaterThanOrEqual(9)
    expect(Math.max(...places.values())).toBeLessThan(all.length * 0.3)
  })

  test('stays when the seam itself has cooled and gone', () => {
    const s = afootOn(FLAT, { col: MIDDLE.col, row: MIDDLE.row + 20 })
    const seam = new Seam('engine', { kind: 'iron', shape: 6, id: -1 })
    s.works.hands.spots.seams.push(seam)
    const way = layWay(6)
    const h = s.works.hands.spots.at('engine')
    s.works.hands.torch.light(seam, { x: h.x + way[5].x, y: h.y + way[5].y })
    for (let k = 0; k < 2 * way.length && seam.left > 0; k++) {
      const q = way[(k + 5) % way.length]
      for (let i = 0; i < 6; i++) {
        s.works.hands.use.step(DT, { x: h.x + q.x, y: h.y + q.y, held: true, key: false, wx: 0, wy: 0 })
      }
    }
    expect(seam.left).toBe(0)
    const { list } = s.works.bench.finds.lore.knobs
    expect(list).toEqual([{ part: 'engine', shape: 6, at: seam.end }])
    for (let t = 0; t < SEAM.gone + 1; t += DT) {
      s.works.hands.step(DT, { x: -999, y: -999, held: false, key: false, pressed: false, wx: 0, wy: 0 })
      s.works.hands.rest(DT)
    }
    expect(s.works.hands.spots.seams.length).toBe(0)
    expect(list.length).toBe(1)
    const at = knobSpot(list[0])
    expect(Math.min(...way.map((q) => Math.hypot(q.x - at.x, q.y - at.y)))).toBeLessThan(0.01)
  })

  test('goes with the pilot from star to star and through a save', () => {
    const lore = new Lore()
    lore.knobs.add({ part: 'window', shape: 3, at: 0.412 })
    lore.grown.springs = true
    expect(new Finds(noFinds(null), lore).lore.knobs.list).toEqual(lore.knobs.list)
    const back = new Lore()
    back.restore(structuredClone(JSON.parse(JSON.stringify(lore.state))))
    expect(back.state).toEqual(lore.state)
    expect(back.knobs.list).toEqual([{ part: 'window', shape: 3, at: 0.412 }])
    back.restore({ kinds: [], acts: {} })
    expect(back.knobs.list).toEqual([])
  })

  test('sits on her metal and never beside her, whichever way she stands', () => {
    const NONE = 0xff123456
    const s = afootOn(FLAT, { col: MIDDLE.col, row: MIDDLE.row + 40 })
    const { ship, here } = s
    const p = new Screen()
    p.size(160, 160, false)
    Object.assign(here.view, { cx: ship.col, cy: ship.row, sx: 80, sy: 80 })
    let moved = 0
    for (let turn = 0; turn < 12; turn++) {
      ship.heading = (turn / 12) * Math.PI * 2
      p.px32.fill(NONE)
      paintLander(p, { x: here.x(ship.col), y: here.y(ship.row, ship.col), z: SHIP.leg, heading: ship.heading, bank: 0, len: SHIP.len, tilt: 1, legs: 0, sun: { x: 0.8, y: 0.6, z: 0.5 }, door: 0, heat: 0, tip: 0, moss: 0, home: 0 }, newWear(), 0)
      for (const part of PARTS) {
        const plate = s.works.hands.spots.at(part)
        for (const at of [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9]) {
          const k = { part, shape: 2, at }
          const q = knobPlace(s.works, k)
          const on = knobSpot(k)
          moved += Math.hypot(q.x - plate.x - on.x, q.y - plate.y - on.y) > 1.5 ? 1 : 0
          for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            expect(p.px32[(Math.round(here.flat(q.y)) + j) * p.w + Math.round(here.x(q.x)) + i]).not.toBe(NONE)
          }
        }
      }
    }
    expect(moved).toBeGreaterThan(20)
  })

  test('two on one part, and a third plate covers the first', () => {
    const knobs = new Knobs()
    const of = (at: number): Knob => ({ part: 'legs', shape: 1, at })
    knobs.add({ part: 'fins', shape: 2, at: 0.5 })
    for (const at of [0.1, 0.2, 0.3]) {
      knobs.add(of(at))
    }
    expect(knobs.list.map((k) => k.at)).toEqual([0.5, 0.2, 0.3])
  })

  test('its drawing in the scan is made from the plate and the place alone', () => {
    for (const k of [{ shape: 0, at: 0 }, { shape: 7, at: 0.412 }, { shape: 3, at: 1 }]) {
      const back = knobOf(knobSeed({ part: 'legs', ...k }))
      expect(back.shape).toBe(k.shape)
      expect(Math.abs(back.at - k.at)).toBeLessThan(0.002)
    }
  })
})
