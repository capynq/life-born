import type { Field } from '../../../render/closer/land/field'
import type { TableNoise } from '../../../render/closer/land/noise'
import { N_UP, slopeLeaning } from '../../../render/closer/light/normals'
import { M } from '../../../render/closer/mats.constants'
import { mix, smooth, TAU } from '../../base/math'
import { FORE } from '../../land/ground/ground.constants'
import { SITE, SNOWS } from '../river.constants'
import type { TarnSite } from './tarnSite'

type Way = (col: number, row: number) => number

/* Every cell about it, with how far out it lies: 0 in the middle of one of its bays, 1 at its shore, 2 at the foot of its rim. */
function about(f: Field, noise: TableNoise, { col, row, r }: TarnSite, each: (o: number, out: number, col: number, row: number) => void): void {
  const { bays, bay, off, ragged, rim } = SITE
  const wide = Math.ceil(r * SITE.wide + rim * ragged.foot)
  const turn = noise.at(col / 9, row / 9) * TAU
  const lobes = Array.from({ length: bays }, (_, k) => ({ x: Math.cos(turn + k * bay.turn) * r * off * (k > 0 ? 1 : 0.4), y: Math.sin(turn + k * bay.turn) * r * off, r: r * (bay.r - k * bay.less) }))
  for (let j = Math.max(2, Math.floor(row - wide * FORE)); j <= Math.min(f.h - 3, row + wide * FORE); j++) {
    for (let i = Math.max(2, col - wide); i <= Math.min(f.w - 3, col + wide); i++) {
      const x = i - col + (noise.at(i / ragged.bend, j / ragged.bend) - 0.5) * ragged.by
      const y = (j - row) / FORE + (noise.at(i / ragged.bend + 30, j / ragged.bend) - 0.5) * ragged.by
      const d = lobes.reduce((n, k) => Math.min(n, Math.hypot(x - k.x, y - k.y) / k.r), Infinity)
      const foot = rim * mix(0.5, ragged.foot, noise.at(i / 19 + 7, j / 19))
      const out = d < 1 ? d : 1 + ((d - 1) * r * bay.r) / foot
      if (out < 2) {
        each(j * f.w + i, out, i, j)
      }
    }
  }
}

/* It leans as its new heights do. */
export function lean(f: Field, o: number): number {
  const high: Way = (at, down) => f.top[at + down * f.w]
  const dx = high(o + 2, 0) - high(o - 2, 0)
  const dy = high(o, 2) - high(o, -2)
  const steep = Math.hypot(dx, dy) / 4
  f.facing[o] = f.wallTo[o] = steep < SITE.leans ? N_UP : slopeLeaning(-dx, -dy)
  return steep
}

/* A bowl in the hills behind a low rim of its own, which is lowest where its water would go over. Gives how high its water stands. */
export function digTarn(f: Field, noise: TableNoise, site: TarnSite, ice: boolean): number {
  const { mouth } = site
  const { from, more, bend } = SITE.bed
  const was = f.top.slice()
  const level = Math.max(SITE.deep + 1, was[Math.round(mouth.row) * f.w + Math.round(mouth.col)] + SITE.dam)
  const cells: number[] = []
  about(f, noise, site, (o, out, col, row) => {
    const gap = smooth(SITE.gap, SITE.gap * 2.4, Math.hypot(col - mouth.col, (row - mouth.row) / FORE))
    const crest = level + gap * (SITE.crest + SITE.rough * noise.at(col / 7, row / 7))
    const bed = level - SITE.deep * Math.min(1, (1 - out ** 2) * 1.5) * (from + more * noise.at(col / bend + 9, row / bend))
    const high = out < 1 ? mix(bed, crest, smooth(0.86, 1, out)) : mix(crest, was[o], smooth(0.12, 1, out - 1))
    f.top[o] = f.ground[o] = Math.max(1, Math.round(high))
    f.eave[o] = f.top[o] - 3
    cells.push(o)
    const n = noise.fbm(col / 9 + 31, row / 9)
    if (out > 0.8 && out < 1.5 && n > SITE.rocks + 0.12 * Math.abs(out - 1.1)) {
      f.matTop[o] = n > SITE.rocks + 0.1 ? M.rockA : M.rockB
    } else if (ice && out < 1.6) {
      f.matTop[o] = SNOWS.has(f.matTop[o]) ? f.matTop[o] : M.snow
    } else if (!ice && out < 0.95) {
      f.matTop[o] = M.mud
    }
  })
  for (const o of cells) {
    const steep = lean(f, o)
    f.matTop[o] = steep > SITE.bare ? M.rockC : f.matTop[o]
    f.matWall[o] = f.matTop[o]
  }
  return level
}

/* Whether a place is on snow all about. */
export const isSnowy = (f: Field, { col, row, r }: TarnSite): boolean => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1.4, 0.7], [-1.4, 0.7], [0.7, -1.2]].filter(([x, y]) => SNOWS.has(f.matTop[Math.round(row + y * r * FORE) * f.w + Math.round(col + x * r)])).length > 4

