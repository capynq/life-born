import type { Framebuffer } from '../framebuffer'
import { fillCircle } from '../raster'
import { MAP_INK } from '../civInk'
import { crown, SHIP } from '../civMarks'
import { shownAt } from './ease'
import { CLASH_KEEP_PX, CLASH_RATE, CLASH_REACH_PX, CROWN_OVER_PX, NEST_STEPS } from './glass.constants'
import type { Focus } from './focus'
import { glassInks } from './glassInks'
import { HELD, type HeldStars } from './held'
import { SHIP_WAKE_PX } from './lanes.constants'

/* The marks that stand on the glass over the stars (LB-133): the capitals' sparks and crowns (which capitals wear one is src/app/civCrowns.ts), the sparring of a civil war, and the ships under way. Whole pixels, never dithered. */

const SPARK = [1, 0, -1, 0, 0, 1, 0, -1]

function dot(fb: Framebuffer, x: number, y: number, ink: number): void {
  if (x >= 0 && y >= 0 && x < fb.width && y < fb.height) {
    fb.pixels[y * fb.width + x] = ink
  }
}

/* The light a star's plates let out onto the glass round them, so the dark ball reads as a lamp set in the pane and not as a hole in it. */
export function drawNest(fb: Framebuffer, held: HeldStars, k: number): void {
  const { panes } = glassInks(held.hue[k], held.tone[k])
  const x = Math.round(held.x[k])
  const y = Math.round(held.y[k])
  for (let ring = NEST_STEPS.length - 1; ring >= 0; ring--) {
    fillCircle(fb, x, y, held.plate[k] + 2 + ring, panes[NEST_STEPS[ring]])
  }
}

/* A capital: four points of light round its star. */
export function drawCapital(fb: Framebuffer, held: HeldStars, k: number): void {
  const ink = glassInks(held.hue[k], held.tone[k]).pale
  const x = Math.round(held.x[k])
  const y = Math.round(held.y[k])
  const r = Math.ceil(held.core[k]) + 2
  for (let p = 0; p < SPARK.length; p += 2) {
    for (let j = 0; j < 2; j++) {
      dot(fb, x + SPARK[p] * (r + j), y + SPARK[p + 1] * (r + j), ink)
    }
  }
}

/* Where the crown of a capital stands: over its star. */
export function crownAt(held: HeldStars, k: number): { x: number; y: number } {
  return { x: held.x[k], y: held.y[k] - held.core[k] - CROWN_OVER_PX }
}

export function drawCrowns(fb: Framebuffer, held: HeldStars, crowned: readonly number[], alpha: number): void {
  for (const k of crowned) {
    const at = crownAt(held, k)
    crown(fb, at.x, at.y, alpha)
  }
}

/* A civil war's sparring: each rebel star near a loyal one of its people trades a small spark with it, and keeps its foe while the two stay near. */
export class Clashes {
  private readonly foes = new Map<number, number>()

  draw(fb: Framebuffer, held: HeldStars, zoom: number, time: number, focus: Focus): void {
    const rowOf = new Map<number, number>()
    const rebels: number[] = []
    for (let k = 0; k < held.n; k++) {
      if ((held.flags[k] & HELD.war) === 0 || !focus.lit(held.civ[k])) {
        continue
      }
      if ((held.flags[k] & HELD.rebel) !== 0) {
        rebels.push(k)
      } else {
        rowOf.set(held.id[k], k)
      }
    }
    if (rebels.length === 0) {
      this.foes.clear()
      return
    }
    const fought = new Map<number, number>()
    for (const k of rebels) {
      const foe = this.foeOf(held, k, rowOf)
      if (foe >= 0) {
        fought.set(held.id[k], held.id[foe])
        if (shownAt(held.id[k], zoom)) {
          spark(fb, held, k, foe, time)
        }
      }
    }
    this.foes.clear()
    for (const [id, foe] of fought) {
      this.foes.set(id, foe)
    }
  }

  private foeOf(held: HeldStars, k: number, rowOf: ReadonlyMap<number, number>): number {
    const gap = (o: number): number => (held.civ[o] === held.civ[k] ? Math.hypot(held.x[o] - held.x[k], held.y[o] - held.y[k]) : Infinity)
    const kept = rowOf.get(this.foes.get(held.id[k]) ?? -1)
    if (kept !== undefined && gap(kept) < CLASH_KEEP_PX) {
      return kept
    }
    let best = -1
    let near = CLASH_REACH_PX
    for (const o of rowOf.values()) {
      const d = gap(o)
      if (d < near) {
        near = d
        best = o
      }
    }
    return best
  }
}

/* A short warm bar halfway between the two, and a spark that swings from one to the other. */
function spark(fb: Framebuffer, held: HeldStars, a: number, b: number, time: number): void {
  const dx = held.x[b] - held.x[a]
  const dy = held.y[b] - held.y[a]
  const length = Math.hypot(dx, dy) || 1
  const ux = dx / length
  const uy = dy / length
  for (let j = -2; j <= 2; j++) {
    dot(fb, Math.round(held.x[a] + dx / 2 - uy * j), Math.round(held.y[a] + dy / 2 + ux * j), MAP_INK.front)
  }
  const least = Math.min(length / 2, held.core[a] + 3)
  const d = least + (length - 2 * least) * (0.5 - 0.5 * Math.cos(time * CLASH_RATE + (held.id[a] % 64) / 10))
  dot(fb, Math.round(held.x[a] + ux * d), Math.round(held.y[a] + uy * d), MAP_INK.hatch)
}

/* A real ship: a white head and a wake in its people's ink back toward where it left. */
export function drawShips(fb: Framebuffer, ships: readonly number[]): void {
  for (let o = 0; o < ships.length; o += SHIP) {
    const dx = ships[o + 2] - ships[o]
    const dy = ships[o + 3] - ships[o + 1]
    const length = Math.hypot(dx, dy) || 1
    for (let j = Math.floor(Math.min(SHIP_WAKE_PX, length)); j >= 0; j--) {
      dot(fb, Math.round(ships[o] + (dx * j) / length), Math.round(ships[o + 1] + (dy * j) / length), j === 0 ? MAP_INK.ship : ships[o + 4])
    }
  }
}
