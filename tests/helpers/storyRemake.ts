import { samplePlanet } from '../../src/surface'
import type { Ground, GroundAsk } from '../../src/story/land/ground/ground'
import { FORE, MIDDLE, WET } from '../../src/story/land/ground/ground.constants'
import { Here } from '../../src/story/land/here'
import { SHIP } from '../../src/story/land/land.constants'
import { footSpots } from '../../src/story/land/view/ship/lander'
import { Floor } from '../../src/story/land/way/floor'
import { SQUARE } from '../../src/story/land/way/way.constants'
import { CLIMB } from '../../src/story/land/pilot/pilot.constants'
import { RiverLog } from '../../src/story/river/keep/log'
import { RiverBook } from '../../src/story/river/keep/book'
import { apart } from '../../src/story/village/lay/lie'
import { clearOf } from '../../src/story/village/lay/plot'
import { CLEAR, STONE } from '../../src/story/village/village.constants'
import type { Hut, Plot } from '../../src/story/village/village'
import { farming, greenPrep, peopleWith } from './storyGround'
import { bake, keyOf, wild } from './storyRiver'

export const coldPrep = { ...greenPrep, planet: samplePlanet('frozen', 4242), cls: 'frozen' as const, tempK: 220 }
export const PREPS = { frozen: coldPrep, temperate: greenPrep }
export type World = keyof typeof PREPS

/* A missing cell this near to the shore of the live water is the fringe of a bank. */
const FRINGE = 4
/* So far about a house its eaves and what is stacked by it reach. */
const YARD = 12
/* So long a river may take to come to rest. */
const REST = 150

/* A lake let out on the page and run to its rest, and the same ground made anew as the save and the worker do it. */
export function letOut(world: World, cell: number, people = true) {
  const prep = PREPS[world]
  const bare = bake(cell, { prep })
  if (bare.lake === undefined) {
    return null
  }
  const ask: Partial<GroundAsk> = { prep, people: people ? peopleWith([farming(bare.spot, { era: 1 })]) : null }
  const g = bake(cell, ask)
  const all = wild(g)
  const stone = all.rivers.stone!
  const mouth = { ...stone.at }
  all.go(3.2, () => stone.hit({ force: stone.ice ? 'heat' : 'push', at: mouth, dir: { x: 1, y: 0 }, reach: 19, strength: 1, by: 'pilot' }, 1 / 30))
  let took = 3.2
  for (; took < REST && all.rivers.live.some(({ s }) => s.runs); took += 4) {
    all.go(4)
  }
  all.go(14)
  const lake = all.rivers['tarn']!.cells
  /* What stands in the water stands higher than its bed. */
  const built = [...g.stones.map((k) => ({ ...k, r: k.r * 2 + 2 })), ...hutsOf(g).map((h) => ({ ...h, r: h.r + 2 }))]
  const climbs = all.rivers.live.reduce((most, { s }) => {
    let low = Infinity
    s.way.forEach((k, n) => {
      low = s.breaks.includes(n) ? Infinity : low
      if (built.some((q) => apart(q, k) < q.r)) {
        return
      }
      const high = g.floor[Math.round(k.row) * g.w + Math.round(k.col)]
      most = Math.max(most, high - low)
      low = Math.min(low, high)
    })
    return most
  }, 0)
  all.rivers.leave()
  const log = new RiverLog()
  log.restore(JSON.parse(JSON.stringify(all.log.state ?? [])) as RiverLog['state'])
  const rivers = new RiverBook(log, () => 0).of(keyOf(g)).map(({ id, course, spot, years, homes }) => ({ id, course, spot, years, ...(homes === undefined ? {} : { homes }) }))
  return { world, cell, bare, g, ask, rivers, rests: took < REST, climbs, lake }
}

export function remake({ cell, ask, rivers }: { cell: number; ask: Partial<GroundAsk>; rivers: GroundAsk['rivers'] }): Ground {
  return bake(cell, { ...ask, rivers })
}

/* How far each cell lies from the nearest one that is not so, up to `most`. */
function within(g: Ground, is: (o: number) => boolean, most: number): Uint8Array {
  const all = g.wet.length
  const off = new Uint8Array(all).fill(most + 1)
  let line: number[] = []
  for (let o = 0; o < all; o++) {
    if (!is(o)) {
      off[o] = 0
      line.push(o)
    }
  }
  for (let d = 1; d <= most; d++) {
    const next: number[] = []
    for (const o of line) {
      for (const j of [o + 1, o - 1, o + g.w, o - g.w]) {
        if (j >= 0 && j < all && off[j] > d) {
          off[j] = d
          next.push(j)
        }
      }
    }
    line = next
  }
  return off
}

/* Whether any water lies under something round of so many cells. */
function isWetUnder(g: Ground, col: number, row: number, r: number): boolean {
  for (let j = -Math.ceil(r * FORE); j <= r * FORE; j++) {
    for (let i = -Math.ceil(r); i <= r; i++) {
      if (Math.hypot(i, j / FORE) <= r && g.wet[(Math.round(row) + j) * g.w + Math.round(col) + i] > 0) {
        return true
      }
    }
  }
  return false
}

const hutsOf = (g: Ground): Hut[] => [...g.hamlets, ...g.ruins].flatMap((k) => k.huts)
const newIn = (g: Ground, than: Ground): Hut[] => hutsOf(g).filter((h) => !hutsOf(than).some((q) => apart(h, q) < 0.6))
const fieldsOf = (g: Ground): Plot[] => [...g.hamlets, ...g.ruins].flatMap((k) => k.plots)

export function overlaps(g: Ground): number {
  const huts = hutsOf(g)
  return huts.reduce((n, a, k) => n + huts.slice(k + 1).filter((b) => apart(a, b) < a.r + b.r).length, 0)
}

/* All the ground he can walk to from where she comes down, a mark for each square. */
export function walks(g: Ground): Uint8Array {
  const here = new Here()
  here.ground = g
  const floor = new Floor(here, { wet: WET.knee, step: CLIMB.up })
  floor.renew(() => false)
  const out = new Uint8Array(floor.col.length)
  const from = floor.near(MIDDLE)
  if (from < 0) {
    return out
  }
  while (!floor.spread(from, 1e9)) {
    continue
  }
  floor.part.forEach((p, o) => (out[o] = p === floor.part[from] ? 1 : 0))
  return out
}

export interface Differs {
  water: number
  /* Water of the live ground that is dry now, farther in than the fringe; and new water farther out than it. */
  lost: number
  flooded: number
  beds: number
  /* Stones that are new, gone though no water came to them, or left in the water. */
  stonesCame: number
  stonesGone: number
  stonesWet: number
  /* Houses that are gone or moved though no water came to them, those left in water, and pairs over each other. */
  houses: number
  drowned: number
  over: number
  /* Squares one could walk to and can no more, and the other way round, away from the water's edge and from what the river moved. */
  shut: number
  opened: number
  /* Wet cells at the ship's feet, live or remade. */
  feet: number
}

export function compare(a: Ground, b: Ground): Differs {
  const deepA = within(a, (o) => a.wet[o] > 0, FRINGE)
  const dryA = within(a, (o) => a.wet[o] === 0, FRINGE)
  /* A house or a stone that the water ran over stands on in it until its ground is made anew; then it covers it, with its eaves and its woodpile. */
  const has = (all: readonly Ground['stones'][number][], k: Ground['stones'][number]): boolean => all.some((q) => q.col === k.col && q.row === k.row)
  const stands = [...hutsOf(a).map((h) => ({ ...h, r: h.r + YARD })), ...a.stones.filter((k) => !has(b.stones, k)).map((k) => ({ ...k, r: k.r * 2 + 2 }))]
  const isUnder = (o: number): boolean => stands.some((h) => apart(h, { col: o % a.w, row: Math.floor(o / a.w) }) < h.r)
  let water = 0
  let lost = 0
  let flooded = 0
  let beds = 0
  for (let o = 0; o < a.wet.length; o++) {
    water += a.wet[o] > 0 ? 1 : 0
    lost += a.wet[o] > 0 && b.wet[o] === 0 && deepA[o] > FRINGE && !isUnder(o) ? 1 : 0
    flooded += a.wet[o] === 0 && b.wet[o] > 0 && dryA[o] > FRINGE && !isUnder(o) ? 1 : 0
    beds += a.wet[o] > 0 && b.wet[o] > 0 && Math.abs(a.floor[o] - b.floor[o]) > 2 && !isUnder(o) ? 1 : 0
  }
  /* Where the river took a house or a field they build and till anew: the stones leave the new place and lie on the old one again. */
  const isTaken = (g: Ground, than: Ground, k: Ground['stones'][number]): boolean => {
    const huts = newIn(g, than)
    const plots = fieldsOf(g).filter((p) => !fieldsOf(than).some((q) => apart(p, q) < 1))
    return huts.some((h) => apart(h, k) < h.r + CLEAR.hut + k.r + 1 || apart(h.out, k) < CLEAR.out + k.r + 1) || plots.some((p) => !clearOf(p, k, CLEAR.plot + k.r + 1))
  }
  const stonesCame = b.stones.filter((k) => !has(a.stones, k) && !isTaken(a, b, k)).length
  const stonesGone = a.stones.filter((k) => !has(b.stones, k) && !isWetUnder(a, k.col, k.row, k.r + 1) && !isTaken(b, a, k)).length
  const stonesWet = b.stones.filter((k) => isWetUnder(b, k.col, k.row, k.r) && !(has(a.stones, k) && isWetUnder(a, k.col, k.row, k.r + 1))).length
  const after = hutsOf(b)
  const houses = hutsOf(a).filter((h) => !isWetUnder(a, h.col, h.row, h.r + 1) && !after.some((k) => apart(k, h) < 0.6)).length
  const drowned = after.filter((h) => isWetUnder(b, h.col, h.row, h.r - 4)).length
  const wasTo = walks(a)
  const isTo = walks(b)
  const cols = Math.ceil(a.w / SQUARE.col)
  /* What the one has and the other not: houses, stones and the tall stone by the fire, which stands clear of what is tilled. */
  const tall = (g: Ground) => [...g.hamlets, ...g.ruins].flatMap((h) => (h.stone === null ? [] : [{ ...h.stone, r: STONE.r }]))
  const moved = [[a, b], [b, a]].flatMap(([g, than]) => [...newIn(g, than), ...g.stones.filter((k) => !has(than.stones, k)), ...tall(g).filter((k) => !has(tall(than), k))])
  const isChanged = (o: number): boolean => {
    const at = { col: (o % cols) * SQUARE.col, row: Math.floor(o / cols) * SQUARE.row }
    return moved.some((k) => apart(k, at) < k.r + FRINGE * 4) || [a, b].some((g) => isWetUnder(g, at.col, at.row, FRINGE + 2))
  }
  let shut = 0
  let opened = 0
  wasTo.forEach((k, o) => {
    shut += k === 1 && isTo[o] === 0 && !isChanged(o) ? 1 : 0
    opened += k === 0 && isTo[o] === 1 && !isChanged(o) ? 1 : 0
  })
  const feet = [{ x: 0, y: 0 }, ...footSpots(-Math.PI / 2, SHIP.len)].filter((f) => [a, b].some((g) => g.wet[Math.round(MIDDLE.row + f.y * FORE) * g.w + Math.round(MIDDLE.col + f.x)] > 0)).length
  return { water, lost, flooded, beds, stonesCame, stonesGone, stonesWet, houses, drowned, over: overlaps(b), shut, opened, feet }
}
