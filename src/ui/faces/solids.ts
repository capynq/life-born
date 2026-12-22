/* The solids a portrait is built of (LB-134): ellipsoids, boxes and tapering tubes, turned in space. x runs right, y down and z to the viewer. */

export type V3 = readonly [number, number, number]
export type Turn3 = readonly number[]

export interface Turns {
  yaw?: number
  pitch?: number
  roll?: number
}

export interface Solid {
  at: V3
  /* Radii, or half sides for a box. */
  size: V3
  turn: Turn3
  box?: boolean
}

/* Where a part's own space sits in the picture. */
export interface Pose {
  turn: Turn3
  at: V3
}

const UPRIGHT: Turn3 = [1, 0, 0, 0, 1, 0, 0, 0, 1]
const TAU = Math.PI * 2

export function times(a: Turn3, b: Turn3): Turn3 {
  const out: number[] = []
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      out.push(a[row * 3] * b[col] + a[row * 3 + 1] * b[3 + col] + a[row * 3 + 2] * b[6 + col])
    }
  }
  return out
}

/* Rolls first, then pitches, then yaws. */
export function turned(yaw = 0, pitch = 0, roll = 0): Turn3 {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)]
  return times([cy, 0, sy, 0, 1, 0, -sy, 0, cy], times([1, 0, 0, 0, cp, -sp, 0, sp, cp], [cr, -sr, 0, sr, cr, 0, 0, 0, 1]))
}

export const turnedBy = (m: Turn3, v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]
export const turnedBack = (m: Turn3, x: number, y: number, z: number): V3 => [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z]

export function placed(pose: Pose, v: V3): V3 {
  const p = turnedBy(pose.turn, v)
  return [p[0] + pose.at[0], p[1] + pose.at[1], p[2] + pose.at[2]]
}

export function ball(x: number, y: number, z: number, rx: number, ry = rx, rz = rx, by?: Turns): Solid {
  return { at: [x, y, z], size: [rx, ry, rz], turn: by === undefined ? UPRIGHT : turned(by.yaw, by.pitch, by.roll) }
}

export function box(x: number, y: number, z: number, rx: number, ry: number, rz: number, by?: Turns): Solid {
  return { ...ball(x, y, z, rx, ry, rz, by), box: true }
}

/* A tube through the points from radius r0 to r1, as a run of balls along a smooth curve; `flat` thins it front to back. */
export function tube(points: readonly V3[], r0: number, r1 = r0, flat = 1): Solid[] {
  const spans = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1], p[2] - points[i][2]))
  const total = spans.reduce((sum, span) => sum + span, 0)
  const out: Solid[] = []
  for (let along = 0; along <= total; ) {
    let k = 0
    let rest = along
    while (k < spans.length - 1 && rest > spans[k]) {
      rest -= spans[k]
      k++
    }
    const t = spans[k] > 0 ? Math.min(1, rest / spans[k]) : 0
    const before = points[Math.max(0, k - 1)]
    const from = points[k]
    const to = points[k + 1]
    const after = points[Math.min(points.length - 1, k + 2)]
    const curve = (axis: number): number =>
      0.5 * (2 * from[axis] + (to[axis] - before[axis]) * t + (2 * before[axis] - 5 * from[axis] + 4 * to[axis] - after[axis]) * t * t + (3 * from[axis] - before[axis] - 3 * to[axis] + after[axis]) * t * t * t)
    const r = r0 + (r1 - r0) * (along / total)
    out.push(ball(curve(0), curve(1), curve(2), r, r, r * flat))
    along += Math.max(0.6, r * 0.55)
  }
  return out
}

/* n solids round a circle, by the angle from the top. */
export const around = (n: number, make: (angle: number, i: number) => Solid): Solid[] => Array.from({ length: n }, (_, i) => make((i / n) * TAU, i))

/* The same solids on the left (-1) and the right (1). */
export const bothSides = (make: (side: number) => Solid[]): Solid[] => [...make(-1), ...make(1)]
