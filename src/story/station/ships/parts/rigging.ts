import { clamp, hash, type RGB } from '../../../base/math'
import { ballIn, barIn, touches, trussIn } from '../../look/yard/clip'
import type { Plate } from '../../look/plate'
import { CELLS, GLASS, LEAF } from '../kit/dress.constants'
import { dim } from './vessels'

type Ramp = readonly RGB[]
type Pt = readonly [number, number]

const span = (pts: readonly Pt[], k: 0 | 1): [number, number] => [Math.min(...pts.map((q) => q[k])), Math.max(...pts.map((q) => q[k]))]

/* A flat sheet between corners: a fin, a sail, a shield seen from its side. `ink` gets the way along it and across it. */
export function sheet(p: Plate, pts: readonly Pt[], ink: (x: number, y: number, edge: number) => RGB | null, lean: readonly [number, number, number]): void {
  const [[x0, x1], [y0, y1]] = [span(pts, 0), span(pts, 1)]
  if (!touches(p, x0, y0, x1, y1, 1)) {
    return
  }
  const { left, top, w, h } = p.box
  for (let y = Math.max(Math.floor(y0), top); y <= Math.min(y1, top + h - 1); y++) {
    const cuts: number[] = []
    pts.forEach(([ax, ay], k) => {
      const [bx, by] = pts[(k + 1) % pts.length]
      if ((ay <= y) !== (by <= y)) {
        cuts.push(ax + ((y - ay) / (by - ay)) * (bx - ax))
      }
    })
    cuts.sort((a, b) => a - b)
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      for (let x = Math.max(Math.ceil(cuts[k]), left); x < Math.min(cuts[k + 1], left + w); x++) {
        const edge = Math.min(x - cuts[k], cuts[k + 1] - x)
        const c = ink(x, y, edge)
        if (c !== null) {
          p.put(x, y, c, lean[0] + (x - cuts[k] < 2 ? -0.6 : cuts[k + 1] - x < 2 ? 0.6 : 0), lean[1], lean[2])
        }
      }
    }
  }
}

/* A fin: dark at its root, ribs through it, an edge that has been worn bright, and a tip in their colour. */
export function fin(p: Plate, pts: readonly Pt[], ink: Ramp, tip: RGB, tipAt: number): void {
  const up = tipAt < pts[0][1]
  sheet(p, pts, (x, y, edge) => {
    const far = up ? y < tipAt : y > tipAt
    const c = far ? tip : ink[hash(Math.floor((x - y * 0.4) / 26) + Math.floor(y / 19) * 40, 3) > 0.5 ? 2 : 1]
    return edge < 2 ? ink[3] : Math.floor(x - y * 0.4) % 26 === 0 || (!far && y % 19 === 0) ? dim(c, 0.6) : c
  }, [0.15, up ? -0.35 : 0.35, 0.8])
}

/* Wings of dark cells that drink light, in a frame. */
export function cellWing(p: Plate, x0: number, y0: number, x1: number, y1: number, bone: Ramp, gold = false): void {
  if (!touches(p, x0, y0, x1, y1, 1)) {
    return
  }
  const { left, top, w, h } = p.box
  for (let y = Math.max(Math.ceil(y0), top); y < Math.min(y1, top + h); y++) {
    for (let x = Math.max(Math.ceil(x0), left); x < Math.min(x1, left + w); x++) {
      const [u, v] = [x - x0, y - y0]
      const rim = u < 2 || v < 2 || x1 - x < 3 || y1 - y < 3
      const bar = u % 15 === 0 || v % 12 === 0
      const cell = CELLS[1 + Math.floor(hash(Math.floor(u / 15) + Math.floor(v / 12) * 40 + x0, 9) * 2.99)]
      const c = rim ? bone[3] : bar ? bone[1] : gold ? [cell[0] + 90, cell[1] + 50, cell[2] * 0.45] as const : cell
      p.put(x, y, c, -0.1 + ((u % 15) - 7) * 0.02, -0.35, 0.9)
    }
  }
}

/* A dish that listens: seen a little from its side. */
export function dish(p: Plate, x: number, y: number, r: number, ink: Ramp, up: 1 | -1): void {
  if (!touches(p, x, y, x, y, r + 8)) {
    return
  }
  barIn(p, x, y, x, y - up * r * 0.7, 3, ink[1])
  for (let i = -r; i <= r; i++) {
    const deep = Math.sqrt(1 - (i / r) ** 2) * r * 0.42
    for (let j = -deep; j <= deep; j++) {
      p.put(x + i, y - up * (r * 0.75) + j * 0.9, Math.abs(j) > deep - 2 ? ink[3] : ink[1 + ((Math.abs(i) >> 2) & 1)], -i / r, -j / r, 0.7)
    }
  }
  barIn(p, x, y - up * r * 0.7, x + 2, y - up * r * 1.4, 2, ink[2])
}

/* An arm with joints and a claw. */
export function arm(p: Plate, pts: readonly Pt[], ink: Ramp, joint: RGB, claw = true): void {
  const [[x0, x1], [y0, y1]] = [span(pts, 0), span(pts, 1)]
  if (!touches(p, x0, y0, x1, y1, 24)) {
    return
  }
  for (let k = 0; k + 1 < pts.length; k++) {
    const [[ax, ay], [bx, by]] = [pts[k], pts[k + 1]]
    const far = Math.hypot(bx - ax, by - ay)
    const [ux, uy] = [(-(by - ay) / far) * 3, ((bx - ax) / far) * 3]
    barIn(p, ax + ux, ay + uy, bx + ux, by + uy, 3, ink[3])
    barIn(p, ax - ux, ay - uy, bx - ux, by - uy, 3, ink[2])
    for (let q = 10; q < far - 6; q += 12) {
      const f = q / far
      barIn(p, ax + (bx - ax) * f + ux, ay + (by - ay) * f + uy, ax + (bx - ax) * (f + 5 / far) - ux, ay + (by - ay) * (f + 5 / far) - uy, 1.5, ink[1])
    }
  }
  pts.slice(0, claw ? -1 : undefined).forEach(([x, y]) => ballIn(p, x, y, 7, (i, j) => (Math.hypot(i - x, j - y) < 2.5 ? ink[0] : joint)))
  if (claw) {
    const [[ax, ay], [x, y]] = [pts[pts.length - 2], pts[pts.length - 1]]
    const a = Math.atan2(y - ay, x - ax)
    for (const side of [-0.7, 0.7]) {
      const [mx, my] = [x + Math.cos(a + side) * 10, y + Math.sin(a + side) * 10]
      barIn(p, x, y, mx, my, 4, ink[3])
      barIn(p, mx, my, mx + Math.cos(a - side * 0.5) * 9, my + Math.sin(a - side * 0.5) * 9, 3, ink[2])
    }
  }
}

/* A gun that turns: a ring, a dome, and two barrels. */
export function turret(p: Plate, x: number, y: number, r: number, way: 1 | -1, ink: Ramp, ring: RGB): void {
  if (!touches(p, x, y, x + way * r * 3.4, y, r + 4)) {
    return
  }
  for (const dy of [-r * 0.36, r * 0.36]) {
    barIn(p, x, y + dy, x + way * r * 3.1, y + dy, Math.max(3, r * 0.3), ink[1])
    barIn(p, x + way * r * 2.7, y + dy, x + way * r * 3.2, y + dy, Math.max(4, r * 0.42), ink[3])
  }
  ballIn(p, x, y, r + 3, () => ink[0])
  ballIn(p, x, y, r, (i, j) => (Math.hypot(i - x, j - y) > r * 0.8 ? ring : Math.abs(j - y) < 1 ? ink[1] : ink[2]))
}

/* Two barrels out of a round mount: how far they reach, and how thick the mount is. */
export function barrels(p: Plate, x: number, y: number, [long, r]: readonly [number, number], ink: Ramp, ring: RGB): void {
  for (const dy of [-r * 0.45, r * 0.45]) {
    barIn(p, x - long, y + dy, x, y + dy, 5, ink[1])
    barIn(p, x - long, y + dy, x - long + 8, y + dy, 7, ink[3])
  }
  ballIn(p, x, y, r + 3, () => ink[0])
  ballIn(p, x, y, r, (i, j) => (Math.hypot(i - x, j - y) > r * 0.72 ? ring : ink[2]))
}

/* A long gun through the length of a ship: coils along a tube. */
export function longGun(p: Plate, x0: number, x1: number, y: number, r: number, ink: Ramp, ring: RGB): void {
  barIn(p, x0, y, x1, y, r * 1.2, ink[1])
  for (let x = x0 + 8, n = 0; x < x1; x += 22, n++) {
    barIn(p, x, y - r, x, y + r, 7, n % 4 === 0 ? ring : ink[2])
  }
  barIn(p, x0 - 4, y - r * 0.8, x0 - 4, y + r * 0.8, 8, ink[3])
}

/* The land under a glass: a far row of trees, a near one, and a pond at its foot. */
function land(u: number, y: number, r: number, water: boolean): RGB {
  const hill = (k: number, high: number): number => high + Math.sin(u * 0.045 + k) * r * 0.07 + Math.sin(u * 0.11 + k * 3) * r * 0.03
  const crowns = (k: number, wide: number): number => {
    const n = Math.floor(u / wide + k)
    const e = (((u / wide + k) % 1) - 0.5) * 2
    return hash(n, 60 + k) > 0.25 ? (0.5 + hash(n, 70 + k) * 0.5) * wide * Math.sqrt(Math.max(0, 1 - e * e)) * 1.25 : 0
  }
  const [far, near] = [hill(1, -r * 0.02), hill(2, r * 0.26)]
  if (water ? y > -r * 0.3 + Math.sin(u * 0.2) * 1.4 : y > r * 0.62) {
    return GLASS[Math.floor(y + Math.sin(u * 0.13) * 3) % 9 === 0 ? 3 : y > r * 0.75 ? 1 : 2]
  }
  if (y > near - crowns(2, 21)) {
    return LEAF[y > near ? 1 : y < near - crowns(2, 21) + 4 ? 3 : 2]
  }
  if (y > far - crowns(1, 13)) {
    return LEAF[y < far - crowns(1, 13) + 2 ? 1 : 0]
  }
  return y > -r * 0.3 ? GLASS[2] : y > -r * 0.62 ? GLASS[1] : GLASS[0]
}

/* A drum or a ball of glass with frames about it, and what grows in it, or water. */
export function glass(p: Plate, x0: number, x1: number, at: number, half: (x: number) => number, bone: Ramp, water: boolean): void {
  const y = Math.floor(at)
  const { left, top, w, h } = p.box
  const mid = (x0 + x1) / 2
  const R = half(mid)
  for (let x = Math.max(Math.floor(x0), left); x < Math.min(x1, left + w); x++) {
    const r = half(x)
    const tilt = (half(x - 2) - half(x + 2)) / 4
    for (let j = Math.max(-Math.floor(r), top - y); j < Math.min(r, top + h - y); j++) {
      const v = clamp((j + 0.5) / r, -1, 1)
      const side = Math.asin(clamp((x - mid) / Math.max(1, R * Math.sqrt(1 - (j / R) ** 2)), -1, 1))
      const frame = Math.abs(((side * 2.2 + 9.5) % 1) - 0.5) * R * 0.45 * Math.cos(side) < 1.2 || Math.abs(((Math.asin(v) * 1.6 + 9.5) % 1) - 0.5) * R * 0.6 < 1.2 || r - Math.abs(j) < 3
      const shine0 = Math.hypot(x - mid + R * 0.4, j + R * 0.45) < R * 0.13
      p.put(x, y + j, frame ? bone[2] : shine0 ? GLASS[3] : land(x - x0, j, R, water), frame ? tilt : tilt * 0.3, frame ? v : v * 0.3 - 0.35, frame ? Math.sqrt(1 - v * v) : 0.9)
    }
  }
}

/* An open beam. */
export function beam(p: Plate, [x0, y0, x1, y1]: readonly [number, number, number, number], wide: number, bone: Ramp, step = 26): void {
  trussIn(p, { x0, y0, x1, y1, wide, step, rail: Math.max(3, Math.min(6, Math.round(wide / 7))), inks: [bone[1], bone[3]] })
}
