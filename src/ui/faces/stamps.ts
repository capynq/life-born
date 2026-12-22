import { C } from '../../render/palette'
import { EYES, NARROW_FACING, SHUT_AT, type EyeKind } from './eyes.constants'
import type { Sculptor } from './sculptor'
import type { Ramp } from './skins.constants'
import { placed, turnedBy, type Pose, type V3 } from './solids'

export interface Eye {
  kind: EyeKind
  at: V3
  iris: Ramp
  /* Rows of the eye the lid covers. */
  lid: number
}

export type StampInks = Readonly<Record<string, number>>

/* Drawn on the finished sculpture at a point of its own space, and hidden where something stands in front. */
export function stamp(sculptor: Sculptor, pose: Pose, at: V3, rows: readonly string[], inkAt: (sign: string, x: number, y: number) => number | undefined): void {
  const p = placed(pose, at)
  const x0 = Math.round(p[0] - rows[0].length / 2)
  const y0 = Math.round(p[1] - rows.length / 2)
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ink = row[x] === '.' ? undefined : inkAt(row[x], x, y)
      if (ink !== undefined) {
        sculptor.put(x0 + x, y0 + y, ink, p[2])
      }
    }
  })
}

export function stroke(sculptor: Sculptor, pose: Pose, points: readonly V3[], ink: number): void {
  for (let i = 1; i < points.length; i++) {
    const a = placed(pose, points[i - 1])
    const b = placed(pose, points[i])
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))))
    for (let k = 0; k <= steps; k++) {
      const t = k / steps
      sculptor.put(Math.floor(a[0] + (b[0] - a[0]) * t), Math.floor(a[1] + (b[1] - a[1]) * t), ink, a[2] + (b[2] - a[2]) * t)
    }
  }
}

const narrower = (row: string): string => row.slice(0, Math.ceil(row.length / 2)) + row.slice(Math.ceil(row.length / 2) + 1)

export function stampEye(sculptor: Sculptor, pose: Pose, eye: Eye, skin: Ramp, shut: boolean): void {
  const out = turnedBy(pose.turn, [eye.at[0], 0, Math.max(4, eye.at[2])])
  const whole = EYES[eye.kind].split(' ')
  const turnedAway = out[2] / Math.hypot(out[0], out[2]) < NARROW_FACING
  const rows = turnedAway && whole[0].length >= 5 ? whole.map(narrower) : whole
  const last = rows[0].length - 1
  const closed = Math.min(rows.length - 1, Math.floor(rows.length * SHUT_AT))
  const inks: StampInks = { k: skin[0], p: C.void, i: eye.iris[1], j: eye.iris[3], h: C.white, w: C.white, s: C.mist, l: skin[3] }
  stamp(sculptor, pose, eye.at, rows, (sign, x, y) => {
    if (shut) {
      const onLine = y === closed || (y === closed - 1 && (x === 0 || x === last))
      return onLine ? skin[0] : y > closed ? skin[2] : skin[3]
    }
    if (eye.lid === 0 || y > eye.lid || sign === 'k') {
      return inks[sign]
    }
    return y === eye.lid ? skin[0] : y === eye.lid - 1 ? skin[1] : skin[3]
  })
}
