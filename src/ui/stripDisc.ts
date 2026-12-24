import type { Framebuffer } from '../render/framebuffer'
import { C } from '../render/palette'
import { LOOK } from '../render/planetGeometry'
import type { PlanetClass } from '../systems/types'
import { SMALL_ART } from './artUnit'
import { slotStyleFor, type SlotStatus } from './stripSlots'

const CENTER = SMALL_ART / 2
const RADIUS = CENTER - 0.5
const RADIUS_SQ = RADIUS * RADIUS
const RIM_SQ = (RADIUS - 1) * (RADIUS - 1)
const LIT_TERMINATOR = -0.2
const DASH_COUNT = 16

function dashOn(dx: number, dy: number): boolean {
  return Math.floor(((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * DASH_COUNT) % 2 === 0
}

/* A slot's picture before its globe, or instead of one: a flat lit disc of the class's colours, or a dashed ring for a world that is not there. */
export function paintStripDisc(fb: Framebuffer, cls: PlanetClass, status: SlotStatus): void {
  fb.clear(C.void)
  const filled = slotStyleFor(status).filled
  const look = LOOK[cls]
  for (let y = 0; y < SMALL_ART; y++) {
    for (let x = 0; x < SMALL_ART; x++) {
      const dx = x + 0.5 - CENTER
      const dy = y + 0.5 - CENTER
      const d2 = dx * dx + dy * dy
      if (d2 > RADIUS_SQ) {
        continue
      }
      if (filled) {
        fb.set(x, y, -dx / RADIUS > LIT_TERMINATOR ? look.lit : look.shade)
      } else if (d2 >= RIM_SQ && dashOn(dx, dy)) {
        fb.set(x, y, C.slate)
      }
    }
  }
}
