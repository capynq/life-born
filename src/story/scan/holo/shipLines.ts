import type { RGB } from '../../base/math'
import { coarse } from '../../land/view/ship/landerTable'
import type { Line, P } from './lines'

const { inks, up } = coarse

/* Slices from her tail to her nose, and points across each. */
const SLICE = { from: -0.86, to: 0.96, step: 0.091, wide: 0.84, fine: 0.035 } as const
/* Lower than this it is a wing or a strut. */
const EDGE_UP = 0.25
const HIGH = { top: 0.34, low: 0.2 } as const

/* Her red patches are marked, her glass is pale. */
function kindOf(ramp: readonly RGB[]): Line['c'] {
  const [r, g, b] = ramp[2]
  return r > 180 && b < 90 ? 2 : g > 150 && r < 90 ? 1 : 0
}

interface Piece {
  top: P[]
  low: P[]
  c: Line['c']
}

/* The next piece begins where the last one ended. */
const after = (last: Piece | undefined, c: Line['c']): Piece => ({ top: last?.top.slice(-1) ?? [], low: last?.low.slice(-1) ?? [], c })

/* One slice, cut where she ends or is made of something else. */
function slice(u: number): Line[] {
  const all: Piece[] = []
  let now: Piece | undefined
  for (let v = -SLICE.wide; v <= SLICE.wide; v += SLICE.fine) {
    const o = coarse.placeAt(u, v)
    if (o < 0 || up[o] < 0) {
      now = undefined
      continue
    }
    const c = kindOf(inks[o])
    if (now === undefined || now.c !== c) {
      now = after(now, c)
      all.push(now)
    }
    now.top.push([u, up[o] * HIGH.top, v])
    now.low.push([u, -up[o] * HIGH.low, v])
  }
  return all.flatMap(({ top, low, c }) => [{ p: top, c }, { p: low, c }]).filter((k) => k.p.length > 1)
}

/* Her outline: where each slice of her body ends, on either side, and the line of her back. The pods beside her are no part of it. */
const BODY = 0.46

function edges(at: readonly number[]): Line[] {
  const side = (s: number): P[] => at.flatMap((u): P[] => {
    for (let v = BODY; v > 0; v -= SLICE.fine / 2) {
      const o = coarse.placeAt(u, v * s)
      if (o >= 0 && up[o] > EDGE_UP) {
        return [[u, 0, v * s]]
      }
    }
    return []
  })
  const back = at.flatMap((u): P[] => {
    const o = coarse.placeAt(u, 0)
    return o < 0 || up[o] < 0 ? [] : [[u, up[o] * HIGH.top, 0]]
  })
  const [left, right] = [side(-1), side(1)]
  const tip: P[] = [...left.slice(-1), ...back.slice(-1), ...right.slice(-1)]
  return [left, right, back, tip].map((p): Line => ({ p, c: 0 })).filter((k) => k.p.length > 1)
}

/* The whole ship in slices, as she stands on her legs now: the old one has her every line. */
export function shipLines(): Line[] {
  const n = Math.floor((SLICE.to - SLICE.from) / SLICE.step)
  const at = Array.from({ length: n + 1 }, (_, k) => SLICE.from + k * SLICE.step)
  return [...at.flatMap(slice), ...edges(at)]
}
