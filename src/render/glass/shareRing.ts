import type { Framebuffer } from '../framebuffer'
import { MAP_INK } from '../civInk'
import { C } from '../palette'
import { chance } from './ease'
import type { Focus } from './focus'
import { RING_BAND, RING_LIGHT_GAP_PX, RING_LIGHT_LEAST_PX, RING_SALT } from './glass.constants'
import { glassInks } from './glassInks'
import { LIGHT_SPEED_PX } from './lanes.constants'

/* A ring round an inhabited galaxy seen from afar (LB-133): one arc per people as long as its share of the galaxy's stars, or a few pixels where that would be less, the oldest people's first from the top, and the rest dark for the stars nobody holds. Along the arc of a people that trades there runs a small light. The ring dissolves, pixel by pixel in a fixed order, as the galaxy opens. */

export interface ShareArc {
  civ: number
  /* -1 while the people has no hue yet. */
  hue: number
  /* Where the arc ends, 0 to 1 round the ring. */
  end: number
  /* Whether it trades inside this galaxy: a light then runs along its arc. */
  trades: boolean
}

export interface ShareRing {
  x: number
  y: number
  r: number
  alpha: number
  arcs: readonly ShareArc[]
}

const TAU = 2 * Math.PI

export function drawShareRing(fb: Framebuffer, ring: ShareRing, focus: Focus, flow: number): void {
  const { width, height, pixels } = fb
  const cx = Math.round(ring.x)
  const cy = Math.round(ring.y)
  const reach = Math.ceil(ring.r + RING_BAND[3])
  for (let y = Math.max(-reach, -cy); y <= Math.min(reach, height - 1 - cy); y++) {
    for (let x = Math.max(-reach, -cx); x <= Math.min(reach, width - 1 - cx); x++) {
      const d = Math.hypot(x, y) - ring.r
      if (d < RING_BAND[0] || d > RING_BAND[3] || (ring.alpha < 1 && chance((x + 512) * 1024 + y + 512, RING_SALT) >= ring.alpha)) {
        continue
      }
      const inner = d < (RING_BAND[1] + RING_BAND[2]) / 2
      pixels[(cy + y) * width + cx + x] = d < RING_BAND[1] || d > RING_BAND[2] ? C.void : arcInk(ring.arcs, (Math.atan2(x, -y) / TAU + 1) % 1, inner, focus)
    }
  }
  if (ring.alpha >= 1) {
    ringLights(fb, ring, cx, cy, focus, flow)
  }
}

function ringLights(fb: Framebuffer, ring: ShareRing, cx: number, cy: number, focus: Focus, flow: number): void {
  const round = TAU * ring.r
  let from = 0
  for (const arc of ring.arcs) {
    const span = (arc.end - from) * round
    if (arc.trades && arc.hue >= 0 && span >= RING_LIGHT_LEAST_PX && focus.lit(arc.civ)) {
      const lights = Math.max(1, Math.round(span / RING_LIGHT_GAP_PX))
      for (let k = 0; k < lights; k++) {
        const d = (flow * LIGHT_SPEED_PX + (k * span) / lights) % span
        const a = (from + d / round) * TAU
        const x = Math.round(cx + Math.sin(a) * ring.r)
        const y = Math.round(cy - Math.cos(a) * ring.r)
        if (x >= 0 && y >= 0 && x < fb.width && y < fb.height) {
          fb.pixels[y * fb.width + x] = MAP_INK.ship
        }
      }
    }
    from = arc.end
  }
}

function arcInk(arcs: readonly ShareArc[], u: number, inner: boolean, focus: Focus): number {
  const arc = arcs.find((a) => u < a.end)
  if (arc === undefined) {
    return C.navy
  }
  if (arc.hue < 0) {
    return C.slate
  }
  const inks = glassInks(arc.hue, 0)
  return !focus.lit(arc.civ) ? inks.wash : inner ? inks.fill : inks.pale
}
