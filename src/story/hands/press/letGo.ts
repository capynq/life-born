import { clamp } from '../../base/math'
import { groundAt } from '../bench'
import type { Hands } from '../hands'
import { ARM } from '../hands.constants'
import { GIVEN } from '../things/load'

/* What he bears leaves his hands at a speed: into her where it is over a place that takes it, else to the ground. `given`: to one of those who live here. */
export function letGo(h: Hands, vx: number, vy: number, up: number | null = null, given = false): void {
  const { held, bench, spots, loose } = h
  const { item, feet } = held
  if (item === null) {
    return
  }
  const { x, y } = held.at
  const to = spots.takes(item.kind, x, y, 15)
  if (to !== null) {
    h.send(to)
    return
  }
  const v = Math.hypot(vx, vy)
  const k = Math.min(1, ARM.swift / (v || 1))
  const below = y > feet + 3
  const at = below ? groundAt(bench.here, x, y) : { col: x, row: bench.pilot.row + 1 }
  held.empty()
  loose.toss(item, at, { z: below ? 2 : Math.max(2, feet - y), vc: vx * k, vr: vy * k * 0.75, vz: up ?? clamp(-vy * k * 0.35 + v * k * 0.2, -40, 70) }, { laid: item.id !== GIVEN, given })
}
