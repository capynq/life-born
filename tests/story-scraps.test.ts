import { describe, expect, test } from 'bun:test'
import type { RigPrep } from '../src/render/closeBodyRig'
import { Finds, noFinds } from '../src/story/hands/finds'
import { isLoose } from '../src/story/hands/things/strewn'
import { furnish, type Yard } from '../src/story/hands/yard/yard'
import { Needs } from '../src/story/flight/needs'
import { nearestShallow } from '../src/story/land/footing'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import type { Ground } from '../src/story/land/ground/ground'
import { FORE, WET } from '../src/story/land/ground/ground.constants'
import { Here, type Cell } from '../src/story/land/here'
import { Pilot } from '../src/story/land/pilot/pilot'
import { CLIMB } from '../src/story/land/pilot/pilot.constants'
import { MAP } from '../src/story/land/spot'
import { Floor } from '../src/story/land/way/floor'
import { Way } from '../src/story/land/way/way'
import { ARM } from '../src/story/hands/hands.constants'
import { asideOf, inHomes, overHomes } from '../src/story/village/homes'
import { apart } from '../src/story/village/lay/lie'
import type { People } from '../src/story/village/village'
import { samplePlanet } from '../src/surface'
import { LAND_RUNG } from '../src/surface/lifeGate'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { MODE } from '../src/systems/world/config'

const CELLS = MAP.cols * MAP.rows
const land = { mode: MODE.surface, habList: [], temp: new Float32Array(CELLS).fill(0.55), area: new Float32Array(CELLS), hab: new Uint8Array(CELLS), habCells: 0 } as unknown as People['land']
const VILLAGES = 30
const DT = 1 / 60
/* So long he walks at the most. */
const WALK_S = 20
const LIVELY = { ...NEUTRAL_LOOK, life: LAND_RUNG }

interface Lived {
  ground: Ground
  yard: Yard
  prep: RigPrep
}

const keyOf = (g: Ground) => ({ sysId: 1, slot: 0, moon: -1, spot: g.spot })
const iron = ({ things }: Yard) => things.filter((k) => k.kind === 'iron' && k.id >= 1000 && !isLoose(k.id))

function lived(n: number): Lived {
  const prep: RigPrep = { planet: samplePlanet('temperate', 4000 + n), cls: 'temperate', starSeed: 4000 + n, seedIndex: 1, tempK: 288, look: LIVELY }
  const cell = (22 + (n * 7) % 20) * MAP.cols + ((n * 37) % MAP.cols)
  const people = (at: number): People => ({ seed: 70 + n, hue: 12, lean: 0, land, villages: [{ id: 3, cell: at, size: 0.01 + (n % 5) * 0.012, era: 1, purpose: 1 }], ruins: [] })
  const bake = (at: number, folk: People | null): Ground => bakeGround({ prep, cell: at, find: true, people: folk, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0 })
  const { spot } = bake(cell, null)
  const ground = bake(spot, people(spot))
  return { ground, prep, yard: furnish(ground, prep, keyOf(ground), new Finds(noFinds(null)), new Needs().grown) }
}

const ALL = Array.from({ length: VILLAGES }, (_, n) => lived(n))

/* Seconds he walks from one place till he can reach the other, by the way he finds himself; null when he does not come there. */
function walked({ ground }: Lived, from: Cell, to: Cell): number | null {
  const here = new Here()
  here.ground = ground
  const pilot = new Pilot()
  pilot.put(from, { ...to })
  const way = new Way(new Floor(here, { wet: WET.knee, step: CLIMB.up }))
  const blocked = (col: number, row: number): boolean => inHomes(ground.hamlets, { col, row })
  for (let t = 0; t < WALK_S; t += DT) {
    way.lead(DT, pilot, blocked)
    pilot.step(DT, 0, 0, here, blocked)
    if (apart(pilot, to) < ARM.near) {
      return t
    }
  }
  return null
}

const landed = ({ ground }: Lived): Cell => {
  const here = new Here()
  here.ground = ground
  const stands = (at: Cell): boolean => here.at(at.col, at.row) >= 0 && here.wet(at.col, at.row) === 0 && !overHomes(ground.hamlets, at)
  return nearestShallow(here, asideOf(here, ground.hamlets[0], ground.trees, stands) ?? ground.hamlets[0].huts[0].out)
}

describe('iron by a village', () => {
  test('lies where he walks to it from his ship and from their doors, without a leap', () => {
    expect(ALL).toHaveLength(VILLAGES)
    for (const k of ALL) {
      const lies = iron(k.yard)
      expect(lies.length).toBeGreaterThanOrEqual(2)
      expect(lies.length).toBeLessThanOrEqual(3)
      const ship = landed(k)
      for (const q of lies) {
        expect(walked(k, ship, q)).not.toBeNull()
        expect(walked(k, k.ground.hamlets[0].huts[0].out, q)).not.toBeNull()
      }
    }
  }, 60_000)

  test('is in no house and on no field, and each piece by itself', () => {
    for (const { ground, yard } of ALL) {
      const lies = iron(yard)
      expect(lies.filter((q) => overHomes(ground.hamlets, q))).toEqual([])
      expect(new Set(yard.things.map((q) => q.id)).size).toBe(yard.things.length)
      expect(lies.every((q) => lies.every((r) => r === q || apart(q, r) > 40))).toBe(true)
    }
  })

  test('is a lump from the sky and the shreds of a probe', () => {
    const shapes = new Set(ALL.flatMap(({ yard }) => iron(yard).map((k) => k.shape)))
    expect([...shapes].sort()).toEqual([3, 4, 5, 6, 7])
    expect(ALL.every(({ yard }) => iron(yard).some((k) => k.shape < 6) && iron(yard).some((k) => k.shape >= 6))).toBe(true)
  })

  test('that was taken is gone, and the rest lies where it lay', () => {
    const { ground, prep, yard } = ALL[2]
    const [first, ...rest] = iron(yard)
    const finds = new Finds(noFinds(null))
    finds.take(keyOf(ground), first.id)
    expect(iron(furnish(ground, prep, keyOf(ground), new Finds(finds.state), new Needs().grown))).toEqual(rest)
  })

  test('is known by its number and its place once it was seen, and new finds of a village keep to numbers of their own', () => {
    const { ground, prep } = ALL[2]
    const finds = new Finds(noFinds(null))
    const key = keyOf(ground)
    const first = iron(furnish(ground, prep, key, finds, new Needs().grown))
    expect(finds.state.strewn?.map(({ id, col, row, spot }) => ({ id, col, row, spot }))).toEqual(first.map(({ id, col, row }) => ({ id, col, row, spot: ground.spot })))
    const again = new Finds(finds.state)
    again.back(key, { ...first[0], col: first[0].col + 9 })
    expect(iron(furnish(ground, prep, key, again, new Needs().grown)).map((k) => [k.id, k.col]).sort()).toEqual(first.map((k, n) => [k.id, k.col + (n === 0 ? 9 : 0)]).sort())
    expect(new Set(ALL.slice(0, 20).flatMap(({ yard }) => iron(yard).map((k) => k.id))).size).toBe(ALL.slice(0, 20).flatMap(({ yard }) => iron(yard)).length)
  })

  test('lies on this side of a wall of rock that nobody can climb', () => {
    let found = 0
    for (const { ground, prep } of ALL.slice(0, 8)) {
      const { hearth, reach } = ground.hamlets[0]
      const far = Math.max(reach + 24, 90)
      const off = (o: number): number => Math.hypot((o % ground.w) - hearth.col, (Math.floor(o / ground.w) - hearth.row) / FORE)
      const walled = { ...ground, strolls: undefined, top: ground.top.map((h, o) => (off(o) > far ? h + 40 : h)) }
      const lies = iron(furnish(walled, prep, keyOf(ground), new Finds(noFinds(null)), new Needs().grown))
      expect(lies.filter((q) => apart(q, hearth) > far + 3)).toEqual([])
      found += lies.length
    }
    expect(found).toBeGreaterThan(4)
  })

  test('is none of it where nobody lives', () => {
    const { ground, prep } = ALL[0]
    expect(iron(furnish({ ...ground, hamlets: [] }, prep, keyOf(ground), new Finds(noFinds(null)), new Needs().grown))).toEqual([])
  })
})
