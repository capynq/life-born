import { describe, expect, test } from 'bun:test'
import { Needs } from '../src/story/flight/needs'
import type { Flight } from '../src/story/flight/flight'
import type { GlobeClient } from '../src/story/globes/globeClient'
import { GROWTHS } from '../src/story/grow/grow.constants'
import { Finds, noFinds } from '../src/story/hands/finds'
import type { Thing } from '../src/story/hands/things/load'
import { furnish } from '../src/story/hands/yard/yard'
import { placesOf, type Place } from '../src/story/grow/places'
import { WorldMarks } from '../src/story/grow/worldMarks'
import { layBed } from '../src/story/land/ground/bakeGround'
import { MIDDLE } from '../src/story/land/ground/ground.constants'
import { groundWorldOf } from '../src/story/land/ground/groundWorld'
import type { Cell } from '../src/story/land/here'
import { LUMP_ID } from '../src/story/yonder/yonder.constants'
import { afootOn, DT } from './helpers/storyAfoot'
import { farOf, groundOf, prepOf, pull } from './helpers/storyCleft'

const SEED = 77
const PULL = 133
const G = groundOf('barren', SEED, 30 * 128 + 60, { south: false, pull: PULL })
const KEY = { sysId: 5, slot: 1, moon: 0, spot: G.spot }
const KEYS = { x: -999, y: -999, held: false, key: false, pressed: false, wx: 0, wy: 0 }

const findsOf = (kinds = 0): Finds => {
  const finds = new Finds({ ...noFinds(null), cleft: { slot: 1, moon: 0, south: false, spot: G.spot } })
  finds.lore.grown.springs = true
  for (let k = 0; k < kinds; k++) {
    finds.lore.note('ground', `kind${k}`)
  }
  return finds
}
const lies = (finds: Finds, { grown } = new Needs()): Thing[] => furnish(G, prepOf('barren', SEED), KEY, finds, grown).things
const lumpOf = (things: readonly Thing[]): Thing => {
  const lump = things.find((k) => k.kind === 'gleam')
  if (lump === undefined) {
    throw new Error('no lump')
  }
  return lump
}

/* He stands on that ground with what lies there, and presses the key of the hands once. */
function out(finds: Finds, at: Cell) {
  const s = afootOn(G, { col: at.col, row: at.row })
  Object.assign(s.works.bench, { finds, yard: furnish(G, prepOf('barren', SEED), KEY, finds, s.works.bench.needs.grown) })
  s.afoot.springs.leap.pull = PULL
  const hands = (seconds: number, reach: Partial<typeof KEYS> = {}): void => {
    for (let t = 0; t < seconds; t += DT) {
      s.works.hands.step(DT, { ...KEYS, ...reach })
      s.works.hands.rest(DT)
    }
  }
  const press = (): void => {
    hands(DT)
    s.works.hands.step(DT, { ...KEYS, key: true, pressed: true })
    hands(0.3)
  }
  return { ...s, hands, press }
}

describe('the gleaming lump', () => {
  test('lies on the last rock of the cleft, and there again until she has it', () => {
    const finds = findsOf()
    const lump = lumpOf(lies(finds))
    const last = G.yonder?.isles.at(-1) as Cell
    expect(lump.id).toBe(LUMP_ID)
    expect(farOf(lump, last)).toBeLessThan(20)
    const s = out(finds, { col: lump.col - 6, row: lump.row + 2 })
    s.press()
    expect(s.works.hands.held.item?.kind).toBe('gleam')
    const needs = new Needs()
    expect(lies(finds, needs).some((k) => k.kind === 'gleam')).toBe(true)
    needs.grown.grow('jump')
    expect(lies(finds, needs).some((k) => k.kind === 'gleam')).toBe(false)
  })

  test('is no burden: with it he leaps farther than with free hands, and with iron not at all', () => {
    const { isles = [] } = G.yonder ?? {}
    const far = (kind: 'gleam' | 'iron' | null): number => {
      const s = out(findsOf(), { col: MIDDLE.col + 60, row: MIDDLE.row })
      s.works.bench.yard.things.length = 0
      if (kind !== null) {
        s.works.hands.held.raise({ kind, shape: 0, id: 990 }, s.pilot.col, s.pilot.row)
      }
      return s.leap({ x: 1 }).far
    }
    expect(isles.length).toBeGreaterThan(2)
    expect(far('gleam')).toBeGreaterThan(far(null) * 1.12)
    expect(far('iron')).toBeLessThan(2)
  })

  test('comes home with him over the islands by the mouse', () => {
    const finds = findsOf()
    const lump = lumpOf(lies(finds))
    const s = out(finds, { col: lump.col - 6, row: lump.row + 2 })
    s.press()
    const way = [...(G.yonder?.isles ?? [])].reverse()
    for (const to of way.slice(1)) {
      pull(s, to)
      expect(farOf(s.pilot, to)).toBeLessThan(12)
    }
    expect(s.works.hands.held.item?.kind).toBe('gleam')
  })

  test.each([-20, -60, -115])('thrown into the cleft where it is %d deep it comes up again in one arc, and lies a little in from the edge', (deep) => {
    const finds = findsOf()
    const s = out(finds, MIDDLE)
    let hole: Cell | null = null
    for (let row = 60; row < G.h - 60 && hole === null; row += 3) {
      for (let col = 200; col < G.w - 200 && hole === null; col += 3) {
        hole = Math.abs(G.top[row * G.w + col] - deep) < 6 ? { col, row } : null
      }
    }
    expect(hole).not.toBeNull()
    s.works.bench.yard.things.length = 0
    s.works.hands.loose.toss({ kind: 'gleam', shape: 0, id: LUMP_ID }, hole as Cell, { z: 6, vc: 0, vr: 0, vz: 0 })
    let back = 0
    let high = 0
    for (let t = 0; t < 6; t += DT) {
      s.hands(DT)
      const { air } = lumpOf(s.works.bench.yard.things)
      back += Number(air?.back === true && high <= 0 && air.vz > 0)
      high = air?.vz ?? 0
    }
    expect(back).toBe(1)
    const lump = lumpOf(s.works.bench.yard.things)
    expect(lump.air).toBeNull()
    for (const [i, j] of [[0, 0], [5, 0], [-5, 0], [0, 4], [0, -4]]) {
      expect(s.here.lost(lump.col + i, lump.row + j)).toBe(false)
    }
  })

  test('from right under the edge too', () => {
    const s = out(findsOf(), MIDDLE)
    const rim: Cell[] = []
    for (let row = 60; row < G.h - 60; row += 7) {
      for (let col = 60; col < G.w - 60; col += 7) {
        if (s.here.lost(col, row) && [[2, 0], [-2, 0], [0, 2], [0, -2]].some(([i, j]) => !s.here.lost(col + i, row + j))) {
          rim.push({ col, row })
        }
      }
    }
    expect(rim.length).toBeGreaterThan(20)
    const { things } = s.works.bench.yard
    for (const at of rim) {
      things.length = 0
      s.works.hands.loose.toss({ kind: 'gleam', shape: 0, id: LUMP_ID }, at, { z: 6, vc: 0, vr: 0, vz: 0 })
      s.hands(2.6)
      expect([at, things[0].air, s.here.lost(things[0].col, things[0].row)]).toEqual([at, null, false])
    }
  })

  test('is wanted at her engine once he has found enough, and lies in her hold until then', () => {
    const { finds: need } = GROWTHS.jump
    for (const [kinds, ready] of [[need - 1, false], [need, true]] as const) {
      const s = out(findsOf(kinds), MIDDLE)
      const { spots, hold } = s.works.hands
      const { grown } = s.works.bench.needs
      expect(spots.open('gleam')).toEqual(ready ? ['jump'] : [])
      hold.keep({ kind: 'gleam', shape: 0, id: LUMP_ID })
      expect(grown.pieces).toEqual(['gleam'])
      s.works.bench.yard.things.length = 0
      hold.offer()
      expect(s.works.bench.yard.things.map((k) => k.kind)).toEqual(ready ? ['gleam'] : [])
      expect(grown.pieces).toEqual(ready ? [] : ['gleam'])
      expect(grown.has('jump')).toBe(false)
    }
  })

  test('is marked on the disc where she will come down: the hoops first, then the lump, and no more once she has it', () => {
    const finds = findsOf()
    expect(finds.spotOn(1, 0)).toBe(G.spot)
    expect(finds.spotOn(2, 0)).toBeNull()
    const needs = new Needs()
    const flight = { needs, system: { facts: { planets: [{ slot: 1 }] } } } as unknown as Flight
    const marks = new WorldMarks(flight, { placesOn: () => [] } as unknown as GlobeClient, finds, 0) as unknown as { places(w: { id: number; planet: number; moon: number }): Place[] }
    const seen = (moon = 0): Place[] => marks.places({ id: 0, planet: 0, moon })
    const was = finds.state
    finds.lore.grown.springs = false
    expect(seen()).toEqual([{ kind: 'hoops', cell: G.spot }])
    finds.lore.grown.springs = true
    expect(seen()).toEqual([{ kind: 'gleam', cell: G.spot }])
    expect(seen(1)).toEqual([])
    needs.grown.grow('jump')
    expect(seen()).toEqual([])
    expect(finds.state).toEqual(was)
  })

  test('lies where the cleft is and on no other ground of that world, though a mark of iron leads there', () => {
    const prep = prepOf('barren', SEED)
    const ask = { prep, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0, find: true, marks: true, people: null, yonder: { south: false, pull: PULL } }
    const iron = placesOf(groundWorldOf(prep, 0), prep).find((k) => k.kind === 'iron')
    expect(iron).toBeDefined()
    const cell = iron?.cell ?? 0
    const home = (cell + 40) % 2048
    expect(layBed({ ...ask, cell, home }).yonder).toBeNull()
    expect(layBed({ ...ask, cell: home, home }).yonder).not.toBeNull()
    expect(layBed({ ...ask, cell, home: null }).yonder).not.toBeNull()
  })
})
