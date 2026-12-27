import { TAU } from '../../base/math'
import { Screen } from '../../base/screen'
import { clockFace } from '../../dash/clockFace'
import { BRASS } from '../look/look.constants'
import { Plate } from '../look/plate'
import { layLump, layOre, lumpOf } from '../../belt/look/ore'
import { BURNS, layHeart, layKit, layRich } from '../look/prizes'
import { SCRAPS } from '../look/scrap'
import { layCan, layCell, layChart, layPlate, layTip, THINGS } from '../look/things'
import type { Lump, Prize } from '../loads/carry.constants'
import { DARK } from './view.constants'
import { SPRITE, STOPPED } from './loose.constants'

export type Drawn = keyof typeof THINGS | keyof typeof SCRAPS | 'clock' | 'chart' | 'fuel' | 'iron' | 'tip' | 'ore' | 'cell' | Prize | Lump

const { size: SIZE, turns: TURNS } = SPRITE
const HALF = SIZE / 2
const BOX = { left: -HALF, top: -HALF, w: SIZE, h: SIZE }
/* Whatever tumbles out there is lit from above. */
const SUNLIT = { x: 0.5, y: -0.9 } as const
const EMPTY = 0xff000000

/* How far its brass goes from the middle. */
const CLOCK = { from: 11.6, to: 13.6 } as const

/* The same clock her own sill has, in the brass it was torn out with. */
function layClock(p: Plate): void {
  const s = new Screen()
  s.size(SIZE, SIZE, false)
  clockFace(s, HALF, HALF, STOPPED, 0)
  for (let k = 0; k < s.px32.length; k++) {
    if (s.px32[k] !== EMPTY) {
      p.put((k % SIZE) - HALF, Math.floor(k / SIZE) - HALF, [s.px[k * 4], s.px[k * 4 + 1], s.px[k * 4 + 2]])
    }
  }
  for (let y = -HALF; y < HALF; y++) {
    for (let x = -HALF; x < HALF; x++) {
      const d = Math.hypot(x, y)
      if (d >= CLOCK.from && d <= CLOCK.to) {
        p.put(x, y, BRASS[d < CLOCK.from + 0.8 ? 2 : 3], x / d, y / d, 0.5)
      }
    }
  }
}

const LAID: Readonly<Record<Exclude<Drawn, 'clock' | Lump>, (p: Plate, x: number, y: number) => void>> = { ...THINGS, ...SCRAPS, chart: layChart, fuel: layCan, iron: layPlate, tip: layTip, ore: layOre, cell: layCell, heart: layHeart, kit: layKit, rich: layRich }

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

const turnOf = (a: number): number => ((Math.round((a / TAU) * TURNS) % TURNS) + TURNS) % TURNS

/* A small thing as it lies turned by `a`, seen by next to no light, or outside in the light of the star. */
export function spriteOf(is: Drawn, a: number, sunny = false): Plate {
  const k = turnOf(a)
  const name = `${is}${k}${sunny}`
  let p = MADE.get(name)
  if (p === undefined) {
    p = turned(laid(is), (k / TURNS) * TAU)
    p.bake(sunny ? { sunny: 1, dark: () => (is in SCRAPS ? DARK.scrap : DARK.hull), sun: SUNLIT } : { sunny: 0, dark: () => DARK.loose })
    if (BURNS[is] !== undefined) {
      p.burns(BURNS[is])
    }
    MADE.set(name, p)
  }
  return p
}

interface Full { across: Uint8Array; down: Uint8Array; lit: Uint32Array; left: number; top: number; w: number; h: number }
/* Of each small picture outside, turn by turn, the cells that are not empty: across and down from its corner, and how they are lit. None is lit anew once it is made. */
const FULL = new Map<Drawn, Full[]>()

function fullOf(is: Drawn, a: number): Full {
  let turns = FULL.get(is)
  if (turns === undefined) {
    turns = []
    FULL.set(is, turns)
  }
  return (turns[turnOf(a)] ??= full(spriteOf(is, a, true)))
}

function full({ box: { left, top, w, h }, lit }: Plate): Full {
  const cells: number[] = []
  for (let o = 0; o < lit.length; o++) {
    if (lit[o] !== 0) {
      cells.push(o)
    }
  }
  return { across: Uint8Array.from(cells, (o) => o % w), down: Uint8Array.from(cells, (o) => Math.floor(o / w)), lit: Uint32Array.from(cells, (o) => lit[o]), left, top, w, h }
}

/* One of the small pictures made here, laid quickly: there may be many of them. */
export function layLoose(s: Screen, is: Drawn, turn: number, X: number, Y: number): void {
  const box = fullOf(is, turn)
  const { across, down, lit } = box
  const { px32, w, h } = s
  const [x0, y0] = [X + box.left, Y + box.top]
  const n = lit.length
  if (x0 >= 0 && y0 >= 0 && x0 + box.w <= w && y0 + box.h <= h) {
    const corner = y0 * w + x0
    for (let k = 0; k < n; k++) {
      px32[corner + down[k] * w + across[k]] = lit[k]
    }
    return
  }
  for (let k = 0; k < n; k++) {
    const x = x0 + across[k]
    const y = y0 + down[k]
    if (x >= 0 && x < w && y >= 0 && y < h) {
      px32[y * w + x] = lit[k]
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
