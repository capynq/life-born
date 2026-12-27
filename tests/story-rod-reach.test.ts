import { expect, test } from 'bun:test'
import { hash } from '../src/story/base/math'
import { Gear } from '../src/story/gear/gear'
import { Needs } from '../src/story/flight/needs'
import { Finds, noFinds } from '../src/story/hands/finds'
import { Works } from '../src/story/hands/works'
import { noYard } from '../src/story/hands/yard/yard'
import { nearestEven } from '../src/story/land/footing'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { MIDDLE, WET } from '../src/story/land/ground/ground.constants'
import { Here, type Cell } from '../src/story/land/here'
import { SHIP } from '../src/story/land/land.constants'
import { EDGE, STEP_UP } from '../src/story/land/pilot/pilot.constants'
import { MAP } from '../src/story/land/spot'
import { Pilot } from '../src/story/land/pilot/pilot'
import { Puffs } from '../src/story/land/craft/puffs'
import { Shuttle } from '../src/story/land/craft/shuttle'
import { Tracks } from '../src/story/land/view/tracks'
import { footSpots } from '../src/story/land/view/ship/lander'
import { ROD } from '../src/story/rod/rod.constants'
import { samplePlanet } from '../src/surface'
import { noFolk } from './helpers/storyFolk'
import { greenPrep } from './helpers/storyGround'

/* Of 170 grounds these are the ones whose rod stands on an island of its own, away from where she first sets down. */
const ISLES = [[11, 'super-earth'], [55, 'temperate'], [63, 'temperate'], [112, 'temperate'], [161, 'temperate']] as const
const GRAIN = 2

/* All cells a foot gets to from one, with no leap. */
function walks(here: Here, from: Cell): (to: Cell) => boolean {
  const g = here.ground!
  const w = Math.floor(g.w / GRAIN)
  const at = ({ col, row }: Cell): number => Math.round(row / GRAIN) * w + Math.round(col / GRAIN)
  const seen = new Set([at(from)])
  for (const k of seen) {
    const [col, row] = [(k % w) * GRAIN, Math.floor(k / w) * GRAIN]
    for (const [i, j] of [[GRAIN, 0], [-GRAIN, 0], [0, GRAIN], [0, -GRAIN]]) {
      const [c, r] = [col + i, row + j]
      const inside = c >= EDGE.x && r >= EDGE.top && c <= g.w - EDGE.x && r <= g.h - EDGE.foot
      if (inside && here.wet(c, r) < WET.deep && !here.lost(c, r) && Math.abs(here.height(c, r) - here.height(col, row)) <= STEP_UP) {
        seen.add(at({ col: c, row: r }))
      }
    }
  }
  return (to) => seen.has(at(to))
}

test('a rod on an island of its own: his ship comes down beside it, and he walks the rest', () => {
  const gear = new Gear()
  gear.wear('line', 'belt2')
  for (const [n, cls] of ISLES) {
    const seed = 100 + n * 37
    const prep = { ...greenPrep, planet: samplePlanet(cls, seed), cls, starSeed: seed }
    const cell = Math.floor(12 + hash(n, 5) * 40) * MAP.cols + Math.floor(hash(n, 6) * MAP.cols)
    const here = new Here()
    here.ground = bakeGround({ prep, cell, find: n % 2 === 0, people: null, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0 })
    const works = new Works({ here, gear, ship: new Shuttle(), pilot: new Pilot(), needs: new Needs(), finds: new Finds(noFinds(null)), puffs: new Puffs(), tracks: new Tracks(), yard: noYard(), water: () => null, sow: () => undefined, worldOf: () => null, folk: noFolk() })
    works.arrive(here.ground, prep, { sysId: 1, slot: 1, moon: -1, spot: here.ground.spot })
    const rod = works.bench.yard.things.find((k) => k.kind === ROD)!
    const down = nearestEven(here, rod, footSpots(0, SHIP.len), works.full)
    const mine = walks(here, rod)
    expect([n, mine(MIDDLE), mine(down)]).toEqual([n, false, true])
  }
}, 60000)
