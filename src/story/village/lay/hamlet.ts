import { Draws } from '../../../render/closer/draws'
import { hash32 } from '../../../sim/rng'
import { PURPOSE } from '../../../systems/world/config'
import { WET } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import type { Hamlet, Hut, Plot, Rooted, Village } from '../village'
import { BANKS, HEARTH_SEEK, PLOTS, REACHED, STONE, WATER_REACH } from '../village.constants'
import { berthAt, drawnTo, fieldsBy, hasBank } from './banks'
import { layHouses } from './houses'
import { offField, onKeepsakes, stillGood } from './keepsakes'
import { clearOf, onPlot } from './plot'
import { isDry } from './stands'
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

/* The tilled land of a town that lives by it, outside its houses, each piece as the ground lets it. */
function layPlots(lie: Lie, { hearth, keepsakes, plots: kept = [] }: Omit<Rooted, 'id'>, huts: readonly Hut[], village: Village, draws: Draws): Plot[] {
  const isFree = (plot: Plot): boolean => huts.every((h) => clearOf(plot, h, h.r + PLOTS.apart)) && offField(keepsakes, plot)
  /* What they till already stays, unless water runs through it. */
  const plots = kept.filter((p) => isFree(p) && tillable(lie, p) > PLOTS.keeps)
  const shore = fieldsBy(lie, hearth)
  const farming = village.purpose === PURPOSE.farming
  if (!farming && shore.length === 0) {
    return plots
  }
  const wanted = farming ? PLOTS.least + (draws.next() < PLOTS.more ? 1 : 0) : BANKS.fields
  const lean = draws.next() * Math.PI
  for (let k = 0; k < PLOTS.tries && plots.length < wanted; k++) {
    const a = draws.next() * Math.PI * 2
    const d = PLOTS.from + draws.next() * (PLOTS.to - PLOTS.from) * (0.4 + (0.6 * k) / PLOTS.tries)
    const small = 0.7 + draws.next() * 0.5
    const by = k % 2 === 0 || !farming ? shore[Math.floor((a / (Math.PI * 2)) * shore.length)] : undefined
    const plot: Plot = { ...(by ?? offBy(hearth, Math.cos(a) * d, Math.sin(a) * d)), long: PLOTS.long * small, wide: PLOTS.wide * (0.75 + draws.next() * 0.5), turn: (by?.turn ?? lean) + (draws.next() - 0.5) * (by === undefined ? 0.9 : 0.2), strip: PLOTS.strip * (0.8 + draws.next() * 0.5), seed: Math.floor(draws.next() * 0x7fffffff) }
    if (isFree(plot) && clearOf(plot, hearth, PLOTS.from * 0.45) && plots.every((p) => apart(p, plot) > (p.long + plot.long) * 0.62 + PLOTS.apart) && tillable(lie, plot) > PLOTS.share && footway((col, row) => lie.wet[cellOf(lie, col, row)], hearth, plot, WET.shallow)) {
      plots.push(plot)
    }
  }
  return plots
}

/* A place for the bare stone: behind the fire as one sees it, clear of the houses and what is sown. */
function stoneBy(lie: Lie, { hearth, keepsakes }: Omit<Rooted, 'id'>, huts: readonly Hut[], plots: readonly Plot[]): Cell | null {
  for (let far = STONE.from; far <= STONE.to; far += 4) {
    for (let k = 0; k < STONE.ways; k++) {
      const a = -Math.PI / 2 + 0.6 + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * ((Math.PI * 2) / STONE.ways)
      const at = offBy(hearth, Math.cos(a) * far, Math.sin(a) * far)
      const free = huts.every((h) => apart(h, at) > h.r + STONE.clear + STONE.half && apart(h.out, at) > STONE.r + STONE.clear) && plots.every((p) => clearOf(p, at, STONE.clear))
      if (free && !onKeepsakes(keepsakes, at, STONE.r) && isEven(lie, at, STONE.half, 2)) {
        return { col: Math.round(at.col), row: Math.round(at.row) }
      }
    }
  }
  return null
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

/* A village of the sim laid out on the made ground about a place, always the same for the same town: about the fire it has kept as long as that is dry, else not close to where she stood before it; null where there is no room for one. */
export function layHamlet(lie: Lie, { at, kept, stood }: { at: Cell; kept: Rooted | null; stood: Cell | null }, village: Village, family: number, seed: number): Hamlet | null {
  const draws = new Draws(hash32(seed, village.id))
  const isHearth = (c: Cell): boolean => isEven(lie, c, HEARTH_SEEK.r, HEARTH_SEEK.even)
  const from = drawnTo(lie, at)
  const seek = (good: (c: Cell) => boolean): Cell | null => ringSearch(from, HEARTH_SEEK.step, HEARTH_SEEK.most, (c) => isHearth(c) && (stood === null || apart(c, stood) > berthAt(lie, c)) && good(c))
  const stays = kept !== null && isDry(lie, kept.hearth, HEARTH_SEEK.keeps) && apart(kept.hearth, at) < HEARTH_SEEK.most * 2
  const hearth = stays ? kept.hearth : (seek((c) => hasBank(lie, c) && isReached(lie, c)) ?? seek((c) => isReached(lie, c)) ?? seek(() => true))
  if (hearth === null) {
    return null
  }
  const about: Omit<Rooted, 'id'> = stays ? { ...kept, keepsakes: stillGood(lie, kept.keepsakes) } : { hearth }
  const { huts, stands } = layHouses(lie, about, village, family, draws)
  if (huts.length < HEARTH_SEEK.houses) {
    return stays ? layHamlet(lie, { at, kept: null, stood }, village, family, seed) : null
  }
  const nearest = (wet: Uint8Array): Cell | null => ringSearch(hearth, 6, WATER_REACH, (c) => {
    const o = cellOf(lie, c.col, c.row)
    return o >= 0 && wet[o] > 0
  })
  const water = nearest(lie.wet)
  const plots = layPlots(lie, about, huts, village, new Draws(hash32(seed, village.id + 13)))
  return {
    id: village.id, seed: hash32(seed, village.id + 7), hearth, stone: stoneBy(lie, about, huts, plots), reach: huts.reduce((m, h) => Math.max(m, apart(h, hearth) + h.r), 0), huts, stands,
    plots, water, clearTo: lie.own === undefined ? water : nearest(lie.own), ...(about.keepsakes === undefined ? {} : { keepsakes: about.keepsakes }),
  }
}
