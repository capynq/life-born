import { Framebuffer } from '../framebuffer'
import type { Family } from '../ships/family'
import { laid, Shelf, stepOf, type Picture } from '../ships/polyPicture'
import { drawShip, type Clip } from '../ships/shipSprite'
import { PURPOSE, TURNS } from '../ships/ships.constants'
import { BLOCKS, BLOCKS_FROM_PX, BLOCKS_SMALL, FRAME_INKS, FRAMES_AHEAD, HULLS_KEPT, SUNS } from './yards.constants'

/* A ship on its slip (LB-143, step 9): the very hull that will fly, block by block from amidships out, first its frames and then its plates. */

const TAU = 2 * Math.PI
const NONE = 255
const OPEN: Clip = () => false
const shelf = new Shelf(HULLS_KEPT)
let sheet: Framebuffer | null = null

export const forgetHulls = (): void => shelf.clear()

export const blocksOf = (len: number): number => (len >= BLOCKS_FROM_PX ? BLOCKS : BLOCKS_SMALL)

/* How many steps of the work are done: a block's frames stand after its rank, its plates FRAMES_AHEAD later. */
export const stepsAt = (len: number, built: number): number => Math.floor(built * (blocksOf(len) + FRAMES_AHEAD) + 1e-9)

/* When a block's turn comes: 0 amidships, the last at the bow. */
export function rankOf(block: number, blocks: number): number {
  const off = block - (blocks - 1) / 2
  return off <= 0 ? -2 * off : 2 * off - 1
}

function cut(f: Family, purpose: number, len: number, turn: number, sun: number, steps: number): Picture {
  const half = Math.ceil(len * 0.62) + 2
  const n = 2 * half + 1
  sheet ??= new Framebuffer(n, n)
  sheet.resize(n, n)
  sheet.clear(NONE)
  const heading = (turn * TAU) / TURNS
  drawShip(sheet, f, purpose, { x: half, y: half, heading, len, burn: 0, light: (sun * TAU) / SUNS, over: false }, OPEN)
  const hx = Math.cos(heading)
  const hy = Math.sin(heading)
  const blocks = blocksOf(len)
  const out: { x: number; y: number; ink: number }[] = []
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const ink = sheet.pixels[j * n + i]
      if (ink === NONE) {
        continue
      }
      const ahead = (i - half) * hx + (j - half) * hy
      const across = (j - half) * hx - (i - half) * hy
      const done = steps - rankOf(Math.min(blocks - 1, Math.max(0, Math.floor((0.5 + ahead / len) * blocks))), blocks)
      const rib = Math.round(ahead + 512) % 3 === 0
      if (done > FRAMES_AHEAD) {
        out.push({ x: i - half, y: j - half, ink })
      } else if (done > 0 && (rib || Math.abs(across) < 0.6)) {
        out.push({ x: i - half, y: j - half, ink: FRAME_INKS[rib ? 0 : 1] })
      }
    }
  }
  return laid(out)
}

export function hullPicture(f: Family, purpose: number, length: number, heading: number, light: number, built: number): Picture {
  const len = Math.round(length)
  const steps = stepsAt(len, built)
  const turn = stepOf(heading, TURNS)
  const sun = stepOf(light, SUNS)
  const key = `${f.body}.${f.fin}.${f.mark}.${f.engines}.${f.metal}.${f.hue}|${purpose}|${len}|${steps}`
  return shelf.get(key, `${turn}|${sun}`, () => cut(f, Math.min(purpose, PURPOSE.warship), len, turn, sun, steps))
}
