import { bayer, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { FRAME, SEAM } from '../look/look.constants'
import type { Dyes } from '../look/yard/inks'
import type { WAY_IN, WAY_OUT } from './lock.constants'

const WARM: RGB = [255, 214, 140]
const LIT: RGB = [255, 244, 214]
/* The slit of light in the mouth that its shutter covers. */
const SLIT = { x: -75, y: -24, half: 5, high: 14 } as const
/* One who walks through a door. */
const WALKS = ['..##.......#####', '..##.......#...#', '...........#...#', '.####......#...#', '#.##.#.#...#...#', '..##...##..#...#', '..##.#####.#...#', '.#..#..##..#...#', '.#..#..#...#...#', '#...#......#...#', '#...##...#######']

/* How it stands: how near he is, 0 to 1, and whether it leads in or out. */
interface Signs { near: number; t: number; at: typeof WAY_IN | typeof WAY_OUT }

/* The sign that says where one goes in, and the same the other way about where one goes out. It wakes as he comes near. */
export function paintSign(s: Screen, X: number, Y: number, dyes: Dyes, { near, t, at: SIGN }: Signs): void {
  const turned = (i: number): number => (SIGN.out ? SIGN.w - 1 - i : i)
  const [x0, y0] = [X + SIGN.x, Y + SIGN.y]
  for (const x of [5, SIGN.w - 6]) {
    s.stroke(x0 + x, y0 + (SIGN.out ? -1 : SIGN.h), x0 + x, y0 + (SIGN.out ? -SIGN.post : SIGN.h + SIGN.post), FRAME[1])
  }
  const a = 0.62 + 0.38 * near
  for (let j = 0; j < SIGN.h; j++) {
    for (let i = 0; i < SIGN.w; i++) {
      const edge = i === 0 || j === 0 || i === SIGN.w - 1 || j === SIGN.h - 1
      const on = WALKS[j - 3]?.[turned(i) - 12] === '#'
      s.ink(x0 + i, y0 + j, edge ? FRAME[3] : on ? LIT : dyes.deep, on ? a : 1)
    }
  }
  /* Three marks run toward the door, one after another. */
  for (let k = 0; k < 2; k++) {
    const lit = 0.3 + 0.7 * smooth(0.55, 1, 0.5 + 0.5 * Math.sin(t * 4 - k * 1.4))
    for (let e = -3; e <= 3; e++) {
      s.ink(x0 + turned(6 + k * 4 - Math.abs(e)), y0 + 8 + e, WARM, lit)
    }
  }
  s.glow(x0 + SIGN.w / 2, y0 + SIGN.h / 2, 30, WARM, 0.22 + 0.3 * near, 5)
}

/* The mouth as one sees it from outside: a line of light, that widens as the door in it opens. */
export function paintMouth(s: Screen, X: number, Y: number, outer: number): void {
  const half = 1 + outer * SLIT.high
  for (let j = -SLIT.high; j <= SLIT.high; j++) {
    const wide = SLIT.half * Math.sqrt(1 - (j / (SLIT.high + 1)) ** 2)
    if (Math.abs(j) > half) {
      for (let i = -Math.ceil(wide); i <= wide; i++) {
        s.ink(X + SLIT.x + i, Y + SLIT.y + j, Math.abs(Math.abs(j) - half) < 1 ? FRAME[3] : (j & 3) === 0 ? SEAM : FRAME[1])
      }
    }
  }
  if (outer > 0) {
    for (let k = 0; k < 40 * outer; k++) {
      for (let e = -4 - k * 0.3; e < 5 + k * 0.3; e++) {
        const [i, j] = [X - 81 - k, Math.round(Y + SLIT.y + 4 + e)]
        if (bayer(i, j) < outer * (1 - k / 40)) {
          s.add(i, j, WARM[0], WARM[1], WARM[2], 0.2 * (1 - k / 40))
        }
      }
    }
  }
  s.glow(X + SLIT.x, Y + SLIT.y, 12 + 26 * outer, WARM, 0.25 + 0.55 * outer, 5)
}
