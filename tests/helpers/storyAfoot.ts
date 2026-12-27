import type { RigPrep } from '../../src/render/closeBodyRig'
import type { Gear } from '../../src/story/gear/gear'
import { Input } from '../../src/story/flight/input'
import { Needs } from '../../src/story/flight/needs'
import { Finds, noFinds } from '../../src/story/hands/finds'
import { Works } from '../../src/story/hands/works'
import { noYard } from '../../src/story/hands/yard/yard'
import { Afoot } from '../../src/story/land/afoot'
import { Puffs } from '../../src/story/land/craft/puffs'
import { Shuttle } from '../../src/story/land/craft/shuttle'
import { bakeGround } from '../../src/story/land/ground/bakeGround'
import type { Ground } from '../../src/story/land/ground/ground'
import { Here } from '../../src/story/land/here'
import { MAP } from '../../src/story/land/spot'
import { Tracks } from '../../src/story/land/view/tracks'
import type { Will } from '../../src/story/land/will'
import { samplePlanet } from '../../src/surface'
import { NEUTRAL_LOOK } from '../../src/surface/look'
import { noFolk } from './storyFolk'

export const DT = 1 / 60
const PREP: RigPrep = { planet: samplePlanet('barren', 77), cls: 'barren', starSeed: 77, seedIndex: 1, tempK: 300, look: { ...NEUTRAL_LOOK } }
const BAKED = bakeGround({ prep: PREP, cell: 30 * MAP.cols + 60, find: true, people: null, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0 })

/* Flat dry land, but for what `lay` says of a cell: how high it is and how wet. */
export function madeGround(lay: (col: number, row: number) => { top?: number; wet?: number }): Ground {
  const top = new Int16Array(BAKED.top.length)
  const wet = new Uint8Array(BAKED.wet.length)
  for (let k = 0; k < top.length; k++) {
    const at = lay(k % BAKED.w, Math.floor(k / BAKED.w))
    top[k] = at.top ?? 0
    wet[k] = at.wet ?? 0
  }
  return { ...BAKED, top, floor: top, wet, cell: BAKED.cell.map((_, k) => k), stones: [] }
}

/* The pilot out on a ground of ours, with springs, his ship at `door` and nothing lying about. */
export function afootOn(ground: Ground, at: { col: number; row: number }, springs = true, calm = false, gear?: Gear) {
  const here = new Here()
  here.ground = ground
  const ship = new Shuttle()
  ship.z.put(0)
  const puffs = new Puffs()
  const tracks = new Tracks()
  const afoot = new Afoot(here, ship, puffs, tracks, () => false, { springs }, calm)
  const { pilot } = afoot
  const works = new Works({ here, ship, pilot, needs: new Needs(), finds: new Finds(noFinds(null)), puffs, tracks, yard: noYard(), worldOf: () => null, folk: noFolk(), water: () => null, sow: () => undefined, gear })
  pilot.put(at, null)
  const input: Input = Object.assign(Object.create(Input.prototype), { mx: -999, my: -999, held: false, down: () => 0, took: () => false })
  /* Whether the pointer is on his ship. */
  const over = { ship: false }
  const step = (will: Partial<Will> = {}): boolean => {
    const { x = 0, y = 0 } = will
    return afoot.step(DT, { x, y, keys: x !== 0 || y !== 0, click: null, held: input.held, rise: false, act: false, rest: false, ...will }, input, works, () => over.ship)
  }
  const run = (s: number, will: Partial<Will> = {}): boolean => {
    let home = false
    for (let k = 0; k < s / DT; k++) {
      home ||= step(will)
    }
    return home
  }
  /* He leaps and comes down: how far and how high he went, and for how long. */
  const leap = (will: Partial<Will> = {}): { far: number; high: number; s: number } => {
    const from = pilot.col
    let high = 0
    let s = 0
    step({ ...will, act: true })
    for (; pilot.aloft && s < 9; s += DT) {
      high = Math.max(high, pilot.climb)
      step(will)
    }
    return { far: Math.abs(pilot.col - from), high, s }
  }
  return { here, ship, afoot, pilot, works, input, over, step, run, leap }
}
