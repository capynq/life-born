import { C } from '../palette'
import { PLAN, PLAN_OF_BODY, STATE } from '../stations/stations.constants'
import type { Family } from '../ships/family'
import { DEAD_MARK, DEPOT_PLAN_PX, MARK_PX } from './mining.constants'
import type { Sheet } from './miningPicture'

/* A giant's tank station (LB-143): round tanks of gas on a truss, in the people's metal with a belt in its colour, more of them as it grows. Laid by the people's own plan: in a row, round a mast, or in a ring about a hub. */

/* One round tank lit from the star's side. */
function tank({ pen, lx, ly }: Sheet, x0: number, y0: number, r: number): void {
  const n = Math.ceil(r)
  const metals = pen.metals()
  for (let j = -n; j <= n; j++) {
    for (let i = -n; i <= n; i++) {
      const d = (i * i + j * j) / (r * r)
      if (d > 1) {
        continue
      }
      const lit = Math.sqrt(1 - d) * 0.5 + (i * lx + j * ly) / (r * 1.5)
      const step = lit > 0.62 ? 0 : lit > 0.08 ? 1 : 2
      pen.dot(x0 + i, y0 + j, (r >= 2 && j === Math.round(r * 0.25) ? pen.trim : metals)[step])
    }
  }
}

function row(s: Sheet, tanks: number): void {
  const { pen } = s
  const { w } = pen
  const half = Math.ceil(tanks / 2)
  const r = Math.max(1.5, Math.min(w * 0.2, (w * 0.46) / half))
  pen.strut(-w * 0.5, 0, w * 0.5, 0, 1)
  pen.strut(-w * 0.5, 1, w * 0.5, 1, 2)
  for (let k = 0; k < tanks; k++) {
    const at = half === 1 ? 0 : -w * 0.34 + (w * 0.68 * Math.floor(k / 2)) / (half - 1)
    tank(s, at, k % 2 === 0 ? -r - 0.5 : r + 1.5, r)
  }
}

function stack(s: Sheet, tanks: number): void {
  const { pen } = s
  const { w } = pen
  const rows = Math.ceil(tanks / 2)
  const r = Math.max(1.5, Math.min(w * 0.21, (w * 0.46) / rows))
  for (let k = 0; k < tanks; k++) {
    const y = -w * 0.3 + (rows === 1 ? w * 0.2 : (w * 0.56 * Math.floor(k / 2)) / (rows - 1))
    tank(s, (k % 2 === 0 ? -1 : 1) * (r + w * 0.06), y, r)
  }
  pen.mast(-w * 0.5, w * 0.42, Math.max(1, w * 0.09))
}

function wheel(s: Sheet, tanks: number): void {
  const { pen } = s
  const { w } = pen
  const reach = w * 0.33
  const r = Math.max(1.5, Math.min(w * 0.17, reach * Math.sin(Math.PI / tanks)))
  for (let k = 0; k < tanks; k++) {
    const a = Math.PI * ((2 * k) / tanks + 0.5)
    const x = Math.cos(a) * reach
    const y = Math.sin(a) * reach * 0.8 - w * 0.06
    pen.strut(0, -w * 0.06, x, y)
    tank(s, x, y, r)
  }
  pen.box(-w * 0.09, -w * 0.14, Math.max(2, Math.round(w * 0.18)), Math.max(2, Math.round(w * 0.16)), pen.trim)
}

export const tanksAt = (grown: number): number => 2 + 2 * Math.min(2, Math.floor(grown / 1.5))

export function depotPlan(family: Family, state: number, tanks: number): (s: Sheet) => void {
  return (s) => {
    const { pen } = s
    const { w } = pen
    if (w < DEPOT_PLAN_PX) {
      const dead = state !== STATE.live
      pen.dot(0, 0, dead ? DEAD_MARK : pen.trim[0])
      if (w >= MARK_PX) {
        pen.metalDot(0, -1, 0)
        pen.metalDot(1, 1, 0)
        pen.metalDot(2, 0, 1)
        if (w >= 4.5) {
          pen.metalDot(0, -1, -1)
          pen.metalDot(1, 1, -1)
        }
      }
      return
    }
    const plan = PLAN_OF_BODY[family.body]
    ;(plan === PLAN.beam ? row : plan === PLAN.orb ? wheel : stack)(s, tanks)
    const port = w * 0.47
    pen.strut(0, 1, 0, port, 1)
    pen.arms(port, w * 0.24, w >= 18 ? 2 : 1)
    pen.lamp(0, -w * 0.5 - 1, C.starRed)
    pen.window(0, 0)
  }
}
