import type { Field } from '../../../render/closer/land/field'
import { wallFacing } from '../../../render/closer/light/normals'
import { M } from '../../../render/closer/mats.constants'
import type { TableNoise } from '../../../render/closer/land/noise'
import { clamp } from '../../base/math'
import { MIDDLE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import type { CleftPlan, Isle } from './cleftPlan'
import type { Yonder } from '../yonder'
import { DEEP, ISLE, LIP } from '../yonder.constants'

/* How far down it is so far over the brink: broken ledges, then nothing. */
function depthAt(over: number, noise: TableNoise, col: number, row: number): number {
  const rag = noise.at(col / 9 + 40, row / 9 + 8)
  const step = DEEP.ledges.find(({ out }) => over < out * (DEEP.least + rag * DEEP.most))
  return Math.min(-1, Math.round(-(step?.down ?? DEEP.floor) - DEEP.uneven * (noise.at(col / 5, row / 5 + 60) - 0.5)))
}

/* An island is about as high as the ground he comes from, and nearly even. */
function levelIsle(f: Field, plan: CleftPlan, isle: Isle, level: number): void {
  const mid = plan.cell(isle)
  const reach = Math.ceil(isle.r * 1.5)
  for (let row = Math.max(0, Math.round(mid.row) - reach); row < Math.min(f.h, mid.row + reach); row++) {
    for (let col = Math.max(0, Math.round(mid.col) - reach); col < Math.min(f.w, mid.col + reach); col++) {
      const o = row * f.w + col
      if (f.top[o] > 0) {
        const top = level + clamp(f.top[o] - level, -ISLE.most, ISLE.most) * ISLE.evens
        f.top[o] = f.ground[o] = f.base[o] = f.eave[o] = Math.max(1, Math.round(top))
      }
    }
  }
}

const levelAt = (f: Field, { col, row }: Cell): number => f.top[Math.round(row) * f.w + Math.round(col)]

/* Breaks the land open. What was there before is gone; the ground on both sides stays as it is. */
export function layCleft(f: Field, plan: CleftPlan, inside: Float32Array, soon: Uint8Array, wet: Uint8Array): Yonder {
  const { noise } = plan
  const { w, h } = f
  for (let row = 1; row < h - 1; row++) {
    for (let col = 1; col < w - 1; col++) {
      const o = row * w + col
      const over = inside[o]
      if (over <= -LIP) {
        continue
      }
      f.wallTo[o] = wallFacing(inside[o + 1] - inside[o - 1], inside[o + w] - inside[o - w])
      f.matWall[o] = M.rockB
      f.matTop[o] = over > 0 ? M.rockC : M.rockA
      f.eave[o] = f.top[o]
      if (over > 0) {
        f.top[o] = f.ground[o] = f.base[o] = f.eave[o] = depthAt(over, noise, col, row)
        soon[o] = 0
        wet[o] = 0
      }
    }
  }
  const level = levelAt(f, plan.trail[plan.trail.length - 1] ?? MIDDLE)
  plan.isles.forEach((isle) => levelIsle(f, plan, isle, level))
  const { trail } = plan
  return { hoops: { ...trail[trail.length - 1] }, prints: trail, isles: plan.isles.map((o) => plan.cell(o)), lump: plan.cell(plan.lump) }
}
