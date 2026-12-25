import { boxOf, FORE, ROOF, stampPole, stampPrism, type Field } from '../../land/field'
import { N_UP, roofLeaning, slopeLeaning, wallFacing } from '../../light/normals'
import { M } from '../../mats.constants'
import type { Foot } from '../../types'
import { FACADE } from '../facade'

/* A shed of iron and glass over the rails: its middle, half its width and half its depth, how high its walls stand and how far its arch rises over them. */
interface Shed extends Foot {
  hw: number
  hd: number
  wall: number
  rise: number
  owner: number
}

/* Rows from one arch of iron to the next, and how far from the ridge (0) to the eaves (1) the bars run along the glass. */
const BAY = 4
const BARS = [0.42, 0.8] as const
/* Where the arch turns from flat to a gentle lean, and from that to a steep one. */
const GENTLE = 0.2
const STEEP = 0.62

function skin(fromFront: number, across: number, half: number): number {
  if (fromFront % BAY === 0) {
    return M.steelA
  }
  if (across < 0.75 || BARS.some((at) => Math.abs(across - at * half) < 0.5)) {
    return M.steelB
  }
  return fromFront % BAY === 2 ? M.pane : M.glassA
}

/* The arch runs away from the viewer, so its curve is what stands against the sky; its near end is a fan of glass. */
function stampShed(f: Field, p: Shed): void {
  const { ox, oy } = f.frame
  const eave = p.floor + p.wall
  const { i0, i1, j0, j1 } = boxOf(f, p.x, p.y, p.hw, p.hd)
  const front = Math.floor((p.y + p.hd) * FORE + oy)
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      const dx = i - ox - p.x
      const out = Math.abs(dx) / p.hw
      const top = Math.round(eave + p.rise * Math.sqrt(Math.max(0, 1 - out * out)))
      const c = j * f.w + i
      if (top < f.top[c]) {
        continue
      }
      f.top[c] = top
      f.base[c] = p.floor
      f.eave[c] = j === front ? top : eave
      f.matTop[c] = skin(front - j, Math.abs(dx), p.hw)
      f.matWall[c] = M.steelB
      f.facing[c] = out < GENTLE ? N_UP : out < STEEP ? slopeLeaning(dx, 0) : roofLeaning(dx, 0)
      f.wallTo[c] = wallFacing(0, 1)
      f.pattern[c] = j === front ? FACADE.fan : FACADE.skylight
      f.along[c] = Math.round(dx + p.hw)
      f.owner[c] = p.owner
    }
  }
}

/* Where the trains end: the shed, a hall before it and a tower with a clock. */
export function station(f: Field, foot: Foot, r: number, stone: number, roof: number, owner: number): void {
  const { x, y, floor } = foot
  stampShed(f, { x, y: y - r * 0.16, hw: r * 0.6, hd: r * 0.62, floor, wall: 6, rise: 9, owner })
  stampPrism(f, { x, y: y + r * 0.5, ux: 1, uy: 0, hw: r * 0.8, hd: r * 0.16, floor, wall: 8, roof: ROOF.gable, rise: 3, matWall: stone, matTop: roof, matGable: stone, pattern: FACADE.arcade, owner })
  stampPrism(f, { x: x + r * 0.72, y: y + r * 0.5, ux: 1, uy: 0, hw: 1.8, hd: 1.8, floor, wall: 18, roof: ROOF.hip, rise: 5, matWall: stone, matTop: roof, pattern: FACADE.slits, owner })
  stampPole(f, { x: x + r * 0.72, y: y + r * 0.5, floor }, 26, M.steelB, owner)
}
