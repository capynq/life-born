import { clamp, hash, mix, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { FRAME } from '../look/look.constants'
import type { Dyes } from '../look/yard/inks'
import type { Ball } from './ball'
import { BALL, HOOP, LIGHT, RIM, SHADE, THROW } from './ball.constants'
import { floats } from './bounds'
import type { Hoop } from './hoop'
import { CUPS, type Knocks } from './knocks'
import type { Throw } from './throw'

export function paintBall(s: Screen, X: number, Y: number, { x, y, turn }: Ball, dyes: Dyes): void {
  const { r } = BALL
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      const d = Math.hypot(i, j)
      if (d <= r + 0.3) {
        const slice = Math.floor(((Math.atan2(j, i) + turn) / Math.PI) * 3 + 60) % 2 === 0
        const lit = i + j < -2 ? 1.12 : i + j > 3 ? 0.66 : 0.92
        const c = d < 1 ? dyes.pale : slice ? dyes.fill : LIGHT
        s.ink(X + x + i, Y + y + j, [Math.min(255, c[0] * lit), Math.min(255, c[1] * lit), Math.min(255, c[2] * lit)])
      }
    }
  }
}

/* The way it would go from his hand, in a few dots that fade. */
export function paintAim(s: Screen, X: number, Y: number, { x, y }: Ball, { to }: Throw): void {
  const [dx, dy] = [to.x - x, to.y - y]
  const all = clamp(Math.hypot(dx, dy) / THROW.pace, THROW.least, THROW.longest)
  const falls = floats(x) ? 0 : BALL.falls
  const [vx, vy] = [dx / all, dy / all - (falls * all) / 2]
  for (let k = 1; k <= THROW.dots; k++) {
    const t = k * THROW.apart + 0.03
    if (t < all) {
      const a = 1 - (0.7 * k) / THROW.dots
      const [px, py] = [Math.round(X + x + vx * t), Math.round(Y + y + vy * t + (falls * t * t) / 2)]
      s.disc(px, py, 2.1, SHADE, 0.7 * a)
      s.disc(px, py, 1.1, LIGHT, a)
    }
  }
}

/* The half of the hoop that is behind the ball, or the one before it, with its arm to the wall. */
export function paintHoop(s: Screen, X: number, Y: number, { t, up }: Hoop, fore: boolean, calm: boolean): void {
  const { x, y, wide, gladS, sparks } = HOOP
  const glad = clamp(1 - t / gladS)
  const dips = calm || glad === 0 ? 0 : Math.sin(t * 22) * 1.6 * glad * glad
  const rim = (a: RGB): RGB => [mix(a[0], 255, glad), mix(a[1], 240, glad), mix(a[2], 170, glad)]
  if (!fore) {
    s.stroke(X + 183, Y + y + 1, X + x - wide, Y + y + 1, FRAME[3])
    s.stroke(X + 183, Y + y + 6, X + x - wide, Y + y + 1, FRAME[2])
  }
  for (let k = 0; k <= 26; k++) {
    const w = (fore ? 0 : Math.PI) + (k / 26) * Math.PI
    s.ink(X + x + Math.cos(w) * wide, Y + y + dips + Math.sin(w) * 2.6, rim(fore ? RIM[1] : RIM[0]))
    if (fore) {
      s.ink(X + x + Math.cos(w) * wide, Y + y + dips + Math.sin(w) * 2.6 - 1, rim(RIM[2]))
    }
  }
  if (!fore) {
    return
  }
  net(s, X + x, Y + y + dips, glad, up)
  if (glad > 0) {
    s.glow(X + x, Y + y, 34, RIM[2], 0.75 * glad, 5)
    for (let k = 0; k < sparks; k++) {
      const w = hash(k, 971) * TAU
      const d = mix(8, 30, hash(k, 972)) * (1 - glad ** 3)
      s.ink(X + x + Math.cos(w) * d, Y + y + Math.sin(w) * d, k % 2 === 0 ? RIM[2] : [255, 250, 220], glad)
    }
  }
}

/* It hangs from the front of the hoop and is thrown out the way the ball went. */
function net(s: Screen, x: number, y: number, glad: number, up: boolean): void {
  const long = 9 + (up ? -13 : 4) * glad
  const step = Math.sign(long)
  for (let j = 1; j <= Math.abs(long); j++) {
    const q = j / Math.abs(long)
    const w = HOOP.wide * mix(0.95, 0.55, q)
    for (let k = 0; k < 6; k++) {
      const i = ((k / 5) * 2 - 1) * w + ((j + k) % 4 < 2 ? 0.6 : -0.6)
      s.ink(x + i, y + 2 + j * step, LIGHT, 0.5)
    }
  }
}

/* The cups that are off the table. Those that stand are the table's. */
export function paintCups(s: Screen, X: number, Y: number, { cups }: Knocks, dyes: Dyes): void {
  for (const c of cups) {
    if (!c.off) {
      continue
    }
    const lies = c.y >= 43
    const [cs, sn] = lies ? [0, 1] : [Math.cos(c.turn), Math.sin(c.turn)]
    for (let v = -1; v <= 1; v++) {
      for (let u = -2; u <= 2; u++) {
        s.ink(X + c.x + u * cs - v * sn, Y + c.y - 1 + u * sn * 0.6 + v * cs, u < 0 ? dyes.pale : dyes.fill)
      }
    }
    if (lies) {
      for (let i = 2; i < 8; i++) {
        s.ink(X + c.x + i, Y + 44, [118, 70, 46], 0.7)
      }
    }
  }
}

export const cupStands = (x: number, { cups }: Knocks): boolean => !cups[CUPS.indexOf(x)].off
