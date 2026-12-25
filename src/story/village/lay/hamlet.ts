import { Draws } from '../../../render/closer/draws'
import { hash32 } from '../../../sim/rng'
import { PURPOSE } from '../../../systems/world/config'
import { WET } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import type { Hamlet, Hut, Plot, Village } from '../village'
import { HEARTH_SEEK, PLOTS, REACHED, STONE, WATER_REACH } from '../village.constants'
import { layHouses } from './houses'
import { apart, cellOf, footway, isEven, offBy, ringSearch, type Lie } from './lie'

/* The share of a piece of land that could be tilled. */
function tillable(lie: Lie, p: Plot): number {
  const mid = lie.top[cellOf(lie, p.col, p.row)]
  let good = 0
  let all = 0
  for (let a = -1; a <= 1; a += 0.25) {
    for (let b = -1; b <= 1; b += 0.5) {
      const at = onPlot(p, a * p.long, b * p.wide)
      const c = cellOf(lie, at.col, at.row)
      all++
      good += c >= 0 && lie.wet[c] === 0 && Math.abs(lie.top[c] - mid) <= PLOTS.even ? 1 : 0
    }
  }
  return good / all
}

/* The place `a` along a piece of tilled land and `b` across it. */
export const onPlot = (p: Plot, a: number, b: number): Cell => offBy(p, Math.cos(p.turn) * a - Math.sin(p.turn) * b, Math.sin(p.turn) * a + Math.cos(p.turn) * b)

/* The tilled land of a town that lives by it, outside its houses, each piece as the ground lets it. */
function layPlots(lie: Lie, hearth: Cell, huts: readonly Hut[], village: Village, draws: Draws): Plot[] {
  const plots: Plot[] = []
  if (village.purpose !== PURPOSE.farming) {
    return []
  }
  const wanted = PLOTS.least + (draws.next() < PLOTS.more ? 1 : 0)
  const lean = draws.next() * Math.PI
  for (let k = 0; k < PLOTS.tries && plots.length < wanted; k++) {
    const a = draws.next() * Math.PI * 2
    const d = PLOTS.from + draws.next() * (PLOTS.to - PLOTS.from) * (0.4 + (0.6 * k) / PLOTS.tries)
    const small = 0.7 + draws.next() * 0.5
    const plot: Plot = { ...offBy(hearth, Math.cos(a) * d, Math.sin(a) * d), long: PLOTS.long * small, wide: PLOTS.wide * (0.75 + draws.next() * 0.5), turn: lean + (draws.next() - 0.5) * 0.9, strip: PLOTS.strip * (0.8 + draws.next() * 0.5), seed: Math.floor(draws.next() * 0x7fffffff) }
    const free = huts.every((h) => clearOf(plot, h, h.r + PLOTS.apart)) && clearOf(plot, hearth, PLOTS.from * 0.45)
    if (free && plots.every((p) => apart(p, plot) > (p.long + plot.long) * 0.62 + PLOTS.apart) && tillable(lie, plot) > PLOTS.share && footway((col, row) => lie.wet[cellOf(lie, col, row)], hearth, plot, WET.shallow)) {
      plots.push(plot)
    }
  }
  return plots
}

/* A place for the bare stone: behind the fire as one sees it, clear of the houses and what is sown. */
function stoneBy(lie: Lie, hearth: Cell, huts: readonly Hut[], plots: readonly Plot[]): Cell | null {
  for (let far = STONE.from; far <= STONE.to; far += 4) {
    for (let k = 0; k < STONE.ways; k++) {
      const a = -Math.PI / 2 + 0.6 + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * ((Math.PI * 2) / STONE.ways)
      const at = offBy(hearth, Math.cos(a) * far, Math.sin(a) * far)
      const free = huts.every((h) => apart(h, at) > h.r + STONE.clear + STONE.half && apart(h.out, at) > STONE.r + STONE.clear) && plots.every((p) => clearOf(p, at, STONE.clear))
      if (free && isEven(lie, at, STONE.half, 2)) {
        return { col: Math.round(at.col), row: Math.round(at.row) }
      }
    }
  }
  return null
}

/* Whether a place lies at least `r` outside a piece of tilled land. */
export function clearOf(p: Plot, at: Cell, r: number): boolean {
  const x = at.col - p.col
  const y = (at.row - p.row) / (offBy(p, 0, 1).row - p.row)
  const a = Math.abs(x * Math.cos(p.turn) + y * Math.sin(p.turn))
  const b = Math.abs(-x * Math.sin(p.turn) + y * Math.cos(p.turn))
  return a > p.long + r || b > p.wide + r
}

/* Where one coming from a place steps onto a piece of tilled land. */
export function edgeOf(p: Plot, from: Cell): Cell {
  for (let k = 0; k < 1; k += 0.02) {
    const at = { col: p.col + (from.col - p.col) * k, row: p.row + (from.row - p.row) * k }
    if (clearOf(p, at, 0)) {
      return at
    }
  }
  return from
}

/* Whether there is land about a place from which one can walk over to it. */
function isReached(lie: Lie, at: Cell): boolean {
  const wetAt = (col: number, row: number): number => {
    const c = cellOf(lie, col, row)
    return c < 0 ? WET.deep : lie.wet[c]
  }
  let ways = 0
  for (let k = 0; k < REACHED.ways; k++) {
    const a = (k / REACHED.ways) * Math.PI * 2
    const from = offBy(at, Math.cos(a) * REACHED.far, Math.sin(a) * REACHED.far)
    ways += wetAt(from.col, from.row) === 0 && footway(wetAt, from, at, WET.knee) ? 1 : 0
  }
  return ways >= REACHED.least
}

/* A village of the sim laid out on the made ground about a place, always the same for the same town: about the fire it has kept, else not close to where she stood before it; null where there is no room for one. */
export function layHamlet(lie: Lie, { at, kept, stood }: { at: Cell; kept: Cell | null; stood: Cell | null }, village: Village, family: number, seed: number): Hamlet | null {
  const draws = new Draws(hash32(seed, village.id))
  const isHearth = (c: Cell): boolean => isEven(lie, c, HEARTH_SEEK.r, HEARTH_SEEK.even)
  const seek = (good: (c: Cell) => boolean): Cell | null => ringSearch(at, HEARTH_SEEK.step, HEARTH_SEEK.most, (c) => (stood === null || apart(c, stood) > HEARTH_SEEK.berth) && isHearth(c) && good(c))
  const hearth = kept !== null && isHearth(kept) ? kept : (seek((c) => isReached(lie, c)) ?? seek(() => true))
  if (hearth === null) {
    return null
  }
  const huts = layHouses(lie, hearth, village, family, draws)
  if (huts.length < HEARTH_SEEK.houses) {
    return null
  }
  const water = ringSearch(hearth, 6, WATER_REACH, (c) => {
    const o = cellOf(lie, c.col, c.row)
    return o >= 0 && lie.wet[o] > 0
  })
  const plots = layPlots(lie, hearth, huts, village, new Draws(hash32(seed, village.id + 13)))
  return {
    id: village.id, seed: hash32(seed, village.id + 7), hearth, stone: stoneBy(lie, hearth, huts, plots), reach: huts.reduce((m, h) => Math.max(m, apart(h, hearth) + h.r), 0), huts,
    plots, water,
  }
}
