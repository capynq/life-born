import { TAU } from '../../base/math'
import { Screen } from '../../base/screen'
import { clockFace } from '../../dash/clockFace'
import { Plate } from '../look/plate'
import { layLump, layOre, lumpOf } from '../../belt/look/ore'
import { layCan, layChart, layPlate, layTip, THINGS } from '../look/things'
import type { Lump } from '../loads/carry.constants'
import { DARK } from './view.constants'
import { SPRITE, STOPPED } from './loose.constants'

export type Drawn = keyof typeof THINGS | 'clock' | 'chart' | 'fuel' | 'iron' | 'tip' | 'ore' | Lump

const { size: SIZE, turns: TURNS } = SPRITE
const HALF = SIZE / 2
const BOX = { left: -HALF, top: -HALF, w: SIZE, h: SIZE }
const EMPTY = 0xff000000

/* The same clock her own sill has. */
function layClock(p: Plate): void {
  const s = new Screen()
  s.size(SIZE, SIZE, false)
  clockFace(s, HALF, HALF, STOPPED, 0)
  for (let k = 0; k < s.px32.length; k++) {
    if (s.px32[k] !== EMPTY) {
      p.put((k % SIZE) - HALF, Math.floor(k / SIZE) - HALF, [s.px[k * 4], s.px[k * 4 + 1], s.px[k * 4 + 2]])
    }
  }
}

const LAID: Readonly<Record<Exclude<Drawn, 'clock' | Lump>, (p: Plate, x: number, y: number) => void>> = { ...THINGS, chart: layChart, fuel: layCan, iron: layPlate, tip: layTip, ore: layOre }

function laid(is: Drawn): Plate {
  const p = new Plate(BOX)
  const lump = lumpOf(is)
  if (lump !== null) {
    layLump(p, 0, 0, lump)
  } else if (is === 'clock') {
    layClock(p)
  } else {
    LAID[is as keyof typeof LAID](p, 0, 0)
  }
  return p
}

function turned(from: Plate, a: number): Plate {
  const p = new Plate(BOX)
  const [c, n] = [Math.cos(a), Math.sin(a)]
  for (let y = -HALF; y < HALF; y++) {
    for (let x = -HALF; x < HALF; x++) {
      const o = from.at(Math.round(x * c + y * n), Math.round(-x * n + y * c))
      if (o >= 0 && from.there[o] === 1) {
        const [nx, ny, nz] = from.lean.subarray(o * 3, o * 3 + 3)
        p.put(x, y, [from.ink[o * 3], from.ink[o * 3 + 1], from.ink[o * 3 + 2]], nx * c - ny * n, nx * n + ny * c, nz)
      }
    }
  }
  return p
}

const MADE = new Map<string, Plate>()

/* A small thing as it lies turned by `a`, seen by next to no light. */
export function spriteOf(is: Drawn, a: number): Plate {
  const k = ((Math.round((a / TAU) * TURNS) % TURNS) + TURNS) % TURNS
  const name = `${is}${k}`
  let p = MADE.get(name)
  if (p === undefined) {
    p = turned(laid(is), (k / TURNS) * TAU)
    p.bake({ sunny: 0, dark: () => DARK.loose })
    MADE.set(name, p)
  }
  return p
}

/* It covers what is behind it. */
export function laySprite(s: Screen, p: Plate, X: number, Y: number): void {
  const { left, top, w, h } = p.box
  for (let j = 0; j < h; j++) {
    const y = Y + top + j
    if (y < 0 || y >= s.h) {
      continue
    }
    for (let i = 0; i < w; i++) {
      const x = X + left + i
      const c = p.lit[j * w + i]
      if (c !== 0 && x >= 0 && x < s.w) {
        s.px32[y * s.w + x] = c
      }
    }
  }
}
