import { hash32 } from '../../../sim/rng'
import { CAP, ROOF, stampCrown, stampPrism, stampRound, type Field } from '../land/field'
import { M } from '../mats.constants'
import { chimney, mast, px, py, roofed, roofOf, unit, upTo, wallOf, type Body } from './body'
import { FACADE } from './facade'
import { pick } from './style'
import { SHAPE } from './shapes.constants'

function gabled(f: Field, b: Body, wall: number, rise: number, pattern: number, shrink = 0.92, end = false): void {
  const mat = wallOf(b)
  stampPrism(f, { x: b.x, y: b.y, ux: b.ux, uy: b.uy, hw: b.hw * shrink, hd: b.hd * shrink, floor: b.floor, wall: upTo(b, wall), roof: roofed(b) ? (end ? ROOF.gableEnd : ROOF.gable) : ROOF.flat, rise, matWall: mat, matTop: roofed(b) ? roofOf(b) : M.scaffold, matGable: mat, pattern, owner: b.owner })
}

export function tent(f: Field, b: Body): void {
  const r = Math.min(b.hw, b.hd) * (0.7 + unit(b, 1) * 0.25)
  stampRound(f, { x: b.x, y: b.y, r, floor: b.floor, wall: 0, cap: CAP.cone, rise: upTo(b, r * 1.5), matWall: wallOf(b), matTop: roofOf(b), owner: b.owner })
}

export function roundHut(f: Field, b: Body): void {
  const r = Math.min(b.hw, b.hd) * 0.88
  stampRound(f, { x: b.x, y: b.y, r, floor: b.floor, wall: upTo(b, 2), cap: roofed(b) ? CAP.cone : CAP.flat, rise: r * 1.1, matWall: wallOf(b), matTop: roofOf(b), pattern: FACADE.hut, owner: b.owner })
}

export function longhouse(f: Field, b: Body): void {
  gabled(f, b, 2, 4, FACADE.hut, 1)
}

export function cottage(f: Field, b: Body): void {
  gabled(f, b, 2.4, 3.6, FACADE.hut, 0.86, unit(b, 2) > 0.5)
  if (unit(b, 5) > 0.6) {
    chimney(f, b, 0.6, 2)
  }
}

export function townhouse(f: Field, b: Body): void {
  const late = b.era >= 3
  const wall = (late ? 5 : 3.4) + unit(b, 1) * (late ? 4 : 2.6) + b.heart * 1.5
  gabled(f, b, wall, 3.4 + unit(b, 3) * 1.4, unit(b, 4) > 0.55 && b.era <= 3 ? FACADE.timbered : FACADE.house, 0.98, unit(b, 2) > 0.42)
  if (unit(b, 5) > 0.5) {
    chimney(f, b, 0.5, 2)
  }
}

export function row(f: Field, b: Body): void {
  gabled(f, b, 5 + unit(b, 1) * 3 + b.heart * 3, 2.4, FACADE.tenement, 0.98)
  chimney(f, b, -0.6, 3)
  chimney(f, b, 0.6, 3)
}

export function cube(f: Field, b: Body): void {
  const mat = wallOf(b)
  const wall = 3 + Math.floor(unit(b, 1) * (b.era >= 3 ? 6 : 3.4))
  const base = { ux: b.ux, uy: b.uy, matWall: mat, matTop: roofOf(b), owner: b.owner, roof: ROOF.flat, rise: 0 }
  stampPrism(f, { ...base, x: b.x, y: b.y, hw: b.hw * 0.98, hd: b.hd * 0.98, floor: b.floor, wall: upTo(b, wall), pattern: FACADE.house })
  if (roofed(b) && unit(b, 2) > 0.35) {
    const side = unit(b, 3) > 0.5 ? 0.42 : -0.42
    stampPrism(f, { ...base, x: px(b, side, 0.3), y: py(b, side, 0.3), hw: b.hw * 0.5, hd: b.hd * 0.6, floor: b.floor + upTo(b, wall), wall: 2 + Math.floor(unit(b, 4) * 2), pattern: FACADE.house })
  }
  if (roofed(b) && unit(b, 5) > 0.72) {
    stampPrism(f, { ...base, x: px(b, 0, -1.1), y: py(b, 0, -1.1), hw: b.hw * 0.7, hd: 1.2, floor: b.floor + 2, wall: 0, matTop: unit(b, 6) > 0.5 ? M.peopleA : M.canvas, matWall: M.dark })
  }
}

export function dome(f: Field, b: Body): void {
  const mat = wallOf(b)
  const r = Math.min(b.hw, b.hd) * 0.86
  const wall = upTo(b, 3 + unit(b, 1) * 3)
  stampPrism(f, { x: b.x, y: b.y, ux: b.ux, uy: b.uy, hw: b.hw * 0.96, hd: b.hd * 0.96, floor: b.floor, wall, roof: ROOF.flat, rise: 0, matWall: mat, matTop: roofOf(b), pattern: FACADE.house, owner: b.owner })
  if (roofed(b)) {
    stampRound(f, { x: b.x, y: b.y, r, floor: b.floor + wall, wall: 0, cap: CAP.dome, rise: r * 0.95, matWall: mat, matTop: unit(b, 2) > 0.55 ? M.peopleA : mat, owner: b.owner })
  }
}

export function windTower(f: Field, b: Body): void {
  cube(f, b)
  if (roofed(b)) {
    stampPrism(f, { x: px(b, 0.4, 0.3), y: py(b, 0.4, 0.3), ux: b.ux, uy: b.uy, hw: 1.6, hd: 1.6, floor: b.floor, wall: upTo(b, 11 + unit(b, 7) * 5), roof: ROOF.flat, rise: 0, matWall: wallOf(b), matTop: M.adobeB, pattern: FACADE.slits, owner: b.owner })
  }
}

export function courtyard(f: Field, b: Body): void {
  const mat = wallOf(b)
  const wall = upTo(b, 4 + unit(b, 1) * 3)
  const flat = b.fashion.shapes[0][0] === SHAPE.cube
  const wing = (a: number, d: number, hw: number, hd: number): void => {
    stampPrism(f, { x: px(b, a, d), y: py(b, a, d), ux: b.ux, uy: b.uy, hw: b.hw * hw, hd: b.hd * hd, floor: b.floor, wall, roof: flat ? ROOF.flat : hw > hd ? ROOF.gable : ROOF.gableEnd, rise: 2.4, matWall: mat, matTop: roofed(b) ? roofOf(b) : M.scaffold, matGable: mat, pattern: FACADE.house, owner: b.owner })
  }
  wing(0, 0.72, 1, 0.28)
  wing(-0.72, 0, 0.28, 0.72)
  wing(0.72, 0, 0.28, 0.72)
  if (unit(b, 2) > 0.5) {
    wing(0, -0.74, 1, 0.24)
  }
  stampCrown(f, { x: b.x, y: b.y }, 1.6, 5, pick(b.trees, hash32(b.seed, 3)), b.owner)
}

export function stave(f: Field, b: Body): void {
  gabled(f, b, 3 + unit(b, 1) * 2, 6 + unit(b, 2) * 2.4, b.era >= 3 ? FACADE.house : FACADE.hut, 0.92, unit(b, 3) > 0.45)
  if (unit(b, 4) > 0.8 && roofed(b)) {
    stampRound(f, { x: b.x, y: b.y, r: 1.7, floor: b.floor + upTo(b, 9), wall: 2, cap: CAP.cone, rise: 6, matWall: wallOf(b), matTop: roofOf(b), owner: b.owner })
  }
}

export function turf(f: Field, b: Body): void {
  stampPrism(f, { x: b.x, y: b.y, ux: b.ux, uy: b.uy, hw: b.hw * 1.02, hd: b.hd * 0.84, floor: b.floor, wall: 1, roof: ROOF.gable, rise: upTo(b, 4.4), matWall: M.stoneDark, matTop: b.era === 0 ? roofOf(b) : M.turf, matGable: wallOf(b), pattern: FACADE.hut, owner: b.owner })
}

export function stilt(f: Field, b: Body): void {
  stampPrism(f, { x: b.x, y: b.y, ux: b.ux, uy: b.uy, hw: b.hw, hd: b.hd, floor: b.floor, wall: 2, roof: ROOF.flat, rise: 0, matWall: M.timberDark, matTop: M.timber, pattern: FACADE.stilts, owner: b.owner })
  stampPrism(f, { x: px(b, 0, 0.12), y: py(b, 0, 0.12), ux: b.ux, uy: b.uy, hw: b.hw * 0.78, hd: b.hd * 0.7, floor: b.floor + 2, wall: upTo(b, 2 + unit(b, 1) * (b.era >= 2 ? 3 : 1)), roof: roofed(b) ? (unit(b, 2) > 0.5 ? ROOF.saddle : ROOF.gableEnd) : ROOF.flat, rise: 4.4, matWall: wallOf(b), matTop: roofed(b) ? roofOf(b) : M.scaffold, matGable: wallOf(b), pattern: FACADE.house, owner: b.owner })
}

export function raft(f: Field, b: Body): void {
  stampPrism(f, { x: b.x, y: b.y, ux: b.ux, uy: b.uy, hw: b.hw * 0.9, hd: b.hd * 0.8, floor: b.floor, wall: 1, roof: ROOF.flat, rise: 0, matWall: M.timberDark, matTop: M.timber, owner: b.owner })
  stampPrism(f, { x: px(b, 0.2, 0), y: py(b, 0.2, 0), ux: b.ux, uy: b.uy, hw: b.hw * 0.5, hd: b.hd * 0.52, floor: b.floor + 1, wall: 1, roof: ROOF.vault, rise: upTo(b, 3), matWall: M.wattle, matTop: roofOf(b), owner: b.owner })
  if (unit(b, 3) > 0.45 && roofed(b)) {
    mast(f, px(b, -0.6, 0), py(b, -0.6, 0), b.floor, 9, unit(b, 4) > 0.6 ? M.peopleA : M.canvas, b.owner)
  }
}

export function shell(f: Field, b: Body): void {
  const mat = wallOf(b)
  const r = Math.min(b.hw, b.hd) * 0.95
  const wall = upTo(b, 2 + unit(b, 1) * 4)
  stampRound(f, { x: b.x, y: b.y, r, floor: b.floor, wall, cap: roofed(b) ? CAP.dome : CAP.flat, rise: r * (0.8 + unit(b, 2) * 0.5), matWall: mat, matTop: roofOf(b), pattern: FACADE.house, owner: b.owner })
  if (unit(b, 3) > 0.4) {
    stampRound(f, { x: px(b, 0.7, 0.35), y: py(b, 0.7, 0.35), r: r * 0.55, floor: b.floor, wall: wall + 3, cap: CAP.dome, rise: r * 0.55, matWall: mat, matTop: roofOf(b), pattern: FACADE.house, owner: b.owner })
  }
}

/* A garden among the houses: a lawn and trees of its own. */
export function park(f: Field, b: Body): void {
  for (let k = 0; k < 7; k++) {
    const [a, d] = [unit(b, 30 + k) * 1.8 - 0.9, unit(b, 50 + k) * 1.8 - 0.9]
    stampCrown(f, { x: px(b, a, d), y: py(b, a, d) }, 1.5 + unit(b, 70 + k), 4 + unit(b, 90 + k) * 3, pick(b.trees, hash32(b.seed, 110 + k)), b.owner)
  }
}
