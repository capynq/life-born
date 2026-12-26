import { TAU } from '../../base/math'
import { Screen } from '../../base/screen'
import { clockFace } from '../../dash/clockFace'
import { Plate } from '../look/plate'
import { layLump, layOre, lumpOf } from '../../belt/look/ore'
import { SCRAPS } from '../look/scrap'
import { layCan, layChart, layPlate, layTip, THINGS } from '../look/things'
import type { Lump } from '../loads/carry.constants'
import { DARK } from './view.constants'
import { SPRITE, STOPPED } from './loose.constants'

export type Drawn = keyof typeof THINGS | keyof typeof SCRAPS | 'clock' | 'chart' | 'fuel' | 'iron' | 'tip' | 'ore' | Lump

const { size: SIZE, turns: TURNS } = SPRITE
const HALF = SIZE / 2
const BOX = { left: -HALF, top: -HALF, w: SIZE, h: SIZE }
/* Whatever tumbles out there is lit from above. */
const SUNLIT = { x: 0.5, y: -0.9 } as const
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

const LAID: Readonly<Record<Exclude<Drawn, 'clock' | Lump>, (p: Plate, x: number, y: number) => void>> = { ...THINGS, ...SCRAPS, chart: layChart, fuel: layCan, iron: layPlate, tip: layTip, ore: layOre }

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

/* A small thing as it lies turned by `a`, seen by next to no light, or outside in the light of the star. */
export function spriteOf(is: Drawn, a: number, sunny = false): Plate {
  const k = ((Math.round((a / TAU) * TURNS) % TURNS) + TURNS) % TURNS
  const name = `${is}${k}${sunny}`
  let p = MADE.get(name)
  if (p === undefined) {
    p = turned(laid(is), (k / TURNS) * TAU)
    p.bake(sunny ? { sunny: 1, dark: () => (is in SCRAPS ? DARK.scrap : DARK.hull), sun: SUNLIT } : { sunny: 0, dark: () => DARK.loose })
    MADE.set(name, p)
  }
  return p
}

/* Of each small picture the cells that are not empty, two numbers for each: across and down from its corner. None is lit anew once it is made. */
const FULL = new WeakMap<Plate, Uint8Array>()

function fullOf(p: Plate): Uint8Array {
  let full = FULL.get(p)
  if (full === undefined) {
    const { w } = p.box
    full = Uint8Array.from([...p.lit.keys()].filter((o) => p.lit[o] !== 0).flatMap((o) => [o % w, Math.floor(o / w)]))
    FULL.set(p, full)
  }
  return full
}

/* One of the small pictures made here, laid quickly: there may be many of them. */
export function layLoose(s: Screen, is: Drawn, turn: number, X: number, Y: number): void {
  const p = spriteOf(is, turn, true)
  const full = fullOf(p)
  const { px32, w, h } = s
  const [x0, y0] = [X + p.box.left, Y + p.box.top]
  for (let k = 0; k < full.length; k += 2) {
    const x = x0 + full[k]
    const y = y0 + full[k + 1]
    if (x >= 0 && x < w && y >= 0 && y < h) {
      px32[y * w + x] = p.lit[full[k + 1] * p.box.w + full[k]]
    }
  }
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
