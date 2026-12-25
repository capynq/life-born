import { hash32 } from '../../../sim/rng'
import { ERA } from '../../../systems/world/config'
import { CAP, ROOF, stampCrown, stampPrism, stampRound, type Field } from '../land/field'
import { M } from '../mats.constants'
import { px, py, roofed, roofOf, unit, upTo, wallOf, type Body } from './body'
import { FACADE } from './facade'
import { pick } from './style'

/* A store by the water: long halls side by side, their gables to the quay. */
export function warehouse(f: Field, b: Body): void {
  const n = Math.max(1, Math.round(b.hw / 3))
  const wall = upTo(b, (b.era >= ERA.industrial ? 6 : 4) + unit(b, 1) * 2)
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * 2 - 1
    stampPrism(f, { x: px(b, a, 0), y: py(b, a, 0), ux: b.ux, uy: b.uy, hw: (b.hw / n) * 0.98, hd: b.hd * 0.96, floor: b.floor, wall, roof: roofed(b) ? ROOF.gableEnd : ROOF.flat, rise: 3, matWall: wallOf(b), matTop: roofOf(b), matGable: wallOf(b), pattern: FACADE.hut, owner: b.owner })
  }
}

const BOXES = [M.peopleA, M.steelB, M.peopleB, M.copper, M.tileC, M.metalB, M.glassB] as const

/* A yard of boxes from the ships, in rows, one to four high. */
export function stacks(f: Field, b: Body): void {
  const cols = Math.max(2, Math.round(b.hw / 2.3))
  for (let j = 0; j < 3; j++) {
    for (let k = 0; k < cols; k++) {
      const h = hash32(b.seed, j * 16 + k)
      const high = 1 + ((h >>> 3) & 3)
      if ((h & 7) === 0 || !roofed(b)) {
        continue
      }
      for (let z = 0; z < high; z++) {
        stampPrism(f, { x: px(b, ((k + 0.5) / cols) * 2 - 1, 0), y: py(b, 0, (j - 1) * 0.64) + ((k + 0.5) / cols * 2 - 1) * b.hw * b.uy, ux: b.ux, uy: b.uy, hw: (b.hw / cols) * 0.86, hd: 1.1, floor: b.floor + z * 2, wall: 2, roof: ROOF.flat, rise: 0, matWall: pick(BOXES, hash32(h, z)), matTop: pick(BOXES, hash32(h, z)), owner: b.owner })
      }
    }
  }
}

export function tanks(f: Field, b: Body): void {
  const n = Math.max(1, Math.round(b.hw / 3.6))
  const r = Math.min(b.hd * 0.8, (b.hw / n) * 0.86)
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * 2 - 1
    stampRound(f, { x: px(b, a, 0), y: py(b, a, 0), r, floor: b.floor, wall: upTo(b, 5 + unit(b, 20 + k) * 3), cap: b.era >= ERA.space ? CAP.dome : CAP.flat, rise: 2, matWall: b.era >= ERA.space ? M.metalA : M.stoneDark, matTop: b.era >= ERA.space ? M.metalA : M.slateDark, owner: b.owner })
  }
}

/* A house of its own in a garden: hedge, drive and a few trees. */
export function villa(f: Field, b: Body): void {
  const late = b.era >= ERA.space && unit(b, 3) > 0.4
  const mat = wallOf(b)
  stampPrism(f, { x: px(b, -0.1, 0), y: py(b, -0.1, 0), ux: b.ux, uy: b.uy, hw: b.hw * 0.62, hd: b.hd * 0.5, floor: b.floor, wall: upTo(b, late ? 3 : 4), roof: roofed(b) && !late ? ROOF.hip : ROOF.flat, rise: 3, matWall: mat, matTop: roofed(b) ? roofOf(b) : M.scaffold, matGable: mat, pattern: FACADE.house, owner: b.owner })
  for (let k = 0; k < 3; k++) {
    const s = unit(b, 30 + k) > 0.5 ? 1 : -1
    stampCrown(f, { x: px(b, s * 0.95, unit(b, 40 + k) * 1.8 - 0.9), y: py(b, s * 0.95, unit(b, 40 + k) * 1.8 - 0.9) }, 1.3 + unit(b, 50 + k) * 0.8, 4 + unit(b, 60 + k) * 2.5, pick(b.trees, hash32(b.seed, 70 + k)), b.owner)
  }
}

/* A steep house of the cold lands: a roof from the ground up, however high it is built. */
export function steep(f: Field, b: Body): void {
  const tall = 10 + unit(b, 1) * 4 + b.heart ** 1.4 * (18 + unit(b, 2) * 26)
  const wall = upTo(b, tall * 0.34)
  stampPrism(f, { x: b.x, y: b.y, ux: b.ux, uy: b.uy, hw: b.hw * 0.94, hd: b.hd * 0.9, floor: b.floor, wall, roof: roofed(b) ? ROOF.gableEnd : ROOF.flat, rise: Math.min(tall * 0.66, b.cap - wall), matWall: wallOf(b), matTop: roofOf(b), matGable: b.era >= ERA.space ? M.glassA : wallOf(b), pattern: b.era >= ERA.space ? FACADE.ribbon : FACADE.tenement, owner: b.owner })
}

/* Homes like limpets on a stem: rounds of unlike size one over the other, each with a deck. */
export function pods(f: Field, b: Body): void {
  const r = Math.min(b.hw, b.hd)
  const n = 2 + Math.floor(unit(b, 1) * 1.6 + b.heart * 4.4)
  let floor = b.floor
  for (let k = 0; k < n; k++) {
    const t = k / n
    const wall = upTo(b, 4 + unit(b, 10 + k) * 3 + b.heart * 3)
    const size = r * (0.98 - t * 0.5) * (0.78 + unit(b, 30 + k) * 0.3)
    const turn = unit(b, 50 + k) * 6.283
    const out = (r - size) * 0.6
    const last = k === n - 1
    stampRound(f, { x: b.x + Math.cos(turn) * out, y: b.y + Math.sin(turn) * out, r: size, floor, wall, cap: last && roofed(b) ? CAP.dome : CAP.flat, rise: size * 0.9, matWall: wallOf(b), matTop: last ? roofOf(b) : (k & 1) === 0 ? M.garden : M.timber, pattern: FACADE.ribbon, owner: b.owner })
    floor += wall
  }
}

/* A long house of glass over beds of green. */
export function glasshouse(f: Field, b: Body): void {
  const n = Math.max(1, Math.round(b.hd / 2.6))
  for (let k = 0; k < n; k++) {
    const d = ((k + 0.5) / n) * 2 - 1
    stampPrism(f, { x: px(b, 0, d), y: py(b, 0, d), ux: b.ux, uy: b.uy, hw: b.hw * 0.94, hd: (b.hd / n) * 0.78, floor: b.floor, wall: 1, roof: ROOF.vault, rise: upTo(b, 3), matWall: M.glassB, matTop: unit(b, 20 + k) > 0.45 ? M.glassC : M.garden, owner: b.owner })
  }
}
