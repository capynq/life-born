import { Screen } from '../../base/screen'
import { Seam } from '../../hands/weld/seam'
import { STAGE } from './film.constants'
import type { Stage } from './stage'

const TWICE = 2
const near = new Screen()
near.size(Math.ceil(STAGE.w / TWICE), Math.ceil(STAGE.h / TWICE), false)
const METAL = [[70, 78, 104], [86, 96, 124], [104, 114, 144]] as const
const MID = { x: 15, y: 10 } as const
const PLATE = { kind: 'iron', shape: 1, id: 0 } as const

/* A plate on her hull from quite near, and its seam as far as the flame has gone; where that is now comes back. */
export function seam({ s, held, down, f }: Stage): { x: number; y: number } {
  const seam = new Seam('fins', PLATE)
  const way = seam.way
  const upTo = f > 0.5 && !down ? way.length : Math.floor(held * way.length)
  for (let k = 0; k < upTo; k++) {
    seam.melt(way[k].x, way[k].y, 1)
    seam.step(0.03)
  }
  for (let j = 0; j < near.h; j++) {
    for (let i = 0; i < near.w; i++) {
      near.ink(i, j, METAL[(i % 13 === 0 || j % 9 === 0 ? 0 : (i + j) % 5 === 0 ? 2 : 1)])
    }
  }
  seam.paint(near, MID.x, MID.y, 0)
  for (let j = 0; j < s.h; j++) {
    for (let i = 0; i < s.w; i++) {
      s.px32[j * s.w + i] = near.px32[(j >> 1) * near.w + (i >> 1)]
    }
  }
  const at = way[Math.min(way.length - 1, upTo)]
  return { x: (MID.x + at.x) * TWICE, y: (MID.y + at.y) * TWICE }
}
