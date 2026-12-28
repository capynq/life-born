import { hash, TAU } from '../../../base/math'
import { BRASS, CLOTH, FRAME, PANE, PLATE, RAIL, SEAM, STAINED } from '../../look/look.constants'
import { Plate } from '../../look/plate'
import { ball, bar } from '../../look/shapes'
import type { Hide, Home } from '../homes.constants'
import type { Space } from '../house/space'
import type { Task } from '../round'

/* How high the rail runs over the deck that it goes by where nothing weighs, and how far its holders stand apart. */
export const RAIL_OVER = 27
const HOLDS = 16
const STRIP = 8

/* Pipes from the deck to the roof, close enough together to stand behind; between them one sees a little of who does. */
function layPipes(p: Plate, x: number, y0: number, y1: number): void {
  for (let y = y0; y < y1; y++) {
    const joint = (y1 - y) % 19 < 2
    for (const [off, wide, c] of [[-6, 4, FRAME], [-1, 3, PLATE], [3, 3, STAINED]] as const) {
      for (let i = 0; i < wide; i++) {
        const lean = ((i + 0.5) / wide) * 2 - 1
        p.put(x + off + i, y, joint ? c[3] : c[2 - (i === wide - 1 ? 1 : 0)], lean, 0, 0.6)
      }
    }
  }
  const turn = y1 - 25
  for (let k = 0; k < 16; k++) {
    p.put(x + 0.5 + Math.cos((k / 16) * TAU) * 3, turn + Math.sin((k / 16) * TAU) * 3, BRASS[3], 0, -0.3)
  }
  p.put(x, turn, BRASS[2])
}

/* `open`: its slits are left out, for who stands behind it. */
function layLocker(p: Plate, x: number, floor: number, open: boolean): void {
  for (let j = 0; j < 27; j++) {
    for (let i = -7; i <= 6; i++) {
      const edge = i === -7 || i === 6 || j === 0 || j === 26
      const slit = j > 4 && j < 13 && j % 2 === 0 && Math.abs(i + 0.5) < 4
      const lock = i === 3 && j > 14 && j < 18
      if (slit && open) {
        continue
      }
      p.put(x + i, floor - 27 + j, edge ? FRAME[1] : lock ? BRASS[3] : slit ? SEAM : hash(i * 31 + j, 77) > 0.94 ? STAINED[2] : PLATE[1], i === -6 ? -0.5 : i === 5 ? 0.5 : 0, slit ? -0.6 : 0)
    }
  }
}

export function layHide(p: Plate, { is, x }: Hide, room: Space, floor: number, open = false): void {
  if (is === 'locker') {
    layLocker(p, x, floor, open)
    return
  }
  let y0 = floor - 4
  while (room.has(x, y0 - 1)) {
    y0--
  }
  let y1 = floor - 4
  while (room.has(x, y1)) {
    y1++
  }
  layPipes(p, x, y0, y1)
}

/* What stands there and does not move: of each chore the thing it is done at. */
const STANDS: Readonly<Record<Task['is'], (p: Plate, x: number, floor: number) => void>> = {
  /* A small table, screwed down. */
  pours(p, x, f) {
    bar(p, x - 5, f - 8, x + 5, f - 8, 2, PLATE[2])
    bar(p, x, f - 7, x, f - 1, 2, FRAME[2])
    bar(p, x - 3, f - 1, x + 3, f - 1, 1, FRAME[2])
  },
  /* A bunk with its cloth drawn tight. */
  straps(p, x, f) {
    for (let i = -7; i <= 7; i++) {
      p.put(x + i, f - 7, CLOTH[i < -3 ? 3 : 2], 0, -0.8)
      p.put(x + i, f - 6, CLOTH[i < -3 ? 2 : 1], 0, -0.3)
      p.put(x + i, f - 5, CLOTH[1])
      p.put(x + i, f - 4, FRAME[3], 0, 0.5)
    }
    for (const i of [-7, 7]) {
      bar(p, x + i, f - 10, x + i, f - 1, 1, FRAME[3])
    }
  },
  wipes(p, x, f) {
    ball(p, x, f - 20, 6.5, () => BRASS[2])
    ball(p, x, f - 20, 4.6, () => PANE[1])
  },
  winds(p, x, f) {
    ball(p, x, f - 20, 6.5, () => BRASS[2])
    ball(p, x, f - 20, 5, () => [214, 206, 180])
    for (let k = 0; k < 4; k++) {
      p.put(x + Math.cos((k / 4) * TAU) * 3.6, f - 20 + Math.sin((k / 4) * TAU) * 3.6, SEAM)
    }
  },
  rights: () => undefined,
  shines: () => undefined,
  /* A door that somebody shut from the other side. */
  knocks(p, x, f) {
    for (let j = 0; j < 23; j++) {
      for (let i = -6; i <= 6; i++) {
        const round = j < 5 && Math.hypot(i, 5 - j) > 6.4
        if (!round) {
          const rim = Math.abs(i) > 4 || j < 2 || (j < 5 && Math.hypot(i, 5 - j) > 4.6)
          p.put(x + i, f - 23 + j, rim ? FRAME[2] : j === 13 ? SEAM : STAINED[1], rim ? Math.sign(i) * 0.5 : 0, 0)
        }
      }
    }
    for (let k = 0; k < 12; k++) {
      p.put(x + 0.5 + Math.cos((k / 12) * TAU) * 2.4, f - 11.5 + Math.sin((k / 12) * TAU) * 2.4, BRASS[3], 0, -0.4)
    }
  },
}

/* All of its house that stands still, on one sheet as large as its rooms. */
export function layHouse(home: Home, room: Space, tasks: readonly Task[]): Plate {
  const { floor, rail: [x0, x1], hides } = home
  const p = new Plate({ left: room.x0, top: room.y0, w: room.x1 - room.x0, h: room.y1 - room.y0 })
  bar(p, x0, floor - RAIL_OVER, x1, floor - RAIL_OVER, 1, RAIL)
  for (let x = x0; x <= x1; x += HOLDS) {
    bar(p, x, floor - RAIL_OVER, x, floor - RAIL_OVER + 2, 1, FRAME[3])
  }
  for (const k of tasks.filter(({ own }) => own !== true)) {
    STANDS[k.is](p, k.x, floor)
  }
  for (const k of hides) {
    layHide(p, k, room, floor)
  }
  return p
}

/* The same in upright strips, each only as high as what is on it: most of the sheet is empty, and to light all of that is dear. */
export function stripsOf({ box: { left, top, w, h }, there, ink, lean }: Plate): Plate[] {
  const strips: Plate[] = []
  for (let i = 0; i < w; i += STRIP) {
    const wide = Math.min(STRIP, w - i)
    const rows = Array.from({ length: h }, (_, j) => j).filter((j) => there.subarray(j * w + i, j * w + i + wide).includes(1))
    if (rows.length === 0) {
      continue
    }
    const [y0, y1] = [rows[0], rows[rows.length - 1]]
    const p = new Plate({ left: left + i, top: top + y0, w: wide, h: y1 - y0 + 1 })
    for (let j = y0; j <= y1; j++) {
      const [o, q] = [j * w + i, (j - y0) * wide]
      p.there.set(there.subarray(o, o + wide), q)
      p.ink.set(ink.subarray(o * 3, (o + wide) * 3), q * 3)
      p.lean.set(lean.subarray(o * 3, (o + wide) * 3), q * 3)
    }
    strips.push(p)
  }
  return strips
}

/* What of a chore moves: `f` 0 as it falls out of order by itself, 1 as the old one leaves it. */
export function layThing(p: Plate, is: Task['is'], f: number): void {
  if (is === 'pours') {
    const y = -13 - Math.round(1 - f)
    for (const [i, j] of [[-1, 0], [0, 1], [1, 0], [-1, 1], [1, 1], [2, 0]]) {
      p.put(i, y + j, i === 2 ? PLATE[1] : PLATE[3])
    }
  } else if (is === 'straps') {
    /* Loose, its end floats up. */
    for (let k = 0; k <= 9; k++) {
      const up = (1 - f) * k * 0.75
      p.put(-1 + k * (0.35 + f * 0.05), -8 - up, k > 7 ? BRASS[3] : STAINED[3], 0, -0.5)
    }
  } else if (is === 'wipes') {
    for (let k = 0; k < 14 * f; k++) {
      const a = k * 0.42 - 2.4
      p.put(Math.cos(a) * (3.4 - k * 0.12), -20 + Math.sin(a) * (3.4 - k * 0.12), PANE[3])
    }
  } else if (is === 'winds') {
    const a = f * TAU - 1.2
    bar(p, 0, -20, Math.cos(a) * 3.6, -20 + Math.sin(a) * 3.6, 1, SEAM)
    bar(p, 0, -20, Math.cos(a / 12 + 2) * 2.4, -20 + Math.sin(a / 12 + 2) * 2.4, 1, SEAM)
  } else if (is === 'rights') {
    layChair(p, (1 - f) * 0.5, (1 - f) * 3)
  }
}

/* It leans over its back foot, a little off the deck. */
function layChair(p: Plate, turn: number, up: number): void {
  const [c, n] = [Math.cos(turn), Math.sin(turn)]
  const at = (x: number, y: number): [number, number] => [x * c - y * n, x * n + y * c - up]
  const line = (a: [number, number], b: [number, number], c0: (typeof PLATE)[number]): void => bar(p, ...at(...a), ...at(...b), 1, c0)
  line([-3, -6], [4, -6], PLATE[3])
  line([-3, -5], [4, -5], CLOTH[2])
  line([4, -14], [4, -6], PLATE[2])
  line([3, -13], [3, -9], CLOTH[1])
  line([-3, -5], [-3, -1], FRAME[3])
  line([4, -5], [4, -1], FRAME[3])
}
